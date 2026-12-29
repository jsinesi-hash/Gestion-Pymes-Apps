import { sqliteTable, text, integer, real, index } from 'drizzle-orm/sqlite-core';
import { usuario, venta } from '@core/db';
import { MEDIOS_CAJA } from '../../../common/senas';
import { sync } from './columnas';
import { empleado } from './equipo';
import { venta_linea } from './ventas';

/**
 * Libro. Lo que se le debe a cada empleado por lo que vendió: se genera al cobrar, se da vuelta al anular la venta y
 * baja al pagarle. El monto lleva signo. No es liquidación de sueldos.
 */
export const comision_movimiento = sqliteTable('comision_movimiento', {
  id: text('id').primaryKey(),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  tipo: text('tipo', { enum: ['devengo', 'reversa', 'pago'] }).notNull(),
  /** Los tres, `null` en un pago. */
  venta_id: text('venta_id').references(() => venta.id),
  venta_linea_id: text('venta_linea_id').references(() => venta_linea.id),
  /** Lo que pagó el cliente por ese servicio, con descuentos. */
  base_centavos: integer('base_centavos'),
  porcentaje: real('porcentaje'),
  monto_centavos: integer('monto_centavos').notNull(),
  saldo_resultante_centavos: integer('saldo_resultante_centavos').notNull(),
  usuario_id: text('usuario_id').notNull().references(() => usuario.id),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_comision_empleado').on(t.empleado_id, t.fecha), index('ix_comision_venta').on(t.venta_id)]);

/** Libro. La propina que ya se le dio al empleado. Lo que falta darle es la suma de `propina` menos la de esta tabla. */
export const propina_entrega = sqliteTable('propina_entrega', {
  id: text('id').primaryKey(),
  empleado_id: text('empleado_id').notNull().references(() => empleado.id),
  monto_centavos: integer('monto_centavos').notNull(),
  medio: text('medio', { enum: MEDIOS_CAJA }).notNull(),
  usuario_id: text('usuario_id').notNull().references(() => usuario.id),
  fecha: integer('fecha', { mode: 'timestamp' }).notNull(),
  ...sync(),
}, (t) => [index('ix_propina_entrega_empleado').on(t.empleado_id, t.fecha)]);
