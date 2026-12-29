// Simulador local de ARCA (ADR-162): atiende WSAA y WSFEv1 en esta PC, lleva la numeración y falla a pedido. Para tests y
// desarrollo: no se exporta desde `@core/main`, así que no entra al instalador. Valida lo que leímos en el manual; no
// reemplaza a homologación, porque repetiría nuestros errores de lectura.
import { randomBytes } from 'node:crypto';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import { buscar, elemento, leerXml, texto, todos, type NodoXml, type Xml } from '../xml';
import { verificarCms } from './verificar-cms';

export type FallaSimulada =
  | 'rechazo' | 'observacion' | 'error_500' | 'ticket_invalido' | 'ticket_vigente'
  /** El CAE no se otorga y se corta la conexión. */
  | 'corte_antes'
  /** El CAE se otorga y se corta la conexión: la app no se entera. */
  | 'corte_despues';

export interface ComprobanteSimulado {
  readonly puntoVenta: number;
  readonly cbteTipo: number;
  readonly numero: number;
  readonly cae: string;
  readonly caeVencimiento: string;
  readonly detalle: NodoXml;
}

export interface SimuladorArca {
  readonly urls: { readonly wsaa: string; readonly wsfe: string };
  /** Comprobantes otorgados, en orden. */
  readonly comprobantes: readonly ComprobanteSimulado[];
  /** Operaciones atendidas, en orden. */
  readonly operaciones: readonly string[];
  /** La próxima operación a la que le corresponda falla así, una vez. */
  fallar(falla: FallaSimulada): void;
  cerrar(): Promise<void>;
}

const NS = 'http://ar.gov.afip.dif.FEV1/';
const HORA = 3_600_000;
// Orden de FEDetRequest en el WSDL vigente (leído el 2026-12-22).
const CAMPOS = ['Concepto', 'DocTipo', 'DocNro', 'CbteDesde', 'CbteHasta', 'CbteFch', 'ImpTotal', 'ImpTotConc', 'ImpNeto', 'ImpOpEx',
  'ImpTrib', 'ImpIVA', 'FchServDesde', 'FchServHasta', 'FchVtoPago', 'MonId', 'MonCotiz', 'CanMisMonExt', 'CondicionIVAReceptorId',
  'CbtesAsoc', 'Tributos', 'Iva', 'Opcionales', 'Compradores', 'PeriodoAsoc', 'Actividades'];

const sobre = (cuerpo: Xml) => `<?xml version="1.0" encoding="utf-8"?>${elemento('soap:Envelope xmlns:soap="http://schemas.xmlsoap.org/soap/envelope/"', elemento('soap:Body', cuerpo))}`;
const centavos = (n: NodoXml, campo: string) => Math.round(Number(texto(n, campo) ?? NaN) * 100);
const lista = (contenedor: string, item: string, codigo: number, mensaje: string) =>
  elemento(contenedor, elemento(item, elemento('Code', codigo), elemento('Msg', mensaje)));

/** Primera validación excluyente que no se cumple (referencia §4.4 a §4.6). */
function rechazoDe(d: NodoXml, cbteTipo: number, ultimo: number): [number, string] | null {
  const c = (campo: string) => centavos(d, campo);
  const alicuotas = todos(d, 'Iva', 'AlicIva');
  const ids = alicuotas.map((a) => texto(a, 'Id'));
  if (Number(texto(d, 'CbteDesde')) !== ultimo + 1) return [10016, 'El numero o fecha del comprobante no se corresponde con el proximo a autorizar.'];
  if (c('ImpTotal') !== c('ImpTotConc') + c('ImpNeto') + c('ImpOpEx') + c('ImpTrib') + c('ImpIVA')) return [10048, 'El campo ImpTotal debe ser igual a la suma de los importes.'];
  if (cbteTipo <= 3 && texto(d, 'DocTipo') !== '80') return [10013, 'Para comprobantes clase A el campo DocTipo debe ser igual a 80 (CUIT).'];
  if (cbteTipo >= 11 && alicuotas.length > 0) return [10071, 'Para comprobantes tipo C el array de IVA no debe informarse.'];
  if (new Set(ids).size !== ids.length) return [10022, 'El campo Id en AlicIVA no debe repetirse.'];
  if (cbteTipo < 11 && alicuotas.reduce((s, a) => s + centavos(a, 'Importe'), 0) !== c('ImpIVA')) return [10023, 'La suma de los importes de AlicIVA debe ser igual a ImpIVA.'];
  const fechas = ['FchServDesde', 'FchServHasta', 'FchVtoPago'].map((c2) => texto(d, c2));
  if (texto(d, 'Concepto') === '1' ? fechas.some(Boolean) : !fechas.every(Boolean) || fechas[0]! > fechas[1]! || fechas[2]! < texto(d, 'CbteFch')!) {
    return [99003, 'Simulador: las fechas del servicio no corresponden al concepto.'];
  }
  if (!texto(d, 'CondicionIVAReceptorId')) return [10246, 'El campo Condicion Frente al IVA del receptor es obligatorio.'];
  if (![1, 6, 11].includes(cbteTipo) && todos(d, 'CbtesAsoc', 'CbteAsoc').length === 0) return [10197, 'Debe informar al menos un comprobante asociado.'];
  return null;
}

export async function iniciarSimuladorArca(opts: {
  ahora?: () => number; ventanaMs?: number; puerto?: number; puntosVenta?: readonly number[];
} = {}): Promise<SimuladorArca> {
  const ahora = opts.ahora ?? Date.now;
  const puntosVenta = opts.puntosVenta ?? [1];
  const comprobantes: ComprobanteSimulado[] = [];
  const operaciones: string[] = [];
  const fallas: FallaSimulada[] = [];
  const tickets = new Map<string, { sign: string; expira: number }>();
  const ultimoTicket = new Map<string, number>(); // por certificado

  const tomar = (...cuales: FallaSimulada[]): FallaSimulada | undefined => {
    const i = fallas.findIndex((f) => cuales.includes(f));
    return i < 0 ? undefined : fallas.splice(i, 1)[0];
  };
  const ultimo = (pv: number, tipo: number) => comprobantes.filter((c) => c.puntoVenta === pv && c.cbteTipo === tipo).at(-1)?.numero ?? 0;
  const dia = (ms: number) => new Date(ms - 3 * HORA).toISOString().slice(0, 10).replaceAll('-', '');

  function login(cms: string): string {
    const fault = (codigo: string) => sobre(elemento('soap:Fault', elemento('faultcode', `ns1:${codigo}`), elemento('faultstring', `Simulador: ${codigo}`)));
    try {
      const { contenido, certificado } = verificarCms(cms);
      const tra = leerXml(contenido);
      const quien = `${certificado.fingerprint256}|${texto(tra, 'service')}`;
      if (Date.parse(certificado.validTo) < ahora()) throw new Error('cms.cert.expired');
      if (!(Date.parse(texto(tra, 'header', 'generationTime') ?? '') <= ahora())) throw new Error('xml.generationTime.invalid');
      if (!(Date.parse(texto(tra, 'header', 'expirationTime') ?? '') > ahora())) throw new Error('xml.expirationTime.expired');
      if (tomar('ticket_vigente') || ahora() - (ultimoTicket.get(quien) ?? -Infinity) < (opts.ventanaMs ?? 0)) throw new Error('coe.alreadyAuthenticated');
      const [token, sign] = [randomBytes(48).toString('base64'), randomBytes(48).toString('base64')];
      const expira = ahora() + 12 * HORA;
      tickets.set(token, { sign, expira });
      ultimoTicket.set(quien, ahora());
      return sobre(elemento('loginCmsResponse', elemento('loginCmsReturn', String(elemento('loginTicketResponse version="1.0"',
        elemento('header', elemento('generationTime', new Date(ahora()).toISOString()), elemento('expirationTime', new Date(expira).toISOString())),
        elemento('credentials', elemento('token', token), elemento('sign', sign)))))));
    } catch (e) {
      return fault((e as Error).message.includes('.') ? (e as Error).message : 'xml.bad');
    }
  }

  /** Arma el resultado de una operación, o `null` si hay que cortar la conexión. */
  function atender(op: NodoXml): Xml[] | null {
    if (op.nombre === 'FEDummy') return ['AppServer', 'DbServer', 'AuthServer'].map((s) => elemento(s, 'OK'));
    const error = (codigo: number, mensaje: string) => [lista('Errors', 'Err', codigo, mensaje)];
    const ticket = tickets.get(texto(op, 'Auth', 'Token') ?? '');
    if (tomar('ticket_invalido') || !ticket || ticket.sign !== texto(op, 'Auth', 'Sign') || ticket.expira <= ahora()) {
      return error(600, 'ValidacionDeToken: No validaron las fechas del token o la firma.');
    }
    if (!/^\d{11}$/.test(texto(op, 'Auth', 'Cuit') ?? '')) return error(601, 'CUIT representada no incluida en token.');
    if (tomar('error_500')) return error(500, 'Error interno de aplicacion.');
    const n = (nodo: NodoXml, ...ruta: string[]) => Number(texto(nodo, ...ruta));
    const sinDatos = () => error(602, 'No existen datos en nuestros registros para los parametros ingresados.');

    switch (op.nombre) {
      case 'FECompUltimoAutorizado': {
        const [pv, tipo] = [n(op, 'PtoVta'), n(op, 'CbteTipo')];
        if (!puntosVenta.includes(pv)) return [elemento('CbteNro', 0), ...error(11002, 'El punto de venta no se encuentra habilitado a usar en el presente ws.')];
        return [elemento('PtoVta', pv), elemento('CbteTipo', tipo), elemento('CbteNro', ultimo(pv, tipo))];
      }
      case 'FEParamGetPtosVenta':
        return [elemento('ResultGet', ...puntosVenta.map((p) => elemento('PtoVenta', elemento('Nro', p), elemento('EmisionTipo', 'CAE'), elemento('Bloqueado', 'N'), elemento('FchBaja', 'NULL'))))];
      case 'FECompConsultar': {
        const r = buscar(op, 'FeCompConsReq')!;
        const c = comprobantes.find((x) => x.puntoVenta === n(r, 'PtoVta') && x.cbteTipo === n(r, 'CbteTipo') && x.numero === n(r, 'CbteNro'));
        if (!c) return sinDatos();
        const copia = ['Concepto', 'DocTipo', 'DocNro', 'CbteDesde', 'CbteHasta', 'CbteFch', 'ImpTotal', 'ImpTotConc', 'ImpNeto', 'ImpOpEx', 'ImpTrib', 'ImpIVA'];
        return [elemento('ResultGet', ...copia.map((k) => elemento(k, texto(c.detalle, k) ?? '')), elemento('Resultado', 'A'),
          elemento('CodAutorizacion', c.cae), elemento('EmisionTipo', 'CAE'), elemento('FchVto', c.caeVencimiento), elemento('PtoVta', c.puntoVenta), elemento('CbteTipo', c.cbteTipo))];
      }
      case 'FECAESolicitar': {
        if (tomar('corte_antes')) return null;
        const cab = buscar(op, 'FeCAEReq', 'FeCabReq')!;
        const d = buscar(op, 'FeCAEReq', 'FeDetReq', 'FECAEDetRequest')!;
        const [pv, tipo] = [n(cab, 'PtoVta'), n(cab, 'CbteTipo')];
        const orden = d.hijos.map((h) => CAMPOS.indexOf(h.nombre));
        if (orden.some((x, i) => x < 0 || (i > 0 && x <= orden[i - 1]!))) return error(10000, 'Simulador: campos desconocidos o fuera del orden del WSDL.');
        if (!puntosVenta.includes(pv)) return error(11002, 'El punto de venta no se encuentra habilitado a usar en el presente ws.');
        const motivo = tomar('rechazo') ? [99001, 'Rechazo simulado.'] as [number, string] : rechazoDe(d, tipo, ultimo(pv, tipo));
        const vence = dia(ahora() + 10 * 24 * HORA);
        const cae = String(70_000_000_000_000 + comprobantes.length + 1);
        const letra = motivo ? 'R' : 'A';
        if (!motivo) comprobantes.push({ puntoVenta: pv, cbteTipo: tipo, numero: n(d, 'CbteDesde'), cae, caeVencimiento: vence, detalle: d });
        const obs = motivo ?? (tomar('observacion') ? [99002, 'Observacion simulada.'] as [number, string] : null);
        if (!motivo && tomar('corte_despues')) return null;
        return [
          elemento('FeCabResp', elemento('Cuit', texto(op, 'Auth', 'Cuit')!), elemento('PtoVta', pv), elemento('CbteTipo', tipo), elemento('FchProceso', dia(ahora())),
            elemento('CantReg', 1), elemento('Resultado', letra), elemento('Reproceso', 'N')),
          elemento('FeDetResp', elemento('FECAEDetResponse', ...['Concepto', 'DocTipo', 'DocNro', 'CbteDesde', 'CbteHasta', 'CbteFch'].map((k) => elemento(k, texto(d, k) ?? '')),
            elemento('Resultado', letra), ...(obs ? [lista('Observaciones', 'Obs', ...obs)] : []), elemento('CAE', motivo ? '' : cae), elemento('CAEFchVto', motivo ? '' : vence))),
        ];
      }
      default:
        return error(10000, `Simulador: operación sin implementar (${op.nombre}).`);
    }
  }

  const server = http.createServer((req, res) => {
    const partes: Buffer[] = [];
    req.on('data', (d: Buffer) => partes.push(d)).on('end', () => {
      let respuesta: string | null;
      try {
        const op = buscar(leerXml(Buffer.concat(partes).toString('utf8')), 'Body')!.hijos[0]!;
        operaciones.push(op.nombre);
        if (op.nombre === 'loginCms') respuesta = login(texto(op, 'in0') ?? '');
        else {
          const r = atender(op);
          respuesta = r && sobre(elemento(`${op.nombre}Response xmlns="${NS}"`, elemento(`${op.nombre}Result`, ...r)));
        }
      } catch (e) {
        respuesta = sobre(elemento('soap:Fault', elemento('faultcode', 'soap:Client'), elemento('faultstring', `Simulador: ${(e as Error).message}`)));
      }
      if (respuesta === null) { req.socket.destroy(); return; }
      res.statusCode = respuesta.includes('<soap:Fault>') ? 500 : 200;
      res.setHeader('content-type', 'text/xml; charset=utf-8');
      res.end(respuesta);
    });
  });
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(opts.puerto ?? 0, '127.0.0.1', resolve); });
  const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  return {
    urls: { wsaa: `${base}/ws/services/LoginCms`, wsfe: `${base}/wsfev1/service.asmx` },
    comprobantes, operaciones,
    fallar: (f) => { fallas.push(f); },
    cerrar: () => new Promise((resolve) => { server.close(() => resolve()); server.closeAllConnections(); }),
  };
}
