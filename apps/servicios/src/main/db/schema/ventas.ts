import { sqliteTable, text, real, integer, index } from 'drizzle-orm/sqlite-core';
import { venta } from '@core/db';
import { servicio } from './catalogo';
import { sync } from './columnas';
import { empleado } from './equipo';
import { articulo } from './stock';
import { turno_servicio } from './turnos';

/** Lo que se vendió, con copia de descripción, precio e IVA. Un servicio lleva quién lo hizo; un artículo, no. */
export const venta_linea = sqliteTable('venta_linea', {
  id: text('id').primaryKey(),
  venta_id: text('venta_id').notNull().references(() => venta.id),
  tipo: text('tipo', { enum: ['servicio', 'articulo'] }).notNull(),
  /** Uno de los dos, según `tipo`. */
  servicio_id: text('servicio_id').references(() => servicio.id),
  articulo_id: text('articulo_id').references(() => articulo.id),
  /** `null` en un servicio vendido sin turno. */
  turno_servicio_id: text('turno_servicio_id').references(() => turno_servicio.id),
  empleado_id: text('empleado_id').references(() => empleado.id),
  descripcion: text('descripcion').notNull(),
  cantidad: real('cantidad').notNull(),
  /** IVA incluido, antes de descuentos. */
  precio_unitario_centavos: integer('precio_unitario_centavos').notNull(),
  descuento_linea_pct: real('descuento_linea_pct').notNull().default(0),
  alicuota_iva: real('alicuota_iva').notNull(),
  impuesto_tipo: text('impuesto_tipo', { enum: ['iva', 'exento', 'no_gravado'] }).notNull(),
  subtotal_centavos: integer('subtotal_centavos').notNull(),
  ...sync(),
}, (t) => [index('ix_venta_linea_venta').on(t.venta_id), index('ix_venta_linea_empleado').on(t.empleado_id)]);
