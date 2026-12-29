/**
 * Lo que lleva una factura impresa (ADR-162). Puro y sin efectos.
 * Fuentes: RG 1415 Anexo II, RG 4291 art. 15, RG 5614 y especificación del QR (`docs/arca-referencia-wsaa-wsfe.md` §9).
 */
import type { ItemComprobante } from '../comprobante.js';
import type { Letra } from './codigos.js';

/** `rollo`: 80 mm. */
export type FormatoFactura = 'rollo' | 'a4';

export type EmisorImpreso = {
  cuit: string;
  razon_social: string;
  domicilio_comercial: string;
  condicion_iva: string;
  ingresos_brutos: string;
  /** `AAAA-MM-DD`, como todas las fechas de acá. */
  inicio_actividades: string;
};

/** Una factura o una de sus notas: lo dice `cbte_tipo`. */
export type FacturaImpresa = {
  formato: FormatoFactura;
  cbte_tipo: number;
  punto_venta: number;
  numero: number;
  fecha: string;
  cae: string;
  cae_vencimiento: string;
  /** El de la venta. */
  numero_interno: string;
  /** Qué se cobra o se acredita, si no son las líneas de la venta. */
  concepto: string | null;
  /** Período prestado y vencimiento del pago, si se facturaron servicios. */
  servicio: { desde: string; hasta: string; vencimiento_pago: string } | null;
  /** El comprobante que corrige una nota. */
  asociado: { cbte_tipo: number; punto_venta: number; numero: number; fecha: string } | null;
  /** Emitida en homologación: no tiene validez fiscal. */
  de_prueba: boolean;
  emisor: EmisorImpreso;
  receptor: { nombre: string; domicilio: string | null; condicion_iva: string; doc_tipo: number; doc_numero: string };
  importes: {
    netoCentavos: number; ivaCentavos: number; exentoCentavos: number; noGravadoCentavos: number; totalCentavos: number;
    /** `alicuota` en %. */
    alicuotas: { alicuota: number; baseCentavos: number; importeCentavos: number }[];
  };
  medios_pago: string[];
  /** Texto que codifica el QR. */
  qr: string;
};

/** Comprador sin identificar. */
const SIN_DOCUMENTO = 99;

export function urlQrArca(d: {
  fecha: string; cuit: string; puntoVenta: number; cbteTipo: number; numero: number; totalCentavos: number;
  docTipo: number; docNumero: string; cae: string;
}): string {
  const datos = {
    ver: 1, fecha: d.fecha, cuit: Number(d.cuit), ptoVta: d.puntoVenta, tipoCmp: d.cbteTipo, nroCmp: d.numero, importe: d.totalCentavos / 100,
    moneda: 'PES', ctz: 1, ...(d.docTipo === SIN_DOCUMENTO ? {} : { tipoDocRec: d.docTipo, nroDocRec: Number(d.docNumero) }),
    tipoCodAut: 'E', codAut: Number(d.cae),
  };
  return `https://www.arca.gob.ar/fe/qr/?p=${btoa(JSON.stringify(datos))}`;
}

export type LineaImpresa = {
  descripcion: string; cantidad: number; alicuotaIva: number;
  precioCentavos: number; bonificacionCentavos: number; importeCentavos: number;
};

/**
 * Las líneas de la venta como van en la factura: en clase A sin IVA, en B y C con IVA. `ajusteCentavos` es lo que falta
 * para llegar a los importes que autorizó ARCA: el descuento global, el redondeo a $1 y algún centavo de separar el IVA.
 */
export function detalleFactura(letra: Letra, items: readonly ItemComprobante[], totalCentavos: number, sinIvaCentavos: number): { lineas: LineaImpresa[]; ajusteCentavos: number } {
  const lineas = items.map((i) => {
    const sinIva = (n: number) => (letra === 'A' ? Math.round(n * 100 / (100 + i.alicuotaIva)) : n);
    const bonificacion = Math.round(i.precioUnitarioCentavos * i.cantidad) - i.subtotalCentavos;
    return {
      descripcion: i.descripcion, cantidad: i.cantidad, alicuotaIva: i.alicuotaIva, precioCentavos: sinIva(i.precioUnitarioCentavos),
      bonificacionCentavos: bonificacion > 1 ? sinIva(bonificacion) : 0, importeCentavos: sinIva(i.subtotalCentavos),
    };
  });
  const objetivo = letra === 'A' ? sinIvaCentavos : totalCentavos;
  return { lineas, ajusteCentavos: objetivo - lineas.reduce((s, l) => s + l.importeCentavos, 0) };
}
