// Textos de la facturación con ARCA (ADR-162) que comparten el POS, el detalle de la venta y la configuración.
import { datosCbteTipo, type ClaseCbte } from '@ferreteria/shared';
import type { ComprobanteFiscal, FacturaArca } from '@core/preload';

/** Qué hacer ante cada clase de error (ErrorArca.categoria en @core/main). */
export const QUE_HACER: Record<string, string> = {
  sin_conexion: 'No se pudo llegar a ARCA. Revisá la conexión a internet.',
  transitorio: 'ARCA tiene un problema de su lado. Probá de nuevo en un rato.',
  desconocido: 'ARCA no contestó algo que se entienda. Probá de nuevo en un rato.',
  ticket_vigente: 'ARCA ya dio un permiso para este certificado hace poco. Esperá unos 10 minutos y volvé a probar.',
  reloj: 'La hora de esta PC no coincide con la de ARCA. Corregí la fecha y la hora de Windows.',
  configuracion: 'Revisá que el certificado sea del mismo ambiente y que en ARCA esté autorizado para usar la facturación electrónica (wsfe).',
  autenticacion: 'ARCA no autoriza al certificado a facturar por este CUIT. Revisá la autorización del servicio wsfe.',
  rechazo: 'ARCA rechazó la consulta. Revisá el número de punto de venta y que esté dado de alta para web services.',
};
/** Estas no se arreglan solas. */
const HAY_QUE_REVISAR = new Set(['reloj', 'configuracion', 'autenticacion', 'rechazo', 'interno']);

/** Motivos por los que la factura no llegó a pedirse (crearFactura en @core/main). El resto viene escrito por ARCA. */
const SIN_PEDIR: Record<string, string> = {
  RECEPTOR_SIN_CUIT: 'el cliente necesita un CUIT cargado para recibir una Factura A.',
  DOCUMENTO_INVALIDO: 'el documento del cliente no es válido.',
  RECEPTOR_SIN_IDENTIFICAR: 'por el importe hay que identificar al comprador con su documento.',
  MONTO_IDENTIFICAR_SIN_CONFIGURAR: 'falta configurar desde qué importe se identifica al comprador.',
  ARCA_EMISOR_INCOMPLETO: 'falta configurar la condición frente al IVA del negocio.',
  ALICUOTA_NO_SOPORTADA: 'un producto tiene una alícuota de IVA que ARCA no admite.',
  IMPUESTO_TIPO_DESCONOCIDO: 'un producto no dice si está exento o no gravado.',
  IMPUESTO_INCONSISTENTE: 'un producto exento o no gravado tiene una alícuota de IVA cargada.',
};

export function motivoRechazo(observaciones: string | null): string {
  const propio = SIN_PEDIR[observaciones?.split(':')[0] ?? ''];
  return propio ? `No se pudo pedir: ${propio}` : `ARCA la rechazó: ${observaciones ?? 'sin motivo'}`;
}

export const CLASE_CBTE: Record<ClaseCbte, string> = { factura: 'Factura', nota_credito: 'Nota de crédito', nota_debito: 'Nota de débito' };

/** «Factura B 00004-00000012». */
export function nombreFactura(f: Pick<ComprobanteFiscal, 'cbte_tipo' | 'punto_venta' | 'numero'>): string {
  const { letra, clase } = datosCbteTipo(f.cbte_tipo);
  const nombre = `${CLASE_CBTE[clase]} ${letra}`;
  return f.numero === null ? nombre : `${nombre} ${String(f.punto_venta).padStart(5, '0')}-${String(f.numero).padStart(8, '0')}`;
}

export function textoFactura(f: ComprobanteFiscal, pidiendo: boolean): { tono: 'ok' | 'warn' | 'danger'; texto: string; detalle?: string } {
  const { clase } = datosCbteTipo(f.cbte_tipo);
  const nombre = CLASE_CBTE[clase];
  switch (f.estado) {
    case 'autorizado':
      return {
        tono: 'ok', texto: `${nombreFactura(f)}${f.de_prueba ? ' (prueba, sin validez fiscal)' : ''}`,
        detalle: `CAE ${f.cae}, vence el ${new Date(f.cae_vencimiento!).toLocaleDateString('es-AR')}.${f.observaciones ? ` ARCA observó: ${f.observaciones}` : ''}`,
      };
    case 'pendiente_cae':
      if (pidiendo) return { tono: 'warn', texto: `Pidiendo la ${nombre.toLowerCase()} a ARCA…` };
      return f.error && HAY_QUE_REVISAR.has(f.error.categoria)
        ? { tono: 'danger', texto: `${nombre} pendiente`, detalle: QUE_HACER[f.error.categoria] ?? f.error.mensaje }
        : { tono: 'warn', texto: `${nombre} pendiente`, detalle: `${clase === 'factura' ? 'La venta ya está registrada. La factura' : 'Ya está registrada:'} se pide sola cuando ARCA responda.` };
    case 'rechazado':
      return { tono: 'danger', texto: clase === 'factura' ? 'Venta sin factura' : `${nombre} rechazada`, detalle: motivoRechazo(f.observaciones) };
    default:
      return { tono: 'warn', texto: `${nombre} anulada` };
  }
}

/** Línea para el ticket interno impreso, que sale mientras la factura no tiene CAE. */
export function leyendaTicket(f: FacturaArca | null): string | undefined {
  return f?.estado === 'pendiente_cae' ? 'Factura pendiente' : undefined;
}
