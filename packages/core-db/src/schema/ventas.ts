import { sql } from 'drizzle-orm';
import { sqliteTable, text, real, integer, index, uniqueIndex } from 'drizzle-orm/sqlite-core';
import { usuario } from './seguridad';
import { cliente } from './personas';

export const comprobante = sqliteTable('comprobante', {
  id:                        text('id').primaryKey(),
  // venta_id es TEXT sin FK para romper la circularidad Venta↔Comprobante
  venta_id:                  text('venta_id'),
  tipo:                      text('tipo', { enum: ['ticket_interno', 'factura_a', 'factura_b', 'factura_c', 'nota_credito', 'nota_debito'] }).notNull(),
  punto_venta:               integer('punto_venta'),
  numero:                    text('numero'),
  fecha_emision:             integer('fecha_emision', { mode: 'timestamp' }).notNull(),
  cae:                       text('cae'),
  cae_vencimiento:           integer('cae_vencimiento', { mode: 'timestamp' }),
  condicion_fiscal_emisor:   text('condicion_fiscal_emisor'),
  condicion_fiscal_receptor: text('condicion_fiscal_receptor'),
  // ADR-157 (PR-C2): importes en centavos.
  importe_neto_centavos:     integer('importe_neto_centavos').notNull().default(0),
  importe_iva_centavos:      integer('importe_iva_centavos').notNull().default(0),
  importe_total_centavos:    integer('importe_total_centavos').notNull().default(0),
  estado:                    text('estado', { enum: ['pendiente_cae', 'autorizado', 'rechazado', 'anulado'] }).notNull().default('pendiente_cae'),
  comprobante_referencia_id: text('comprobante_referencia_id'),
  // R2 (ADR-162): datos fiscales del pedido a ARCA. Null en el ticket interno. `cbte_tipo` es el código de
  // ARCA y da la letra de las notas, que `tipo` no guarda.
  cbte_tipo:                 integer('cbte_tipo'),
  ambiente:                  text('ambiente', { enum: ['homologacion', 'produccion'] }),
  doc_tipo:                  integer('doc_tipo'),
  doc_numero:                text('doc_numero'),
  receptor_nombre:           text('receptor_nombre'),
  receptor_domicilio:        text('receptor_domicilio'),
  condicion_iva_receptor:    integer('condicion_iva_receptor'),
  importe_no_gravado_centavos: integer('importe_no_gravado_centavos'),
  importe_exento_centavos:   integer('importe_exento_centavos'),
  observaciones_arca:        text('observaciones_arca'),
  motivo:                    text('motivo'),
  // Con qué datos se emitió: se completan al autorizar, para que una reimpresión no cambie con la configuración.
  emisor_cuit:               text('emisor_cuit'),
  emisor_razon_social:       text('emisor_razon_social'),
  emisor_domicilio:          text('emisor_domicilio'),
  emisor_ingresos_brutos:    text('emisor_ingresos_brutos'),
  emisor_inicio_actividades: text('emisor_inicio_actividades'),
  // ADR-163: solo si hay servicios (2) o servicios y productos (3). Null = productos. Días `AAAA-MM-DD`.
  concepto:                  integer('concepto'),
  servicio_desde:            text('servicio_desde'),
  servicio_hasta:            text('servicio_hasta'),
  vencimiento_pago:          text('vencimiento_pago'), // se completa al autorizar
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => [index('ix_comprobante_venta').on(t.venta_id)]);

/** IVA de un comprobante fiscal por alícuota (`AlicIva` de ARCA, ADR-162). Solo inserción: es un libro. */
export const comprobante_iva = sqliteTable('comprobante_iva', {
  id:               text('id').primaryKey(),
  comprobante_id:   text('comprobante_id').notNull().references(() => comprobante.id),
  alicuota_id:      integer('alicuota_id').notNull(), // código de ARCA (5 = 21 %)
  base_centavos:    integer('base_centavos').notNull(),
  importe_centavos: integer('importe_centavos').notNull(),
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => [uniqueIndex('ux_comprobante_iva_alicuota').on(t.comprobante_id, t.alicuota_id)]);

/**
 * Comprobantes que emite esta terminal (ADR-162): la cola de envío a ARCA y, una vez resueltos, la marca de que son suyos,
 * porque la nota de crédito la pide la misma caja. Local: no sincroniza. `numero_enviado` se guarda antes de
 * mandar el pedido, para poder consultar qué pasó si no llega la respuesta. Sin FK a propósito: al bajar de
 * nuevo la base del hub se reemplazan los comprobantes y esta tabla no se toca.
 */
export const comprobante_envio = sqliteTable('comprobante_envio', {
  comprobante_id:     text('comprobante_id').primaryKey(),
  numero_enviado:     integer('numero_enviado'),
  enviado_en:         integer('enviado_en', { mode: 'timestamp' }),
  intentos:           integer('intentos').notNull().default(0),
  proximo_intento_at: integer('proximo_intento_at', { mode: 'timestamp' }),
  ultimo_error:       text('ultimo_error'),
});

export const caja = sqliteTable('caja', {
  id:               text('id').primaryKey(),
  usuario_id:       text('usuario_id').notNull().references(() => usuario.id),
  fecha_apertura:   integer('fecha_apertura', { mode: 'timestamp' }).notNull(),
  fecha_cierre:     integer('fecha_cierre', { mode: 'timestamp' }),
  // ADR-157 (PR-C1): montos en centavos.
  monto_inicial_centavos:  integer('monto_inicial_centavos').notNull().default(0),
  monto_esperado_centavos: integer('monto_esperado_centavos'),
  monto_contado_centavos:  integer('monto_contado_centavos'),
  diferencia_centavos:     integer('diferencia_centavos'),
  estado:           text('estado', { enum: ['abierta', 'cerrada'] }).notNull().default('abierta'),
  observaciones:    text('observaciones'),
  usuario_cierre_id: text('usuario_cierre_id'),
  supervisor_autorizacion_id: text('supervisor_autorizacion_id'),
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const venta = sqliteTable('venta', {
  id:               text('id').primaryKey(),
  numero_interno:   text('numero_interno').notNull().unique(),
  fecha:            integer('fecha', { mode: 'timestamp' }).notNull(),
  cliente_id:       text('cliente_id').notNull().references(() => cliente.id),
  usuario_id:       text('usuario_id').notNull().references(() => usuario.id),
  caja_id:          text('caja_id').notNull().references(() => caja.id),
  // ADR-157 (PR-C2): importes en centavos; descuento_global es un porcentaje.
  subtotal_centavos:        integer('subtotal_centavos').notNull().default(0),
  descuento_global: real('descuento_global').notNull().default(0),
  importe_iva_centavos:     integer('importe_iva_centavos').notNull().default(0),
  total_centavos:           integer('total_centavos').notNull().default(0),
  ajuste_redondeo_centavos: integer('ajuste_redondeo_centavos').notNull().default(0),
  vuelto_centavos:  integer('vuelto_centavos'),
  forma_pago:       text('forma_pago', { enum: ['efectivo', 'cuenta_corriente', 'transferencia', 'tarjeta'] }).notNull(),
  estado:           text('estado', { enum: ['borrador', 'confirmada', 'anulada', 'en_espera', 'descartada'] }).notNull().default('borrador'),
  alias:            text('alias'),
  en_espera_desde:  integer('en_espera_desde', { mode: 'timestamp' }),
  turno_creacion_id: text('turno_creacion_id'),
  comprobante_id:   text('comprobante_id').references(() => comprobante.id),
  // ADR-046: se completa al convertir un presupuesto. TEXT sin .references() para
  // romper la circularidad venta↔presupuesto (la FK real vive en la migración 0025).
  presupuesto_id:   text('presupuesto_id'),
  observaciones:    text('observaciones'),
  usuario_creacion_id: text('usuario_creacion_id').notNull(),
  fecha_creacion: integer('fecha_creacion', { mode: 'timestamp' }).notNull(),
  usuario_modificacion_id: text('usuario_modificacion_id'),
  fecha_actualizacion: integer('fecha_actualizacion', { mode: 'timestamp' }),
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
}, (t) => [index('ix_venta_anulada').on(t.id).where(sql`${t.estado} = 'anulada'`)]);

export const movimiento_caja = sqliteTable('movimiento_caja', {
  id:              text('id').primaryKey(),
  caja_id:         text('caja_id').notNull().references(() => caja.id),
  tipo:            text('tipo', { enum: ['ingreso', 'egreso'] }).notNull(),
  motivo:          text('motivo', { enum: ['venta', 'cobro_cta_cte', 'pago_proveedor', 'retiro', 'aporte', 'gasto', 'ajuste', 'sena', 'propina', 'comision'] }).notNull(),
  monto_centavos:  integer('monto_centavos').notNull(), // ADR-157 (PR-C1)
  forma_pago:      text('forma_pago'),
  referencia_tipo: text('referencia_tipo').notNull(),
  referencia_id:   text('referencia_id').notNull(),
  usuario_id:      text('usuario_id').notNull(),
  fecha:           integer('fecha', { mode: 'timestamp' }).notNull(),
  observaciones:   text('observaciones'),
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
});

export const venta_pago = sqliteTable('venta_pago', {
  id:               text('id').primaryKey(),
  venta_id:         text('venta_id').notNull().references(() => venta.id),
  medio_pago:       text('medio_pago', {
    // `anticipo` = una seña que ya entró a la caja cuando se cobró (ADR-163).
    enum: ['efectivo', 'tarjeta', 'cuenta_corriente', 'transferencia', 'cheque', 'anticipo'],
  }).notNull(),
  monto_centavos:   integer('monto_centavos').notNull(),
  recargo_pct:      real('recargo_pct').notNull().default(0),
  recargo_centavos: integer('recargo_centavos').notNull().default(0),
  numero_cheque:    text('numero_cheque'),
  banco:            text('banco'),
  fecha_cheque:     integer('fecha_cheque', { mode: 'timestamp' }),
  titular_cheque:   text('titular_cheque'),
  version:    integer('version').notNull().default(1),
  origin_id:  text('origin_id').notNull(),
  sync_state: text('sync_state', { enum: ['pending', 'synced', 'conflict'] }).notNull().default('pending'),
  updated_at: integer('updated_at', { mode: 'timestamp' }).notNull(),
});
