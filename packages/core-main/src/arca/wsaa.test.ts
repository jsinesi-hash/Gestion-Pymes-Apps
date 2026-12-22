import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { certificadoDePrueba } from './simulador/certificado';
import { verificarCms } from './simulador/verificar-cms';
import type { TicketAcceso } from './tipos';
import { armarTra, crearAutenticador, type OpcionesAutenticador } from './wsaa';
import { leerXml, texto } from './xml';

const LOGIN = fs.readFileSync(path.join(__dirname, '__fixtures__/manual/login.xml'), 'utf8');
const TOKEN = 'VE9LRU4tREUtRUpFTVBMTw==';
const MIN = 60_000;
const par = certificadoDePrueba();
const fault = (c: string) => `<e:Envelope xmlns:e="u"><e:Body><e:Fault><faultcode>ns1:${c}</faultcode><faultstring>motivo</faultstring></e:Fault></e:Body></e:Envelope>`;

let respuestas: string[]; // las próximas; cuando se acaban, LOGIN
let pedidos: string[];
let reloj: number;
let guardado: TicketAcceso | null;
let url: string;
let server: http.Server;

beforeEach(async () => {
  respuestas = []; pedidos = []; guardado = null;
  reloj = Date.parse('2026-12-22T09:00:05-03:00');
  server = http.createServer((req, res) => {
    let c = '';
    req.on('data', (d) => { c += d; }).on('end', () => {
      pedidos.push(c);
      const r = respuestas.shift() ?? LOGIN;
      res.statusCode = r.includes('Fault') ? 500 : 200;
      res.end(r);
    });
  });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => { server.closeAllConnections(); server.close(); });

const crear = (extra: Partial<OpcionesAutenticador> = {}) => crearAutenticador({
  url, par, ventanaMs: 10 * MIN, ahora: () => reloj,
  almacen: { leer: () => guardado, guardar: (t) => { guardado = t; } }, ...extra,
});

describe('WSAA: ticket de acceso (referencia §3)', () => {
  it('arma el pedido con las fechas en hora argentina, diez minutos para cada lado y sin source ni destination', () => {
    const t = leerXml(armarTra('wsfe', Date.parse('2026-12-22T12:00:00.500Z')));
    expect(texto(t, 'header', 'generationTime')).toBe('2026-12-22T08:50:00.500-03:00');
    expect(texto(t, 'header', 'expirationTime')).toBe('2026-12-22T09:10:00.500-03:00');
    expect(Number(texto(t, 'header', 'uniqueId'))).toBeLessThan(2 ** 32);
    expect(texto(t, 'service')).toBe('wsfe');
    expect(t.hijos[0]!.hijos.map((h) => h.nombre)).toEqual(['uniqueId', 'generationTime', 'expirationTime']);
  });

  it('manda el pedido firmado y lee token, firma y vencimiento', async () => {
    const t = await crear().ticket();
    expect(t).toMatchObject({ token: TOKEN, sign: 'RklSTUEtREUtRUpFTVBMTw==', expira: Date.parse('2026-12-22T21:00:00-03:00') });
    const cms = texto(leerXml(pedidos[0]!), 'Body', 'loginCms', 'in0')!;
    expect(texto(leerXml(verificarCms(cms).contenido), 'service')).toBe('wsfe');
  });

  it('pide uno solo aunque lo necesiten varios a la vez, y lo reusa hasta diez minutos antes de vencer', async () => {
    const a = crear();
    await Promise.all([a.ticket(), a.ticket(), a.ticket()]);
    reloj = Date.parse('2026-12-22T20:49:00-03:00');
    await a.ticket();
    expect(pedidos).toHaveLength(1);
    reloj = Date.parse('2026-12-22T20:51:00-03:00');
    respuestas.push(LOGIN.replace('2026-12-22T21:00', '2026-12-23T09:00'));
    await a.ticket();
    expect(pedidos).toHaveLength(2);
  });

  it('después de reiniciar la app usa el guardado; con otro certificado, no', async () => {
    await crear().ticket();
    await crear().ticket();
    expect(pedidos).toHaveLength(1);
    await crear({ par: certificadoDePrueba() }).ticket();
    expect(pedidos).toHaveLength(2);
  });

  it('si no puede leer o guardar el ticket, igual lo devuelve y avisa', async () => {
    const avisos: unknown[] = [];
    const roto = () => { throw new Error('disco lleno'); };
    const t = await crear({ almacen: { leer: roto, guardar: roto }, alError: (e) => avisos.push(e) }).ticket();
    expect(t.token).toBe(TOKEN);
    expect(avisos).toHaveLength(2);
  });

  it('se puede renovar por adelantado; si falla, sigue con el que todavía sirve', async () => {
    const a = crear();
    await a.ticket();
    reloj = Date.parse('2026-12-22T20:15:00-03:00');
    respuestas.push(fault('wsaa.unavailable'));
    expect((await a.ticket(60 * MIN)).token).toBe(TOKEN);
    expect(pedidos).toHaveLength(2);
  });

  it.each([['wsaa.unavailable', MIN], ['coe.alreadyAuthenticated', 10 * MIN]])('ante %s no vuelve a pedir hasta que pasa la espera', async (codigo, espera) => {
    const a = crear();
    respuestas.push(fault(codigo));
    await expect(a.ticket()).rejects.toMatchObject({ codigo });
    a.olvidarError(); // no saltea las esperas que pide ARCA
    reloj += espera - 1;
    await expect(a.ticket()).rejects.toMatchObject({ codigo });
    expect(pedidos).toHaveLength(1);
    reloj += 1;
    await expect(a.ticket()).resolves.toMatchObject({ token: TOKEN });
  });

  it('un error de certificado o de reloj frena los pedidos hasta que alguien lo resuelve', async () => {
    const a = crear();
    respuestas.push(fault('cms.cert.expired'));
    await expect(a.ticket()).rejects.toMatchObject({ categoria: 'configuracion' });
    reloj += 24 * 60 * MIN;
    await expect(a.ticket()).rejects.toMatchObject({ codigo: 'cms.cert.expired' });
    expect(pedidos).toHaveLength(1);
    reloj -= 24 * 60 * MIN;
    a.olvidarError();
    await expect(a.ticket()).resolves.toBeTruthy();
  });

  it('sin conexión no espera: a ARCA no le llegó nada', async () => {
    const a = crear();
    const { port } = server.address() as AddressInfo;
    await new Promise((r) => server.close(r));
    await expect(a.ticket()).rejects.toMatchObject({ categoria: 'sin_conexion' });
    await new Promise<void>((r) => server.listen(port, '127.0.0.1', r));
    await expect(a.ticket()).resolves.toBeTruthy();
  });

  it('renovar descarta el ticket que ARCA no aceptó, pero no más de una vez por ventana', async () => {
    const a = crear();
    const viejo = await a.ticket();
    expect(await a.renovar(viejo)).toBeNull();
    reloj += 11 * MIN;
    respuestas.push(LOGIN.replace(TOKEN, 'T1RSTw=='));
    expect(await a.renovar(viejo)).toMatchObject({ token: 'T1RSTw==' });
    expect(await a.renovar(viejo)).toMatchObject({ token: 'T1RSTw==' }); // otro pedido que venía con el viejo
    expect(pedidos).toHaveLength(2);
  });

  it('una respuesta incompleta o ya vencida no se toma como ticket', async () => {
    respuestas.push(LOGIN.replace(TOKEN, ''));
    await expect(crear().ticket()).rejects.toMatchObject({ codigo: 'RESPUESTA_INVALIDA' });
    reloj = Date.parse('2026-12-23T09:00:00-03:00');
    await expect(crear().ticket()).rejects.toMatchObject({ categoria: 'reloj' });
    expect(guardado).toBeNull();
  });

  it('un par de claves equivocado se detecta al crear, sin llamar a ARCA', () => {
    expect(() => crear({ par: { certPem: par.certPem, keyPem: certificadoDePrueba().keyPem } })).toThrow('CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE');
  });
});
