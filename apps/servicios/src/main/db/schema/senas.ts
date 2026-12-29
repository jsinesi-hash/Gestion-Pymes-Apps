import { sqliteTable, text, integer, index } from 'drizzle-orm/sqlite-core';
import { cliente, venta } from '@core/db';
import { ESTADOS_SENA, MEDIOS_CAJA } from '../../../common/senas';
import { auditoria, sync } from './columnas';
import { empleado } from './equipo';
import { turno } from './turnos';

/**
 * Lo que el cliente dejó pagado al reservar. Entró a la caja en ese momento: al usarla en una venta no vuelve a sumar.
 * Si una venta usa solo una parte, el resto pasa a una fila nueva `a_favor`: la suma de las filas es siempre lo que entró.
 */
export const sena = sqliteTable('sena', {
  id: text('id').primaryKey(),
  turno_id: text('turno_id').notNull().references(() => turno.id),
  cliente_id: text('cliente_id').notNull().references(() => cliente.id),
  monto_centavos: integer('monto_centavos').notNull(),
  medio: text('medio', { enum: MEDIOS_CAJA }).notNull(),
  estado: text('estado', { enum: ESTADOS_SENA }).notNull(),
  /** Con qué venta se usó. */
  venta_id: text('venta_id').references(() => venta.id),
  ...auditoria(),
  ...sync(),
}, (t) => [index('ix_sena_turno').on(t.turno_id), index('ix_sena_cliente').on(t.cliente_id), index('ix_sena_venta').on(t.venta_id)]);

/** Libro. Va aparte del total de la venta; anularla agrega una fila en negativo. */
export const propina = sqliteTable('propina', {
  id: text('id').primaryKey(),
  venta_id: text('venta_id').notNull().references(() => venta.id),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  monto_centavos: integer('monto_centavos').notNull(),
  medio: text('medio', { enum: MEDIOS_CAJA }).notNull(),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_propina_venta').on(t.venta_id), index('ix_propina_empleado').on(t.empleado_id)]);
