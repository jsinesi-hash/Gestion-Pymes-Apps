import { describe, it, expect, afterEach } from 'vitest';
import https from 'node:https';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { ejecutarHubNube, type OpcionesHubNube } from './nube-arranque';
import { esquemaPrueba, registroPrueba } from './__fixtures__/esquema';
import { MIGRACIONES_PRUEBA, poolSobre } from './__fixtures__/motores';

// F4 PR4 (ADR-161 §1): la línea de comandos del hub en la nube, con un pool de `pg` (acá, sobre PGlite). `iniciar` abre
// el servidor con `/v1/salud` para un monitor externo; los comandos del operador abren la base, corren y la cierran.
describe('línea de comandos del hub en la nube', () => {
  const limpiar: (() => Promise<void> | void)[] = [];
  afterEach(async () => { for (const f of limpiar.splice(0).reverse()) await f(); });

  function opciones(pg: PGlite, env: NodeJS.ProcessEnv = { DATABASE_URL: 'postgres://prueba' }): OpcionesHubNube & { salida: string[] } {
    const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-nube-'));
    limpiar.push(() => fs.rmSync(carpeta, { recursive: true, force: true }));
    const salida: string[] = [];
    return {
      nombre: 'hub-prueba-nube', app: 'prueba', schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA,
      carpeta, version: '9.9.9', crearPool: () => poolSobre(pg), env, escribir: (l) => salida.push(l), salida,
    };
  }
  const salud = (puerto: number, huella: string, cert: string) => new Promise<{ status: number; body: Record<string, unknown> }>((resolve, reject) => {
    https.get(`https://127.0.0.1:${puerto}/v1/salud`, {
      agent: false, ca: cert, checkServerIdentity: (_h, c) => (c.fingerprint256 === huella ? undefined : new Error('HUELLA_DISTINTA')),
    }, (res) => {
      let s = '';
      res.on('data', (d) => { s += d; });
      res.on('end', () => resolve({ status: res.statusCode!, body: JSON.parse(s) }));
    }).on('error', reject);
  });

  it('iniciar: abre el servidor con la salud a la vista, sin credencial', async () => {
    const pg = new PGlite();
    limpiar.push(() => pg.close());
    const o = opciones(pg);
    const h = (await ejecutarHubNube(['iniciar', '--puerto', '0', '--host', '127.0.0.1'], o))!;
    limpiar.push(() => h.cerrar());
    expect(o.salida.join('\n')).toMatch(/escuchando en https:\/\/127\.0\.0\.1:\d+/);
    const cert = fs.readFileSync(path.join(o.carpeta, 'hub-cert.pem'), 'utf8');
    expect(await salud(h.puerto, h.huella, cert)).toMatchObject({ status: 200, body: { estado: 'ok', version: '9.9.9', postgres: 'ok' } });
  });

  it('los comandos del operador abren la base, corren y la cierran; huella no necesita la base', async () => {
    const pg = new PGlite();
    limpiar.push(() => pg.close());
    const o = opciones(pg, { DATABASE_URL: 'postgres://prueba', GESTION_HUB_URL_PUBLICA: 'https://nube.example:7443' });
    await ejecutarHubNube(['alta-negocio', 'ferreteria-lopez', 'Ferretería López'], o);
    expect(o.salida.join('\n')).toContain('https://nube.example:7443/n/ferreteria-lopez');
    await ejecutarHubNube(['negocios'], o);
    expect(o.salida.join('\n')).toMatch(/ferreteria-lopez\tFerretería López\tactivo/);
    const sinBase = opciones(pg, {});
    await ejecutarHubNube(['huella'], sinBase);
    expect(sinBase.salida[0]).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
    await expect(ejecutarHubNube(['negocios'], sinBase)).rejects.toThrow('FALTA_DATABASE_URL');
    const destino = path.join(sinBase.carpeta, 'sistema');
    await ejecutarHubNube(['sistema', destino], sinBase);
    expect(fs.readdirSync(destino)).toContain('gestion-prueba-hub-nube.service');
  });
});
