// La factura de una venta en la base (ADR-162): nace con la venta, sin número, y el emisor le consigue el CAE después.
import { and, eq, inArray, ne } from 'drizzle-orm';
import {
  cbteTipo, condicionIvaReceptorId, documentoReceptor, generateId, importesFiscales, letraComprobante, nombreCompletoCliente,
  tipoComprobante, type CondicionFiscalComprobante, type Letra, type LineaFiscal,
} from '@ferreteria/shared';
import * as schema from '@core/db';
import { leerFlag, leerParametro, type DbConfig } from '../configuracion';
import type { ComprobanteRow, SyncFields, VentaTx } from '../venta/types';

export interface DatosFactura {
  ventaId: string;
  clienteId: string;
  totalCentavos: number;
  lineas: readonly LineaFiscal[];
  now: Date;
  sync: SyncFields;
}

export const ambienteArca = (db: DbConfig) => (leerParametro(db, 'arca_ambiente') === 'produccion' ? 'produccion' as const : 'homologacion' as const);

/**
 * Va en la transacción de la venta y nunca la frena: si los datos no alcanzan para facturar, la factura queda rechazada
 * con el motivo, igual que si la hubiera rechazado ARCA. `null` si la caja no factura o la venta es de $0.
 */
export function crearFactura(tx: VentaTx, d: DatosFactura): ComprobanteRow | null {
  if (!leerFlag(tx, 'facturacion_arca_habilitada') || d.totalCentavos === 0) return null;
  const cliente = tx.select().from(schema.cliente).where(eq(schema.cliente.id, d.clienteId)).get()!;
  const emisor = leerParametro(tx, 'arca_condicion_iva') as CondicionFiscalComprobante | '' | null;
  const monto = leerParametro(tx, 'arca_monto_identificar_centavos');

  let motivo: string | null = null;
  const intentar = <T>(f: () => T): T | null => {
    try { return f(); } catch (e) { motivo ??= e instanceof Error ? e.message : String(e); return null; }
  };
  const letra: Letra = intentar(() => {
    if (!emisor) throw new Error('ARCA_EMISOR_INCOMPLETO');
    return letraComprobante(emisor, cliente.condicion_fiscal);
  }) ?? 'B';
  const documento = intentar(() => documentoReceptor({
    letra, totalCentavos: d.totalCentavos, montoIdentificarCentavos: monto ? Number(monto) : null,
    tipoDocumento: cliente.tipo_documento, numeroDocumento: cliente.numero_documento,
  }));
  const importes = intentar(() => importesFiscales({ letra, totalCentavos: d.totalCentavos, lineas: d.lineas }));

  const id = generateId();
  const codigo = cbteTipo(letra, 'factura');
  tx.insert(schema.comprobante).values({
    id, venta_id: d.ventaId, tipo: tipoComprobante(codigo), cbte_tipo: codigo, ambiente: ambienteArca(tx), fecha_emision: d.now,
    condicion_fiscal_emisor: emisor || null, condicion_fiscal_receptor: cliente.condicion_fiscal,
    condicion_iva_receptor: condicionIvaReceptorId(cliente.condicion_fiscal),
    doc_tipo: documento?.docTipo ?? null, doc_numero: documento?.docNumero ?? null,
    receptor_nombre: nombreCompletoCliente(cliente), receptor_domicilio: cliente.domicilio,
    importe_neto_centavos: importes?.netoCentavos ?? 0, importe_iva_centavos: importes?.ivaCentavos ?? 0,
    importe_exento_centavos: importes?.exentoCentavos ?? 0, importe_no_gravado_centavos: importes?.noGravadoCentavos ?? 0,
    importe_total_centavos: d.totalCentavos,
    estado: motivo ? 'rechazado' : 'pendiente_cae', observaciones_arca: motivo,
    ...d.sync,
  }).run();
  if (!motivo) {
    for (const a of importes!.alicuotas) {
      tx.insert(schema.comprobante_iva).values({
        id: generateId(), comprobante_id: id, alicuota_id: a.alicuotaId, base_centavos: a.baseCentavos, importe_centavos: a.importeCentavos, ...d.sync,
      }).run();
    }
    // Estar en esta tabla, que no sincroniza, es lo que hace que la pida esta caja y ninguna otra.
    tx.insert(schema.comprobante_envio).values({ comprobante_id: id }).run();
  }
  return tx.select().from(schema.comprobante).where(eq(schema.comprobante.id, id)).get()!;
}

/**
 * Al anular la venta. Hasta que existan las notas de crédito (R2 PR6) solo se puede si ARCA nunca recibió la factura: con
 * una autorizada, una en duda o una que maneja otra caja, corta la anulación.
 */
export function anularFacturas(tx: VentaTx, ventaId: string, now: Date): void {
  const facturas = tx.select().from(schema.comprobante).where(and(
    eq(schema.comprobante.venta_id, ventaId), ne(schema.comprobante.tipo, 'ticket_interno'),
    inArray(schema.comprobante.estado, ['pendiente_cae', 'autorizado', 'rechazado']))).all();
  for (const f of facturas) {
    if (f.estado === 'autorizado') throw new Error('VENTA_FACTURADA');
    if (f.estado === 'pendiente_cae') {
      const envio = tx.select().from(schema.comprobante_envio).where(eq(schema.comprobante_envio.comprobante_id, f.id)).get();
      if (!envio) throw new Error('FACTURA_DE_OTRA_CAJA');
      if (envio.numero_enviado !== null) throw new Error('FACTURA_EN_CURSO');
      tx.delete(schema.comprobante_envio).where(eq(schema.comprobante_envio.comprobante_id, f.id)).run();
    }
    tx.update(schema.comprobante).set({ estado: 'anulado', version: f.version + 1, sync_state: 'pending', updated_at: now })
      .where(eq(schema.comprobante.id, f.id)).run();
  }
}
