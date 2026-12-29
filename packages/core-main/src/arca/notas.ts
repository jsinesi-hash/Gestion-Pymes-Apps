// Notas de crédito y de débito (ADR-162). Como la factura, nacen sin número en la base y el emisor les consigue el CAE.
import { and, eq, isNull, or, sql } from 'drizzle-orm';
import { cbteTipo, datosCbteTipo, documentoReceptor, generateId, importesFiscales, tipoComprobante } from '@ferreteria/shared';
import * as schema from '@core/db';
import { verificarAutorizacion } from '../auth/verificarAutorizacion';
import { leerFlag, leerParametro } from '../configuracion';
import { getOriginId } from '../context';
import { ambienteArca } from './factura';
import type { ComprobanteRow, SupervisorCredenciales, SyncFields, VentaDb, VentaTx } from '../venta/types';

const { comprobante, comprobante_envio: envio, comprobante_iva, venta } = schema;

type DatosNota = Pick<ComprobanteRow, 'importe_neto_centavos' | 'importe_iva_centavos' | 'importe_exento_centavos' | 'importe_no_gravado_centavos' | 'importe_total_centavos'>
  & { motivo: string; fecha: Date; alicuotas: readonly { alicuota_id: number; base_centavos: number; importe_centavos: number }[] };

/** Una nota sobre `original`: mismo comprador, misma letra y mismo concepto. Queda en la cola de esta caja. */
function insertarNota(tx: VentaTx, original: ComprobanteRow, clase: 'nota_credito' | 'nota_debito', d: DatosNota, sync: SyncFields): string {
  const { alicuotas, fecha, ...datos } = d;
  const id = generateId();
  const codigo = cbteTipo(datosCbteTipo(original.cbte_tipo!).letra, clase);
  tx.insert(comprobante).values({
    id, venta_id: original.venta_id, tipo: tipoComprobante(codigo), cbte_tipo: codigo, comprobante_referencia_id: original.id,
    ambiente: original.ambiente, fecha_emision: fecha, estado: 'pendiente_cae',
    condicion_fiscal_emisor: original.condicion_fiscal_emisor, condicion_fiscal_receptor: original.condicion_fiscal_receptor,
    condicion_iva_receptor: original.condicion_iva_receptor, doc_tipo: original.doc_tipo, doc_numero: original.doc_numero,
    receptor_nombre: original.receptor_nombre, receptor_domicilio: original.receptor_domicilio,
    concepto: original.concepto, servicio_desde: original.servicio_desde, servicio_hasta: original.servicio_hasta, ...datos, ...sync,
  }).run();
  for (const a of alicuotas) {
    tx.insert(comprobante_iva).values({ id: generateId(), comprobante_id: id, alicuota_id: a.alicuota_id, base_centavos: a.base_centavos, importe_centavos: a.importe_centavos, ...sync }).run();
  }
  tx.insert(envio).values({ comprobante_id: id }).run();
  return id;
}

/**
 * Pone al día los comprobantes de las ventas anuladas: lo autorizado lleva su nota de crédito por el total y lo que ARCA
 * nunca recibió queda anulado. Uno en duda se deja para cuando el emisor lo resuelva.
 *
 * Solo toca los de `comprobante_envio`, o sea los que emitió esta caja: si la venta se anuló en otra, la nota sale cuando
 * llega la anulación, y dos cajas nunca hacen la misma. Repetirla no hace nada. Los del otro ambiente esperan a que la caja vuelva.
 */
export function conciliarAnuladas(tx: VentaTx, now: Date, solo?: { ventaId: string; motivo: string }): void {
  const nota = tx.$with('nota').as(tx.select({ de: comprobante.comprobante_referencia_id }).from(comprobante)
    .where(sql`${comprobante.tipo} = 'nota_credito' and ${comprobante.venta_id} in (select ${venta.id} from ${venta} where ${venta.estado} = 'anulada')`));
  const filas = tx.with(nota).select({ c: comprobante, anulada: venta.fecha_actualizacion }).from(venta)
    .innerJoin(comprobante, eq(comprobante.venta_id, venta.id))
    .innerJoin(envio, eq(envio.comprobante_id, comprobante.id))
    .leftJoin(nota, eq(nota.de, comprobante.id))
    .where(and(
      // Literal, para que use el índice de las anuladas.
      sql`${venta.estado} = 'anulada'`, solo ? eq(venta.id, solo.ventaId) : undefined,
      eq(comprobante.ambiente, ambienteArca(tx)), sql`${comprobante.tipo} <> 'nota_credito'`, isNull(nota.de),
      or(eq(comprobante.estado, 'autorizado'), eq(comprobante.estado, 'rechazado'), and(eq(comprobante.estado, 'pendiente_cae'), isNull(envio.numero_enviado))),
    )).all();
  for (const { c, anulada } of filas) {
    if (c.estado !== 'autorizado') {
      tx.update(comprobante).set({ estado: 'anulado', version: c.version + 1, sync_state: 'pending', updated_at: now }).where(eq(comprobante.id, c.id)).run();
      continue;
    }
    insertarNota(tx, c, 'nota_credito', {
      importe_neto_centavos: c.importe_neto_centavos, importe_iva_centavos: c.importe_iva_centavos, importe_exento_centavos: c.importe_exento_centavos,
      importe_no_gravado_centavos: c.importe_no_gravado_centavos, importe_total_centavos: c.importe_total_centavos,
      alicuotas: tx.select().from(comprobante_iva).where(eq(comprobante_iva.comprobante_id, c.id)).all(),
      motivo: solo?.motivo ?? 'Anulación de la venta',
      // La de la anulación: con una base restaurada, el emisor busca primero si ARCA ya la había autorizado.
      fecha: anulada ?? now,
    }, { version: 1, origin_id: getOriginId(), sync_state: 'pending', updated_at: now });
  }
}

/** Movimiento en la cuenta corriente del cliente, con su saldo. `CCC_NO_DISPONIBLE` si no tiene. */
export function moverCuentaCorriente(tx: VentaTx, d: {
  clienteId: string; tipo: 'cargo' | 'pago'; motivo: 'nota_credito' | 'nota_debito'; montoCentavos: number;
  referencia: { tipo: string; id: string }; userId: string; now: Date; sync: SyncFields;
}): void {
  const cuenta = tx.select().from(schema.cuenta_corriente_cliente).where(eq(schema.cuenta_corriente_cliente.cliente_id, d.clienteId)).get();
  if (!cuenta) throw new Error('CCC_NO_DISPONIBLE');
  const saldo = cuenta.saldo_centavos + (d.tipo === 'cargo' ? d.montoCentavos : -d.montoCentavos);
  tx.insert(schema.movimiento_cuenta_corriente).values({
    id: generateId(), cuenta_id: cuenta.id, tipo: d.tipo, motivo: d.motivo, monto_centavos: d.montoCentavos, saldo_resultante_centavos: saldo,
    referencia_tipo: d.referencia.tipo, referencia_id: d.referencia.id, usuario_id: d.userId, fecha: d.now, ...d.sync,
  }).run();
  tx.update(schema.cuenta_corriente_cliente).set({
    saldo_centavos: saldo, fecha_ultimo_movimiento: d.now, version: cuenta.version + 1, sync_state: 'pending', updated_at: d.now,
  }).where(eq(schema.cuenta_corriente_cliente.id, cuenta.id)).run();
}

export const ALICUOTAS_DEBITO = [0, 10.5, 21, 27] as const;
export const MEDIOS_DEBITO = ['efectivo', 'transferencia', 'tarjeta', 'cuenta_corriente'] as const;

export interface DatosNotaDebito {
  ventaId: string;
  /** Con IVA incluido. */
  importeCentavos: number;
  /** En %; 0 = exento. */
  alicuota: number;
  motivo: string;
  medio: (typeof MEDIOS_DEBITO)[number];
  credenciales: SupervisorCredenciales;
  /** Turno donde entra el cobro al contado. */
  cajaId: string | null;
  userId: string;
}

/** Cobra un importe más sobre una venta facturada. El dinero entra en el momento, como en la venta; el CAE llega después. */
export function crearNotaDebito(db: VentaDb, factura: ComprobanteRow | undefined, d: DatosNotaDebito): void {
  if (!leerFlag(db, 'facturacion_arca_habilitada')) throw new Error('FACTURACION_APAGADA');
  const v = db.select().from(venta).where(eq(venta.id, d.ventaId)).get();
  if (v?.estado !== 'confirmada') throw new Error('VENTA_NO_CONFIRMADA');
  if (factura?.estado !== 'autorizado') throw new Error('FACTURA_SIN_CAE');
  if (factura.ambiente !== ambienteArca(db)) throw new Error('COMPROBANTE_DE_OTRO_AMBIENTE');
  const { letra } = datosCbteTipo(factura.cbte_tipo!);
  const monto = leerParametro(db, 'arca_monto_identificar_centavos');
  // La factura pudo salir sin identificar al comprador; la nota, por su importe, puede necesitarlo.
  if (factura.doc_tipo === 99) documentoReceptor({ letra, totalCentavos: d.importeCentavos, montoIdentificarCentavos: monto ? Number(monto) : null });
  const i = importesFiscales({ letra, totalCentavos: d.importeCentavos, lineas: [{ subtotalCentavos: d.importeCentavos, alicuotaIva: d.alicuota, impuestoTipo: d.alicuota === 0 ? 'exento' : 'iva' }] });

  const enCuenta = d.medio === 'cuenta_corriente';
  let excedeLimite = false;
  if (enCuenta) {
    const cuenta = db.select().from(schema.cuenta_corriente_cliente).where(eq(schema.cuenta_corriente_cliente.cliente_id, v.cliente_id)).get();
    if (!cuenta?.activo) throw new Error('CCC_NO_DISPONIBLE');
    excedeLimite = cuenta.limite_credito_centavos > 0 && cuenta.saldo_centavos + d.importeCentavos > cuenta.limite_credito_centavos;
  } else if (!d.cajaId) throw new Error('CAJA_REQUERIDA');
  verificarAutorizacion(db, d.credenciales, 'comprobante.nota_debito');
  if (excedeLimite) verificarAutorizacion(db, d.credenciales, 'ctacte.autorizar_exceso');

  const now = new Date();
  const sync: SyncFields = { version: 1, origin_id: getOriginId(), sync_state: 'pending', updated_at: now };
  db.transaction((tx) => {
    const id = insertarNota(tx, factura, 'nota_debito', {
      importe_neto_centavos: i.netoCentavos, importe_iva_centavos: i.ivaCentavos, importe_exento_centavos: i.exentoCentavos,
      importe_no_gravado_centavos: i.noGravadoCentavos, importe_total_centavos: i.totalCentavos, motivo: d.motivo, fecha: now,
      alicuotas: i.alicuotas.map((a) => ({ alicuota_id: a.alicuotaId, base_centavos: a.baseCentavos, importe_centavos: a.importeCentavos })),
    }, sync);
    if (enCuenta) {
      moverCuentaCorriente(tx, { clienteId: v.cliente_id, tipo: 'cargo', motivo: 'nota_debito', montoCentavos: d.importeCentavos, referencia: { tipo: 'nota_debito', id }, userId: d.userId, now, sync });
    } else {
      tx.insert(schema.movimiento_caja).values({
        id: generateId(), caja_id: d.cajaId!, tipo: 'ingreso', motivo: 'ajuste', monto_centavos: d.importeCentavos, forma_pago: d.medio,
        referencia_tipo: 'nota_debito', referencia_id: id, usuario_id: d.userId, fecha: now, observaciones: d.motivo, ...sync,
      }).run();
    }
  });
}

/** Con qué se cobró cada nota de débito de una venta: al anularla se devuelve por el mismo medio. */
export function cobrosDeNotas(tx: VentaTx | VentaDb, ventaId: string): { notaId: string; medio: string; montoCentavos: number }[] {
  const deLaVenta = (referencia: typeof schema.movimiento_caja.referencia_id | typeof schema.movimiento_cuenta_corriente.referencia_id) =>
    sql`${referencia} in (select ${comprobante.id} from ${comprobante} where ${comprobante.venta_id} = ${ventaId} and ${comprobante.tipo} = 'nota_debito')`;
  const enCaja = tx.select().from(schema.movimiento_caja)
    .where(and(eq(schema.movimiento_caja.referencia_tipo, 'nota_debito'), deLaVenta(schema.movimiento_caja.referencia_id))).all();
  const enCuenta = tx.select().from(schema.movimiento_cuenta_corriente)
    .where(and(eq(schema.movimiento_cuenta_corriente.referencia_tipo, 'nota_debito'), deLaVenta(schema.movimiento_cuenta_corriente.referencia_id))).all();
  return [
    ...enCaja.map((m) => ({ notaId: m.referencia_id, medio: m.forma_pago ?? 'efectivo', montoCentavos: m.monto_centavos })),
    ...enCuenta.map((m) => ({ notaId: m.referencia_id!, medio: 'cuenta_corriente', montoCentavos: m.monto_centavos })),
  ];
}
