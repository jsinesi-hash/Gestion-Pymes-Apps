/**
 * Importes de un comprobante fiscal (ADR-162), en centavos. Puro y sin efectos.
 *
 * Parte del total de la venta, que ya tiene el descuento global y el redondeo a $1: lo reparte entre los
 * grupos (cada alícuota, exento, no gravado) en proporción a sus líneas y recién ahí separa el IVA. Así
 * neto + IVA + exento + no gravado da exactamente el total, que es lo que exige ARCA (10048).
 * `ivaPorAlicuota` (ticket interno) redondea cada grupo por su lado y puede diferir en un centavo.
 */
import { alicuotaIvaId, type Letra } from './codigos.js';

export type ImpuestoTipo = 'iva' | 'exento' | 'no_gravado';

export type LineaFiscal = {
  /** Con IVA incluido y descuento de línea aplicado. */
  subtotalCentavos: number;
  /** En %. */
  alicuotaIva: number;
  /** null: venta anterior a que se guardara el tipo de impuesto de la línea. */
  impuestoTipo: ImpuestoTipo | null;
  /** Qué se vendió. Sin informar, un producto. */
  concepto?: 'producto' | 'servicio';
  /** Día en que se presta el servicio, `AAAA-MM-DD`. Sin informar, el de la venta. */
  fechaServicio?: string;
};

/** Lo que pide ARCA cuando hay servicios. Concepto 2: solo servicios; 3: también productos. Días `AAAA-MM-DD`. */
export type PrestacionFiscal = { concepto: 2 | 3; desde: string; hasta: string };

/** `null` si son todos productos (concepto 1), que no llevan fechas. */
export function prestacionFiscal(lineas: readonly LineaFiscal[], fechaVenta: string): PrestacionFiscal | null {
  const cobradas = lineas.filter((l) => l.subtotalCentavos > 0);
  const servicios = cobradas.filter((l) => l.concepto === 'servicio');
  if (servicios.length === 0) return null;
  const dias = servicios.map((l) => l.fechaServicio ?? fechaVenta).sort();
  return { concepto: servicios.length === cobradas.length ? 2 : 3, desde: dias[0]!, hasta: dias.at(-1)! };
}

/** Un elemento de `AlicIva`. */
export type AlicuotaFiscal = { alicuotaId: number; baseCentavos: number; importeCentavos: number };

export type ImportesFiscales = {
  netoCentavos: number;
  ivaCentavos: number;
  exentoCentavos: number;
  noGravadoCentavos: number;
  totalCentavos: number;
  /** Ordenadas por código de ARCA. Vacío en clase C. */
  alicuotas: AlicuotaFiscal[];
};

type Grupo = 'exento' | 'no_gravado' | number;

const esCentavos = (n: number): boolean => Number.isSafeInteger(n) && n >= 0;

function grupoDe(l: LineaFiscal): Grupo {
  if (l.impuestoTipo === null) {
    // Con 0 % no se puede saber si era exento, no gravado o gravado al 0 %: ARCA los pide por separado.
    if (l.alicuotaIva === 0) throw new Error('IMPUESTO_TIPO_DESCONOCIDO');
    return l.alicuotaIva;
  }
  if (l.impuestoTipo === 'iva') return l.alicuotaIva;
  if (l.alicuotaIva !== 0) throw new Error('IMPUESTO_INCONSISTENTE');
  return l.impuestoTipo;
}

/**
 * Reparte `total` en proporción a `pesos`, en enteros y sin perder centavos: a cada uno la parte entera y los
 * que sobran, a los de mayor resto. BigInt: el producto de dos importes supera la precisión de un número.
 */
function repartir(total: number, pesos: readonly number[]): number[] {
  const suma = BigInt(pesos.reduce((a, p) => a + p, 0));
  const partes = pesos.map((p, i) => {
    const producto = BigInt(p) * BigInt(total);
    return { i, entero: Number(producto / suma), resto: producto % suma };
  });
  let sobra = total - partes.reduce((a, p) => a + p.entero, 0);
  const out = partes.map((p) => p.entero);
  for (const p of [...partes].sort((a, b) => (a.resto === b.resto ? a.i - b.i : a.resto > b.resto ? -1 : 1))) {
    if (sobra-- <= 0) break;
    out[p.i]!++;
  }
  return out;
}

export function importesFiscales(input: { letra: Letra; totalCentavos: number; lineas: readonly LineaFiscal[] }): ImportesFiscales {
  const { letra, totalCentavos, lineas } = input;
  const bruto = lineas.reduce((a, l) => a + l.subtotalCentavos, 0);
  if (!esCentavos(totalCentavos) || totalCentavos === 0 || bruto === 0 || !lineas.every((l) => esCentavos(l.subtotalCentavos))) {
    throw new Error('IMPORTE_INVALIDO');
  }

  const r: ImportesFiscales = {
    netoCentavos: 0, ivaCentavos: 0, exentoCentavos: 0, noGravadoCentavos: 0, totalCentavos, alicuotas: [],
  };
  if (letra === 'C') return { ...r, netoCentavos: totalCentavos };

  const pesos = new Map<Grupo, number>();
  for (const l of lineas) {
    const g = grupoDe(l);
    pesos.set(g, (pesos.get(g) ?? 0) + l.subtotalCentavos);
  }
  const grupos = [...pesos.keys()];
  const importes = repartir(totalCentavos, [...pesos.values()]);

  grupos.forEach((g, i) => {
    const conIva = importes[i]!;
    if (g === 'exento') { r.exentoCentavos = conIva; return; }
    if (g === 'no_gravado') { r.noGravadoCentavos = conIva; return; }
    const alicuotaId = alicuotaIvaId(g);
    if (conIva === 0) return; // 10020: la base de una alícuota informada tiene que ser mayor a 0
    const baseCentavos = Math.round(conIva * 100 / (100 + g));
    r.alicuotas.push({ alicuotaId, baseCentavos, importeCentavos: conIva - baseCentavos });
    r.netoCentavos += baseCentavos;
    r.ivaCentavos += conIva - baseCentavos;
  });
  r.alicuotas.sort((a, b) => a.alicuotaId - b.alicuotaId);
  return r;
}
