// Transporte SOAP 1.1 hacia ARCA con node:https (ADR-162; referencia §5). Lo que importa acá es saber si el pedido
// llegó a salir: un CAE pedido sin respuesta puede haberse otorgado, y repetirlo a ciegas duplica la factura.
import http from 'node:http';
import https from 'node:https';
import { categoriaFault, ErrorArca } from './errores';
import { buscar, elemento, leerXml, texto, type NodoXml, type Xml } from './xml';

export interface PedidoSoap {
  readonly url: string;
  readonly accion: string;
  readonly cuerpo: Xml;
  /** Tope total, desde que se abre la conexión hasta el último byte. */
  readonly timeoutMs: number;
  /** Textos que no pueden aparecer en un error (token, firma, CMS). */
  readonly secretos?: readonly string[];
}

const RESPUESTA_MAXIMA = 5 * 1024 * 1024;

/** Sin TLS solo se habla con el simulador, en esta misma PC. */
export function esLocal(url: URL): boolean {
  return ['127.0.0.1', 'localhost', '[::1]'].includes(url.hostname);
}

function enviar(p: PedidoSoap, url: URL): Promise<string> {
  const sobre = Buffer.from(
    `<?xml version="1.0" encoding="utf-8"?>${elemento('soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"', elemento('soap:Body', p.cuerpo))}`,
    'utf8',
  );
  const segura = url.protocol === 'https:';
  return new Promise((resolve, reject) => {
    let conectado = false;
    const fallar = (codigo: string, detalle = '') => {
      clearTimeout(tope);
      reject(new ErrorArca(conectado ? 'desconocido' : 'sin_conexion', codigo, detalle, p.secretos));
    };
    const req = (segura ? https : http).request(url, {
      method: 'POST',
      agent: false, // una conexión por pedido: con una reusada no se sabe si el pedido llegó a salir
      headers: { 'content-type': 'text/xml; charset=utf-8', soapaction: `"${p.accion}"`, 'content-length': sobre.length },
    }, (res) => {
      const partes: Buffer[] = [];
      let largo = 0;
      res.on('data', (d: Buffer) => {
        largo += d.length;
        if (largo > RESPUESTA_MAXIMA) { fallar('RESPUESTA_INVALIDA', 'demasiado larga'); req.destroy(); return; }
        partes.push(d);
      });
      res.on('error', (e) => fallar('SIN_RESPUESTA', e.message));
      res.on('end', () => { clearTimeout(tope); resolve(Buffer.concat(partes).toString('utf8')); });
    });
    const tope = setTimeout(() => { fallar('TIEMPO_AGOTADO', `${p.timeoutMs} ms`); req.destroy(); }, p.timeoutMs);
    req.on('socket', (s) => s.once(segura ? 'secureConnect' : 'connect', () => { conectado = true; }));
    req.on('error', (e) => fallar(conectado ? 'SIN_RESPUESTA' : 'SIN_CONEXION', e.message));
    req.end(sobre);
  });
}

/** Manda un pedido y devuelve el elemento que viene en el Body. Un Fault sale como `ErrorArca`. */
export async function enviarSoap(p: PedidoSoap): Promise<NodoXml> {
  const url = new URL(p.url);
  if (url.protocol !== 'https:' && !(url.protocol === 'http:' && esLocal(url))) throw new Error('ARCA_URL_INSEGURA');
  const respuesta = await enviar(p, url);
  let cuerpo: NodoXml | undefined;
  try {
    const sobre = leerXml(respuesta);
    cuerpo = sobre.nombre === 'Envelope' ? buscar(sobre, 'Body')?.hijos[0] : undefined;
  } catch {
    cuerpo = undefined;
  }
  if (!cuerpo) throw new ErrorArca('desconocido', 'RESPUESTA_INVALIDA');
  if (cuerpo.nombre === 'Fault') {
    const codigo = texto(cuerpo, 'faultcode') || 'Server';
    throw new ErrorArca(categoriaFault(codigo), codigo.slice(codigo.indexOf(':') + 1), texto(cuerpo, 'faultstring'), p.secretos);
  }
  return cuerpo;
}
