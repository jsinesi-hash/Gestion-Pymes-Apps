import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import JSZip from 'jszip';
import Database from 'better-sqlite3';
import { drizzle } from 'drizzle-orm/better-sqlite3';
import { migrate } from 'drizzle-orm/better-sqlite3/migrator';
import {
  backupDefinirClaveHandler, backupEstadoClaveHandler, backupQuitarClaveHandler, clearSession, configurarCifradoBackup, crearBackup,
  ejecutarRestoreAtomico, listarBackups, registroErrores, runSeed, triggerAutoBackup, validarBackup, type AlmacenClaveBackup,
} from '@core/main';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, loginAsOperador } from '../../ipc/__tests__/helpers';

// ADR-168: con contraseña definida toda copia sale cifrada y se abre con la contraseña o el código de rescate.
// Cada contraseña que se prueba cuesta un scrypt lento a propósito.
vi.setConfig({ testTimeout: 30_000 });
const CLAVE = 'Clave-2026';
const migraciones = path.join(__dirname, '../../db/migrations');

let dir: string;
let guardada: ReturnType<AlmacenClaveBackup['leer']>;
let ilegible: boolean;
let db: ReturnType<typeof setupDb>;

beforeEach(() => {
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'fbk-clave-'));
  guardada = null;
  ilegible = false;
  configurarCifradoBackup({
    leer: () => { if (ilegible) throw new Error('otro usuario de Windows'); return guardada; },
    guardar: (l) => { guardada = l; ilegible = false; },
    borrar: () => { guardada = null; },
  });
  db = setupDb();
  loginAsAdmin(db);
});
afterEach(() => {
  configurarCifradoBackup(null);
  clearSession();
  fs.rmSync(dir, { recursive: true, force: true });
});

const copiar = (extra: { sinCifrarSiIlegible?: boolean } = {}, base = db) =>
  crearBackup({ db: base, destino: dir, tipo: 'manual', appVersion: '1.0.0', sucursalId: 's1', ...extra });
const abrirZip = (ruta: string) => JSZip.loadAsync(fs.readFileSync(ruta));

describe('backup con contraseña', () => {
  it('la copia no lleva la base a la vista y solo valida con la contraseña o el código', async () => {
    const { codigoRescate } = backupDefinirClaveHandler(db, { nueva: CLAVE });
    const ruta = await copiar();
    const zip = await abrirZip(ruta);
    expect(Object.keys(zip.files).sort()).toEqual(['checksums.sha256', 'cifrado.json', 'data.enc', 'manifest.json']);
    expect((await zip.file('data.enc')!.async('nodebuffer')).includes('SQLite format 3')).toBe(false);
    expect((await listarBackups(dir))[0]!.cifrado).toBe(true);

    expect((await validarBackup(db, { ruta })).error).toMatch(/Ingresá la contraseña o el código/);
    expect((await validarBackup(db, { ruta, password: 'Otra-2026' })).error).toMatch(/no son los de este backup/);
    expect((await validarBackup(db, { ruta, password: CLAVE })).ok).toBe(true);
    const conCodigo = await validarBackup(db, { ruta, password: codigoRescate });
    expect(conCodigo.ok).toBe(true);
    expect(conCodigo).not.toHaveProperty('base');
  });

  it('se restaura en otra base con el código, y el respaldo previo también sale cifrado', async () => {
    const { codigoRescate } = backupDefinirClaveHandler(db, { nueva: CLAVE });
    db.insert(schema.marca).values({
      id: 'm-1', nombre: 'Marca de prueba', activo: true, version: 1, origin_id: 't', sync_state: 'pending', updated_at: new Date(), fecha_creacion: new Date(),
      usuario_creacion_id: db.select().from(schema.usuario).get()!.id,
    } as never).run();
    const ruta = await copiar();

    const dbPath = path.join(dir, 'destino.db');
    const otra = drizzle(new Database(dbPath), { schema });
    migrate(otra, { migrationsFolder: migraciones });
    runSeed(otra as never, { permisos: [], operador: [] });
    const previo = path.join(dir, 'previo');
    fs.mkdirSync(previo);
    const opts = { db: otra as never, dbPath, fbkPath: ruta, usuarioId: 'u', migrationsFolder: migraciones, preRestoreDestino: previo, confirmarSinFirma: true };
    await expect(ejecutarRestoreAtomico({ ...opts, password: 'Otra-2026' })).rejects.toThrow(/no son los de este backup/);
    await ejecutarRestoreAtomico({ ...opts, password: codigoRescate });

    const restaurada = new Database(dbPath, { readonly: true });
    expect(restaurada.prepare("SELECT nombre FROM marca WHERE id = 'm-1'").get()).toEqual({ nombre: 'Marca de prueba' });
    restaurada.close();
    expect((await listarBackups(previo)).map((b) => b.cifrado)).toEqual([true]);
  });

  it('una copia vieja sin cifrar se sigue validando con la contraseña ya definida', async () => {
    const vieja = await copiar();
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    expect((await validarBackup(db, { ruta: vieja })).ok).toBe(true);
  });

  it('si alguien cambia el manifest de una copia cifrada, no abre', async () => {
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    const ruta = await copiar();
    const zip = await abrirZip(ruta);
    const m = JSON.parse(await zip.file('manifest.json')!.async('string'));
    zip.file('manifest.json', JSON.stringify({ ...m, created_at: '2020-01-01' }));
    zip.remove('firma.json');
    fs.writeFileSync(ruta, await zip.generateAsync({ type: 'nodebuffer' }));
    expect((await validarBackup(db, { ruta, password: CLAVE })).ok).toBe(false);
  });
});

describe('definir, cambiar y quitar', () => {
  it('sin contraseña las copias salen como siempre', async () => {
    expect(backupEstadoClaveHandler(db)).toEqual({ estado: 'sin_clave', creada: null });
    expect((await abrirZip(await copiar())).file('ferreteria.db')).not.toBeNull();
  });

  it('cambiarla o quitarla pide la actual o el código', () => {
    const { codigoRescate } = backupDefinirClaveHandler(db, { nueva: CLAVE });
    expect(backupEstadoClaveHandler(db).estado).toBe('activa');
    expect(() => backupDefinirClaveHandler(db, { nueva: 'Nueva-2027' })).toThrow('CLAVE_BACKUP_INCORRECTA');
    expect(() => backupQuitarClaveHandler(db, { actual: 'x' })).toThrow('CLAVE_BACKUP_INCORRECTA');
    const segundo = backupDefinirClaveHandler(db, { nueva: 'Nueva-2027', actual: codigoRescate });
    expect(segundo.codigoRescate).not.toBe(codigoRescate);
    backupQuitarClaveHandler(db, { actual: 'Nueva-2027' });
    expect(backupEstadoClaveHandler(db).estado).toBe('sin_clave');
  });

  it('después de cambiarla, una copia anterior abre con la contraseña que tenía', async () => {
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    const ruta = await copiar();
    backupDefinirClaveHandler(db, { nueva: 'Nueva-2027', actual: CLAVE });
    expect((await validarBackup(db, { ruta, password: CLAVE })).ok).toBe(true);
    expect((await validarBackup(db, { ruta, password: 'Nueva-2027' })).ok).toBe(false);
  });

  it('rechaza una contraseña débil y a quien no tiene backup.crear', () => {
    expect(() => backupDefinirClaveHandler(db, { nueva: 'corta' })).toThrow('PASSWORD_DEBIL');
    loginAsOperador(db);
    expect(() => backupDefinirClaveHandler(db, { nueva: CLAVE })).toThrow('FORBIDDEN');
    expect(() => backupQuitarClaveHandler(db, {})).toThrow('FORBIDDEN');
  });
});

describe('cuando la clave no se puede leer', () => {
  it('no hace la copia manual ni la automática, y la automática queda en los errores del sistema', async () => {
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    ilegible = true;
    expect(backupEstadoClaveHandler(db).estado).toBe('ilegible');
    await expect(copiar()).rejects.toThrow('CLAVE_BACKUP_ILEGIBLE');
    const consola = vi.spyOn(console, 'error').mockImplementation(() => {});
    registroErrores.limpiar();
    await triggerAutoBackup(db, { appVersion: '1.0.0', sucursalId: 's1', destino: dir });
    consola.mockRestore();
    expect(fs.readdirSync(dir)).toEqual([]);
    expect(registroErrores.listar()[0]).toMatchObject({ origen: 'tarea:backup-auto', mensaje: 'CLAVE_BACKUP_ILEGIBLE' });
  });

  it('en una PC nueva (la base dice que hay contraseña y la clave no está) tampoco sale sin cifrar', async () => {
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    guardada = null;
    expect(backupEstadoClaveHandler(db).estado).toBe('ilegible');
    await expect(copiar()).rejects.toThrow('CLAVE_BACKUP_ILEGIBLE');
    backupDefinirClaveHandler(db, { nueva: 'Nueva-2027' });
    expect((await validarBackup(db, { ruta: await copiar(), password: 'Nueva-2027' })).ok).toBe(true);
  });

  it('las copias locales de seguridad salen sin cifrar para no trabar el arranque', async () => {
    backupDefinirClaveHandler(db, { nueva: CLAVE });
    ilegible = true;
    expect((await abrirZip(await copiar({ sinCifrarSiIlegible: true }))).file('ferreteria.db')).not.toBeNull();
  });
});
