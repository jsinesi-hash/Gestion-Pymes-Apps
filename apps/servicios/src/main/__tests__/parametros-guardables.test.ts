import { describe, it, expect, afterAll } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import { clearSession, parametrosGetHandler, parametrosSetHandler } from '@core/main';
import { CLAVES_NEGOCIO_SERVICIOS } from '../db/claves-negocio';
import { setupDb, loginAsAdmin } from './helpers';

// `parametros:set` ignora en silencio una clave que no está sembrada: la pantalla diría «guardado» sin guardar.
// Las claves salen del código de las pantallas del core que muestra esta app.
const VISTAS = path.resolve(__dirname, '../../../../../packages/core-ui/src/views/config');
const claves = ['ConfigBackupRestore.tsx', 'ConfigSmtp.tsx'].flatMap((f) =>
  [...fs.readFileSync(path.join(VISTAS, f), 'utf8').matchAll(/parametros\.set\(\{ clave: '([^']+)'/g)]
    .map((m) => m[1]!))
  // La pantalla lo oculta cuando la clave no está: Servicios todavía no tiene avisos.
  .filter((c) => c !== 'notif_cierre_caja_email');

describe('la configuración que ofrece la app se puede guardar', () => {
  const db = setupDb();
  loginAsAdmin(db);
  afterAll(() => clearSession());

  it('encuentra las claves en las pantallas', () => {
    expect(claves).toContain('backup_destino_local');
  });

  it.each([...new Set([...claves, ...CLAVES_NEGOCIO_SERVICIOS])])('%s', (clave) => {
    parametrosSetHandler(db, { clave, valor: '7' });
    expect(parametrosGetHandler(db, { clave })).toBe('7');
  });
});
