import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { impuesto } from '@core/db';
import { articulo } from '@core/stock/schema';
import { servicio } from './catalogo';
import { auditoria, sync } from './columnas';

export { articulo, existencia_articulo, movimiento_articulo } from '@core/stock/schema';

/** Está a la venta el artículo que tiene acá una fila activa: `articulo` no lleva precio. */
export const articulo_venta = sqliteTable('articulo_venta', {
  id: text('id').primaryKey(),
  articulo_id: text('articulo_id').notNull().references(() => articulo.id),
  /** IVA incluido. */
  precio_centavos: integer('precio_centavos').notNull(),
  impuesto_id: text('impuesto_id').notNull().references(() => impuesto.id),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
}, (t) => [uniqueIndex('ux_articulo_venta_articulo').on(t.articulo_id)]);

/** Cuánto de cada artículo consume un servicio, en la unidad del artículo. */
export const servicio_insumo = sqliteTable('servicio_insumo', {
  id: text('id').primaryKey(),
  servicio_id: text('servicio_id').notNull().references(() => servicio.id),
  articulo_id: text('articulo_id').notNull().references(() => articulo.id),
  cantidad: real('cantidad').notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...sync(),
}, (t) => [
  uniqueIndex('ux_servicio_insumo').on(t.servicio_id, t.articulo_id),
  index('ix_servicio_insumo_articulo').on(t.articulo_id),
]);
