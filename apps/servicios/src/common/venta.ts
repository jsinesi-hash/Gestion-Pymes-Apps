import { redondearPeso, resolverPrecio } from '@ferreteria/shared';

// La cuenta de una venta. Pura: la pantalla la usa para mostrar el total y el main, para guardarlo.

export type LineaCuenta = { precio_centavos: number; cantidad: number; descuento_pct: number };
export type Cuenta = {
  /** Por línea, con su descuento y sin el general. */
  subtotales: number[];
  subtotal_centavos: number;
  descuento_centavos: number;
  /** Redondeado al peso. */
  total_centavos: number;
  ajuste_redondeo_centavos: number;
};

export function calcularCuenta(lineas: readonly LineaCuenta[], descuento_global_pct: number): Cuenta {
  const r = resolverPrecio({
    lineas: lineas.map((l) => ({ precioListaCentavos: l.precio_centavos, ajustePct: 0, descuentoLineaPct: l.descuento_pct, cantidad: l.cantidad })),
    descuentoGlobalPct: descuento_global_pct,
  });
  const { totalCentavos, ajusteRedondeoCentavos } = redondearPeso(r.totalCentavos);
  return {
    subtotales: r.lineas.map((l) => l.subtotalCentavos), subtotal_centavos: r.subtotalCentavos, descuento_centavos: r.descuentoGlobalCentavos,
    total_centavos: totalCentavos, ajuste_redondeo_centavos: ajusteRedondeoCentavos,
  };
}
