import { describe, it, expect, afterAll, beforeAll, vi } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { IpcMain } from 'electron';
import {
  cajaAbrirHandler, clearSession, listarBackups, parametrosGetHandler, parametrosSetHandler, registerCajaHandlers,
} from '@core/main';
import { setupDb, loginAsAdmin } from './helpers';

// `parametros:set` ignora en silencio una clave que no está sembrada: la pantalla de backup decía
// «guardado» sin guardar, y el backup automático no corría (ADR-164). Las claves salen del código de
// la pantalla, así una opción nueva sin su migración rompe este test.
const PANTALLA = path.resolve(__dirname, '../../../../../packages/core-ui/src/views/config/ConfigBackupRestore.tsx');
const claves = [...new Set(
  [...fs.readFileSync(PANTALLA, 'utf8').matchAll(/parametros\.set\(\{\s*clave: '([^']+)'/g)].map((m) => m[1]!),
)];

/** Valores de fábrica, los mismos de Retail (migraciones 0006 y 0042). */
const DE_FABRICA: Record<string, string> = {
  backup_auto_habilitado: 'true',
  backup_destino_local: '',
  backup_incluir_certs: 'false',
  backup_retencion_cantidad: '10',
  backup_retencion_dias: '30',
  backup_retencion_piso: '3',
  backup_retencion_size_mb: '0',
};

describe('backup configurable en Elaborados', () => {
  const db = setupDb();
  const destino = fs.mkdtempSync(path.join(os.tmpdir(), 'elaborados-backup-'));
  beforeAll(() => { loginAsAdmin(db); });
  afterAll(() => {
    clearSession();
    fs.rmSync(destino, { recursive: true, force: true });
  });

  it('la pantalla escribe exactamente las claves sembradas', () => {
    // `backup_incluir_certs` quedó sembrada pero sin uso: la casilla se quitó (ADR-168).
    expect([...claves].sort()).toEqual(Object.keys(DE_FABRICA).filter((c) => c !== 'backup_incluir_certs').sort());
  });

  it.each(Object.entries(DE_FABRICA))('%s nace con el valor de fábrica', (clave, valor) => {
    expect(parametrosGetHandler(db, { clave })).toBe(valor);
  });

  it.each(claves)('%s se guarda y se relee', (clave) => {
    const original = parametrosGetHandler(db, { clave });
    parametrosSetHandler(db, { clave, valor: '7' });
    expect(parametrosGetHandler(db, { clave })).toBe('7');
    parametrosSetHandler(db, { clave, valor: original ?? '' });
  });

  it('con la carpeta guardada, cerrar la caja genera el backup automático', async () => {
    const canales = new Map<string, (e: unknown, p?: unknown) => Promise<unknown>>();
    registerCajaHandlers({ handle: (c: string, f: never) => canales.set(c, f) } as unknown as IpcMain, db);
    parametrosSetHandler(db, { clave: 'backup_destino_local', valor: destino });

    const caja = cajaAbrirHandler(db, { monto_inicial_centavos: 0 });
    await canales.get('caja:cerrar')!({}, { caja_id: caja.id, monto_contado_centavos: 0 });

    // El backup corre después de responder el cierre: no lo demora.
    await vi.waitFor(async () => {
      expect((await listarBackups(destino)).map((b) => b.tipo)).toEqual(['auto']);
    }, { timeout: 15_000, interval: 100 });
  }, 20_000);
});
