import { integer, text } from 'drizzle-orm/sqlite-core';

/** Quién creó la fila y quién la cambió por última vez. */
export const auditoria = () => ({
  usuario_creacion_id: text('usuario_creacion_id').notNull(),
  fecha_creacion: integer('fecha_creacion', { mode: 'timestamp' }).notNull(),
  usuario_modificacion_id: text('usuario_modificacion_id'),
  fecha_actualizacion: integer('fecha_actualizacion', { mode: 'timestamp' }),
});

/** Campos de sincronización (ADR-150). */
export const sync = () => ({
  version: integer('version').notNull().default(1),
  origin_id: text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
});
