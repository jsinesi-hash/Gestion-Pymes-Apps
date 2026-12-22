// Errores de ARCA clasificados por lo que hay que hacer con ellos (ADR-162; referencia §3.5 y §4.9).

/**
 * - `sin_conexion`: el pedido no salió de esta PC. Se puede repetir.
 * - `transitorio`: ARCA contestó que falló de su lado. Se repite con espera.
 * - `desconocido`: el pedido salió y no hay respuesta que se entienda. Un CAE pedido así puede existir: antes de
 *   repetirlo hay que consultarlo.
 * - `autenticacion`: el ticket no sirve.  `ticket_vigente`: ya hay otro ticket y no lo tenemos.
 * - `reloj`: la hora de la PC está mal.  `configuracion`: certificado, permiso o pedido; repetir no lo arregla.
 * - `no_existe`: la consulta no encontró datos.  `rechazo`: ARCA rechazó los datos del pedido.
 */
export type CategoriaArca =
  | 'sin_conexion' | 'transitorio' | 'desconocido' | 'autenticacion' | 'ticket_vigente'
  | 'reloj' | 'configuracion' | 'no_existe' | 'rechazo';

/** Reemplaza cada secreto que aparezca en un texto de ARCA: los mensajes terminan en la base y en el log. */
export function ocultar(textoArca: string, secretos: readonly string[]): string {
  return secretos.filter((s) => s.length > 0).reduce((t, s) => t.split(s).join('[oculto]'), textoArca);
}

export class ErrorArca extends Error {
  constructor(
    readonly categoria: CategoriaArca,
    readonly codigo: string,
    detalle = '',
    secretos: readonly string[] = [],
  ) {
    super(`ARCA_${codigo}${detalle ? `: ${ocultar(detalle, secretos).slice(0, 500)}` : ''}`);
    this.name = 'ErrorArca';
  }
}

const TRANSITORIOS_WSAA = new Set(['wsn.unavailable', 'wsaa.unavailable', 'wsaa.internalError']);

/** Código de un Fault (con o sin prefijo). Uno que no conocemos no se repite solo: es la regla de WSAA. */
export function categoriaFault(faultcode: string): CategoriaArca {
  const codigo = faultcode.slice(faultcode.indexOf(':') + 1);
  if (TRANSITORIOS_WSAA.has(codigo)) return 'transitorio';
  if (codigo === 'coe.alreadyAuthenticated') return 'ticket_vigente';
  if (/^xml\.(generationTime|expirationTime)\./.test(codigo)) return 'reloj';
  if (codigo === 'Server' || codigo === 'Receiver') return 'desconocido';
  return 'configuracion';
}

/** Código de `Errors` de WSFE. */
export function categoriaWsfe(codigo: number): CategoriaArca {
  if (codigo >= 500 && codigo <= 502) return 'transitorio';
  if (codigo === 600 || codigo === 601) return 'autenticacion';
  if (codigo === 602) return 'no_existe';
  return 'rechazo';
}
