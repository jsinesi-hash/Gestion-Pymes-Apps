// Lo que necesitan el esquema de cada app y el hub, sin arrastrar `@core/main`.
import type { RegistroSync } from '@core/db';

export * from './tablas';

/** El stock y el costo promedio no viajan: cada terminal los recalcula desde `movimiento_articulo` (ADR-151). */
export const REGISTRO_SYNC_STOCK: RegistroSync = {
  articulo: { tipo: 'maestro', proyectadas: ['costo_promedio_centavos'] },
  existencia_articulo: { tipo: 'maestro', proyectadas: ['stock', 'ultima_fecha_movimiento'] },
  movimiento_articulo: { tipo: 'libro' },
};
