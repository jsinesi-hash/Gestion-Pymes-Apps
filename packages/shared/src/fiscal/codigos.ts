/**
 * Códigos de ARCA (WSFEv1) para los comprobantes que emite el sistema (ADR-162).
 * Fuente: `docs/arca-referencia-wsaa-wsfe.md` §4.4 y §4.6. Los códigos de comprobante y de alícuota salen de
 * las tablas de referencia de ARCA: se verifican contra `FEParamGet*` en homologación (R2 PR8).
 */
import type { CondicionFiscalComprobante } from '../comprobante.js';

export type Letra = 'A' | 'B' | 'C';
export type ClaseCbte = 'factura' | 'nota_debito' | 'nota_credito';
export type TipoComprobanteFiscal = 'factura_a' | 'factura_b' | 'factura_c' | 'nota_credito' | 'nota_debito';

const CBTE_TIPO: Record<Letra, Record<ClaseCbte, number>> = {
  A: { factura: 1, nota_debito: 2, nota_credito: 3 },
  B: { factura: 6, nota_debito: 7, nota_credito: 8 },
  C: { factura: 11, nota_debito: 12, nota_credito: 13 },
};

/** Alícuota de IVA (en %) → `AlicIva.Id`. */
const ALICUOTA_ID: ReadonlyMap<number, number> = new Map([[0, 3], [2.5, 9], [5, 8], [10.5, 4], [21, 5], [27, 6]]);

const CONDICION_IVA_RECEPTOR: Record<CondicionFiscalComprobante, number> = {
  'Responsable Inscripto': 1,
  Exento: 4,
  'Consumidor Final': 5,
  Monotributo: 6,
};

/** Letra del comprobante según quién emite y quién recibe. */
export function letraComprobante(emisor: CondicionFiscalComprobante, receptor: CondicionFiscalComprobante): Letra {
  if (emisor === 'Consumidor Final') throw new Error('EMISOR_NO_FACTURA');
  if (emisor !== 'Responsable Inscripto') return 'C';
  return receptor === 'Responsable Inscripto' || receptor === 'Monotributo' ? 'A' : 'B';
}

export function cbteTipo(letra: Letra, clase: ClaseCbte): number {
  return CBTE_TIPO[letra][clase];
}

/** Letra y clase de un `CbteTipo`: la letra de una nota no está en `comprobante.tipo`. */
export function datosCbteTipo(codigo: number): { letra: Letra; clase: ClaseCbte } {
  for (const letra of ['A', 'B', 'C'] as const) {
    for (const clase of ['factura', 'nota_debito', 'nota_credito'] as const) {
      if (CBTE_TIPO[letra][clase] === codigo) return { letra, clase };
    }
  }
  throw new Error(`CBTE_TIPO_NO_SOPORTADO: ${codigo}`);
}

/** Valor de `comprobante.tipo` para un `CbteTipo`. */
export function tipoComprobante(codigo: number): TipoComprobanteFiscal {
  const { letra, clase } = datosCbteTipo(codigo);
  if (clase !== 'factura') return clase;
  return letra === 'A' ? 'factura_a' : letra === 'B' ? 'factura_b' : 'factura_c';
}

export function alicuotaIvaId(alicuota: number): number {
  const id = ALICUOTA_ID.get(alicuota);
  if (id === undefined) throw new Error(`ALICUOTA_NO_SOPORTADA: ${alicuota}`);
  return id;
}

/** `AlicIva.Id` → alícuota en %. */
export function alicuotaDeId(id: number): number {
  for (const [alicuota, suId] of ALICUOTA_ID) if (suId === id) return alicuota;
  throw new Error(`ALICUOTA_NO_SOPORTADA: id ${id}`);
}

/** `CondicionIVAReceptorId` (RG 5616). */
export function condicionIvaReceptorId(condicion: CondicionFiscalComprobante): number {
  return CONDICION_IVA_RECEPTOR[condicion];
}
