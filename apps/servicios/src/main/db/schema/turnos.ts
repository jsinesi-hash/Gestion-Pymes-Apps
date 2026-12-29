import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { cliente, usuario, venta } from '@core/db';
import type { Tramo } from '../../../common/servicios';
import { ESTADOS_TURNO } from '../../../common/turnos';
import { servicio } from './catalogo';
import { auditoria, sync } from './columnas';
import { empleado, recurso } from './equipo';

/** Fecha de calendario y minuto del día, igual que horarios y ausencias. Un turno empieza y termina el mismo día. */
export const turno = sqliteTable('turno', {
  id: text('id').primaryKey(),
  cliente_id: text('cliente_id').notNull().references(() => cliente.id),
  fecha: text('fecha').notNull(),
  inicio_min: integer('inicio_min').notNull(),
  estado: text('estado', { enum: ESTADOS_TURNO }).notNull(),
  origen: text('origen', { enum: ['agenda', 'sin_turno'] }).notNull(),
  venta_id: text('venta_id').references(() => venta.id),
  observaciones: text('observaciones'),
  motivo_cancelacion: text('motivo_cancelacion'),
  ...auditoria(),
  ...sync(),
}, (t) => [index('ix_turno_fecha').on(t.fecha), index('ix_turno_cliente').on(t.cliente_id)]);

/** Los servicios del turno, uno detrás del otro. Descripción, precio y tramos son copia del momento de reservar. */
export const turno_servicio = sqliteTable('turno_servicio', {
  id: text('id').primaryKey(),
  turno_id: text('turno_id').notNull().references(() => turno.id),
  orden: integer('orden').notNull(),
  servicio_id: text('servicio_id').notNull().references(() => servicio.id),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  recurso_id: text('recurso_id').references(() => recurso.id),
  inicio_min: integer('inicio_min').notNull(),
  descripcion: text('descripcion').notNull(),
  /** `null` = a confirmar antes de cobrar. */
  precio_centavos: integer('precio_centavos'),
  tramos: text('tramos', { mode: 'json' }).$type<Tramo[]>().notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...sync(),
}, (t) => [index('ix_turno_servicio_turno').on(t.turno_id), index('ix_turno_servicio_empleado').on(t.empleado_id)]);

/**
 * Qué ratos ocupa cada turno; se consulta para saber si hay lugar. Local: no sincroniza ni tiene FK, se rehace
 * desde `turno_servicio` en la misma transacción que toca el turno. Un turno cancelado o ausente no tiene filas.
 */
export const turno_ocupacion = sqliteTable('turno_ocupacion', {
  id: text('id').primaryKey(),
  turno_id: text('turno_id').notNull(),
  fecha: text('fecha').notNull(),
  /** Uno de los dos. */
  empleado_id: text('empleado_id'),
  recurso_id: text('recurso_id'),
  desde_min: integer('desde_min').notNull(),
  hasta_min: integer('hasta_min').notNull(),
}, (t) => [index('ix_turno_ocupacion_fecha').on(t.fecha), index('ix_turno_ocupacion_turno').on(t.turno_id)]);

/** Libro: qué le pasó a cada turno y quién lo hizo. */
export const turno_evento = sqliteTable('turno_evento', {
  id: text('id').primaryKey(),
  turno_id: text('turno_id').notNull().references(() => turno.id),
  tipo: text('tipo', { enum: ['creado', 'modificado', 'estado', 'superposicion', 'cobro', 'cobro_anulado', 'sena', 'sena_resuelta'] }).notNull(),
  antes: text('antes', { mode: 'json' }),
  despues: text('despues', { mode: 'json' }),
  usuario_id: text('usuario_id').notNull().references(() => usuario.id),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_turno_evento_turno').on(t.turno_id)]);
