/** Documento del receptor (`DocTipo` y `DocNro` de WSFEv1, ADR-162). Puro y sin efectos. */
import type { Letra } from './codigos.js';

export type DocumentoReceptor = { docTipo: number; docNumero: string };

const DOC = {
  CUIT: { codigo: 80, digitos: /^\d{11}$/ },
  CUIL: { codigo: 86, digitos: /^\d{11}$/ },
  DNI: { codigo: 96, digitos: /^\d{7,8}$/ },
} as const;
const SIN_IDENTIFICAR: DocumentoReceptor = { docTipo: 99, docNumero: '0' };

/**
 * `montoIdentificarCentavos`: importe desde el que hay que identificar al comprador. Cambia por resolución
 * y es configuración del negocio; null = sin cargar, y no se supone ninguno.
 */
export function documentoReceptor(input: {
  letra: Letra;
  totalCentavos: number;
  montoIdentificarCentavos: number | null;
  tipoDocumento?: 'DNI' | 'CUIT' | 'CUIL';
  numeroDocumento?: string;
}): DocumentoReceptor {
  const docNumero = (input.numeroDocumento ?? '').replace(/\D/g, '');
  // El Consumidor Final sembrado tiene un CUIT en ceros: no identifica a nadie.
  const identificado = input.tipoDocumento !== undefined && /[1-9]/.test(docNumero);

  if (input.letra === 'A' && !(identificado && input.tipoDocumento === 'CUIT')) throw new Error('RECEPTOR_SIN_CUIT');
  if (identificado) {
    const doc = DOC[input.tipoDocumento!];
    if (!doc.digitos.test(docNumero)) throw new Error('DOCUMENTO_INVALIDO');
    return { docTipo: doc.codigo, docNumero };
  }
  if (input.montoIdentificarCentavos === null) throw new Error('MONTO_IDENTIFICAR_SIN_CONFIGURAR');
  if (input.totalCentavos >= input.montoIdentificarCentavos) throw new Error('RECEPTOR_SIN_IDENTIFICAR');
  return SIN_IDENTIFICAR;
}
