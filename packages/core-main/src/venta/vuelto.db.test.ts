import { beforeEach, describe, expect, it } from 'vitest';
import { eq } from 'drizzle-orm';
import * as schema from '@core/db';
import { setupCoreDb, loginAsAdmin, clearSession } from '../testing/helpers';
import { cajaAbrirHandler, cajaCalcularCierreHandler, cajaCerrarHandler } from '../ipc/caja';
import { clienteUpsertHandler } from '../ipc/cliente';
import { confirmarVenta } from './confirmar-venta';
import { anularVenta } from './anular-venta';
import type { ConfirmarVentaInput } from './types';

// ADR-166: a la caja entra lo que queda en el cajón (lo entregado menos el vuelto), no lo que entrega el cliente.
const FONDO = 1_000_000;
const TOTAL = 6_300_000;
const VUELTO = 700_000;
const SUPERVISOR = { nombre_usuario: 'admin', password: 'admin1234' }; // NOSONAR

let db: ReturnType<typeof setupCoreDb>;
let cajaId: string;
let clienteId: string;

beforeEach(() => {
  db = setupCoreDb();
  clearSession();
  loginAsAdmin(db);
  cajaId = cajaAbrirHandler(db, { monto_inicial_centavos: FONDO }).id;
  clienteId = clienteUpsertHandler(db, {
    tipo_documento: 'DNI', numero_documento: '12345678', nombre: 'Juan', apellido: 'Perez', condicion_fiscal: 'Consumidor Final',
  }).id;
});

const vender = (pagos: ConfirmarVentaInput['pagos']) => confirmarVenta(db, {
  caja_id: cajaId, cliente_id: clienteId, subtotal_centavos: TOTAL, descuento_global: 0, importe_iva_centavos: 0,
  total_centavos: TOTAL, ajuste_redondeo_centavos: 0, pagos,
}, { aplicarLineas: () => [] }).venta;
const anular = (venta_id: string) =>
  anularVenta(db, { venta_id, motivo: 'error', supervisor_credenciales: SUPERVISOR }, { revertirLineas: () => undefined });
const movimientos = (ventaId: string) => db.select().from(schema.movimiento_caja)
  .where(eq(schema.movimiento_caja.referencia_id, ventaId)).all();
const montos = (ventaId: string, tipo: 'ingreso' | 'egreso') =>
  Object.fromEntries(movimientos(ventaId).filter((m) => m.tipo === tipo).map((m) => [m.forma_pago, m.monto_centavos]));
const esperado = () => cajaCalcularCierreHandler(db, { caja_id: cajaId }).esperado_efectivo_centavos;

describe('venta con vuelto', () => {
  it('el efectivo esperado sube por el total, y el cierre da sin diferencia', () => {
    const venta = vender([{ medio_pago: 'efectivo', monto_centavos: TOTAL + VUELTO }]);

    expect(venta.vuelto_centavos).toBe(VUELTO);
    expect(montos(venta.id, 'ingreso')).toEqual({ efectivo: TOTAL });
    expect(esperado()).toBe(FONDO + TOTAL);
    expect(cajaCerrarHandler(db, { caja_id: cajaId, monto_contado_centavos: FONDO + TOTAL }).diferencia_centavos).toBe(0);
  });

  it('venta_pago conserva lo que entregó el cliente', () => {
    const venta = vender([{ medio_pago: 'efectivo', monto_centavos: TOTAL + VUELTO }]);
    expect(db.select().from(schema.venta_pago).where(eq(schema.venta_pago.venta_id, venta.id)).get()!.monto_centavos).toBe(TOTAL + VUELTO);
  });

  it('con pago combinado el vuelto sale del efectivo; la tarjeta entra entera, con su recargo', () => {
    const venta = vender([
      { medio_pago: 'tarjeta', monto_centavos: 5_000_000, recargo_pct: 10, recargo_centavos: 500_000 },
      { medio_pago: 'efectivo', monto_centavos: 2_000_000 },
    ]);
    expect(montos(venta.id, 'ingreso')).toEqual({ tarjeta: 5_500_000, efectivo: 1_300_000 });

    anular(venta.id);
    expect(montos(venta.id, 'egreso')).toEqual({ tarjeta: 5_500_000, efectivo: 1_300_000 });
    expect(esperado()).toBe(FONDO);
  });

  it('con seña, el vuelto sale del efectivo y el anticipo no mueve la caja', () => {
    const venta = vender([
      { medio_pago: 'efectivo', monto_centavos: 6_000_000 },
      { medio_pago: 'anticipo', monto_centavos: 1_000_000 },
    ]);
    expect(montos(venta.id, 'ingreso')).toEqual({ efectivo: 5_300_000 });

    anular(venta.id);
    expect(montos(venta.id, 'egreso')).toEqual({ efectivo: 5_300_000 });
    expect(esperado()).toBe(FONDO);
  });

  it('anular saca lo que entró', () => {
    const venta = vender([{ medio_pago: 'efectivo', monto_centavos: TOTAL + VUELTO }]);
    anular(venta.id);
    expect(montos(venta.id, 'egreso')).toEqual({ efectivo: TOTAL });
    expect(esperado()).toBe(FONDO);
  });

  it('anular una venta anterior a la corrección saca el bruto que había entrado, sin tocar ese movimiento', () => {
    const venta = vender([{ medio_pago: 'efectivo', monto_centavos: TOTAL }]);
    const ingreso = movimientos(venta.id)[0]!;
    // Como la grababan las versiones anteriores: movimiento por lo entregado.
    db.update(schema.venta).set({ vuelto_centavos: VUELTO }).where(eq(schema.venta.id, venta.id)).run();
    db.update(schema.venta_pago).set({ monto_centavos: TOTAL + VUELTO }).where(eq(schema.venta_pago.venta_id, venta.id)).run();
    db.update(schema.movimiento_caja).set({ monto_centavos: TOTAL + VUELTO }).where(eq(schema.movimiento_caja.id, ingreso.id)).run();

    anular(venta.id);

    expect(montos(venta.id, 'ingreso')).toEqual({ efectivo: TOTAL + VUELTO });
    expect(montos(venta.id, 'egreso')).toEqual({ efectivo: TOTAL + VUELTO });
    expect(esperado()).toBe(FONDO);
  });

  it('si el ingreso todavía no llegó de otra caja, anular saca el neto', () => {
    const venta = vender([{ medio_pago: 'efectivo', monto_centavos: TOTAL + VUELTO }]);
    db.update(schema.movimiento_caja).set({ referencia_id: 'de-otra-venta' }).where(eq(schema.movimiento_caja.referencia_id, venta.id)).run();
    anular(venta.id);
    expect(montos(venta.id, 'egreso')).toEqual({ efectivo: TOTAL });
  });
});
