import { sqliteTable, text, integer, real, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { impuesto } from '@core/db';
import { auditoria, sync } from './columnas';
import { empleado } from './equipo';

export const categoria_servicio = sqliteTable('categoria_servicio', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  orden: integer('orden').notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
});

export const servicio = sqliteTable('servicio', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  categoria_id: text('categoria_id').references(() => categoria_servicio.id),
  /** IVA incluido. Vale 0 si `precio_a_confirmar`: el importe se carga antes de cobrar. */
  precio_centavos: integer('precio_centavos').notNull(),
  precio_a_confirmar: integer('precio_a_confirmar', { mode: 'boolean' }).notNull().default(false),
  impuesto_id: text('impuesto_id').notNull().references(() => impuesto.id),
  /** Qué tipo de recurso ocupa; `null` = ninguno. */
  tipo_recurso: text('tipo_recurso', { enum: ['cabina', 'equipo', 'box'] }),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
});

/** La duración del servicio es la suma de sus tramos activos; no se guarda aparte. */
export const servicio_tramo = sqliteTable('servicio_tramo', {
  id: text('id').primaryKey(),
  servicio_id: text('servicio_id').notNull().references(() => servicio.id),
  orden: integer('orden').notNull(),
  minutos: integer('minutos').notNull(),
  ocupa_empleado: integer('ocupa_empleado', { mode: 'boolean' }).notNull(),
  ocupa_recurso: integer('ocupa_recurso', { mode: 'boolean' }).notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...sync(),
}, (t) => [index('ix_servicio_tramo_servicio').on(t.servicio_id)]);

/** Qué servicios hace cada empleado y qué tiene distinto del general (`null` = usa el general). */
export const empleado_servicio = sqliteTable('empleado_servicio', {
  id: text('id').primaryKey(),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  servicio_id: text('servicio_id').notNull().references(() => servicio.id),
  precio_centavos: integer('precio_centavos'),
  /** 120 = tarda un 20 % más. */
  duracion_pct: integer('duracion_pct'),
  comision_pct: real('comision_pct'),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...sync(),
}, (t) => [
  uniqueIndex('ux_empleado_servicio').on(t.empleado_id, t.servicio_id),
  index('ix_empleado_servicio_servicio').on(t.servicio_id),
]);
