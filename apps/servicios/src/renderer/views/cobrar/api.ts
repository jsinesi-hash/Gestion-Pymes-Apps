import { bridge } from '@core/ui';
import type { Unidad } from '../stock/api';
import type { Opciones } from '../agenda/api';

export type ArticuloEnVenta = { id: string; nombre: string; unidad: Unidad; stock: number; precio_centavos: number };
export type TurnoPorCobrar = { id: string; cliente_nombre: string; fecha: string; inicio_min: number };
export type OpcionesVenta = Pick<Opciones, 'empleados' | 'servicios'> & {
  articulos: ArticuloEnVenta[]; con_cuenta_corriente: string[]; a_favor: { cliente_id: string; monto_centavos: number }[]; por_cobrar: TurnoPorCobrar[];
  ultimas: { id: string; numero_interno: string; fecha: Date; cliente_nombre: string; total_centavos: number; anulada: boolean }[];
};
export type TurnoACobrar = TurnoPorCobrar & {
  cliente_id: string;
  /** Lo que dejó de seña para este turno. */
  sena_centavos: number;
  servicios: { turno_servicio_id: string; descripcion: string; empleado_id: string; empleado_nombre: string; precio_centavos: number | null }[];
};
export type Venta = {
  id: string; numero_interno: string; fecha: Date; estado: 'confirmada' | 'anulada'; cliente_nombre: string;
  subtotal_centavos: number; descuento_global_pct: number; ajuste_redondeo_centavos: number; total_centavos: number;
  lineas: { descripcion: string; empleado: string | null; cantidad: number; precio_unitario_centavos: number; alicuota_iva: number; subtotal_centavos: number }[];
  pagos: { medio: string; monto_centavos: number }[];
};

export const traerOpcionesVenta = (): Promise<OpcionesVenta> => bridge().venta.opciones();
export const traerTurno = (turno_id: string): Promise<TurnoACobrar> => bridge().venta.turno({ turno_id });
export const traerVenta = (id: string): Promise<Venta> => bridge().venta.get({ id });
export const confirmarVenta = (p: unknown): Promise<{ id: string; sin_stock: string[] }> => bridge().venta.confirmar(p);

/** Qué insumos quedaron en negativo, dicho para la persona. */
export const avisoSinStock = (nombres: readonly string[]) =>
  `Se usó más de lo que había en stock: ${nombres.join(', ')}. Revisá la cantidad en Stock.`;
