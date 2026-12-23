import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';
import { usuario } from '@core/db';

const auditoria = () => ({
  usuario_creacion_id: text('usuario_creacion_id').notNull(),
  fecha_creacion: integer('fecha_creacion', { mode: 'timestamp' }).notNull(),
  usuario_modificacion_id: text('usuario_modificacion_id'),
  fecha_actualizacion: integer('fecha_actualizacion', { mode: 'timestamp' }),
});
const sync = () => ({
  version: integer('version').notNull().default(1),
  origin_id: text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

/**
 * Quien atiende. Existe aparte del usuario: puede no entrar al sistema. Un usuario es de un solo empleado activo
 * (`ux_empleado_usuario`, índice parcial que está solo en la migración).
 */
export const empleado = sqliteTable('empleado', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  apellido: text('apellido').notNull(),
  telefono: text('telefono'),
  /** `#rrggbb`: con qué color se ve en la agenda. */
  color: text('color').notNull(),
  usuario_id: text('usuario_id').references(() => usuario.id),
  comision_pct: real('comision_pct').notNull().default(0),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
});

/** Horario semanal en minutos del día. Varias filas el mismo día = horario cortado. */
export const empleado_horario = sqliteTable('empleado_horario', {
  id: text('id').primaryKey(),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  /** 0 = domingo. */
  dia_semana: integer('dia_semana').notNull(),
  desde_min: integer('desde_min').notNull(),
  hasta_min: integer('hasta_min').notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...sync(),
}, (t) => [index('ix_empleado_horario_empleado').on(t.empleado_id)]);

/** Fechas de calendario, las dos incluidas. Con horas, falta solo ese rato y es de un solo día. */
export const empleado_ausencia = sqliteTable('empleado_ausencia', {
  id: text('id').primaryKey(),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  fecha_desde: text('fecha_desde').notNull(),
  fecha_hasta: text('fecha_hasta').notNull(),
  desde_min: integer('desde_min'),
  hasta_min: integer('hasta_min'),
  tipo: text('tipo', { enum: ['franco', 'vacaciones', 'licencia', 'otro'] }).notNull(),
  nota: text('nota'),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
}, (t) => [index('ix_empleado_ausencia_empleado').on(t.empleado_id, t.fecha_hasta)]);

/** Uno activo por fecha (`ux_feriado_fecha`, índice parcial que está solo en la migración). */
export const feriado = sqliteTable('feriado', {
  id: text('id').primaryKey(),
  fecha: text('fecha').notNull(),
  descripcion: text('descripcion').notNull(),
  /** El negocio abre igual. */
  atiende: integer('atiende', { mode: 'boolean' }).notNull().default(false),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
});

export const recurso = sqliteTable('recurso', {
  id: text('id').primaryKey(),
  nombre: text('nombre').notNull(),
  tipo: text('tipo', { enum: ['cabina', 'equipo', 'box'] }).notNull(),
  activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
  ...auditoria(),
  ...sync(),
});
