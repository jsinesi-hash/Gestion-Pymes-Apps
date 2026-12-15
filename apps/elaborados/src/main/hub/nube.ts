// Hub en la nube de Elaborados (F4 PR4, ADR-161): corre con Node en un servidor Linux, contra Postgres, y atiende a todos
// los negocios de Elaborados. Se construye con `pnpm nube:build` (queda en `dist-nube/`, con su package.json); en el
// servidor, `npm install --omit=dev` instala `pg` (y `better-sqlite3`, que el núcleo importa pero la nube no abre).
// Uso: `node hub-nube.cjs [iniciar|huella|alta-negocio|negocios|codigo|terminales|revocar|baja-negocio|nueva-epoca]`.
import { createRequire } from 'node:module';
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { ejecutarHubNube, type PoolPg } from '@core/hub';
import * as schema from '../db/schema';
import { registroSyncElaborados } from '../db/registro-sync';

const aqui = __dirname;

function version(): string {
  try { return String((JSON.parse(readFileSync(path.join(aqui, 'package.json'), 'utf8')) as { version: string }).version); } catch { return 'desarrollo'; }
}

interface ModuloPg {
  Pool: new (o: { connectionString: string; max: number }) => PoolPg;
  types: { setTypeParser(oid: number, f: (v: string) => unknown): void };
}

/** `pg` se carga recién al conectarse: `huella` funciona sin instalarlo. */
function crearPool(url: string): PoolPg {
  const pg = createRequire(path.join(aqui, 'hub-nube.cjs'))('pg') as ModuloPg;
  // bigint (int8) llega como texto en `pg`: las cajas esperan números, como en SQLite.
  pg.types.setTypeParser(20, (v) => Number(v));
  return new pg.Pool({ connectionString: url, max: 10 });
}

ejecutarHubNube(process.argv.slice(2), {
  nombre: 'hub-elaborados-nube',
  app: 'elaborados',
  schema,
  registro: registroSyncElaborados(),
  migracionesApp: path.join(aqui, 'migrations'),
  carpeta: process.env['GESTION_HUB_DIR'] ?? '/var/lib/gestion-elaborados-hub-nube',
  version: version(),
  crearPool,
}).catch((e: unknown) => {
  console.error(`[hub-nube] ${e instanceof Error ? e.message : String(e)}`);
  process.exit(1);
});
