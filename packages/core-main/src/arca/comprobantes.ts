// Pantalla de comprobantes (ADR-162, R2 PR7): el listado, y volver a pedir uno rechazado o facturar una venta que quedó sin factura.
import { and, asc, desc, eq, gte, inArray, isNotNull, like, lt, ne, or, sql, type SQL } from 'drizzle-orm';
import { nombreCompletoCliente, type LineaFiscal } from '@ferreteria/shared';
import * as schema from '@core/db';
import { leerFlag } from '../configuracion';
import { getOriginId } from '../context';
import { oneOf, optStr, ValidationError } from '../validation/core';
import type { SyncFields, VentaDb, VentaTx } from '../venta/types';
import { ambienteArca, crearFactura } from './factura';

const { comprobante, comprobante_envio: envio, venta, cliente } = schema;

/** Las líneas de una venta ya guardada, con su IVA. Las pone la app: el núcleo no conoce su tabla de líneas. */
export type LineasDeVenta = (tx: VentaTx, ventaId: string) => readonly LineaFiscal[];

export const TIPOS_FACTURA = ['factura_a', 'factura_b', 'factura_c'] as const;
const ESTADOS = ['pendiente_cae', 'autorizado', 'rechazado', 'anulado', 'sin_factura'] as const;
const CLASES = ['factura', 'nota_credito', 'nota_debito'] as const;

export interface FiltrosComprobantes {
  estado?: (typeof ESTADOS)[number];
  clase?: (typeof CLASES)[number];
  /** Días locales; `hasta` es el día siguiente al último incluido. */
  desde?: Date;
  hasta?: Date;
  texto?: string;
}

export interface FilaComprobante {
  /** `null` = una venta sin factura. */
  id: string | null;
  venta_id: string;
  numero_interno: string;
  fecha: number;
  estado: (typeof ESTADOS)[number];
  cbte_tipo: number | null;
  punto_venta: number | null;
  numero: number | null;
  cae: string | null;
  cae_vencimiento: number | null;
  receptor_nombre: string;
  receptor_documento: string | null;
  receptor_condicion: string | null;
  importe_neto_centavos: number | null;
  importe_no_gravado_centavos: number | null;
  importe_exento_centavos: number | null;
  importe_iva_centavos: number | null;
  importe_total_centavos: number;
  observaciones: string | null;
  error: string | null;
  motivo: string | null;
  de_prueba: boolean;
  /** Es de esta caja: puede pedirlo a ARCA. */
  propio: boolean;
}

function dia(v: unknown, campo: string, sumar = 0): Date | undefined {
  if (v === undefined || v === null || v === '') return undefined;
  const m = typeof v === 'string' ? /^(\d{4})-(\d{2})-(\d{2})$/.exec(v) : null;
  const d = m && new Date(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + sumar);
  if (!d || Number.isNaN(d.getTime())) throw new ValidationError(campo, 'TIPO');
  return d;
}

/** Lo que manda la pantalla, también al exportar: vacío = sin filtrar. */
export function leerFiltros(payload: unknown): FiltrosComprobantes {
  const p = (payload ?? {}) as Record<string, unknown>;
  const desde = dia(p['desde'], 'desde');
  const hasta = dia(p['hasta'], 'hasta', 1);
  const texto = optStr(p['texto'], 'texto', 100)?.trim();
  return {
    ...(p['estado'] ? { estado: oneOf(p['estado'], 'estado', ESTADOS) } : {}),
    ...(p['clase'] ? { clase: oneOf(p['clase'], 'clase', CLASES) } : {}),
    ...(desde ? { desde } : {}), ...(hasta ? { hasta } : {}), ...(texto ? { texto } : {}),
  };
}

/** Del más nuevo al más viejo. Una venta sin factura solo aparece si se la pide: puede haber años de ventas anteriores a ARCA. */
export function listarComprobantes(db: VentaDb, f: FiltrosComprobantes, limite = -1, desplazamiento = 0): FilaComprobante[] {
  const patron = f.texto && `%${f.texto.replace(/[\\%_]/g, '')}%`;
  if (f.estado === 'sin_factura') {
    if (f.clase && f.clase !== 'factura') return [];
    return db.select({ v: venta, c: cliente }).from(venta).innerJoin(cliente, eq(cliente.id, venta.cliente_id)).where(and(
      eq(venta.estado, 'confirmada'), ne(venta.total_centavos, 0),
      sql`not exists (select 1 from ${comprobante} where ${comprobante.venta_id} = ${venta.id} and ${comprobante.tipo} in ('factura_a','factura_b','factura_c') and ${comprobante.estado} <> 'anulado')`,
      f.desde && gte(venta.fecha, f.desde), f.hasta && lt(venta.fecha, f.hasta),
      patron ? or(like(venta.numero_interno, patron), like(cliente.nombre, patron), like(cliente.apellido, patron), like(cliente.numero_documento, patron)) : undefined,
    )).orderBy(desc(venta.fecha), desc(venta.numero_interno)).limit(limite).offset(desplazamiento).all().map(({ v, c }) => ({
      id: null, venta_id: v.id, numero_interno: v.numero_interno, fecha: v.fecha.getTime(), estado: 'sin_factura',
      cbte_tipo: null, punto_venta: null, numero: null, cae: null, cae_vencimiento: null,
      receptor_nombre: nombreCompletoCliente(c), receptor_documento: c.numero_documento, receptor_condicion: c.condicion_fiscal,
      importe_neto_centavos: null, importe_no_gravado_centavos: null, importe_exento_centavos: null, importe_iva_centavos: null,
      importe_total_centavos: v.total_centavos, observaciones: null, error: null, motivo: null, de_prueba: false, propio: v.origin_id === getOriginId(),
    }));
  }
  const tipos = f.clase === undefined ? undefined : f.clase === 'factura' ? [...TIPOS_FACTURA] : [f.clase];
  const buscado: SQL | undefined = patron ? or(
    like(venta.numero_interno, patron), like(comprobante.receptor_nombre, patron), like(comprobante.doc_numero, patron), like(comprobante.cae, patron),
    /^\d+$/.test(f.texto!) ? eq(comprobante.numero, String(Number(f.texto))) : undefined,
  ) : undefined;
  return db.select({ c: comprobante, numero_interno: venta.numero_interno, propio: envio.comprobante_id, error: envio.ultimo_error }).from(comprobante)
    .innerJoin(venta, eq(venta.id, comprobante.venta_id)).leftJoin(envio, eq(envio.comprobante_id, comprobante.id))
    .where(and(
      isNotNull(comprobante.cbte_tipo), f.estado && eq(comprobante.estado, f.estado), tipos && inArray(comprobante.tipo, tipos),
      f.desde && gte(comprobante.fecha_emision, f.desde), f.hasta && lt(comprobante.fecha_emision, f.hasta), buscado,
    )).orderBy(desc(comprobante.fecha_emision), desc(comprobante.updated_at), asc(comprobante.id)).limit(limite).offset(desplazamiento).all()
    .map(({ c, numero_interno, propio, error }) => ({
      id: c.id, venta_id: c.venta_id!, numero_interno, fecha: c.fecha_emision.getTime(), estado: c.estado,
      cbte_tipo: c.cbte_tipo, punto_venta: c.punto_venta, numero: c.numero === null ? null : Number(c.numero),
      cae: c.cae, cae_vencimiento: c.cae_vencimiento?.getTime() ?? null,
      // 99 = sin identificar.
      receptor_nombre: c.receptor_nombre ?? '', receptor_documento: c.doc_tipo === 99 ? null : c.doc_numero, receptor_condicion: c.condicion_fiscal_receptor,
      importe_neto_centavos: c.importe_neto_centavos, importe_no_gravado_centavos: c.importe_no_gravado_centavos,
      importe_exento_centavos: c.importe_exento_centavos, importe_iva_centavos: c.importe_iva_centavos, importe_total_centavos: c.importe_total_centavos,
      observaciones: c.observaciones_arca, error, motivo: c.motivo, de_prueba: c.ambiente !== 'produccion', propio: propio !== null,
    }));
}

/**
 * Deja una nota rechazada otra vez en la cola. Es la misma fila: el cobro de una nota de débito está atado a ella, y sus
 * datos salen de la factura, no del cliente.
 */
export function repetirNota(db: VentaDb, ventaId: string, notaId: string): void {
  db.transaction((tx) => {
    const n = tx.select().from(comprobante).where(and(eq(comprobante.id, notaId), eq(comprobante.venta_id, ventaId), inArray(comprobante.tipo, ['nota_credito', 'nota_debito']))).get();
    if (n?.estado !== 'rechazado') throw new Error('COMPROBANTE_NO_RECHAZADO');
    if (n.ambiente !== ambienteArca(tx)) throw new Error('COMPROBANTE_DE_OTRO_AMBIENTE');
    if (!tx.select().from(envio).where(eq(envio.comprobante_id, n.id)).get()) throw new Error('COMPROBANTE_DE_OTRA_CAJA');
    tx.update(comprobante).set({ estado: 'pendiente_cae', punto_venta: null, observaciones_arca: null, version: n.version + 1, sync_state: 'pending', updated_at: new Date() }).where(eq(comprobante.id, n.id)).run();
    tx.update(envio).set({ intentos: 0, ultimo_error: null, proximo_intento_at: null }).where(eq(envio.comprobante_id, n.id)).run();
  });
}

/**
 * Factura una venta que no tiene factura, o cuya factura fue rechazada: la arma de nuevo con los datos actuales del cliente
 * y del negocio, y la rechazada queda anulada como historial.
 *
 * Solo en la caja que hizo la venta. Dos cajas sin conexión entre sí podrían facturar la misma.
 */
export function facturarVenta(db: VentaDb, ventaId: string, lineasDeVenta: LineasDeVenta): void {
  if (!leerFlag(db, 'facturacion_arca_habilitada')) throw new Error('FACTURACION_APAGADA');
  db.transaction((tx) => {
    const v = tx.select().from(venta).where(eq(venta.id, ventaId)).get();
    if (v?.estado !== 'confirmada') throw new Error('VENTA_NO_CONFIRMADA');
    if (v.total_centavos === 0) throw new Error('VENTA_SIN_IMPORTE');
    const anterior = tx.select({ c: comprobante, propio: envio.comprobante_id }).from(comprobante).leftJoin(envio, eq(envio.comprobante_id, comprobante.id))
      .where(and(eq(comprobante.venta_id, ventaId), inArray(comprobante.tipo, [...TIPOS_FACTURA]), ne(comprobante.estado, 'anulado'))).get();
    if (anterior && anterior.c.estado !== 'rechazado') throw new Error('VENTA_YA_FACTURADA');
    if (anterior ? anterior.propio === null : v.origin_id !== getOriginId()) throw new Error('COMPROBANTE_DE_OTRA_CAJA');
    const ahora = new Date();
    const sync: SyncFields = { version: 1, origin_id: getOriginId(), sync_state: 'pending', updated_at: ahora };
    if (anterior) {
      tx.update(comprobante).set({ estado: 'anulado', version: anterior.c.version + 1, sync_state: 'pending', updated_at: ahora }).where(eq(comprobante.id, anterior.c.id)).run();
    }
    // Con la fecha de la venta, hasta que ARCA le ponga la suya: así, con una base restaurada, el emisor busca primero si ya
    // la había autorizado, y se ve cuánto hace que falta.
    const nueva = crearFactura(tx, { ventaId, clienteId: v.cliente_id, totalCentavos: v.total_centavos, lineas: lineasDeVenta(tx, ventaId), now: v.fecha, sync });
    if (nueva?.estado === 'rechazado') throw new Error(nueva.observaciones_arca ?? 'ERROR_INTERNO'); // sigue faltando algo: queda como estaba
  });
}
