import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { cajaAbrirHandler, cajaCalcularCierreHandler, sembrarImpuestosBase } from '@core/main';
import { fechaDe, sumarDias } from '../../../common/horarios';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { comisionMovimientosHandler, comisionPagarHandler, comisionResumenHandler, propinaEntregarHandler } from '../comision';
import { empleadoActivarHandler, empleadoGuardarHandler } from '../equipo';
import { turnoClienteNuevoHandler } from '../turnos';
import { ventaAnularHandler, ventaConfirmarHandler } from '../venta';

const SUPERVISOR = { nombre_usuario: 'admin', password: 'admin1234' }; // NOSONAR
const HOY = fechaDe(new Date());
type Datos = Record<string, unknown>;

let db: ReturnType<typeof setupDb>;
let caja_id: string, ana: string, eva: string, limpieza: string, laser: string, luz: string;

const vender = (lineas: Datos[], total_centavos: number, mas: Datos = {}) => ventaConfirmarHandler(db, {
  caja_id, cliente_id: luz, total_centavos, lineas, pagos: [{ medio_pago: 'efectivo', monto_centavos: total_centavos }], ...mas,
}).id;
const linea = (servicio_id: string, empleado_id: string, descuento_pct = 0) => ({ tipo: 'servicio', servicio_id, empleado_id, descuento_pct });
const anular = (venta_id: string) => ventaAnularHandler(db, { venta_id, motivo: 'Me equivoqué', supervisor_credenciales: SUPERVISOR });
const resumen = (desde = HOY, hasta = HOY) => comisionResumenHandler(db, { desde, hasta });
const de = (empleado_id: string) => resumen().find((x) => x.empleado_id === empleado_id)!;
const efectivo = () => cajaCalcularCierreHandler(db as never, { caja_id }).esperado_efectivo_centavos;
const pagar = (empleado_id: string, monto_centavos: number, medio = 'efectivo') => comisionPagarHandler(db, { empleado_id, caja_id, monto_centavos, medio });
const entregar = (empleado_id: string, monto_centavos: number, medio = 'efectivo') => propinaEntregarHandler(db, { empleado_id, caja_id, monto_centavos, medio });
const libro = () => db.select().from(schema.comision_movimiento).all();

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  caja_id = cajaAbrirHandler(db as never, { monto_inicial_centavos: 0 }).id;
  const servicio = (nombre: string, precio_centavos: number) => servicioGuardarHandler(db, {
    nombre, categoria_id: null, precio_centavos, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id, tipo_recurso: null,
    tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
  }).id;
  limpieza = servicio('Limpieza', 2_500_000);
  laser = servicio('Láser', 1_000_100);
  const empleado = (nombre: string, comision_pct: number, propio: number | null) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct });
    empleadoGuardarServiciosHandler(db, { empleado_id: id, servicios: [
      { servicio_id: limpieza, precio_centavos: null, duracion_pct: null, comision_pct: null },
      { servicio_id: laser, precio_centavos: null, duracion_pct: null, comision_pct: propio },
    ] });
    return id;
  };
  ana = empleado('Ana', 40, 33.33);
  eva = empleado('Eva', 0, null);
  luz = turnoClienteNuevoHandler(db, { nombre: 'Luz', apellido: 'Paz', telefono: '261' }).id;
});
afterEach(clearSession);

describe('comisión', () => {
  it('se genera al cobrar, con el porcentaje del servicio o el del empleado, redondeada al centavo', () => {
    vender([linea(limpieza, ana), linea(laser, ana)], 3_500_100);
    expect(libro().map((m) => [m.tipo, m.porcentaje, m.base_centavos, m.monto_centavos, m.saldo_resultante_centavos])).toEqual([
      ['devengo', 40, 2_500_000, 1_000_000, 1_000_000],
      ['devengo', 33.33, 1_000_100, 333_333, 1_333_333],
    ]);
    expect(de(ana)).toMatchObject({ nombre: 'Ana Ruiz', base_centavos: 3_500_100, comision_centavos: 1_333_333, pagado_centavos: 0, saldo_centavos: 1_333_333 });
  });

  it('un 0 % propio del servicio pisa al del empleado, y sin comisión no se anota nada', () => {
    empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: limpieza, precio_centavos: null, duracion_pct: null, comision_pct: 0 }] });
    vender([linea(limpieza, ana), linea(limpieza, eva)], 5_000_000);
    expect(libro()).toEqual([]);
  });

  it('cuenta el descuento de la línea y el general', () => {
    vender([linea(limpieza, ana, 20)], 1_800_000, { descuento_global_pct: 10 });
    expect(libro()).toMatchObject([{ base_centavos: 1_800_000, monto_centavos: 720_000 }]);
  });

  it('anular la venta la da vuelta con el porcentaje de entonces', () => {
    const v = vender([linea(limpieza, ana)], 2_500_000);
    empleadoGuardarHandler(db, { id: ana, nombre: 'Ana', apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 10 });
    anular(v);
    expect(libro().map((m) => [m.tipo, m.base_centavos, m.monto_centavos, m.saldo_resultante_centavos])).toEqual([
      ['devengo', 2_500_000, 1_000_000, 1_000_000], ['reversa', -2_500_000, -1_000_000, 0],
    ]);
    expect(de(ana)).toMatchObject({ base_centavos: 0, comision_centavos: 0, saldo_centavos: 0 });
  });

  it('pagarla sale de la caja y no puede superar lo que se le debe', () => {
    vender([linea(limpieza, ana)], 2_500_000);
    expect(() => pagar(ana, 1_000_001)).toThrow('PAGO_SUPERA_SALDO');
    expect(() => pagar(ana, 0)).toThrow('POSITIVO');
    pagar(ana, 600_000);
    expect(efectivo()).toBe(1_900_000);
    expect(de(ana)).toMatchObject({ comision_centavos: 1_000_000, pagado_centavos: 600_000, saldo_centavos: 400_000 });
    pagar(ana, 400_000, 'transferencia');
    expect(efectivo()).toBe(1_900_000);
    expect(() => pagar(ana, 1)).toThrow('PAGO_SUPERA_SALDO');
  });

  it('anular una venta ya pagada deja saldo en contra, que se descuenta de lo próximo', () => {
    const v = vender([linea(limpieza, ana)], 2_500_000);
    pagar(ana, 1_000_000);
    anular(v);
    expect(de(ana).saldo_centavos).toBe(-1_000_000);
    vender([linea(limpieza, ana), linea(limpieza, ana)], 5_000_000);
    expect(de(ana).saldo_centavos).toBe(1_000_000);
  });

  it('con la caja cerrada no se paga ni queda anotado', () => {
    vender([linea(limpieza, ana)], 2_500_000);
    expect(() => comisionPagarHandler(db, { empleado_id: ana, caja_id: 'otra', monto_centavos: 100, medio: 'efectivo' })).toThrow('CAJA_REQUERIDA');
    expect(libro()).toHaveLength(1);
  });
});

describe('propina', () => {
  const conPropina = (monto_centavos: number) => vender([linea(limpieza, eva)], 2_500_000, { propinas: [{ empleado_id: eva, monto_centavos, medio: 'tarjeta' }] });

  it('se entrega por la caja, hasta lo que le dejaron, aunque haya entrado por otro medio', () => {
    conPropina(200_000);
    expect(de(eva)).toMatchObject({ propinas_centavos: 200_000, propinas_pendientes_centavos: 200_000 });
    expect(() => entregar(eva, 200_001)).toThrow('PAGO_SUPERA_SALDO');
    entregar(eva, 200_000);
    expect(efectivo()).toBe(2_300_000);
    expect(de(eva)).toMatchObject({ propinas_centavos: 200_000, propinas_pendientes_centavos: 0 });
  });

  it('si después se anula la venta, queda en contra', () => {
    const v = conPropina(200_000);
    entregar(eva, 200_000);
    anular(v);
    expect(de(eva).propinas_pendientes_centavos).toBe(-200_000);
  });
});

describe('resumen y detalle', () => {
  it('el período filtra lo generado, pero no lo que se debe', () => {
    vender([linea(limpieza, ana)], 2_500_000);
    const ayer = sumarDias(HOY, -1);
    expect(resumen(ayer, ayer).find((x) => x.empleado_id === ana)).toMatchObject({ comision_centavos: 0, saldo_centavos: 1_000_000 });
    expect(() => resumen(HOY, ayer)).toThrow('hasta');
  });

  it('un empleado dado de baja aparece solo si tiene algo', () => {
    vender([linea(limpieza, ana)], 2_500_000);
    for (const id of [ana, eva]) empleadoActivarHandler(db, { id, activo: false });
    expect(resumen().map((x) => [x.empleado_id, x.activo])).toEqual([[ana, false]]);
  });

  it('el detalle junta comisiones, pagos y propinas, con la venta y el servicio', () => {
    vender([linea(limpieza, ana)], 2_500_000, { propinas: [{ empleado_id: ana, monto_centavos: 100_000, medio: 'efectivo' }] });
    pagar(ana, 300_000);
    entregar(ana, 100_000);
    const filas = comisionMovimientosHandler(db, { empleado_id: ana, desde: HOY, hasta: HOY });
    expect(filas).toHaveLength(4);
    expect(filas).toEqual(expect.arrayContaining([
      expect.objectContaining({ tipo: 'devengo', detalle: 'Limpieza', venta: expect.stringMatching(/^V-/), base_centavos: 2_500_000, porcentaje: 40, monto_centavos: 1_000_000 }),
      expect.objectContaining({ tipo: 'pago', monto_centavos: -300_000 }),
      expect.objectContaining({ tipo: 'propina', monto_centavos: 100_000 }),
      expect.objectContaining({ tipo: 'propina_entregada', monto_centavos: -100_000 }),
    ]));
  });
});
