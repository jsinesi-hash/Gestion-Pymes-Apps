import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { clienteUpsertHandler, CONSUMIDOR_FINAL_ID, sembrarImpuestosBase, setSession, usuarioCreateHandler } from '@core/main';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioActivarHandler, servicioGuardarHandler } from '../catalogo';
import { ausenciaGuardarHandler, empleadoActivarHandler, empleadoGuardarHandler, feriadoGuardarHandler, horarioGuardarHandler, recursoActivarHandler, recursoGuardarHandler } from '../equipo';
import { turnoClienteNuevoHandler, turnoClientesHandler, turnoEstadoHandler, turnoGuardarHandler, turnoHuecosHandler, turnoJornadaHandler, turnoListHandler, turnoOpcionesHandler } from '../turnos';

type Db = ReturnType<typeof setupDb>;
let db: Db;
let ana: string, eva: string, limpieza: string, tintura: string, cab1: string, cab2: string;
const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = false) => ({ minutos, ocupa_empleado, ocupa_recurso });
const h = (hora: number, min = 0) => hora * 60 + min;
const LUNES = '2027-03-08';
const GENERAL = { precio_centavos: null, duracion_pct: null, comision_pct: null };

const alta = (inicio_min: number, cambio: Record<string, unknown> = {}) => turnoGuardarHandler(db, {
  cliente_id: CONSUMIDOR_FINAL_ID, fecha: LUNES, inicio_min, origen: 'agenda', observaciones: '', servicios: [{ servicio_id: limpieza, empleado_id: ana }], ...cambio,
}).id;
const listar = (desde = LUNES, hasta = LUNES) => turnoListHandler(db, { desde, hasta });
const ver = (id: string) => listar('2027-01-01', '2027-12-31').find((t) => t.id === id)!;
/** El mismo turno, como lo manda la pantalla al editarlo. */
const editar = (id: string, cambio: Record<string, unknown> = {}) => {
  const t = ver(id);
  return turnoGuardarHandler(db, {
    id, cliente_id: t.cliente_id, fecha: t.fecha, inicio_min: t.inicio_min, observaciones: t.observaciones,
    servicios: t.servicios.map(({ id: linea, servicio_id, empleado_id }) => ({ id: linea, servicio_id, empleado_id })), ...cambio,
  });
};
const eventos = (id: string) => db.select().from(schema.turno_evento).where(eq(schema.turno_evento.turno_id, id)).all();
const ocupaciones = () => db.select().from(schema.turno_ocupacion).all();

/** Inicia sesión como el usuario de ese empleado, con los permisos que se pasen. */
function entrarComo(empleado_id: string, ...permisos: string[]) {
  const rol = db.select().from(schema.rol).where(eq(schema.rol.nombre, 'PROFESIONAL')).get()!;
  usuarioCreateHandler(db, { nombre_usuario: 'prof', nombre_completo: 'Prof', password: 'Clave-segura-91', rol_id: rol.id, email: 'prof@prueba.local' } as never); // NOSONAR
  const userId = db.select().from(schema.usuario).where(eq(schema.usuario.nombre_usuario, 'prof')).get()!.id;
  db.update(schema.empleado).set({ usuario_id: userId }).where(eq(schema.empleado.id, empleado_id)).run();
  setSession({ userId, rolId: rol.id, permisos: new Set(permisos) } as never, {} as never);
}

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  const base = { categoria_id: null, precio_centavos: 2_500_000, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id };
  limpieza = servicioGuardarHandler(db, { ...base, nombre: 'Limpieza', tipo_recurso: null, tramos: [T(60)] }).id;
  tintura = servicioGuardarHandler(db, { ...base, nombre: 'Tintura', tipo_recurso: 'cabina', tramos: [T(30, true, true), T(40, false, true), T(20, true, true)] }).id;
  cab1 = recursoGuardarHandler(db, { nombre: 'Cabina 1', tipo: 'cabina' }).id;
  cab2 = recursoGuardarHandler(db, { nombre: 'Cabina 2', tipo: 'cabina' }).id;
  [ana, eva] = ['Ana', 'Eva'].map((nombre) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 40 });
    horarioGuardarHandler(db, { empleado_id: id, franjas: [1, 2, 3, 4, 5].map((dia_semana) => ({ dia_semana, desde_min: h(9), hasta_min: h(18) })) });
    empleadoGuardarServiciosHandler(db, { empleado_id: id, servicios: [{ servicio_id: limpieza, ...GENERAL }, { servicio_id: tintura, ...GENERAL }] });
    return id;
  }) as [string, string];
});
afterEach(() => clearSession());

describe('reservar', () => {
  it('guarda una copia del servicio, ocupa la agenda y queda en el historial', () => {
    const id = alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana }, { servicio_id: limpieza, empleado_id: eva }] });
    db.update(schema.servicio).set({ nombre: 'Otro', precio_centavos: 1 }).run();
    expect(ver(id)).toMatchObject({
      cliente_nombre: 'Consumidor Final', estado: 'reservado', inicio_min: h(10), fin_min: h(12, 30), cobrado: false, servicios_ajenos: 0,
      servicios: [
        { descripcion: 'Tintura', precio_centavos: 2_500_000, empleado_id: ana, recurso_id: cab1, inicio_min: h(10), duracion_min: 90 },
        { descripcion: 'Limpieza', empleado_id: eva, recurso_id: null, inicio_min: h(11, 30), duracion_min: 60 },
      ],
    });
    expect(ocupaciones()).toHaveLength(6);
    expect(eventos(id).map((e) => e.tipo)).toEqual(['creado']);
  });

  it('usa el precio y la duración propios del empleado; «a confirmar» queda sin precio', () => {
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: limpieza, precio_centavos: 3_000_000, duracion_pct: 150, comision_pct: null }] });
    expect(ver(alta(h(10)))).toMatchObject({ fin_min: h(11, 30), servicios: [{ precio_centavos: 3_000_000, duracion_min: 90 }] });
    db.update(schema.servicio).set({ precio_a_confirmar: true, precio_centavos: 0 }).run();
    expect(ver(alta(h(10), { servicios: [{ servicio_id: limpieza, empleado_id: eva }] })).servicios[0]!.precio_centavos).toBeNull();
  });

  it('sin turno: arranca en atención', () => {
    expect(ver(alta(h(10), { origen: 'sin_turno' }))).toMatchObject({ estado: 'en_atencion', origen: 'sin_turno' });
  });

  it.each([
    [{ servicios: [] }, 'TURNO_SIN_SERVICIOS'],
    [{ fecha: '2027-02-30' }, 'VALIDATION:fecha:FECHA'],
    [{ cliente_id: 'no-existe' }, 'NOT_FOUND'],
    [{ inicio_min: h(23, 30), confirmar_superposicion: true }, 'TURNO_FUERA_DEL_DIA'],
  ])('rechaza %o y no deja nada a medias', (cambio, error) => {
    expect(() => alta(h(10), cambio)).toThrow(error);
    expect([listar(), ocupaciones()]).toEqual([[], []]);
  });

  it('rechaza lo que el empleado no hace y lo dado de baja', () => {
    empleadoGuardarServiciosHandler(db, { empleado_id: eva, servicios: [] });
    expect(() => alta(h(10), { servicios: [{ servicio_id: limpieza, empleado_id: eva }] })).toThrow('EMPLEADO_NO_HACE_SERVICIO:Limpieza');
    servicioActivarHandler(db, { id: limpieza, activo: false });
    expect(() => alta(h(10))).toThrow('SERVICIO_DE_BAJA:Limpieza');
  });

  it('rechaza un recurso de otro tipo', () => {
    const laser = recursoGuardarHandler(db, { nombre: 'Láser', tipo: 'equipo' }).id;
    expect(() => alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana, recurso_id: laser }] })).toThrow('RECURSO_NO_SIRVE');
  });
});

describe('superposición', () => {
  it('sin confirmar no se guarda; confirmada, sí y queda registrada', () => {
    alta(h(10));
    expect(() => alta(h(10, 30))).toThrow('TURNO_SUPERPUESTO:empleado_ocupado');
    const id = alta(h(10, 30), { confirmar_superposicion: true });
    expect(eventos(id).map((e) => e.tipo)).toEqual(['creado', 'superposicion']);
    expect(eventos(id)[1]!.despues).toEqual([{ motivo: 'empleado_ocupado', empleado_id: ana, recurso_id: null }]);
    expect(listar()).toHaveLength(2);
  });

  it('confirmar sin que haga falta no registra nada', () => {
    expect(eventos(alta(h(10), { confirmar_superposicion: true })).map((e) => e.tipo)).toEqual(['creado']);
  });

  it('feriado, ausencia y fuera de horario también piden confirmación', () => {
    feriadoGuardarHandler(db, { fecha: '2027-03-09', descripcion: 'Feriado', atiende: false });
    feriadoGuardarHandler(db, { fecha: '2027-03-10', descripcion: 'Se atiende', atiende: true });
    ausenciaGuardarHandler(db, { empleado_id: ana, fecha_desde: '2027-03-11', fecha_hasta: '2027-03-12', tipo: 'franco' });
    ausenciaGuardarHandler(db, { empleado_id: ana, fecha_desde: LUNES, fecha_hasta: LUNES, desde_min: h(9), hasta_min: h(10), tipo: 'otro' });
    expect(() => alta(h(10), { fecha: '2027-03-09' })).toThrow('TURNO_SUPERPUESTO:feriado');
    expect(() => alta(h(10), { fecha: '2027-03-11' })).toThrow('TURNO_SUPERPUESTO:ausente');
    expect(() => alta(h(10), { fecha: '2027-03-13' })).toThrow('TURNO_SUPERPUESTO:fuera_de_horario');
    expect(() => alta(h(9, 30))).toThrow('TURNO_SUPERPUESTO:ausente');
    alta(h(10), { fecha: '2027-03-10' });
    alta(h(10));
  });

  it('en la espera de una tintura entra otro cliente, en la otra cabina', () => {
    alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana }] });
    const id = alta(h(10, 30), { servicios: [{ servicio_id: tintura, empleado_id: eva }] });
    expect(ver(id).servicios[0]!.recurso_id).toBe(cab2);
    expect(() => alta(h(10, 30), { servicios: [{ servicio_id: tintura, empleado_id: eva, recurso_id: cab1 }] })).toThrow('TURNO_SUPERPUESTO:empleado_ocupado,recurso_ocupado');
  });
});

describe('mover y editar', () => {
  it('mover rehace la ocupación, no choca consigo mismo y queda en el historial', () => {
    const id = alta(h(10));
    editar(id, { inicio_min: h(10, 30) });
    expect(ver(id)).toMatchObject({ inicio_min: h(10, 30), servicios: [{ inicio_min: h(10, 30) }] });
    expect(ocupaciones()).toEqual([expect.objectContaining({ desde_min: h(10, 30), hasta_min: h(11, 30) })]);
    expect(eventos(id)[1]).toMatchObject({ tipo: 'modificado', antes: { inicio_min: h(10) }, despues: { inicio_min: h(10, 30) } });
  });

  it('cambiar solo la nota no vuelve a pedir confirmación ni registra un cambio', () => {
    alta(h(10));
    const id = alta(h(10, 30), { confirmar_superposicion: true });
    editar(id, { observaciones: 'Alergia al látex' });
    expect(ver(id).observaciones).toBe('Alergia al látex');
    expect(eventos(id)).toHaveLength(2);
    expect(() => editar(id, { inicio_min: h(10, 45) })).toThrow('TURNO_SUPERPUESTO');
  });

  it('conserva la cabina si sigue libre y busca otra si no', () => {
    const id = alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana, recurso_id: cab2 }] });
    editar(id, { inicio_min: h(11) });
    expect(ver(id).servicios[0]!.recurso_id).toBe(cab2);
    alta(h(14), { servicios: [{ servicio_id: tintura, empleado_id: eva, recurso_id: cab2 }] });
    editar(id, { inicio_min: h(14) });
    expect(ver(id).servicios[0]!.recurso_id).toBe(cab1);
  });

  it('el mismo empleado conserva el precio reservado; con otro se vuelve a calcular', () => {
    const id = alta(h(10));
    empleadoGuardarServiciosHandler(db, { empleado_id: eva, servicios: [{ servicio_id: limpieza, ...GENERAL, precio_centavos: 4_000_000 }] });
    servicioActivarHandler(db, { id: limpieza, activo: false });
    db.update(schema.servicio).set({ precio_centavos: 1 }).run();
    editar(id, { inicio_min: h(11) });
    expect(ver(id).servicios[0]!.precio_centavos).toBe(2_500_000);
    servicioActivarHandler(db, { id: limpieza, activo: true });
    const [linea] = ver(id).servicios;
    editar(id, { servicios: [{ id: linea!.id, servicio_id: limpieza, empleado_id: eva }] });
    expect(ver(id).servicios).toEqual([expect.objectContaining({ id: linea!.id, empleado_id: eva, precio_centavos: 4_000_000 })]);
  });

  it('sacar un servicio lo deja inactivo y libera su lugar', () => {
    const id = alta(h(10), { servicios: [{ servicio_id: limpieza, empleado_id: ana }, { servicio_id: limpieza, empleado_id: eva }] });
    const [, segunda] = ver(id).servicios;
    editar(id, { servicios: [{ id: segunda!.id, servicio_id: limpieza, empleado_id: eva }] });
    expect(ver(id).servicios).toEqual([expect.objectContaining({ id: segunda!.id, inicio_min: h(10) })]);
    expect(db.select().from(schema.turno_servicio).all()).toHaveLength(2);
    expect(ocupaciones()).toHaveLength(1);
  });

  it('una línea de otro turno no se puede usar', () => {
    const [ajena] = ver(alta(h(10))).servicios;
    expect(() => editar(alta(h(12)), { servicios: [{ id: ajena!.id, servicio_id: limpieza, empleado_id: ana }] })).toThrow('NOT_FOUND');
  });
});

describe('estados', () => {
  it('recorre la atención y cada paso queda registrado', () => {
    const id = alta(h(10));
    for (const estado of ['confirmado', 'en_atencion', 'finalizado']) turnoEstadoHandler(db, { id, estado });
    expect(eventos(id).slice(1).map((e) => [e.antes, e.despues])).toEqual([
      ['reservado', 'confirmado'], ['confirmado', 'en_atencion'], ['en_atencion', 'finalizado'],
    ].map(([a, d]) => [{ estado: a }, { estado: d }]));
    expect(ocupaciones()).toHaveLength(1);
    expect(() => turnoEstadoHandler(db, { id, estado: 'cancelado' })).toThrow('TURNO_ESTADO_INVALIDO:finalizado:cancelado');
    expect(() => editar(id, { inicio_min: h(12) })).toThrow('TURNO_CERRADO');
  });

  it.each(['cancelado', 'ausente'])('%s libera la agenda', (estado) => {
    const id = alta(h(10));
    turnoEstadoHandler(db, { id, estado, motivo: 'Avisó por teléfono' });
    expect(ver(id)).toMatchObject({ estado, motivo_cancelacion: 'Avisó por teléfono' });
    expect(ocupaciones()).toEqual([]);
    alta(h(10));
  });

  it('un turno cobrado no se cancela ni se edita', () => {
    const id = alta(h(10));
    (db.$client as { pragma(s: string): void }).pragma('foreign_keys = OFF');
    db.update(schema.turno).set({ venta_id: 'v1' }).run();
    expect(() => turnoEstadoHandler(db, { id, estado: 'cancelado' })).toThrow('TURNO_COBRADO');
    expect(() => editar(id, { inicio_min: h(12) })).toThrow('TURNO_COBRADO');
    turnoEstadoHandler(db, { id, estado: 'en_atencion' });
  });
});

describe('huecos', () => {
  const huecos = (cambio: Record<string, unknown> = {}, ahora = new Date(2027, 2, 1)) =>
    turnoHuecosHandler(db, { fecha: LUNES, servicios: [{ servicio_id: limpieza, empleado_id: ana }], ...cambio }, ahora);

  it('salta lo ocupado; al mover un turno, su propio lugar cuenta como libre', () => {
    const id = alta(h(9), { servicios: [{ servicio_id: limpieza, empleado_id: ana }, { servicio_id: limpieza, empleado_id: ana }] });
    expect(huecos()[0]).toBe(h(11));
    expect(huecos({ turno_id: id })[0]).toBe(h(9));
    expect(huecos().at(-1)).toBe(h(17));
  });

  it('de hoy, solo lo que falta; de un día que pasó, nada', () => {
    expect(huecos({}, new Date(2027, 2, 8, 15, 50))).toEqual([h(16), h(16, 15), h(16, 30), h(16, 45), h(17)]);
    expect(huecos({}, new Date(2027, 2, 9))).toEqual([]);
  });
});

describe('agenda propia', () => {
  beforeEach(() => {
    alta(h(10));
    alta(h(10), { servicios: [{ servicio_id: limpieza, empleado_id: eva }] });
    alta(h(12), { servicios: [{ servicio_id: limpieza, empleado_id: ana }, { servicio_id: tintura, empleado_id: eva }] });
  });

  it('sin «ver todos» llegan solo sus servicios, aunque pida los de otro', () => {
    entrarComo(ana, 'turno.gestionar');
    const turnos = turnoListHandler(db, { desde: LUNES, hasta: LUNES, empleado_id: eva });
    expect(turnos.map((t) => [t.inicio_min, t.servicios.map((s) => s.empleado_id), t.servicios_ajenos])).toEqual([[h(10), [ana], 0], [h(12), [ana], 1]]);
    expect(turnoOpcionesHandler(db).empleados.map((e) => e.id)).toEqual([ana]);
    expect(turnoOpcionesHandler(db).servicios.every((s) => s.hacen.every((x) => x.empleado_id === ana))).toBe(true);
  });

  it('tampoco puede reservar, mover, cambiar ni buscar huecos de otro', () => {
    const [, deEva, compartido] = listar();
    entrarComo(ana, 'turno.gestionar');
    const error = 'FORBIDDEN:turno.ver_todos';
    const servicios = [{ servicio_id: limpieza, empleado_id: eva }];
    expect(() => alta(h(15), { servicios })).toThrow(error);
    expect(() => turnoHuecosHandler(db, { fecha: LUNES, servicios })).toThrow(error);
    expect(() => turnoEstadoHandler(db, { id: deEva!.id, estado: 'cancelado' })).toThrow(error);
    // El compartido lo ve por la mitad: guardarlo borraría la parte de Eva.
    expect(() => editar(compartido!.id, { inicio_min: h(15) })).toThrow(error);
    alta(h(15));
  });

  it('un usuario sin empleado no ve nada', () => {
    setSession({ userId: 'otro', rolId: 'r', permisos: new Set(['turno.gestionar']) } as never, {} as never);
    expect(listar()).toEqual([]);
    expect(turnoOpcionesHandler(db).empleados).toEqual([]);
  });

  it('con «ver todos» se puede filtrar por empleado', () => {
    expect(turnoListHandler(db, { desde: LUNES, hasta: LUNES, empleado_id: eva })).toHaveLength(2);
    expect(listar()).toHaveLength(3);
    expect(listar('2027-03-09', '2027-03-10')).toEqual([]);
  });
});

describe('opciones', () => {
  it('trae quién hace cada cosa y cómo, sin teléfono ni comisión', () => {
    const o = turnoOpcionesHandler(db);
    expect(o.empleados[0]).toEqual({ id: ana, nombre: 'Ana', apellido: 'Ruiz', color: '#3366cc' });
    expect(o.servicios.find((s) => s.id === tintura)).toEqual({
      id: tintura, nombre: 'Tintura', categoria_nombre: null, tipo_recurso: 'cabina',
      hacen: [{ empleado_id: ana, precio_centavos: 2_500_000, duracion_min: 90 }, { empleado_id: eva, precio_centavos: 2_500_000, duracion_min: 90 }],
    });
    expect(o.recursos).toHaveLength(2);
  });
});

describe('bajas con turnos por venir', () => {
  const PASADO = new Date(2027, 2, 9);
  it('no se da de baja a un empleado o recurso con turnos pendientes', () => {
    const id = alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana }] });
    const antes = new Date(2027, 2, 8, 8);
    expect(() => empleadoActivarHandler(db, { id: ana, activo: false }, antes)).toThrow('EMPLEADO_CON_TURNOS:1');
    expect(() => recursoActivarHandler(db, { id: cab1, activo: false }, antes)).toThrow('RECURSO_CON_TURNOS:1');
    turnoEstadoHandler(db, { id, estado: 'cancelado' });
    empleadoActivarHandler(db, { id: ana, activo: false }, antes);
    recursoActivarHandler(db, { id: cab1, activo: false }, antes);
  });

  it('los turnos que ya pasaron no frenan', () => {
    alta(h(10));
    empleadoActivarHandler(db, { id: ana, activo: false }, PASADO);
  });
});

describe('jornada para pintar la agenda', () => {
  it('trae por día feriado, franjas y ausencias, sin decir el motivo de la ausencia', () => {
    feriadoGuardarHandler(db, { fecha: '2027-03-09', descripcion: 'Aniversario', atiende: false });
    ausenciaGuardarHandler(db, { empleado_id: ana, fecha_desde: LUNES, fecha_hasta: LUNES, desde_min: h(9), hasta_min: h(11), tipo: 'licencia', nota: 'Médico' });
    const [lunes, martes] = turnoJornadaHandler(db, { desde: LUNES, hasta: '2027-03-09' });
    expect(lunes).toEqual({
      fecha: LUNES, feriado: null,
      empleados: {
        [ana]: { franjas: [{ desde_min: h(9), hasta_min: h(18) }], ausencias: [{ desde_min: h(9), hasta_min: h(11) }] },
        [eva]: { franjas: [{ desde_min: h(9), hasta_min: h(18) }], ausencias: [] },
      },
    });
    expect(martes!.feriado).toEqual({ descripcion: 'Aniversario', atiende: false });
  });

  it('sin «ver todos» trae solo la propia; un rango al revés o enorme se rechaza', () => {
    expect(() => turnoJornadaHandler(db, { desde: '2027-03-09', hasta: LUNES })).toThrow('RANGO_FECHAS_INVERTIDO');
    expect(() => turnoJornadaHandler(db, { desde: LUNES, hasta: '2030-03-09' })).toThrow('VALIDATION:hasta');
    entrarComo(ana, 'turno.gestionar');
    expect(Object.keys(turnoJornadaHandler(db, { desde: LUNES, hasta: LUNES })[0]!.empleados)).toEqual([ana]);
  });
});

describe('clientes para dar un turno', () => {
  it('alta rápida con nombre, apellido y teléfono', () => {
    const { id } = turnoClienteNuevoHandler(db, { nombre: 'Luz', apellido: 'Paz', telefono: '3415551234' });
    expect(turnoClientesHandler(db).find((c) => c.id === id)).toEqual({ id, nombre: 'Luz Paz', telefono: '3415551234' });
    expect(() => turnoClienteNuevoHandler(db, { nombre: '', apellido: 'Paz' })).toThrow('VALIDATION:nombre');
    alta(h(10), { cliente_id: id });
  });

  it('sin «ver todos» el teléfono llega recortado; un cliente de baja no aparece', () => {
    const { id } = turnoClienteNuevoHandler(db, { nombre: 'Luz', apellido: 'Paz', telefono: '341 555 1 234' });
    const baja = clienteUpsertHandler(db as never, { nombre: 'Zoe', apellido: 'Gil', tipo_documento: 'DNI', numero_documento: '', condicion_fiscal: 'Consumidor Final' }).id;
    db.update(schema.cliente).set({ activo: false }).where(eq(schema.cliente.id, baja)).run();
    entrarComo(ana, 'turno.gestionar');
    const lista = turnoClientesHandler(db);
    expect(lista.find((c) => c.id === id)!.telefono).toBe('…1234');
    expect(lista.some((c) => c.id === baja)).toBe(false);
  });
});

describe('turnos que quedan afuera al cambiar la jornada', () => {
  const ANTES = new Date(2027, 2, 1, 8);
  const ausencia = (cambio = {}) => ({ empleado_id: ana, fecha_desde: LUNES, fecha_hasta: LUNES, desde_min: null, hasta_min: null, tipo: 'franco', nota: '', ...cambio });

  it('ausencia, feriado y horario informan solo los que recién dejan de entrar', () => {
    alta(h(10));
    alta(h(20), { confirmar_superposicion: true }); // Ya estaba fuera de horario: no es novedad.
    const cancelado = alta(h(14));
    turnoEstadoHandler(db, { id: cancelado, estado: 'cancelado' });
    alta(h(10), { servicios: [{ servicio_id: limpieza, empleado_id: eva }] });

    const a = ausenciaGuardarHandler(db, ausencia(), ANTES);
    expect(a.turnos_afuera).toEqual([{ fecha: LUNES, inicio_min: h(10) }]);
    expect(ausenciaGuardarHandler(db, ausencia({ id: a.id, nota: 'x' }), ANTES).turnos_afuera).toEqual([]);
    expect(feriadoGuardarHandler(db, { fecha: LUNES, descripcion: 'F', atiende: true }, ANTES).turnos_afuera).toEqual([]);
    expect(horarioGuardarHandler(db, { empleado_id: eva, franjas: [] }, ANTES).turnos_afuera).toEqual([{ fecha: LUNES, inicio_min: h(10) }]);
  });

  it('un feriado cerrado alcanza a todos; los días que pasaron no cuentan', () => {
    alta(h(10));
    alta(h(12), { servicios: [{ servicio_id: limpieza, empleado_id: eva }] });
    const f = feriadoGuardarHandler(db, { fecha: LUNES, descripcion: 'F', atiende: false }, ANTES);
    expect(f.turnos_afuera).toHaveLength(2);
    expect(ausenciaGuardarHandler(db, ausencia(), new Date(2027, 2, 9)).turnos_afuera).toEqual([]);
  });
});

it('el listado trae los nombres del empleado y del recurso', () => {
  const id = alta(h(10), { servicios: [{ servicio_id: tintura, empleado_id: ana }] });
  expect(ver(id).servicios[0]).toMatchObject({ empleado_nombre: 'Ana Ruiz', empleado_color: '#3366cc', recurso_nombre: 'Cabina 1' });
});
