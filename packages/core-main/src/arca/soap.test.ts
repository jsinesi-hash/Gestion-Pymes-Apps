import fs from 'node:fs';
import http from 'node:http';
import net from 'node:net';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, describe, it, expect } from 'vitest';
import { enviarSoap } from './soap';
import { elemento, texto } from './xml';

const fixture = (r: string) => fs.readFileSync(path.join(__dirname, '__fixtures__', r), 'utf8');
const cierres: (() => void)[] = [];
afterEach(() => cierres.splice(0).forEach((c) => c()));

async function servidor(atender: http.RequestListener): Promise<string> {
  const s = http.createServer(atender);
  await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
  cierres.push(() => { s.closeAllConnections(); s.close(); });
  return `http://127.0.0.1:${(s.address() as AddressInfo).port}/`;
}
const pedir = (url: string, extra: Partial<Parameters<typeof enviarSoap>[0]> = {}) =>
  enviarSoap({ url, accion: 'urn:X', cuerpo: elemento('X', 'tok3n'), timeoutMs: 2000, ...extra });

describe('transporte SOAP', () => {
  it('manda un sobre SOAP 1.1 y devuelve lo que viene en el Body (respuesta real de FEDummy)', async () => {
    let visto: { cabeceras: http.IncomingHttpHeaders; cuerpo: string } | undefined;
    const url = await servidor((req, res) => {
      let cuerpo = '';
      req.on('data', (d) => { cuerpo += d; }).on('end', () => { visto = { cabeceras: req.headers, cuerpo }; res.end(fixture('grabado/fedummy.xml')); });
    });
    const r = await pedir(url);
    expect(r.nombre).toBe('FEDummyResponse');
    expect(texto(r, 'FEDummyResult', 'AppServer')).toBe('OK');
    expect(visto!.cabeceras['soapaction']).toBe('"urn:X"');
    expect(visto!.cabeceras['content-type']).toBe('text/xml; charset=utf-8');
    expect(visto!.cuerpo).toContain('<soap:Body><X>tok3n</X></soap:Body>');
  });

  it('un Fault con HTTP 500 sale clasificado (respuesta real de WSAA)', async () => {
    const url = await servidor((_q, res) => { res.statusCode = 500; res.end(fixture('grabado/fault-cms-bad.xml')); });
    await expect(pedir(url)).rejects.toMatchObject({ categoria: 'configuracion', codigo: 'cms.bad', message: 'ARCA_cms.bad: El CMS no es valido' });
  });

  it.each([['fault-cert-untrusted', 'cms.cert.untrusted'], ['fault-firma-invalida', 'cms.sign.invalid']])('%s (respuesta real) frena los pedidos', async (n, codigo) => {
    const url = await servidor((_q, res) => { res.statusCode = 500; res.end(fixture(`grabado/${n}.xml`)); });
    await expect(pedir(url)).rejects.toMatchObject({ categoria: 'configuracion', codigo });
  });

  it('un Fault del servidor SOAP es de resultado desconocido; uno por pedido mal armado, no', async () => {
    const fault = (c: string) => `<soap:Envelope xmlns:soap="u"><soap:Body><soap:Fault><faultcode>soap:${c}</faultcode><faultstring>falló tok3n</faultstring></soap:Fault></soap:Body></soap:Envelope>`;
    const s = await servidor((_q, res) => { res.statusCode = 500; res.end(fault('Server')); });
    const c = await servidor((_q, res) => { res.statusCode = 500; res.end(fault('Client')); });
    await expect(pedir(s, { secretos: ['tok3n'] })).rejects.toMatchObject({ categoria: 'desconocido', message: 'ARCA_Server: falló [oculto]' });
    await expect(pedir(c)).rejects.toMatchObject({ categoria: 'configuracion' });
  });

  it('si no llega a conectarse, el pedido no salió: sin_conexion', async () => {
    const s = net.createServer();
    await new Promise<void>((r) => s.listen(0, '127.0.0.1', r));
    const { port } = s.address() as AddressInfo;
    await new Promise((r) => s.close(r));
    await expect(pedir(`http://127.0.0.1:${port}/`)).rejects.toMatchObject({ categoria: 'sin_conexion' });
  });

  it('si se corta o no contesta después de conectarse, el resultado es desconocido', async () => {
    const corta = await servidor((req) => { req.resume().on('end', () => req.socket.destroy()); });
    await expect(pedir(corta)).rejects.toMatchObject({ categoria: 'desconocido' });
    const mitad = await servidor((_q, res) => { res.writeHead(200, { 'content-length': '500' }); res.write('<a>'); setTimeout(() => res.destroy(), 20); });
    await expect(pedir(mitad)).rejects.toMatchObject({ categoria: 'desconocido' });
    const muda = await servidor(() => undefined);
    await expect(pedir(muda, { timeoutMs: 100 })).rejects.toMatchObject({ categoria: 'desconocido', codigo: 'TIEMPO_AGOTADO' });
  });

  it('el tiempo de espera es total: una respuesta por goteo no lo estira', async () => {
    const url = await servidor((_q, res) => { const t = setInterval(() => res.write(' '), 20); res.on('close', () => clearInterval(t)); });
    const desde = Date.now();
    await expect(pedir(url, { timeoutMs: 200 })).rejects.toMatchObject({ codigo: 'TIEMPO_AGOTADO' });
    expect(Date.now() - desde).toBeLessThan(1500);
  });

  it('una respuesta que no es SOAP es de resultado desconocido', async () => {
    const url = await servidor((_q, res) => { res.statusCode = 503; res.end('<html><body>Service Unavailable'); });
    await expect(pedir(url)).rejects.toMatchObject({ categoria: 'desconocido', codigo: 'RESPUESTA_INVALIDA' });
  });

  it('sin TLS solo habla con esta misma PC', async () => {
    await expect(pedir('http://wswhomo.afip.gov.ar/')).rejects.toThrow('ARCA_URL_INSEGURA');
  });

  it('en los tests, salir a internet falla', async () => {
    await expect(pedir('https://wswhomo.afip.gov.ar/wsfev1/service.asmx')).rejects.toThrow(/TEST_SIN_RED/);
  });
});
