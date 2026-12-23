import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { usuarioCreateHandler } from '@core/main';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import {
  ausenciaEliminarHandler, ausenciaGuardarHandler, ausenciaListHandler, empleadoActivarHandler, empleadoGuardarHandler,
  empleadoListHandler, empleadoUsuariosHandler, feriadoEliminarHandler, feriadoGuardarHandler, feriadoListHandler,
  horarioGuardarHandler, horarioListHandler, recursoActivarHandler, recursoGuardarHandler, recursoListHandler,
} from '../equipo';

type Db = ReturnType<typeof setupDb>;
let db: Db;
const ANA = { nombre: 'Ana', apellido: 'Ruiz', telefono: '', color: '#3366cc', usuario_id: null, comision_pct: 40 };
const nuevoUsuario = (nombre: string) => {
  const rol = db.select().from(schema.rol).where(eq(schema.rol.nombre, 'PROFESIONAL')).get()!;
  usuarioCreateHandler(db, {
    nombre_usuario: nombre, nombre_completo: nombre, password: 'Clave-segura-91', rol_id: rol.id, email: `${nombre}@prueba.local`, // NOSONAR
  } as never);
  return db.select().from(schema.usuario).where(eq(schema.usuario.nombre_usuario, nombre)).get()!.id;
};

beforeEach(() => { db = setupDb(); loginAsAdmin(db); });
afterEach(() => clearSession());

describe('empleados', () => {
  it('alta sin usuario y edición: guarda los datos y sube la versión', () => {
    const { id } = empleadoGuardarHandler(db, ANA);
    empleadoGuardarHandler(db, { ...ANA, id, telefono: ' 261 555 ', comision_pct: 35.5 });
    expect(empleadoListHandler(db)).toEqual([expect.objectContaining({ id, telefono: '261 555', comision_pct: 35.5, usuario_id: null, activo: true })]);
    expect(db.select().from(schema.empleado).get()!.version).toBe(2);
  });

  it.each([
    [{ comision_pct: 101 }, 'VALIDATION:comision_pct:MAX:100'],
    [{ comision_pct: -1 }, 'VALIDATION:comision_pct:MIN:0'],
    [{ color: 'red' }, 'VALIDATION:color:COLOR'],
    [{ nombre: ' ' }, 'VALIDATION:nombre:REQUERIDO'],
    [{ usuario_id: 'no-existe' }, 'NOT_FOUND'],
  ])('rechaza %o', (cambio, error) => {
    expect(() => empleadoGuardarHandler(db, { ...ANA, ...cambio })).toThrow(error);
  });

  it('un usuario no puede ser de dos empleados activos', () => {
    const usuario_id = nuevoUsuario('ana');
    const { id } = empleadoGuardarHandler(db, { ...ANA, usuario_id });
    empleadoGuardarHandler(db, { ...ANA, id, usuario_id });
    expect(() => empleadoGuardarHandler(db, { ...ANA, nombre: 'Eva', usuario_id })).toThrow('USUARIO_DE_OTRO_EMPLEADO:Ana Ruiz');
  });

  it('dar de baja libera al usuario; reactivar con el usuario ya tomado se rechaza', () => {
    const usuario_id = nuevoUsuario('ana');
    const { id } = empleadoGuardarHandler(db, { ...ANA, usuario_id });
    empleadoActivarHandler(db, { id, activo: false });
    empleadoGuardarHandler(db, { ...ANA, nombre: 'Eva', usuario_id });
    expect(() => empleadoActivarHandler(db, { id, activo: true })).toThrow('USUARIO_DE_OTRO_EMPLEADO:Eva Ruiz');
    expect(empleadoListHandler(db).map((e) => [e.nombre, e.activo])).toEqual([['Ana', false], ['Eva', true]]);
  });

  it('la lista para asignar trae los usuarios activos, sin datos de acceso', () => {
    const id = nuevoUsuario('ana');
    expect(empleadoUsuariosHandler(db)).toContainEqual({ id, nombre_completo: 'ana', nombre_usuario: 'ana' });
    db.update(schema.usuario).set({ activo: false }).where(eq(schema.usuario.id, id)).run();
    expect(empleadoUsuariosHandler(db).map((u) => u.id)).not.toContain(id);
  });
});

describe('horario semanal', () => {
  let empleado_id: string;
  const lunes = (desde_min: number, hasta_min: number) => ({ dia_semana: 1, desde_min, hasta_min });
  const vigentes = () => horarioListHandler(db, { empleado_id }).map((f) => [f.dia_semana, f.desde_min, f.hasta_min]);
  beforeEach(() => { empleado_id = empleadoGuardarHandler(db, ANA).id; });

  it('horario cortado: guarda las dos franjas, en orden', () => {
    horarioGuardarHandler(db, { empleado_id, franjas: [lunes(960, 1200), lunes(540, 780)] });
    expect(vigentes()).toEqual([[1, 540, 780], [1, 960, 1200]]);
  });

  it('franjas que se pisan o invertidas: rechaza y conserva el horario anterior', () => {
    horarioGuardarHandler(db, { empleado_id, franjas: [lunes(540, 780)] });
    expect(() => horarioGuardarHandler(db, { empleado_id, franjas: [lunes(540, 780), lunes(720, 900)] })).toThrow('FRANJAS_PISADAS:1');
    expect(() => horarioGuardarHandler(db, { empleado_id, franjas: [lunes(780, 540)] })).toThrow('FRANJA_INVERTIDA:1');
    expect(vigentes()).toEqual([[1, 540, 780]]);
  });

  it('al reemplazar, lo que no cambia conserva su fila y lo que se saca queda dado de baja', () => {
    horarioGuardarHandler(db, { empleado_id, franjas: [lunes(540, 780), lunes(960, 1200)] });
    const antes = horarioListHandler(db, { empleado_id });
    horarioGuardarHandler(db, { empleado_id, franjas: [lunes(540, 780)] });
    expect(horarioListHandler(db, { empleado_id })).toEqual([antes[0]]);
    expect(db.select().from(schema.empleado_horario).all()).toHaveLength(2);
    expect(db.select().from(schema.empleado_horario).where(eq(schema.empleado_horario.id, antes[0]!.id)).get()!.version).toBe(1);
  });

  it('no acepta un empleado que no existe ni un día inválido', () => {
    expect(() => horarioGuardarHandler(db, { empleado_id: 'x', franjas: [] })).toThrow('NOT_FOUND');
    expect(() => horarioGuardarHandler(db, { empleado_id, franjas: [{ ...lunes(540, 780), dia_semana: 7 }] })).toThrow('VALIDATION:dia_semana:MAX:6');
  });
});

describe('ausencias', () => {
  let empleado_id: string;
  const base = () => ({ empleado_id, fecha_desde: '2027-01-04', fecha_hasta: '2027-01-15', desde_min: null, hasta_min: null, tipo: 'vacaciones', nota: '' });
  beforeEach(() => { empleado_id = empleadoGuardarHandler(db, ANA).id; });

  it('alta, edición y baja', () => {
    const { id } = ausenciaGuardarHandler(db, base());
    ausenciaGuardarHandler(db, { ...base(), id, fecha_hasta: '2027-01-20' });
    expect(ausenciaListHandler(db, { empleado_id })).toEqual([expect.objectContaining({ id, fecha_hasta: '2027-01-20' })]);
    ausenciaEliminarHandler(db, { id });
    expect(ausenciaListHandler(db, { empleado_id })).toEqual([]);
  });

  it('por horas: un solo día', () => {
    const horas = { desde_min: 540, hasta_min: 660 };
    ausenciaGuardarHandler(db, { ...base(), ...horas, fecha_hasta: '2027-01-04' });
    expect(() => ausenciaGuardarHandler(db, { ...base(), ...horas })).toThrow('AUSENCIA_HORAS_UN_DIA');
    expect(() => ausenciaGuardarHandler(db, { ...base(), fecha_hasta: '2027-01-04', desde_min: 660, hasta_min: 540 })).toThrow('RANGO_HORAS_INVERTIDO');
    expect(() => ausenciaGuardarHandler(db, { ...base(), fecha_hasta: '2027-01-04', desde_min: 540 })).toThrow('RANGO_HORAS_INVERTIDO');
  });

  it('fechas invertidas o inexistentes', () => {
    expect(() => ausenciaGuardarHandler(db, { ...base(), fecha_hasta: '2027-01-01' })).toThrow('RANGO_FECHAS_INVERTIDO');
    expect(() => ausenciaGuardarHandler(db, { ...base(), fecha_desde: '2027-02-30' })).toThrow('VALIDATION:fecha_desde:FECHA');
  });

  it('una ausencia no cambia de empleado', () => {
    const { id } = ausenciaGuardarHandler(db, base());
    const otro = empleadoGuardarHandler(db, { ...ANA, nombre: 'Eva' }).id;
    expect(() => ausenciaGuardarHandler(db, { ...base(), id, empleado_id: otro })).toThrow('NOT_FOUND');
  });
});

describe('feriados', () => {
  const navidad = { fecha: '2027-12-25', descripcion: 'Navidad', atiende: false };
  it('no se repite la fecha; quitado, se puede volver a cargar', () => {
    const { id } = feriadoGuardarHandler(db, navidad);
    feriadoGuardarHandler(db, { ...navidad, id, atiende: true });
    expect(() => feriadoGuardarHandler(db, navidad)).toThrow('FERIADO_REPETIDO');
    feriadoEliminarHandler(db, { id });
    feriadoGuardarHandler(db, navidad);
    expect(feriadoListHandler(db)).toEqual([expect.objectContaining(navidad)]);
  });
});

describe('recursos', () => {
  it('alta, baja y reactivación; dos activos no comparten nombre', () => {
    const { id } = recursoGuardarHandler(db, { nombre: 'Cabina 1', tipo: 'cabina' });
    expect(() => recursoGuardarHandler(db, { nombre: ' cabina 1', tipo: 'cabina' })).toThrow('RECURSO_REPETIDO');
    recursoActivarHandler(db, { id, activo: false });
    recursoGuardarHandler(db, { nombre: 'Cabina 1', tipo: 'cabina' });
    expect(() => recursoActivarHandler(db, { id, activo: true })).toThrow('RECURSO_REPETIDO');
    expect(recursoListHandler(db)).toHaveLength(2);
    expect(() => recursoGuardarHandler(db, { nombre: 'X', tipo: 'sala' })).toThrow('VALIDATION:tipo:ENUM');
  });
});
