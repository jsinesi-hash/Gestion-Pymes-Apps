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

/** Referencia §3.3, §3.4 y §4.1. */
const AMBIENTES: Record<AmbienteArca, UrlsArca & { ventanaMs: number }> = {
  homologacion: {
    wsaa: 'https://wsaahomo.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://wswhomo.afip.gov.ar/wsfev1/service.asmx',
    ventanaMs: 10 * 60_000,
  },
  produccion: {
    wsaa: 'https://wsaa.afip.gov.ar/ws/services/LoginCms',
    wsfe: 'https://servicios1.afip.gov.ar/wsfev1/service.asmx',
    ventanaMs: 2 * 60_000,
  },
};

/** ¿Contesta ARCA? No necesita certificado. */
export function estadoServidorArca(ambiente: AmbienteArca, simulador?: UrlsArca): ReturnType<ClienteArca['estado']> {
  const sinTicket = async () => { throw new Error('ARCA_SIN_CERTIFICADO'); };
  return crearClienteWsfe({
    url: (simulador ?? AMBIENTES[ambiente]).wsfe, cuit: '00000000000', // no viaja: FEDummy no lleva credenciales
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
  // Un CAE inventado por el simulador no puede quedar como real.
  if (o.simulador && o.ambiente === 'produccion') throw new Error('ARCA_SIMULADOR_EN_PRODUCCION');
  if (o.simulador && ![o.simulador.wsaa, o.simulador.wsfe].every((u) => esLocal(new URL(u)))) throw new Error('ARCA_URL_INSEGURA');
  const { ventanaMs, ...oficiales } = AMBIENTES[o.ambiente];
  const urls = o.simulador ?? oficiales;
  const autenticador = crearAutenticador({
    url: urls.wsaa, par: o.par, almacen: o.almacen, ventanaMs,
    ...(o.ahora ? { ahora: o.ahora } : {}), ...(o.alError ? { alError: o.alError } : {}),
  });
  return { cliente: crearClienteWsfe({ url: urls.wsfe, cuit: o.cuit, autenticador }), autenticador };
}
