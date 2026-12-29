import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';

/** Avisos de turno que salieron de esta PC. Local: no sincroniza ni tiene FK. */
export const recordatorio = sqliteTable('recordatorio', {
  /** `turno:fecha:inicio_min:canal`: un turno que se mueve se avisa otra vez. */
  clave: text('clave').primaryKey(),
  turno_id: text('turno_id').notNull(),
  canal: text('canal', { enum: ['whatsapp', 'email'] }).notNull(),
  /** `abierto`: se abrió WhatsApp con el mensaje escrito. Si lo mandaron, no se sabe. */
  estado: text('estado', { enum: ['pendiente', 'enviado', 'fallido', 'abierto'] }).notNull(),
  intentos: integer('intentos').notNull().default(0),
  proximo_intento_at: integer('proximo_intento_at', { mode: 'timestamp' }),
  ultimo_error: text('ultimo_error'),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
}, (t) => [index('ix_recordatorio_turno').on(t.turno_id)]);
