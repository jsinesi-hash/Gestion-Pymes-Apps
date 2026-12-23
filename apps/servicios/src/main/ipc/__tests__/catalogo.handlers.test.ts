import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { sembrarImpuestosBase } from '@core/main';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { empleadoGuardarHandler } from '../equipo';
import {
  categoriaActivarHandler, categoriaGuardarHandler, categoriaListHandler, empleadoGuardarServiciosHandler,
  empleadoServiciosHandler, impuestosServicioHandler, servicioActivarHandler, servicioGuardarHandler, servicioListHandler,
} from '../catalogo';

type Db = ReturnType<typeof setupDb>;
let db: Db;
let LIMPIEZA: Record<string, unknown>;
const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = false) => ({ minutos, ocupa_empleado, ocupa_recurso });
const GENERAL = { precio_centavos: null, duracion_pct: null, comision_pct: null };
const empleado = (nombre: string) =>
  empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 40 }).id;
const tramos = () => db.select().from(schema.servicio_tramo).all();

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  LIMPIEZA = {
    nombre: 'Limpieza facial', categoria_id: null, precio_centavos: 2_500_000, precio_a_confirmar: false,
    impuesto_id: impuestosServicioHandler(db)[0]!.id, tipo_recurso: null, tramos: [T(60)],
  };
});
afterEach(() => clearSession());

describe('categorías', () => {
  it('salen por orden, sin repetir nombre entre las activas', () => {
    const corporal = categoriaGuardarHandler(db, { nombre: 'Corporal', orden: 2 }).id;
    categoriaGuardarHandler(db, { nombre: 'Facial', orden: 1 });
    expect(categoriaListHandler(db).map((c) => c.nombre)).toEqual(['Facial', 'Corporal']);
    expect(() => categoriaGuardarHandler(db, { nombre: 'FACIAL', orden: 3 })).toThrow('CATEGORIA_REPETIDA');
    categoriaActivarHandler(db, { id: corporal, activo: false });
    categoriaGuardarHandler(db, { nombre: 'corporal', orden: 2 });
    expect(() => categoriaActivarHandler(db, { id: corporal, activo: true })).toThrow('CATEGORIA_REPETIDA');
  });

  it('con servicios activos no se da de baja', () => {
    const categoria_id = categoriaGuardarHandler(db, { nombre: 'Facial', orden: 1 }).id;
    const { id } = servicioGuardarHandler(db, { ...LIMPIEZA, categoria_id });
    expect(() => categoriaActivarHandler(db, { id: categoria_id, activo: false })).toThrow('CATEGORIA_CON_SERVICIOS:1');
    servicioActivarHandler(db, { id, activo: false });
    categoriaActivarHandler(db, { id: categoria_id, activo: false });
    expect(() => servicioGuardarHandler(db, { ...LIMPIEZA, nombre: 'Peeling', categoria_id })).toThrow('CATEGORIA_INACTIVA');
    // Al reactivar un servicio de una categoría dada de baja, queda sin categoría.
    servicioActivarHandler(db, { id, activo: true });
    expect(servicioListHandler(db)[0]).toMatchObject({ activo: true, categoria_id: null });
  });
});

describe('servicios', () => {
  it('alta con varios tramos: la duración es la suma', () => {
    const { id } = servicioGuardarHandler(db, { ...LIMPIEZA, tipo_recurso: 'cabina', tramos: [T(30, true, true), T(15, false, true), T(10)] });
    expect(servicioListHandler(db)).toEqual([expect.objectContaining({
      id, nombre: 'Limpieza facial', precio_centavos: 2_500_000, duracion_min: 55, tipo_recurso: 'cabina', empleados: [],
      tramos: [T(30, true, true), T(15, false, true), T(10)],
    })]);
  });

  it('editar: el tramo que no cambia conserva su fila y el que se saca queda inactivo', () => {
    const { id } = servicioGuardarHandler(db, { ...LIMPIEZA, tramos: [T(30), T(15, false), T(10)] });
    const [primero] = tramos();
    servicioGuardarHandler(db, { ...LIMPIEZA, id, tramos: [T(30), T(20, false)] });
    expect(servicioListHandler(db)[0]!.tramos).toEqual([T(30), T(20, false)]);
    expect(tramos()).toHaveLength(3);
    expect(tramos().find((t) => t.id === primero!.id)).toEqual(primero);
    servicioGuardarHandler(db, { ...LIMPIEZA, id, tramos: [T(30), T(20, false), T(5)] });
    expect(servicioListHandler(db)[0]!.duracion_min).toBe(55);
    expect(tramos().filter((t) => t.activo)).toHaveLength(3);
  });

  it('«precio a confirmar» no guarda importe; sin recurso, ningún tramo lo ocupa', () => {
    servicioGuardarHandler(db, { ...LIMPIEZA, precio_a_confirmar: true, precio_centavos: 999, tramos: [T(30, true, true)] });
    expect(servicioListHandler(db)[0]).toMatchObject({ precio_a_confirmar: true, precio_centavos: 0, tramos: [T(30)] });
  });

  it.each([
    [{ tramos: [] }, 'SERVICIO_SIN_DURACION'],
    [{ tramos: [T(30, false)] }, 'SERVICIO_SIN_ATENCION'],
    [{ tipo_recurso: 'cabina' }, 'SERVICIO_RECURSO_SIN_USO'],
    [{ tramos: [T(10.5)] }, 'VALIDATION:minutos:NO_ENTERO'],
    [{ precio_centavos: -1 }, 'VALIDATION:precio_centavos:NEGATIVO'],
    [{ impuesto_id: 'no-existe' }, 'NOT_FOUND'],
    [{ categoria_id: 'no-existe' }, 'NOT_FOUND'],
  ])('rechaza %o y no deja nada a medias', (cambio, error) => {
    expect(() => servicioGuardarHandler(db, { ...LIMPIEZA, ...cambio })).toThrow(error);
    expect(servicioListHandler(db)).toEqual([]);
  });

  it('no repite nombre entre los activos', () => {
    const { id } = servicioGuardarHandler(db, LIMPIEZA);
    expect(() => servicioGuardarHandler(db, { ...LIMPIEZA, nombre: 'limpieza FACIAL' })).toThrow('SERVICIO_REPETIDO');
    servicioActivarHandler(db, { id, activo: false });
    servicioGuardarHandler(db, LIMPIEZA);
    expect(() => servicioActivarHandler(db, { id, activo: true })).toThrow('SERVICIO_REPETIDO');
  });
});

describe('servicios de cada empleado', () => {
  it('guarda solo lo distinto y lo muestra en el listado', () => {
    const ana = empleado('Ana');
    const limpieza = servicioGuardarHandler(db, LIMPIEZA).id;
    const peeling = servicioGuardarHandler(db, { ...LIMPIEZA, nombre: 'Peeling' }).id;
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: peeling, ...GENERAL, precio_centavos: 3_000_000, duracion_pct: 120, comision_pct: 25.5 }] });
    expect(empleadoServiciosHandler(db, { empleado_id: ana })).toEqual([
      expect.objectContaining({ id: limpieza, hace: false, excepcion: GENERAL }),
      expect.objectContaining({ id: peeling, hace: true, excepcion: { precio_centavos: 3_000_000, duracion_pct: 120, comision_pct: 25.5 } }),
    ]);
    expect(servicioListHandler(db).map((s) => s.empleados)).toEqual([[], ['Ana Ruiz']]);
  });

  it('sacar y volver a poner usa la misma fila; sin cambios no la toca', () => {
    const ana = empleado('Ana');
    const servicio_id = servicioGuardarHandler(db, LIMPIEZA).id;
    const guardar = (servicios: unknown[]) => empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios });
    const fila = () => db.select().from(schema.empleado_servicio).all();
    guardar([{ servicio_id, ...GENERAL }]);
    guardar([{ servicio_id, ...GENERAL }]);
    expect(fila()).toEqual([expect.objectContaining({ version: 1, activo: true })]);
    guardar([]);
    expect(fila()).toEqual([expect.objectContaining({ version: 2, activo: false })]);
    guardar([{ servicio_id, ...GENERAL, comision_pct: 0 }]);
    expect(fila()).toEqual([expect.objectContaining({ version: 3, activo: true, comision_pct: 0 })]);
  });

  it('lo que hacía de un servicio dado de baja se conserva para cuando vuelva', () => {
    const ana = empleado('Ana');
    const servicio_id = servicioGuardarHandler(db, LIMPIEZA).id;
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id, ...GENERAL, comision_pct: 10 }] });
    servicioActivarHandler(db, { id: servicio_id, activo: false });
    expect(empleadoServiciosHandler(db, { empleado_id: ana })).toEqual([]);
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [] });
    servicioActivarHandler(db, { id: servicio_id, activo: true });
    expect(empleadoServiciosHandler(db, { empleado_id: ana })[0]).toMatchObject({ hace: true, excepcion: { comision_pct: 10 } });
  });

  it('un empleado dado de baja no figura entre quienes lo hacen', () => {
    const ana = empleado('Ana');
    const servicio_id = servicioGuardarHandler(db, LIMPIEZA).id;
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id, ...GENERAL }] });
    db.update(schema.empleado).set({ activo: false }).where(eq(schema.empleado.id, ana)).run();
    expect(servicioListHandler(db)[0]!.empleados).toEqual([]);
  });

  it.each([
    [{ duracion_pct: 0 }, 'VALIDATION:duracion_pct:MIN:10'],
    [{ comision_pct: 101 }, 'VALIDATION:comision_pct:MAX:100'],
    [{ precio_centavos: 1.5 }, 'VALIDATION:precio_centavos:NO_ENTERO'],
    [{ servicio_id: 'no-existe' }, 'NOT_FOUND'],
  ])('rechaza %o', (cambio, error) => {
    const ana = empleado('Ana');
    const servicio_id = servicioGuardarHandler(db, LIMPIEZA).id;
    expect(() => empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id, ...GENERAL, ...cambio }] })).toThrow(error);
  });
});
