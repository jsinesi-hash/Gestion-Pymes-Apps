import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { CONSUMIDOR_FINAL_ID, cajaAbrirHandler, cajaCalcularCierreHandler, cajaCerrarHandler, getSession, sembrarImpuestosBase, setSession } from '@core/main';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { empleadoGuardarHandler, horarioGuardarHandler } from '../equipo';
import { senaCobrarHandler, senaDevolverHandler } from '../sena';
import { turnoClienteNuevoHandler, turnoEstadoHandler, turnoGuardarHandler, turnoListHandler } from '../turnos';
import { ventaAnularHandler, ventaConfirmarHandler, ventaGetHandler, ventaOpcionesHandler, ventaTurnoHandler } from '../venta';

const LUNES = '2027-03-08';
const TOTAL = 2_500_000;
const SUPERVISOR = { nombre_usuario: 'admin', password: 'admin1234' }; // NOSONAR
type Datos = Record<string, unknown>;

let db: ReturnType<typeof setupDb>;
let caja_id: string, ana: string, limpieza: string, luz: string;

const turno = (cliente_id = luz) => turnoGuardarHandler(db, {
  cliente_id, fecha: LUNES, inicio_min: 600, origen: 'agenda', observaciones: '', confirmar_superposicion: true, servicios: [{ servicio_id: limpieza, empleado_id: ana }],
}).id;
const senar = (turno_id: string, monto_centavos: number, mas: Datos = {}) => senaCobrarHandler(db, { turno_id, caja_id, monto_centavos, medio: 'efectivo', ...mas });
const cobrar = (turno_id: string, sena_centavos: number, mas: Datos = {}) => ventaConfirmarHandler(db, {
  caja_id, turno_id, cliente_id: luz, total_centavos: TOTAL, sena_centavos,
  lineas: ventaTurnoHandler(db, { turno_id }).servicios.map((s) => ({ tipo: 'servicio', turno_servicio_id: s.turno_servicio_id })),
  pagos: TOTAL > sena_centavos ? [{ medio_pago: 'efectivo', monto_centavos: TOTAL - sena_centavos }] : [], ...mas,
});
const anular = (venta_id: string) => ventaAnularHandler(db, { venta_id, motivo: 'Me equivoqué', supervisor_credenciales: SUPERVISOR });
const efectivo = (id = caja_id) => cajaCalcularCierreHandler(db as never, { caja_id: id }).esperado_efectivo_centavos;
const senas = (turno_id: string) => turnoListHandler(db, { desde: LUNES, hasta: LUNES }).find((t) => t.id === turno_id)!.senas.map((s) => [s.estado, s.monto_centavos]);
const aFavor = () => ventaOpcionesHandler(db).a_favor;
const cancelar = (id: string, mas: Datos = {}) => turnoEstadoHandler(db, { id, estado: 'cancelado', ...mas });

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  caja_id = cajaAbrirHandler(db as never, { monto_inicial_centavos: 0 }).id;
  limpieza = servicioGuardarHandler(db, {
    nombre: 'Limpieza', categoria_id: null, precio_centavos: TOTAL, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id, tipo_recurso: null,
    tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
  }).id;
  ana = empleadoGuardarHandler(db, { nombre: 'Ana', apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 40 }).id;
  horarioGuardarHandler(db, { empleado_id: ana, franjas: [{ dia_semana: 1, desde_min: 540, hasta_min: 1080 }] });
  empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: limpieza, precio_centavos: null, duracion_pct: null, comision_pct: null }] });
  luz = turnoClienteNuevoHandler(db, { nombre: 'Luz', apellido: 'Paz', telefono: '261' }).id;
});
afterEach(clearSession);

describe('seña', () => {
  it('entra a la caja una sola vez: al cobrar el turno se descuenta y no vuelve a sumar', () => {
    const id = turno();
    senar(id, 1_000_000);
    expect(efectivo()).toBe(1_000_000);
    expect(ventaTurnoHandler(db, { turno_id: id }).sena_centavos).toBe(1_000_000);
    const v = cobrar(id, 1_000_000);
    expect(efectivo()).toBe(TOTAL);
    expect(senas(id)).toEqual([['aplicada', 1_000_000]]);
    expect(ventaGetHandler(db, { id: v.id })).toMatchObject({ total_centavos: TOTAL, pagos: expect.arrayContaining([{ medio: 'anticipo', monto_centavos: 1_000_000 }]) });
  });

  it('cobrada en otra caja: cada arqueo cuenta lo suyo', () => {
    const id = turno();
    senar(id, 1_000_000);
    const primera = caja_id;
    cajaCerrarHandler(db as never, { caja_id, monto_contado_centavos: 1_000_000 });
    caja_id = cajaAbrirHandler(db as never, { monto_inicial_centavos: 0 }).id;
    cobrar(id, 1_000_000);
    expect([efectivo(primera), efectivo()]).toEqual([1_000_000, 1_500_000]);
  });

  it('mayor que el total: cubre la venta y el resto queda a favor', () => {
    const id = turno();
    senar(id, 3_000_000);
    cobrar(id, TOTAL);
    expect(senas(id)).toEqual([['aplicada', TOTAL], ['a_favor', 500_000]]);
    expect(aFavor()).toEqual([{ cliente_id: luz, monto_centavos: 500_000 }]);
    expect(efectivo()).toBe(3_000_000);
  });

  it('dos señas, la segunda sin usar: pasa entera a favor', () => {
    const id = turno();
    senar(id, TOTAL);
    senar(id, 400_000, { medio: 'transferencia' });
    cobrar(id, TOTAL);
    expect(aFavor()).toEqual([{ cliente_id: luz, monto_centavos: 400_000 }]);
  });

  it('anular la venta la repone sin sacarla de la caja', () => {
    const id = turno();
    senar(id, 1_000_000);
    anular(cobrar(id, 1_000_000).id);
    expect(senas(id)).toEqual([['vigente', 1_000_000]]);
    expect(efectivo()).toBe(1_000_000);
    cobrar(id, 1_000_000);
    expect(efectivo()).toBe(TOTAL);
  });

  it('si el cliente cancela hay que decidir: a favor se usa en otra compra y, al anularla, sigue a favor', () => {
    const id = turno();
    senar(id, 1_000_000);
    expect(() => cancelar(id)).toThrow('SENA_SIN_DECIDIR');
    cancelar(id, { sena_destino: 'a_favor' });
    expect(efectivo()).toBe(1_000_000);
    const otro = turno();
    // Solo se usa si lo piden.
    expect(() => cobrar(otro, 1_000_000)).toThrow('SENA_CAMBIO');
    const v = cobrar(otro, 1_000_000, { usar_a_favor: true });
    expect(aFavor()).toEqual([]);
    expect(efectivo()).toBe(TOTAL);
    anular(v.id);
    expect(aFavor()).toEqual([{ cliente_id: luz, monto_centavos: 1_000_000 }]);
  });

  it('perdida queda en la caja; devuelta sale por el medio elegido', () => {
    const [a, b] = [turno(), turno()];
    senar(a, 1_000_000);
    senar(b, 600_000, { medio: 'transferencia' });
    turnoEstadoHandler(db, { id: a, estado: 'ausente', sena_destino: 'perdida' });
    expect(efectivo()).toBe(1_000_000);
    expect(() => cancelar(b, { sena_destino: 'devuelta' })).toThrow('CAJA_REQUERIDA');
    expect(senas(b)).toEqual([['vigente', 600_000]]);
    cancelar(b, { sena_destino: 'devuelta', caja_id, medio: 'efectivo' });
    expect(efectivo()).toBe(400_000);
    expect([...senas(a), ...senas(b)]).toEqual([['perdida', 1_000_000], ['devuelta', 600_000]]);
  });

  it('se devuelve una vez, y no si ya se usó', () => {
    const id = turno();
    senar(id, 1_000_000);
    const { id: sena } = db.select().from(schema.sena).get()!;
    const devolver = () => senaDevolverHandler(db, { id: sena, caja_id, medio: 'efectivo' });
    devolver();
    expect(efectivo()).toBe(0);
    expect(devolver).toThrow('SENA_USADA');
    expect(senas(id)).toEqual([['devuelta', 1_000_000]]);
  });

  it('pide un cliente con nombre y acompaña al turno si cambia', () => {
    expect(() => senar(turno(CONSUMIDOR_FINAL_ID), 100)).toThrow('SENA_SIN_CLIENTE');
    const id = turno();
    senar(id, 1_000_000);
    const eva = turnoClienteNuevoHandler(db, { nombre: 'Eva', apellido: 'Sol', telefono: '' }).id;
    const { servicios } = turnoListHandler(db, { desde: LUNES, hasta: LUNES }).find((t) => t.id === id)!;
    const pasarA = (cliente_id: string) => turnoGuardarHandler(db, {
      id, cliente_id, fecha: LUNES, inicio_min: 600, observaciones: '', servicios: servicios.map((s) => ({ id: s.id, servicio_id: s.servicio_id, empleado_id: s.empleado_id })),
    });
    expect(() => pasarA(CONSUMIDOR_FINAL_ID)).toThrow('SENA_SIN_CLIENTE');
    pasarA(eva);
    expect(db.select().from(schema.sena).get()!.cliente_id).toBe(eva);
  });

  it('no se toma sobre un turno cancelado o cobrado, con importe cero ni con la caja cerrada', () => {
    const id = turno();
    expect(() => senar(id, 0)).toThrow('POSITIVO');
    expect(() => senar(id, 100, { medio: 'cuenta_corriente' })).toThrow('medio');
    expect(() => senar(id, 100, { caja_id: 'otra' })).toThrow('CAJA_REQUERIDA');
    expect(senas(id)).toEqual([]);
    cobrar(id, 0);
    expect(() => senar(id, 100)).toThrow('TURNO_COBRADO');
    const otro = turno();
    cancelar(otro);
    expect(() => senar(otro, 100)).toThrow('TURNO_NO_COBRABLE');
  });

  it('quien no cobra no puede cancelar un turno con seña', () => {
    const id = turno();
    senar(id, 1_000_000);
    const s = getSession()!;
    setSession({ ...s, permisos: new Set([...s.permisos].filter((p) => p !== 'venta.crear')) }, {} as never);
    expect(() => cancelar(id, { sena_destino: 'perdida' })).toThrow('SENA_EN_RECEPCION');
  });

  it('la pantalla no puede mandar un anticipo como pago', () => {
    expect(() => cobrar(turno(), 0, { pagos: [{ medio_pago: 'anticipo', monto_centavos: TOTAL }] })).toThrow('medio_pago');
  });
});

describe('propina', () => {
  const propinas = [{ empleado_id: '', monto_centavos: 200_000, medio: 'efectivo' }, { empleado_id: '', monto_centavos: 300_000, medio: 'tarjeta' }];
  const conPropinas = () => propinas.map((p) => ({ ...p, empleado_id: ana }));

  it('entra a la caja por su medio, sin tocar el total de la venta', () => {
    const v = cobrar(turno(), 0, { propinas: conPropinas() });
    expect(ventaGetHandler(db, { id: v.id }).total_centavos).toBe(TOTAL);
    const cierre = cajaCalcularCierreHandler(db as never, { caja_id });
    expect(cierre).toMatchObject({ esperado_efectivo_centavos: TOTAL + 200_000, total_ventas_centavos: TOTAL });
    expect(cierre.por_forma_pago).toContainEqual({ forma_pago: 'tarjeta', ingresado_centavos: 300_000, cantidad_operaciones: 1 });
  });

  it('anular la venta la devuelve y deja las dos filas en el libro', () => {
    anular(cobrar(turno(), 0, { propinas: conPropinas() }).id);
    expect(efectivo()).toBe(0);
    expect(db.select().from(schema.propina).all().map((p) => p.monto_centavos).sort((a, b) => a - b)).toEqual([-300_000, -200_000, 200_000, 300_000]);
  });

  it('rechaza importe cero y un empleado que no existe, sin dejar la venta', () => {
    expect(() => cobrar(turno(), 0, { propinas: [{ empleado_id: ana, monto_centavos: 0, medio: 'efectivo' }] })).toThrow('POSITIVO');
    expect(() => cobrar(turno(), 0, { propinas: [{ empleado_id: 'nadie', monto_centavos: 100, medio: 'efectivo' }] })).toThrow('NOT_FOUND');
    expect(db.select().from(schema.venta).where(eq(schema.venta.estado, 'confirmada')).all()).toEqual([]);
  });
});
