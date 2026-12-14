import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type https from 'node:https';
import { PGlite } from '@electric-sql/pglite';
import {
  abrirHubNube, clienteSobreConexion, crearServidorHub, ejecutarComandoNube, generarCertificado,
  PROTOCOLO_VERSION, versionEsquema, type HubNube,
} from '@core/hub';
import { crearSyncTerminal, setModoTerminal, setOriginId, type SyncTerminal } from '@core/main';
import * as schema from '../../db/schema';
import { registroSyncRetail } from '../../db/registro-sync';
import { setupDb, loginAsAdmin, clearSession } from '../../ipc/__tests__/helpers';
import { runCatalogSeed } from '../../catalog/seed';
import { marcaCreateHandler } from '../../ipc/marca';
import { opcionesSyncRetail } from '../proyecciones';

// F4 PR3 (ADR-161): cajas de Retail contra el hub en la nube (Postgres en PGlite), con la URL del negocio
// (`/n/<negocio>`). La primera sube su base como semilla, la segunda baja el snapshot y un cambio de una llega a la otra.
// Un segundo negocio en el mismo hub no ve nada del primero.
type Db = ReturnType<typeof setupDb>;
const registro = registroSyncRetail();
const MIGRACIONES = path.resolve(__dirname, '../../db/migrations');

describe('cajas de Retail contra el hub en la nube', () => {
  const cert = generarCertificado({ nombre: 'hub-nube', dias: 30 });
  const versiones = { protocolo: PROTOCOLO_VERSION, esquema: versionEsquema(MIGRACIONES) };
  const carpetas: string[] = [];
  let pg: PGlite;
  let nube: HubNube;
  let server: https.Server;
  let a: Db;
  let b: Db;
  let syncA: SyncTerminal;
  let syncB: SyncTerminal;
  let base = '';

  const codigoDe = async (...argv: string[]) => {
    const salida: string[] = [];
    await ejecutarComandoNube(argv, { nube, escribir: (l) => salida.push(l) });
    return /([A-Z2-9]{4}-[A-Z2-9]{4})/.exec(salida.join('\n'))![1]!;
  };
  const terminal = (db: Db): SyncTerminal => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'nube-retail-'));
    carpetas.push(dir);
    return crearSyncTerminal(db as never, opcionesSyncRetail(db, { migrationsFolder: MIGRACIONES, carpetaDatos: dir }), {
      safeStorage: { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t), decryptString: (x) => x.toString() },
      respaldar: async () => undefined,
      programar: () => ({ detener() {} }),
    });
  };
  const marcas = (db: Db) => (db.$client.prepare("select nombre from marca where nombre like 'Nube%' order by nombre").all() as { nombre: string }[]).map((m) => m.nombre);

  beforeAll(async () => {
    pg = new PGlite();
    nube = await abrirHubNube(clienteSobreConexion(pg), { schema, registro, migracionesApp: MIGRACIONES });
    server = crearServidorHub({ negocio: (id) => nube.servicios(id), tls: cert, versiones });
    await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
    base = `127.0.0.1:${(server.address() as AddressInfo).port}`;
  });
  afterAll(async () => {
    for (const s of [syncA, syncB]) s?.detener();
    await new Promise<void>((r) => server.close(() => r()));
    await pg.close();
    setOriginId('C1');
    setModoTerminal('standalone');
    for (const d of carpetas) fs.rmSync(d, { recursive: true, force: true });
  });

  it('semilla, snapshot y sincronización a través de la URL del negocio', async () => {
    setOriginId('C1');
    a = setupDb();
    runCatalogSeed(a);
    clearSession();
    loginAsAdmin(a);
    const url = `${base}/n/ferreteria-lopez`;
    syncA = terminal(a);
    const { huella } = await syncA.sondear(url);
    expect(huella).toBe(cert.huella);
    const primero = await codigoDe('alta-negocio', 'ferreteria-lopez', 'Ferretería López');
    expect(await syncA.emparejar({ url, codigo: primero, huella })).toMatchObject({ origin_id: 'C1', arranque: 'semilla' });
    expect(syncA.estado().hub?.url).toBe(`https://${base}/n/ferreteria-lopez`);

    setModoTerminal('standalone');
    b = setupDb();
    runCatalogSeed(b);
    syncB = terminal(b);
    expect(await syncB.emparejar({ url, codigo: await codigoDe('codigo', 'ferreteria-lopez'), huella })).toMatchObject({ origin_id: 'C2', arranque: 'snapshot' });
    loginAsAdmin(a);

    marcaCreateHandler(a, { nombre: 'Nube A' });
    await syncA.sincronizarAhora();
    await syncB.sincronizarAhora();
    expect(marcas(b)).toEqual(['Nube A']);

    // Otro negocio en el mismo hub: su base está vacía, no tiene nada del primero.
    await codigoDe('alta-negocio', 'otro-negocio', 'Otro');
    const otro = await nube.servicios('otro-negocio');
    expect(await otro!.almacen.ultimoCursor()).toBe(0);
    expect((await (await nube.servicios('ferreteria-lopez'))!.almacen.ultimoCursor())).toBeGreaterThan(0);
  });
});
