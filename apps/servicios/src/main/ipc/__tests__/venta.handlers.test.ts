import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { and, eq } from 'drizzle-orm';
import { CONSUMIDOR_FINAL_ID, cajaAbrirHandler, invalidateCachedParametro, sembrarImpuestosBase, setSession, getSession } from '@core/main';
import { diferenciasDeStock } from '@core/stock';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { empleadoGuardarHandler, horarioGuardarHandler } from '../equipo';
import { articuloGuardarHandler, articuloListHandler, articuloMoverHandler, servicioGuardarInsumosHandler } from '../stock';
import { turnoEstadoHandler, turnoGuardarHandler, turnoListHandler } from '../turnos';
import { lineasFiscalesServicios, ventaAnularHandler, ventaConfirmarHandler, ventaGetHandler, ventaOpcionesHandler, ventaTurnoHandler } from '../venta';

const LUNES = '2027-03-08';
const SUPERVISOR = { nombre_usuario: 'admin', password: 'admin1234' }; // NOSONAR
const GENERAL = { precio_centavos: null, duracion_pct: null, comision_pct: null };
type Linea = Record<string, unknown>;

let db: ReturnType<typeof setupDb>;
let caja_id: string, ana: string, eva: string, limpieza: string, laser: string, crema: string, serum: string;

const servicio = (nombre: string, mas: Linea = {}) => servicioGuardarHandler(db, {
  nombre, categoria_id: null, precio_centavos: 2_500_000, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id, tipo_recurso: null,
  tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }], ...mas,
}).id;
const turno = (...servicios: string[]) => turnoGuardarHandler(db, {
  cliente_id: CONSUMIDOR_FINAL_ID, fecha: LUNES, inicio_min: 600, origen: 'agenda', observaciones: '', confirmar_superposicion: true,
  servicios: servicios.map((servicio_id) => ({ servicio_id, empleado_id: ana })),
}).id;
const pasar = (id: string, ...estados: string[]) => estados.map((estado) => turnoEstadoHandler(db, { id, estado })).at(-1)!;
const delTurno = (id: string): Linea[] => ventaTurnoHandler(db, { turno_id: id }).servicios.map((s) => ({ tipo: 'servicio', turno_servicio_id: s.turno_servicio_id }));
const vender = (total_centavos: number, lineas: Linea[], mas: Linea = {}) => ventaConfirmarHandler(db, {
  caja_id, cliente_id: CONSUMIDOR_FINAL_ID, lineas, total_centavos, pagos: [{ medio_pago: 'efectivo', monto_centavos: total_centavos }], ...mas,
});
const cobrarTurno = (id: string, total: number, lineas = delTurno(id)) => vender(total, lineas, { turno_id: id });
const anular = (venta_id: string) => ventaAnularHandler(db, { venta_id, motivo: 'Me equivoqué', supervisor_credenciales: SUPERVISOR });
const stock = (id: string) => articuloListHandler(db).find((x) => x.id === id)!.stock;
const cobrado = (id: string) => turnoListHandler(db, { desde: LUNES, hasta: LUNES }).find((t) => t.id === id)!.cobrado;
const sinPermiso = (permiso: string) => {
  const s = getSession()!;
  setSession({ ...s, permisos: new Set([...s.permisos].filter((p) => p !== permiso)) }, {} as never);
};

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  caja_id = cajaAbrirHandler(db as never, { monto_inicial_centavos: 0 }).id;
  limpieza = servicio('Limpieza');
  laser = servicio('Láser', { precio_centavos: 0, precio_a_confirmar: true });
  [ana, eva] = ['Ana', 'Eva'].map((nombre) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 40 });
    horarioGuardarHandler(db, { empleado_id: id, franjas: [{ dia_semana: 1, desde_min: 540, hasta_min: 1080 }] });
    return id;
  }) as [string, string];
  empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: limpieza, ...GENERAL }, { servicio_id: laser, ...GENERAL }] });
  const impuesto_id = impuestosServicioHandler(db)[0]!.id;
  crema = articuloGuardarHandler(db, { nombre: 'Crema', unidad: 'ml', stock_minimo: null, venta: null }).id;
  serum = articuloGuardarHandler(db, { nombre: 'Sérum', unidad: 'u', stock_minimo: null, venta: { precio_centavos: 1_500_000, impuesto_id } }).id;
  articuloMoverHandler(db, { articulo_id: crema, motivo: 'compra', cantidad: 12, costo_total_centavos: 12_000 });
  articuloMoverHandler(db, { articulo_id: serum, motivo: 'compra', cantidad: 3 });
  servicioGuardarInsumosHandler(db, { servicio_id: limpieza, insumos: [{ articulo_id: crema, cantidad: 5 }] });
});
afterEach(() => {
  expect(diferenciasDeStock(db as never)).toEqual([]);
  clearSession();
});

describe('cobrar un turno', () => {
  it('antes de atender: guarda quién hizo cada servicio, entra a la caja y no toca los insumos', () => {
    const id = turno(limpieza);
    const v = cobrarTurno(id, 2_500_000);
    expect(ventaGetHandler(db, { id: v.id })).toMatchObject({
      estado: 'confirmada', total_centavos: 2_500_000, lineas: [{ descripcion: 'Limpieza', empleado: 'Ana', cantidad: 1, subtotal_centavos: 2_500_000 }],
      pagos: [{ medio: 'efectivo', monto_centavos: 2_500_000 }],
    });
    expect(db.select().from(schema.movimiento_caja).all()).toMatchObject([{ tipo: 'ingreso', motivo: 'venta', monto_centavos: 2_500_000 }]);
    expect(cobrado(id)).toBe(true);
    expect(stock(crema)).toBe(12);
    // Cobrado por adelantado, se atiende igual.
    expect(pasar(id, 'en_atencion', 'finalizado')).toEqual({ sin_stock: [] });
    expect(stock(crema)).toBe(7);
  });

  it('después de finalizar: aparece entre los que faltan cobrar y los insumos no se descuentan dos veces', () => {
    const id = turno(limpieza);
    expect(ventaOpcionesHandler(db).por_cobrar).toEqual([]);
    pasar(id, 'en_atencion', 'finalizado');
    expect(ventaOpcionesHandler(db).por_cobrar).toMatchObject([{ id, fecha: LUNES, inicio_min: 600 }]);
    cobrarTurno(id, 2_500_000);
    expect(ventaOpcionesHandler(db).por_cobrar).toEqual([]);
    expect(stock(crema)).toBe(7);
  });

  it('no se cobra dos veces, ni cancelado', () => {
    const id = turno(limpieza);
    const lineas = delTurno(id);
    cobrarTurno(id, 2_500_000);
    expect(() => cobrarTurno(id, 2_500_000, lineas)).toThrow('TURNO_COBRADO');
    const otro = turno(limpieza);
    const suyas = delTurno(otro);
    pasar(otro, 'cancelado');
    expect(() => cobrarTurno(otro, 2_500_000, suyas)).toThrow('TURNO_NO_COBRABLE');
    expect(db.select().from(schema.venta).all()).toHaveLength(1);
  });

  it('se cobra entero: si falta un servicio o hay uno de otro turno, pide abrirlo de nuevo', () => {
    const id = turno(limpieza, limpieza);
    const lineas = delTurno(id);
    expect(() => cobrarTurno(id, 2_500_000, lineas.slice(1))).toThrow('TURNO_CAMBIO');
    expect(() => vender(2_500_000, lineas.slice(1))).toThrow('TURNO_CAMBIO');
    expect(() => cobrarTurno(id, 5_000_000, [lineas[0]!, lineas[0]!])).toThrow('TURNO_CAMBIO');
    cobrarTurno(id, 5_000_000);
  });

  it('el precio «a confirmar» se escribe al cobrar; el que ya estaba no se puede cambiar', () => {
    const id = turno(limpieza, laser);
    const [a, b] = delTurno(id);
    expect(() => cobrarTurno(id, 2_500_000)).toThrow('PRECIO_A_CONFIRMAR:Láser');
    expect(() => cobrarTurno(id, 2_500_000, [a!, { ...b, precio_centavos: 0 }])).toThrow('POSITIVO');
    expect(() => cobrarTurno(id, 1_000_100, [{ ...a, precio_centavos: 100 }, { ...b, precio_centavos: 1_000_000 }])).toThrow('TOTAL_CAMBIO');
    cobrarTurno(id, 3_500_000, [a!, { ...b, precio_centavos: 1_000_000 }]);
    expect(turnoListHandler(db, { desde: LUNES, hasta: LUNES })[0]!.servicios.map((s) => s.precio_centavos)).toEqual([2_500_000, 1_000_000]);
  });

  it('sin «ver todos», no se cobra un turno de otro', () => {
    const id = turno(limpieza);
    const lineas = delTurno(id);
    pasar(id, 'en_atencion');
    sinPermiso('turno.ver_todos');
    expect(ventaOpcionesHandler(db).por_cobrar).toEqual([]);
    expect(() => ventaTurnoHandler(db, { turno_id: id })).toThrow('FORBIDDEN');
    expect(() => cobrarTurno(id, 2_500_000, lineas)).toThrow('FORBIDDEN');
  });
});

describe('venta directa', () => {
  it('productos y servicios juntos, con descuentos e IVA', () => {
    const v = vender(3_600_000, [
      { tipo: 'servicio', servicio_id: limpieza, empleado_id: ana, descuento_pct: 0 },
      { tipo: 'articulo', articulo_id: serum, cantidad: 2, descuento_pct: 50 },
    ], { descuento_global_pct: 10 });
    const venta = db.select().from(schema.venta).where(eq(schema.venta.id, v.id)).get()!;
    const alicuota = db.select().from(schema.venta_linea).all()[0]!.alicuota_iva;
    expect(venta).toMatchObject({ subtotal_centavos: 4_000_000, importe_iva_centavos: Math.round(3_600_000 * alicuota / (100 + alicuota)) });
    expect(stock(serum)).toBe(1);
    // No pasa por la agenda: el insumo se descuenta acá.
    expect(stock(crema)).toBe(7);
  });

  it('avisa si faltan insumos, pero no vende productos que no hay', () => {
    const uno = { tipo: 'servicio', servicio_id: limpieza, empleado_id: ana };
    expect(vender(7_500_000, [uno, uno, uno]).sin_stock).toEqual(['Crema']);
    expect(stock(crema)).toBe(-3);
    const dos = { tipo: 'articulo', articulo_id: serum, cantidad: 2 };
    expect(() => vender(6_000_000, [dos, dos])).toThrow('STOCK_INSUFICIENTE:Sérum');
    expect(stock(serum)).toBe(3);
  });

  it('rechaza lo que no se vende, cantidades raras, un empleado que no lo hace, un total viejo y una venta vacía', () => {
    const p = { tipo: 'articulo', articulo_id: serum, cantidad: 1 };
    expect(() => vender(100, [{ ...p, articulo_id: crema }])).toThrow('ARTICULO_NO_SE_VENDE');
    for (const cantidad of [0, -1, 1.5]) expect(() => vender(100, [{ ...p, cantidad }])).toThrow('CANTIDAD_INVALIDA');
    expect(() => vender(100, [{ tipo: 'servicio', servicio_id: limpieza, empleado_id: eva }])).toThrow('EMPLEADO_NO_HACE_SERVICIO');
    expect(() => vender(1_400_000, [p])).toThrow('TOTAL_CAMBIO');
    expect(() => vender(0, [])).toThrow('CARRITO_VACIO');
  });
});

it('a cuenta corriente: suma la deuda, y pasado el límite pide que alguien autorice', () => {
  const now = new Date();
  const sync = { version: 1, origin_id: 'T1', sync_state: 'pending', updated_at: now } as const;
  const { id: _, ...base } = db.select().from(schema.cliente).where(eq(schema.cliente.id, CONSUMIDOR_FINAL_ID)).get()!;
  db.insert(schema.cliente).values({ ...base, id: 'luz', nombre: 'Luz', apellido: 'Paz', numero_documento: '30111222', habilita_cuenta_corriente: true }).run();
  db.insert(schema.cuenta_corriente_cliente).values({ id: 'cc', cliente_id: 'luz', saldo_centavos: 0, limite_credito_centavos: 2_000_000, activo: true, ...sync }).run();
  const fiar = (mas: Linea = {}) => vender(1_500_000, [{ tipo: 'articulo', articulo_id: serum, cantidad: 1 }], {
    cliente_id: 'luz', pagos: [{ medio_pago: 'cuenta_corriente', monto_centavos: 1_500_000 }], ...mas,
  });
  expect(ventaOpcionesHandler(db).con_cuenta_corriente).toEqual(['luz']);
  fiar();
  expect(() => fiar()).toThrow('LIMITE_CREDITO_EXCEDIDO');
  expect(stock(serum)).toBe(2);
  fiar({ supervisor_credenciales: SUPERVISOR });
  expect(db.select().from(schema.cuenta_corriente_cliente).get()!.saldo_centavos).toBe(3_000_000);
});

describe('para facturar', () => {
  const EXENTO = { alicuotaIva: 0, impuestoTipo: 'exento' }; // el primer impuesto del seed

  it('cada servicio va como servicio, con el día de su turno; los productos, como producto', () => {
    const id = turno(limpieza);
    const v = vender(4_000_000, [...delTurno(id), { tipo: 'articulo', articulo_id: serum, cantidad: 1 }], { turno_id: id });
    const lineas = lineasFiscalesServicios(db, v.id);
    expect(lineas).toHaveLength(2);
    expect(lineas).toEqual(expect.arrayContaining([
      { subtotalCentavos: 2_500_000, ...EXENTO, concepto: 'servicio', fechaServicio: LUNES },
      { subtotalCentavos: 1_500_000, ...EXENTO },
    ]));
  });

  it('un servicio sin turno no lleva día: vale el de la venta', () => {
    const v = vender(2_500_000, [{ tipo: 'servicio', servicio_id: limpieza, empleado_id: ana }]);
    expect(lineasFiscalesServicios(db, v.id)).toEqual([{ subtotalCentavos: 2_500_000, ...EXENTO, concepto: 'servicio' }]);
  });

  it('con la facturación encendida, la venta crea su factura con concepto 3', () => {
    db.update(schema.parametros_sistema).set({ valor: 'true' }).where(eq(schema.parametros_sistema.clave, 'facturacion_arca_habilitada')).run();
    const negocio = (id: string, valor: string) => db.update(schema.configuracion_negocio).set({ valor }).where(eq(schema.configuracion_negocio.id, id)).run();
    negocio('arca_condicion_iva', 'Monotributo');
    negocio('arca_monto_identificar_centavos', '100000000');
    invalidateCachedParametro();
    const id = turno(limpieza);
    vender(4_000_000, [...delTurno(id), { tipo: 'articulo', articulo_id: serum, cantidad: 1 }], { turno_id: id });
    expect(db.select().from(schema.comprobante).where(eq(schema.comprobante.tipo, 'factura_c')).all()).toMatchObject([
      { estado: 'pendiente_cae', concepto: 3, servicio_desde: LUNES, servicio_hasta: LUNES, importe_total_centavos: 4_000_000 },
    ]);
  });
});

describe('anular', () => {
  it('con vuelto, a la caja entra el neto y al anular sale lo mismo (ADR-166)', () => {
    const v = vender(2_500_000, [{ tipo: 'servicio', servicio_id: limpieza, empleado_id: ana }], {
      pagos: [{ medio_pago: 'efectivo', monto_centavos: 3_000_000 }],
    });
    anular(v.id);
    expect(db.select().from(schema.movimiento_caja).all().map((m) => [m.tipo, m.monto_centavos]))
      .toEqual([['ingreso', 2_500_000], ['egreso', 2_500_000]]);
  });

  it('devuelve los productos, deja el turno por cobrar y conserva lo gastado en la atención', () => {
    const id = turno(limpieza);
    pasar(id, 'en_atencion', 'finalizado');
    const lineas = [...delTurno(id), { tipo: 'articulo', articulo_id: serum, cantidad: 1 }];
    const v = cobrarTurno(id, 4_000_000, lineas);
    anular(v.id);
    expect([stock(serum), stock(crema)]).toEqual([3, 7]);
    expect(cobrado(id)).toBe(false);
    expect(ventaGetHandler(db, { id: v.id }).estado).toBe('anulada');
    cobrarTurno(id, 4_000_000, lineas);
    expect(stock(serum)).toBe(2);
    const tipos = db.select().from(schema.turno_evento).where(eq(schema.turno_evento.turno_id, id)).all().map((e) => e.tipo);
    expect(tipos.filter((x) => x.startsWith('cobro'))).toEqual(['cobro', 'cobro_anulado', 'cobro']);
  });

  it('las ventas de las cajas abiertas quedan a mano; sin permiso para anular, solo las propias', () => {
    const v = vender(1_500_000, [{ tipo: 'articulo', articulo_id: serum, cantidad: 1 }]);
    const ajenas = () => {
      const s = getSession()!;
      setSession({ ...s, userId: 'otro' }, {} as never);
      return ventaOpcionesHandler(db).ultimas;
    };
    expect(ajenas()).toMatchObject([{ id: v.id, numero_interno: 'V-C1-000001', total_centavos: 1_500_000, anulada: false }]);
    sinPermiso('venta.anular');
    expect(ajenas()).toEqual([]);
    db.update(schema.caja).set({ estado: 'cerrada' }).run();
    loginAsAdmin(db);
    expect(ventaOpcionesHandler(db).ultimas).toEqual([]);
  });

  it('una venta directa devuelve también los insumos', () => {
    anular(vender(2_500_000, [{ tipo: 'servicio', servicio_id: limpieza, empleado_id: ana }]).id);
    expect(stock(crema)).toBe(12);
  });
});

it('al finalizar avisa qué insumos no alcanzaron y lo deja en el libro', () => {
  const id = turno(limpieza, limpieza, limpieza);
  expect(pasar(id, 'en_atencion', 'finalizado')).toEqual({ sin_stock: ['Crema'] });
  const m = schema.movimiento_articulo;
  expect(db.select().from(m).where(and(eq(m.referencia_tipo, 'turno'), eq(m.referencia_id, id))).all())
    .toMatchObject([{ motivo: 'servicio', cantidad: -15, stock_resultante: -3, costo_unitario_centavos: 1000 }]);
});
