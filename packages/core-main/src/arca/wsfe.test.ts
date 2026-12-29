import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { importesFiscales } from '@ferreteria/shared';
import type { Autenticador, PedidoCae, TicketAcceso } from './tipos';
import { crearClienteWsfe } from './wsfe';
import { buscar, leerXml, texto, todos } from './xml';

const fx = (n: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', n), 'utf8');
const errores = (op: string, codigo: number, msg = 'x') =>
  `<s:Envelope xmlns:s="u"><s:Body><${op}Response><${op}Result><CbteNro>0</CbteNro><Errors><Err><Code>${codigo}</Code><Msg>${msg}</Msg></Err></Errors></${op}Result></${op}Response></s:Body></s:Envelope>`;

const ticket = (token: string): TicketAcceso => ({ clave: 'c', token, sign: 'F1RMA', expira: Infinity, obtenido: 0 });
let respuestas: string[];
let pedidos: string[];
let renovaciones: number;
let server: http.Server;
let url: string;
let renovado: TicketAcceso | null;

beforeEach(async () => {
  respuestas = []; pedidos = []; renovaciones = 0; renovado = ticket('NUEV0');
  server = http.createServer((req, res) => {
    let c = '';
    req.on('data', (d) => { c += d; }).on('end', () => { pedidos.push(c); res.end(respuestas.shift()); });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => { server.closeAllConnections(); server.close(); });

const autenticador: Autenticador = {
  ticket: async () => ticket('T0KEN'),
  renovar: async () => { renovaciones++; return renovado; },
  olvidarError: () => undefined,
};
const cliente = () => crearClienteWsfe({ url, cuit: '30711111118', autenticador, timeoutMs: 2000 });
const pedido = (extra: Partial<PedidoCae> = {}): PedidoCae => ({
  puntoVenta: 12, cbteTipo: 1, numero: 1, fecha: '20100903', docTipo: 80, docNumero: '20111111112', condicionIvaReceptorId: 1,
  importes: importesFiscales({ letra: 'A', totalCentavos: 17325, lineas: [
    { subtotalCentavos: 12100, alicuotaIva: 21, impuestoTipo: 'iva' }, { subtotalCentavos: 5225, alicuotaIva: 10.5, impuestoTipo: 'iva' }] }),
  ...extra,
});

describe('WSFE: operaciones (referencia §4)', () => {
  it('estado no necesita ticket', async () => {
    respuestas.push(fx('grabado/fedummy.xml'));
    await expect(cliente().estado()).resolves.toEqual({ aplicacion: 'OK', base: 'OK', autenticacion: 'OK' });
    expect(pedidos[0]).not.toContain('T0KEN');
  });

  it('último autorizado', async () => {
    respuestas.push(fx('manual/ultimo-autorizado.xml'));
    await expect(cliente().ultimoAutorizado(12, 1)).resolves.toBe(41);
    const auth = buscar(leerXml(pedidos[0]!), 'Body', 'FECompUltimoAutorizado', 'Auth')!;
    expect(auth.hijos.map((h) => [h.nombre, h.texto])).toEqual([['Token', 'T0KEN'], ['Sign', 'F1RMA'], ['Cuit', '30711111118']]);
  });

  it('un error nunca se lee como «el último es 0»', async () => {
    renovado = null;
    respuestas.push(fx('grabado/ultimo-error-600.xml')); // respuesta real: CbteNro 0 junto al error
    await expect(cliente().ultimoAutorizado(1, 6)).rejects.toMatchObject({ categoria: 'autenticacion', codigo: '600' });
    respuestas.push(errores('FECompUltimoAutorizado', 11002, 'punto de venta no habilitado'));
    await expect(cliente().ultimoAutorizado(12, 1)).rejects.toMatchObject({ categoria: 'rechazo', codigo: '11002' });
    respuestas.push('<s:Envelope xmlns:s="u"><s:Body><FECompUltimoAutorizadoResponse><FECompUltimoAutorizadoResult/></FECompUltimoAutorizadoResponse></s:Body></s:Envelope>');
    await expect(cliente().ultimoAutorizado(12, 1)).rejects.toMatchObject({ codigo: 'RESPUESTA_INVALIDA' });
  });

  it('pide el CAE con los campos en el orden del WSDL y los importes con dos decimales', async () => {
    respuestas.push(fx('manual/cae-aprobado.xml'));
    await expect(cliente().solicitarCae(pedido())).resolves.toEqual({
      resultado: 'aprobado', numero: 1, fecha: '20100903', cae: '41124578989845', caeVencimiento: '20100913', observaciones: [], eventos: [],
    });
    const req = buscar(leerXml(pedidos[0]!), 'Body', 'FECAESolicitar', 'FeCAEReq')!;
    expect(buscar(req, 'FeCabReq')!.hijos.map((h) => `${h.nombre}=${h.texto}`)).toEqual(['CantReg=1', 'PtoVta=12', 'CbteTipo=1']);
    const d = buscar(req, 'FeDetReq', 'FECAEDetRequest')!;
    expect(d.hijos.map((h) => (h.hijos.length ? h.nombre : `${h.nombre}=${h.texto}`))).toEqual([
      'Concepto=1', 'DocTipo=80', 'DocNro=20111111112', 'CbteDesde=1', 'CbteHasta=1', 'CbteFch=20100903', 'ImpTotal=173.25',
      'ImpTotConc=0.00', 'ImpNeto=147.28', 'ImpOpEx=0.00', 'ImpTrib=0.00', 'ImpIVA=25.97', 'MonId=PES', 'MonCotiz=1',
      'CondicionIVAReceptorId=1', 'Iva'].map((x) => (x.startsWith('ImpNeto') || x.startsWith('ImpIVA') ? expect.stringMatching(/^Imp(Neto|IVA)=\d+\.\d\d$/) : x)));
    expect(todos(d, 'Iva', 'AlicIva').map((a) => a.hijos.map((h) => h.nombre))).toEqual([['Id', 'BaseImp', 'Importe'], ['Id', 'BaseImp', 'Importe']]);
  });

  it('en clase C no manda IVA y el neto es el total', async () => {
    respuestas.push(fx('manual/cae-aprobado.xml').replace('<CbteTipo>1<', '<CbteTipo>11<'));
    await cliente().solicitarCae(pedido({ cbteTipo: 11, importes: importesFiscales({ letra: 'C', totalCentavos: 700, lineas: [{ subtotalCentavos: 678, alicuotaIva: 21, impuestoTipo: 'iva' }] }) }));
    const d = buscar(leerXml(pedidos[0]!), 'Body', 'FECAESolicitar', 'FeCAEReq', 'FeDetReq', 'FECAEDetRequest')!;
    expect([texto(d, 'ImpTotal'), texto(d, 'ImpNeto'), texto(d, 'ImpIVA'), buscar(d, 'Iva')]).toEqual(['7.00', '7.00', '0.00', undefined]);
  });

  it('un servicio manda su concepto y las tres fechas, en el orden del WSDL', async () => {
    respuestas.push(fx('manual/cae-aprobado.xml'));
    await cliente().solicitarCae(pedido({ servicio: { concepto: 3, desde: '20100901', hasta: '20100902', vencimientoPago: '20100903' } }));
    const d = buscar(leerXml(pedidos[0]!), 'Body', 'FECAESolicitar', 'FeCAEReq', 'FeDetReq', 'FECAEDetRequest')!;
    expect(texto(d, 'Concepto')).toBe('3');
    expect(d.hijos.slice(11, 16).map((h) => `${h.nombre}=${h.texto}`)).toEqual(['ImpIVA=25.97', 'FchServDesde=20100901', 'FchServHasta=20100902', 'FchVtoPago=20100903', 'MonId=PES'].map((x) => (x.startsWith('ImpIVA') ? expect.stringMatching(/^ImpIVA=/) : x)));
  });

  it('una nota manda el comprobante que corrige, y sin él no sale', async () => {
    const nota = pedido({ cbteTipo: 3, asociados: [{ cbteTipo: 1, puntoVenta: 12, numero: 9, fecha: '20100901' }] });
    respuestas.push(fx('manual/cae-aprobado.xml').replace('<CbteTipo>1<', '<CbteTipo>3<'));
    await cliente().solicitarCae(nota);
    const d = buscar(leerXml(pedidos[0]!), 'Body', 'FECAESolicitar', 'FeCAEReq', 'FeDetReq', 'FECAEDetRequest')!;
    expect(buscar(d, 'CbtesAsoc', 'CbteAsoc')!.hijos.map((h) => `${h.nombre}=${h.texto}`)).toEqual(['Tipo=1', 'PtoVta=12', 'Nro=9', 'CbteFch=20100901']);
    expect(d.hijos.map((h) => h.nombre).slice(-3)).toEqual(['CondicionIVAReceptorId', 'CbtesAsoc', 'Iva']);
    await expect(cliente().solicitarCae(pedido({ cbteTipo: 3 }))).rejects.toThrow('PEDIDO_CAE_INVALIDO: asociados');
  });

  it.each([['numero', { numero: 0 }], ['fecha', { fecha: '2010-09-03' }], ['docNumero', { docNumero: '20-1' }],
    ['servicio', { servicio: { concepto: 2 as const, desde: '20100902', hasta: '20100901', vencimientoPago: '20100903' } }],
    ['servicio', { servicio: { concepto: 2 as const, desde: '20100901', hasta: '20100901', vencimientoPago: '20100902' } }],
    ['importes', { importes: { ...pedido().importes, totalCentavos: 17326 } }]])('no manda un pedido con %s inválido', async (campo, extra) => {
    await expect(cliente().solicitarCae(pedido(extra))).rejects.toThrow(`PEDIDO_CAE_INVALIDO: ${campo}`);
    expect(pedidos).toHaveLength(0);
  });

  it('aprobado con observaciones es aprobado, y conserva observaciones y avisos', async () => {
    respuestas.push(fx('manual/cae-observado.xml'));
    await expect(cliente().solicitarCae(pedido())).resolves.toMatchObject({
      resultado: 'aprobado', observaciones: [{ codigo: 10041, mensaje: 'Observación de ejemplo' }], eventos: [{ codigo: 1, mensaje: 'Aviso de mantenimiento' }],
    });
  });

  it.each([['cae-rechazado', [10030, 10076]], ['cae-errores', [10002, 1005]]])('rechazo (%s): devuelve todos los motivos', async (n, codigos) => {
    respuestas.push(fx(`manual/${n}.xml`));
    const r = await cliente().solicitarCae(pedido());
    expect(r.resultado === 'rechazado' && r.motivos.map((m) => m.codigo)).toEqual(codigos);
  });

  it('errores de datos sin cabecera ni detalle también son un rechazo', async () => {
    respuestas.push(errores('FECAESolicitar', 11002, 'punto de venta no habilitado'));
    await expect(cliente().solicitarCae(pedido())).resolves.toMatchObject({ resultado: 'rechazado', motivos: [{ codigo: 11002 }] });
  });

  it.each([
    ['sin CAE', (x: string) => x.replace('41124578989845', '')],
    ['de otro número', (x: string) => x.replace('<CbteDesde>1<', '<CbteDesde>2<')],
    ['con otro resultado', (x: string) => x.replaceAll('<Resultado>A<', '<Resultado>P<')],
    ['de otro punto de venta', (x: string) => x.replace('<PtoVta>12<', '<PtoVta>13<')],
  ])('una aprobación %s no se da por buena: queda desconocida', async (_n, cambiar) => {
    respuestas.push(cambiar(fx('manual/cae-aprobado.xml')));
    await expect(cliente().solicitarCae(pedido())).rejects.toMatchObject({ categoria: 'desconocido', codigo: 'RESPUESTA_INVALIDA' });
  });

  it('error 500 de ARCA: transitorio', async () => {
    respuestas.push(errores('FECAESolicitar', 500));
    await expect(cliente().solicitarCae(pedido())).rejects.toMatchObject({ categoria: 'transitorio', codigo: '500' });
  });

  it('si ARCA no acepta el ticket, lo renueva y repite una sola vez', async () => {
    respuestas.push(errores('FECAESolicitar', 600), fx('manual/cae-aprobado.xml'));
    await expect(cliente().solicitarCae(pedido())).resolves.toMatchObject({ resultado: 'aprobado' });
    expect(pedidos[1]).toContain('NUEV0');
    respuestas.push(errores('FECAESolicitar', 600), errores('FECAESolicitar', 600, 'token NUEV0 malo'));
    await expect(cliente().solicitarCae(pedido())).rejects.toMatchObject({ categoria: 'autenticacion', message: 'ARCA_600: token [oculto] malo' });
    expect([pedidos.length, renovaciones]).toEqual([4, 2]);
    renovado = null;
    respuestas.push(errores('FECAESolicitar', 600));
    await expect(cliente().solicitarCae(pedido())).rejects.toMatchObject({ categoria: 'autenticacion' });
    expect(pedidos).toHaveLength(5);
  });

  it('consulta un comprobante, o null si no existe', async () => {
    respuestas.push(fx('manual/consultar.xml'), fx('manual/sin-datos.xml'));
    await expect(cliente().consultar(12, 1, 1)).resolves.toEqual({
      puntoVenta: 12, cbteTipo: 1, numero: 1, fecha: '20100903', docTipo: 80, docNumero: '20111111112',
      totalCentavos: 18405, cae: '41124578989845', caeVencimiento: '20100913', resultado: 'A',
    });
    expect(buscar(leerXml(pedidos[0]!), 'Body', 'FECompConsultar', 'FeCompConsReq')!.hijos.map((h) => h.nombre)).toEqual(['CbteTipo', 'CbteNro', 'PtoVta']);
    await expect(cliente().consultar(12, 1, 2)).resolves.toBeNull();
  });

  it('una consulta que no se entiende no equivale a «no existe»', async () => {
    respuestas.push(fx('manual/consultar.xml'), errores('FECompConsultar', 501), '<x/>');
    await expect(cliente().consultar(12, 1, 7)).rejects.toMatchObject({ codigo: 'RESPUESTA_INVALIDA' });
    await expect(cliente().consultar(12, 1, 1)).rejects.toMatchObject({ categoria: 'transitorio' });
    await expect(cliente().consultar(12, 1, 1)).rejects.toMatchObject({ categoria: 'transitorio', codigo: 'RESPUESTA_INVALIDA' });
  });

  it('puntos de venta: marca los que no se pueden usar; sin datos, lista vacía', async () => {
    respuestas.push(fx('manual/puntos-venta.xml'), errores('FEParamGetPtosVenta', 602));
    await expect(cliente().puntosVenta()).resolves.toEqual([{ numero: 12, tipo: 'CAE', habilitado: true }, { numero: 13, tipo: 'CAE', habilitado: false }]);
    await expect(cliente().puntosVenta()).resolves.toEqual([]);
  });

  it('el CUIT del emisor se valida al crear', () => {
    expect(() => crearClienteWsfe({ url, cuit: '30-71111111-8', autenticador })).toThrow('CUIT_INVALIDO');
  });
});
