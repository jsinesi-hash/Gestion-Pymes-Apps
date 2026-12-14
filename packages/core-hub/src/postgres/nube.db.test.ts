import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import https from 'node:https';
import type { AddressInfo } from 'node:net';
import { PGlite } from '@electric-sql/pglite';
import { generarCertificado } from '../certificado';
import { crearServidorHub } from '../servidor';
import { clienteSobreConexion } from './cliente';
import { abrirHubNube, type HubNube } from './nube';
import { ejecutarComandoNube } from './comandos-nube';
import { esquemaPrueba, registroPrueba } from '../__fixtures__/esquema';
import { MIGRACIONES_PRUEBA } from '../__fixtures__/motores';

// F4 PR3 (ADR-161 §2 y §4): un hub en la nube atiende varios negocios, cada uno en su esquema de Postgres. Las cajas de
// cada negocio usan `/n/<negocio>/v1/...`; un negocio no ve los datos de otro, ni con una credencial cruzada, y uno
// inexistente o dado de baja responde igual que una credencial mala.
const VERSIONES = { protocolo: 3, esquema: 1 };
type Resp = { status: number; body: Record<string, unknown> };

describe('hub en la nube con varios negocios', () => {
  const cert = generarCertificado({ nombre: 'hub-nube', dias: 30 });
  let pg: PGlite;
  let nube: HubNube;
  let server: https.Server;
  let base = '';
  const salida: string[] = [];

  function pedir(metodo: string, ruta: string, credencial?: string, cuerpo?: unknown): Promise<Resp> {
    const datos = cuerpo === undefined ? undefined : JSON.stringify(cuerpo);
    return new Promise((resolve, reject) => {
      const req = https.request(`${base}${ruta}`, {
        method: metodo, agent: false, ca: cert.certPem,
        checkServerIdentity: (_h, c) => (c.fingerprint256 === cert.huella ? undefined : new Error('HUELLA_DISTINTA')),
        headers: {
          'content-type': 'application/json', 'x-protocolo': String(VERSIONES.protocolo), 'x-esquema': String(VERSIONES.esquema),
          ...(credencial ? { authorization: `Bearer ${credencial}` } : {}),
        },
      }, (res) => {
        let s = '';
        res.on('data', (d) => { s += d; });
        res.on('end', () => resolve({ status: res.statusCode!, body: s ? JSON.parse(s) : {} }));
      });
      req.on('error', reject);
      if (datos !== undefined) req.write(datos);
      req.end();
    });
  }
  const marca = (id: string, nombre: string) =>
    ({ tabla: 'marca', fila: { id, nombre, activo: 1, version: 1, origin_id: 'C1', sync_state: 'pending', updated_at: 100 } });
  const comando = (...argv: string[]) => ejecutarComandoNube(argv, { nube, escribir: (l) => salida.push(l), url: 'https://nube.example:7443' });
  const codigoDe = (lineas: string[]) => /([A-Z2-9]{4}-[A-Z2-9]{4})/.exec(lineas.join('\n'))![1]!;

  beforeAll(async () => {
    pg = new PGlite();
    nube = await abrirHubNube(clienteSobreConexion(pg), { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA });
    server = crearServidorHub({ negocio: (id) => nube.servicios(id), tls: cert, versiones: VERSIONES, maxPedidosPorSegundo: 40 });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `https://127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    await new Promise<void>((r) => server.close(() => r()));
    await pg.close();
  });

  it('dos negocios dados de alta por comando, cada uno con sus cajas y sus datos', async () => {
    salida.length = 0;
    await comando('alta-negocio', 'ferreteria-lopez', 'Ferretería', 'López');
    expect(salida.join('\n')).toContain('https://nube.example:7443/n/ferreteria-lopez');
    const codigoA = codigoDe(salida);
    salida.length = 0;
    await comando('alta-negocio', 'heladeria-sol', 'Heladería Sol');
    const codigoB = codigoDe(salida);
    await expect(comando('alta-negocio', 'ferreteria-lopez', 'Otra')).rejects.toThrow('NEGOCIO_EXISTENTE');
    await expect(comando('alta-negocio', 'Con Espacios', 'X')).rejects.toThrow('NEGOCIO_INVALIDO');

    // Cada negocio empareja su primera caja: las dos son C1, cada una en su negocio.
    const a = await pedir('POST', '/n/ferreteria-lopez/v1/emparejar', undefined, { codigo: codigoA, nombre: 'Caja A' });
    const b = await pedir('POST', '/n/heladeria-sol/v1/emparejar', undefined, { codigo: codigoB, nombre: 'Caja B' });
    expect([a.body['origin_id'], b.body['origin_id']]).toEqual(['C1', 'C1']);
    const credA = String(a.body['credencial']);
    const credB = String(b.body['credencial']);
    // El código de un negocio no sirve en otro.
    salida.length = 0;
    await comando('codigo', 'ferreteria-lopez');
    expect((await pedir('POST', '/n/heladeria-sol/v1/emparejar', undefined, { codigo: codigoDe(salida), nombre: 'X' })).status).toBe(422);

    // Lo que sube una caja solo lo ve su negocio.
    expect((await pedir('POST', '/n/ferreteria-lopez/v1/push', credA, { cambios: [marca('m1', 'Stanley')] })).body).toMatchObject({ resultados: [{ estado: 'aplicado' }] });
    expect((await pedir('POST', '/n/heladeria-sol/v1/push', credB, { cambios: [marca('m1', 'Frutilla')] })).body).toMatchObject({ resultados: [{ estado: 'aplicado' }] });
    const pullA = await pedir('GET', '/n/ferreteria-lopez/v1/pull?desde=0', credA);
    const pullB = await pedir('GET', '/n/heladeria-sol/v1/pull?desde=0', credB);
    expect((pullA.body['cambios'] as { fila: { nombre: string } }[]).map((c) => c.fila.nombre)).toEqual(['Stanley']);
    expect((pullB.body['cambios'] as { fila: { nombre: string } }[]).map((c) => c.fila.nombre)).toEqual(['Frutilla']);
    // Cada negocio tiene su época.
    expect(pullA.body['epoca']).not.toBe(pullB.body['epoca']);

    // Una credencial de un negocio no sirve en otro.
    expect((await pedir('GET', '/n/heladeria-sol/v1/pull?desde=0', credA)).status).toBe(401);
  });

  it('un negocio inexistente o dado de baja responde como una credencial mala; sin prefijo no hay hub', async () => {
    const otra = await pedir('GET', '/n/no-existe/v1/estado', 'x');
    expect(otra).toMatchObject({ status: 401, body: { error: 'NO_AUTORIZADO' } });
    expect((await pedir('GET', '/v1/estado', 'x')).status).toBe(404);

    salida.length = 0;
    await comando('alta-negocio', 'kiosco-ana', 'Kiosco Ana');
    const r = await pedir('POST', '/n/kiosco-ana/v1/emparejar', undefined, { codigo: codigoDe(salida), nombre: 'Caja' });
    const cred = String(r.body['credencial']);
    expect((await pedir('GET', '/n/kiosco-ana/v1/estado', cred)).status).toBe(200);
    await comando('baja-negocio', 'kiosco-ana');
    expect((await pedir('GET', '/n/kiosco-ana/v1/estado', cred))).toMatchObject({ status: 401, body: { error: 'NO_AUTORIZADO' } });
    salida.length = 0;
    await comando('negocios');
    expect(salida.join('\n')).toMatch(/kiosco-ana\tKiosco Ana\tbaja/);
    expect(salida.join('\n')).toMatch(/ferreteria-lopez\tFerretería López\tactivo/);
  });

  it('comandos por negocio: cajas, revocar y época nueva', async () => {
    salida.length = 0;
    await comando('terminales', 'ferreteria-lopez');
    expect(salida.join('\n')).toMatch(/^C1\tCaja A\túltimo contacto/m);
    await comando('revocar', 'ferreteria-lopez', 'C1');
    salida.length = 0;
    await comando('terminales', 'ferreteria-lopez');
    expect(salida.join('\n')).toMatch(/^C1\tCaja A\trevocada/m);
    const antes = (await (await nube.servicios('heladeria-sol'))!.almacen.epoca()).epoca;
    await comando('nueva-epoca', 'heladeria-sol');
    expect((await (await nube.servicios('heladeria-sol'))!.almacen.epoca()).epoca).not.toBe(antes);
    await expect(comando('codigo', 'no-existe')).rejects.toThrow('NEGOCIO_INEXISTENTE');
    await expect(comando('inventado')).rejects.toThrow('COMANDO_DESCONOCIDO');
  });

  it('corta los pedidos que superan el límite por segundo de una dirección', async () => {
    const r = await Promise.all(Array.from({ length: 60 }, () => pedir('GET', '/n/no-existe/v1/estado', 'x')));
    expect(r.some((x) => x.status === 429 && x.body['error'] === 'DEMASIADOS_PEDIDOS')).toBe(true);
  });
});
