import { sqliteTable, text, integer, index, type AnySQLiteColumn } from 'drizzle-orm/sqlite-core';
import { cliente, usuario } from '@core/db';
import { auditoria, sync } from './columnas';
import { empleado } from './equipo';
import { turno } from './turnos';

// Datos de salud (ADR-163): se leen y se escriben solo por los canales `ficha:*`. Ningún otro handler, exportación
// ni registro de errores los toca.

/** Lo que hay que saber antes de atender. El `id` es el del cliente: hay una sola por cliente. */
export const ficha_cliente = sqliteTable('ficha_cliente', {
  id: text('id').primaryKey().references(() => cliente.id),
  alergias: text('alergias'),
  medicacion: text('medicacion'),
  antecedentes: text('antecedentes'),
  contraindicaciones: text('contraindicaciones'),
  notas: text('notas'),
  ...auditoria(),
  ...sync(),
});

/** Libro: qué se le hizo en cada atención. Corregir es agregar otra que apunta a la anterior. */
export const ficha_evolucion = sqliteTable('ficha_evolucion', {
  id: text('id').primaryKey(),
  cliente_id: text('cliente_id').notNull().references(() => cliente.id),
  /** Día de la atención. */
  fecha: text('fecha').notNull(),
  turno_id: text('turno_id').references(() => turno.id),
  empleado_id: text('empleado_id').references(() => empleado.id),
  zona: text('zona'),
  tratamiento: text('tratamiento').notNull(),
  productos: text('productos'),
  observaciones: text('observaciones'),
  corrige_id: text('corrige_id').references((): AnySQLiteColumn => ficha_evolucion.id),
  usuario_id: text('usuario_id').notNull().references(() => usuario.id),
  registrada_en: integer('registrada_en', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_ficha_evolucion_cliente').on(t.cliente_id)]);

/** Libro: quién abrió cada ficha y cuándo. */
export const ficha_acceso = sqliteTable('ficha_acceso', {
  id: text('id').primaryKey(),
  cliente_id: text('cliente_id').notNull().references(() => cliente.id),
  usuario_id: text('usuario_id').notNull().references(() => usuario.id),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_ficha_acceso_cliente').on(t.cliente_id)]);
