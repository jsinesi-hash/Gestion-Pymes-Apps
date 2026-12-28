import { bridge } from '@core/ui';
import type { ImpuestoServicio } from '../servicios/api';

export const UNIDADES = { u: 'Unidades', ml: 'Mililitros', l: 'Litros', g: 'Gramos', kg: 'Kilos' };
export type Unidad = keyof typeof UNIDADES;
export type Articulo = {
  id: string; nombre: string; unidad: Unidad; stock: number; stock_minimo: number | null; falta: boolean;
  costo_promedio_centavos: number; activo: boolean; venta: { precio_centavos: number; impuesto_id: string } | null;
};
export type Movimiento = {
  id: string; fecha: Date; motivo: string; cantidad: number; stock_resultante: number; costo_unitario_centavos: number | null; observaciones: string | null;
};

export const listarArticulos = (): Promise<Articulo[]> => bridge().articulo.list();
export const listarImpuestosArticulo = (): Promise<ImpuestoServicio[]> => bridge().articulo.impuestos();
export const listarMovimientos = (articulo_id: string): Promise<Movimiento[]> => bridge().articulo.movimientos({ articulo_id });

/** Sin la cola de decimales que dejan las sumas de cantidades fraccionarias. */
export const cantidadTexto = (n: number) => (Math.round(n * 1000) / 1000 || 0).toLocaleString('es-AR', { maximumFractionDigits: 3 });
