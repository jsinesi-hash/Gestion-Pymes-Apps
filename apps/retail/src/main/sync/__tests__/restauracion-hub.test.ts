import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import Database from 'better-sqlite3';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type https from 'node:https';
import { is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { columnasQueNoViajan } from '@core/db';
import {
  abrirAlmacenHub, abrirCoordinacion, abrirTerminales, aplicarRestauracionPendiente, crearServidorHub, generarCertificado,
  PROTOCOLO_VERSION, respaldarHub, restaurarRespaldo, versionEsquema,
  type AlmacenHubSqlite,
} from '@core/hub';
import { crearSyncTerminal, setModoTerminal, setOriginId, type SyncTerminal } from '@core/main';
import * as schema from '../../db/schema';
import { registroSyncRetail } from '../../db/registro-sync';
import { setupDb, loginAsAdmin, clearSession } from '../../ipc/__tests__/helpers';
import { runCatalogSeed } from '../../catalog/seed';
import { marcaCreateHandler } from '../../ipc/marca';
import { opcionesSyncRetail } from '../proyecciones';

// ADR-160 (época del hub): se restaura el hub desde una copia anterior. Cada caja, al volver a conectarse, ve otra
// época, reenvía todo lo que tiene (cada fila con su caja de origen) y lleva su cursor al punto de la copia: lo que
// la copia no tenía vuelve al hub (también lo de la otra caja, que estaba apagada) y nadie se saltea cambios nuevos.
type Db = ReturnType<typeof setupDb>;
const registro = registroSyncRetail();
const MIGRACIONES = path.resolve(__dirname, '../../db/migrations');
const tablasSync = Object.entries(registro).filter(([, e]) => e.tipo !== 'local').map(([t]) => t).sort();
const COLUMNAS = new Map(Object.values(schema).filter((v) => is(v, SQLiteTable))
  .map((v) => getTableConfig(v as SQLiteTable)).map((c) => [c.name, c.columns.map((col) => col.name)]));

function filas(sqlite: Database.Database, tabla: string): Record<string, unknown>[] {
  const noViajan = columnasQueNoViajan(registro[tabla]!);
  const cols = COLUMNAS.get(tabla)!.filter((c) => !noViajan.has(c) && c !== 'sync_state');
  const lista = sqlite.prepare(`select ${cols.map((c) => `"${c}"`).join(', ')} from "${tabla}" order by id`).all() as Record<string, unknown>[];
  // En tablas con saldos proyectados, mover el saldo sube versión y hora localmente sin encolar (ADR-151).
  if ((registro[tabla]!.proyectadas ?? []).length === 0) return lista;
  return lista.map(({ version: _v, updated_at: _u, ...resto }) => resto);
}
const marcas = (sqlite: Database.Database) =>
  (sqlite.prepare('select nombre from marca order by nombre').all() as { nombre: string }[]).map((m) => m.nombre);

describe('restauración del hub (época): las cajas se recuperan solas', () => {
  let a: Db;
  let b: Db;
  let dirHub: string;
  let hubSqlite: Database.Database;
  let almacen: AlmacenHubSqlite;
  let server: https.Server;
  let puerto = 0;
  let syncA: SyncTerminal;
  let syncB: SyncTerminal;
  let copia = '';
  const carpetas: string[] = [];
  const cert = generarCertificado({ nombre: 'hub-retail', dias: 30 });
  const versiones = { protocolo: PROTOCOLO_VERSION, esquema: versionEsquema(MIGRACIONES) };

  const sqliteDe = (db: Db) => db.$client as Database.Database;
  function como<T>(origen: string, fn: () => T): T {
    setOriginId(origen);
    try { return fn(); } finally { setOriginId('C1'); }
  }
  const tmp = (prefijo: string) => { const d = fs.mkdtempSync(path.join(os.tmpdir(), prefijo)); carpetas.push(d); return d; };

  async function levantarHub(): Promise<void> {
    hubSqlite = new Database(path.join(dirHub, 'hub.db'));
    almacen = abrirAlmacenHub(hubSqlite, { schema, registro, migracionesApp: MIGRACIONES });
    // Lo que hace el hub al abrir la base después de `restaurar-backup` (época nueva y traspaso).
    aplicarRestauracionPendiente(hubSqlite, almacen, dirHub);
    server = crearServidorHub({ almacen, terminales: abrirTerminales(hubSqlite), coordinacion: abrirCoordinacion(hubSqlite), tls: cert, versiones });
    await new Promise<void>((r) => server.listen(puerto, '127.0.0.1', r));
    puerto = (server.address() as AddressInfo).port;
  }
  async function bajarHub(): Promise<void> {
    await new Promise<void>((r) => server.close(() => r()));
    hubSqlite.close();
  }

  beforeAll(async () => {
    setOriginId('C1');
    a = setupDb();
    runCatalogSeed(a);
    clearSession();
    loginAsAdmin(a);
    dirHub = tmp('restauracion-hub-');
    await levantarHub();
    const url = `127.0.0.1:${puerto}`;
    const terminal = (db: Db): SyncTerminal =>
      crearSyncTerminal(db as never, opcionesSyncRetail(db, { migrationsFolder: MIGRACIONES, carpetaDatos: tmp('restauracion-caja-') }), {
        safeStorage: { isEncryptionAvailable: () => true, encryptString: (t) => Buffer.from(t), decryptString: (x) => x.toString() },
        respaldar: async () => undefined,
        programar: () => ({ detener() {} }), // el test sincroniza a mano
      });
    syncA = terminal(a);
    const { huella } = await syncA.sondear(url);
    const codigo = () => abrirTerminales(hubSqlite).generarCodigo().codigo;
    await syncA.emparejar({ url, codigo: codigo(), huella });
    setModoTerminal('standalone');
    b = setupDb();
    runCatalogSeed(b);
    syncB = terminal(b);
    await syncB.emparejar({ url, codigo: codigo(), huella });
    loginAsAdmin(a);
  });
  afterAll(async () => {
    for (const s of [syncA, syncB]) s?.detener();
    if (server?.listening) await bajarHub();
    setOriginId('C1');
    setModoTerminal('standalone');
    for (const d of carpetas) fs.rmSync(d, { recursive: true, force: true });
  });

  it('después de la copia las dos cajas trabajan; el hub se restaura y vuelve todo, sin saltearse lo nuevo', async () => {
    marcaCreateHandler(a, { nombre: 'Antes de la copia' });
    await syncA.sincronizarAhora();
    await syncB.sincronizarAhora();
    copia = await respaldarHub(hubSqlite, dirHub);

    // Después de la copia: una marca en cada caja; A también ve la de B.
    marcaCreateHandler(a, { nombre: 'Solo de A' });
    await syncA.sincronizarAhora();
    como('C2', () => marcaCreateHandler(b, { nombre: 'Solo de B' }));
    await syncB.sincronizarAhora();
    await syncA.sincronizarAhora();
    const cursorA = syncA.estado().sync!.cursor;

    // Se restaura la copia con el hub detenido y se vuelve a iniciar: la base vuelve atrás y cambia de época.
    await bajarHub();
    await restaurarRespaldo(dirHub, copia, { puerto });
    await levantarHub();
    expect(marcas(hubSqlite)).not.toContain('Solo de A');
    const { cursor_al_restaurar } = almacen.epoca();
    expect(cursor_al_restaurar).toBeLessThan(cursorA);

    // Con A apagada, B se conecta: reenvía todo lo que tiene (también lo de A) y baja a partir de la copia.
    await syncB.sincronizarAhora();
    expect(syncB.estado().sync).toMatchObject({ cursor: almacen.ultimoCursor(), ultimoError: null });
    expect(syncB.estado().sync!.ultimaRecuperacionMs).not.toBeNull();
    expect(marcas(hubSqlite)).toEqual(expect.arrayContaining(['Antes de la copia', 'Solo de A', 'Solo de B']));

    // B sigue trabajando; después A se conecta, se recupera y ve lo nuevo de B aunque su cursor viejo era mayor.
    como('C2', () => marcaCreateHandler(b, { nombre: 'Nueva de B' }));
    await syncB.sincronizarAhora();
    await syncA.sincronizarAhora();
    expect(marcas(sqliteDe(a))).toContain('Nueva de B');
    await syncB.sincronizarAhora();

    // Las tres bases coinciden, y el hub no anotó conflictos por las versiones que las cajas ya tenían.
    for (const t of tablasSync) {
      expect(filas(sqliteDe(a), t), t).toEqual(filas(hubSqlite, t));
      expect(filas(sqliteDe(b), t), t).toEqual(filas(hubSqlite, t));
    }
    expect(almacen.conflictos()).toEqual([]);

    // La recuperación no se repite en la próxima sincronización.
    const hecha = syncA.estado().sync!.ultimaRecuperacionMs;
    await syncA.sincronizarAhora();
    expect(syncA.estado().sync!.ultimaRecuperacionMs).toBe(hecha);
  });
});
