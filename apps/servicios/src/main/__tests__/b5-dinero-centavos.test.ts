import { describe, it, expect } from 'vitest';
import { columnasRealesNoDeclaradas } from '@core/db';
import * as schema from '../db/schema';

// B5 (ADR-157, PR-C4): el dinero va en centavos enteros. Estas son las únicas columnas REAL del
// esquema compuesto (núcleo + Servicios) y ninguna es dinero: cantidades, stock, factores y
// porcentajes. Agregar una REAL nueva obliga a declararla acá; si es dinero, va en `*_centavos`.
const REALES_SIN_DINERO: readonly string[] = [
  'empleado.comision_pct',
  'empleado_servicio.comision_pct',
  'impuesto.alicuota',
  'lista_precio.ajuste_porcentual',
  'proveedor.bonificacion_pct_default',
  'proveedor.costo_financiero_pct_default',
  'proveedor.flete_pct_default',
  'venta.descuento_global',
  'venta_pago.recargo_pct',
];

describe('B5 — sin dinero en columnas REAL (Servicios)', () => {
  it('toda columna REAL está declarada como no-dinero', () => {
    expect(columnasRealesNoDeclaradas(schema, REALES_SIN_DINERO)).toEqual([]);
  });
});
