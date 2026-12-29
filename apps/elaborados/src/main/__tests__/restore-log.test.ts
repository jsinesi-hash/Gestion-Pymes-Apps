import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import Database from 'better-sqlite3';
import { createDb, runMigrations } from '@core/db';
import { crearBackup, ejecutarRestoreAtomico } from '@core/main';
import * as schema from '../db/schema';
import { MIGRATIONS_DIR } from './helpers';

// ADR-022, ADR-169: la restauración anota quién, cuándo y desde qué archivo. El motor no se corta si no
// puede escribir, así que sin la tabla la app restauraba bien y no quedaba registro.
const MIGRACION = '0028_adr169_restore_log';

let dir: string;
beforeEach(() => { dir = fs.mkdtempSync(path.join(os.tmpdir(), 'restore-log-')); });
afterEach(() => {
  vi.restoreAllMocks();
  fs.rmSync(dir, { recursive: true, force: true });
});

function abrirBase(nombre: string, migraciones = MIGRATIONS_DIR) {
  const ruta = path.join(dir, nombre);
  const sqlite = new Database(ruta);
  const { db } = createDb(sqlite, schema);
  runMigrations(db, sqlite, migraciones);
  return { ruta, sqlite, db };
}

/** Las migraciones de la versión anterior a `restore_log`. */
function migracionesPrevias(): string {
  const destino = path.join(dir, 'migraciones-previas');
  fs.cpSync(MIGRATIONS_DIR, destino, { recursive: true });
  const ruta = path.join(destino, 'meta', '_journal.json');
  const journal = JSON.parse(fs.readFileSync(ruta, 'utf8')) as { entries: { tag: string }[] };
  const corte = journal.entries.findIndex((e) => e.tag === MIGRACION);
  expect(corte).toBeGreaterThan(0);
  fs.writeFileSync(ruta, JSON.stringify({ ...journal, entries: journal.entries.slice(0, corte) }));
  return destino;
}

const existeTabla = (sqlite: Database.Database) =>
  sqlite.prepare("SELECT 1 FROM sqlite_master WHERE type = 'table' AND name = 'restore_log'").get() !== undefined;

async function restaurar(origen: ReturnType<typeof abrirBase>) {
  const fbkPath = await crearBackup({ db: origen.db, destino: dir, tipo: 'manual', appVersion: '1.0.0', sucursalId: 's1' });
  origen.sqlite.close();
  const actual = abrirBase('actual.db');
  const errores = vi.spyOn(console, 'error').mockImplementation(() => {});
  await ejecutarRestoreAtomico({
    db: actual.db, dbPath: actual.ruta, fbkPath, usuarioId: 'u-supervisor', migrationsFolder: MIGRATIONS_DIR, confirmarSinFirma: true,
  });
  expect(errores).not.toHaveBeenCalled();

  const restaurada = new Database(actual.ruta, { readonly: true });
  try {
    return { fbkPath, filas: restaurada.prepare('SELECT * FROM restore_log').all() as Record<string, string>[] };
  } finally {
    restaurada.close();
  }
}

describe('registro de restauraciones en Elaborados', () => {
  it('las migraciones crean la tabla', () => {
    const { sqlite } = abrirBase('nueva.db');
    expect(existeTabla(sqlite)).toBe(true);
    sqlite.close();
  });

  it('una restauración deja su fila', async () => {
    const { fbkPath, filas } = await restaurar(abrirBase('origen.db'));
    expect(filas).toHaveLength(1);
    expect(filas[0]).toMatchObject({ usuario_id: 'u-supervisor', archivo_origen: fbkPath, resultado: 'exito', error_detalle: null });
    expect(Math.abs(Date.now() - Date.parse(filas[0]!.fecha!))).toBeLessThan(60_000);
    expect(JSON.parse(filas[0]!.manifest_backup!)).toMatchObject({ tipo: 'manual' });
  });

  it('restaurar una copia anterior a la tabla también la deja', async () => {
    const origen = abrirBase('origen.db', migracionesPrevias());
    expect(existeTabla(origen.sqlite)).toBe(false);
    const { filas } = await restaurar(origen);
    expect(filas).toHaveLength(1);
  });
});
