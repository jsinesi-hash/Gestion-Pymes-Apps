// Cliente de ARCA (ADR-162): cada caja habla directo con WSAA y WSFEv1, con su certificado y su punto de venta.
import type { ParClave } from './cms';
import { esLocal } from './soap';
import type { AlmacenTicket, AmbienteArca, Autenticador, ClienteArca } from './tipos';
import { crearAutenticador } from './wsaa';
import { crearClienteWsfe } from './wsfe';

export { esLocal } from './soap';

export { ErrorArca, type CategoriaArca } from './errores';
export type { ParClave } from './cms';
export type * from './tipos';
export { crearEmisor, type Emisor } from './emisor';

export interface UrlsArca {
  readonly wsaa: string;
  readonly wsfe: string;
}

const HOMOLOGACION: UrlsArca & { ventanaMs: number } = {
  wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
  wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
  ventanaMs: 10 * 60_000,
};

/** ¿Contesta ARCA? No necesita certificado. */
export function estadoServidorArca(simulador?: UrlsArca): ReturnType<ClienteArca['estado']> {
  const sinTicket = async () => { throw new Error('ARCA_SIN_CERTIFICADO'); };
  return crearClienteWsfe({
    url: (simulador ?? HOMOLOGACION).wsfe, cuit: '00000000000', // no viaja: FEDummy no lleva credenciales
    autenticador: { ticket: sinTicket, renovar: sinTicket, olvidarError: () => undefined },
  }).estado();
}

export interface OpcionesClienteArca {
  readonly ambiente: AmbienteArca;
  readonly cuit: string;
  readonly par: ParClave;
  readonly almacen: AlmacenTicket;
  /** Direcciones del simulador, solo en esta PC. */
  readonly simulador?: UrlsArca;
  readonly ahora?: () => number;
  readonly alError?: (error: unknown) => void;
}

export function crearClienteArca(o: OpcionesClienteArca): { cliente: ClienteArca; autenticador: Autenticador } {
  // Se habilita en el PR8 de R2, con una emisión real en homologación ya probada.
  if (o.ambiente !== 'homologacion') throw new Error('ARCA_PRODUCCION_BLOQUEADA');
  if (o.simulador && ![o.simulador.wsaa, o.simulador.wsfe].every((u) => esLocal(new URL(u)))) throw new Error('ARCA_URL_INSEGURA');
  const urls = o.simulador ?? HOMOLOGACION;
  const autenticador = crearAutenticador({
    url: urls.wsaa, par: o.par, almacen: o.almacen, ventanaMs: HOMOLOGACION.ventanaMs,
    ...(o.ahora ? { ahora: o.ahora } : {}), ...(o.alError ? { alError: o.alError } : {}),
  });
  return { cliente: crearClienteWsfe({ url: urls.wsfe, cuit: o.cuit, autenticador }), autenticador };
}
