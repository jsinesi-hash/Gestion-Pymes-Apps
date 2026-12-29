import { sqliteTable, text } from 'drizzle-orm/sqlite-core';

/**
 * Restauraciones hechas en esta PC (ADR-022): quién, cuándo y desde qué archivo. La escribe
 * `ejecutarRestoreAtomico` (`@core/main`) sobre la base ya restaurada. Local: no sincroniza ni tiene FK
 * (el usuario que restauró puede no existir en la copia).
 */
export const restore_log = sqliteTable('restore_log', {
  id:                 text('id').primaryKey(),
  /** ISO 8601, no Unix: así la creó Retail en su migración 0006. */
  fecha:              text('fecha').notNull(),
  usuario_id:         text('usuario_id').notNull(),
  archivo_origen:     text('archivo_origen').notNull(),
  manifest_backup:    text('manifest_backup').notNull(),
  row_counts_antes:   text('row_counts_antes').notNull(),
  row_counts_despues: text('row_counts_despues').notNull(),
  resultado:          text('resultado').notNull(),
  error_detalle:      text('error_detalle'),
});
