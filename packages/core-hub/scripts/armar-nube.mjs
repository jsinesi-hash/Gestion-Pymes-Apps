// F4 PR4 (ADR-161): arma el paquete del hub en la nube de una app en `<app>/dist-nube/`, listo para copiar al servidor.
// Uso (desde la carpeta de la app): node ../../packages/core-hub/scripts/armar-nube.mjs <app> [puerto]
// Deja: hub-nube.cjs (todo el código), migrations/ (las de la app), package.json (solo pg y better-sqlite3) y, en
// sistema/, los archivos de systemd y de la copia. Comprueba que el paquete arranca (`huella` y `sistema`, sin base).
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { createRequire } from 'node:module';

const [app, puertoTxt = '7443'] = process.argv.slice(2);
if (!app) { console.error('Uso: armar-nube.mjs <app> [puerto]'); process.exit(1); }
const appDir = process.cwd();
const salida = path.join(appDir, 'dist-nube');
const raiz = path.resolve(appDir, '../..');
const pkgApp = JSON.parse(fs.readFileSync(path.join(appDir, 'package.json'), 'utf8'));

console.log('── Build del hub en la nube (vite) ──');
const vite = path.join(path.dirname(createRequire(path.join(raiz, 'package.json')).resolve('vite/package.json')), 'bin', 'vite.js');
const b = spawnSync(process.execPath, [vite, 'build', '--config', 'vite.nube.config.mts'], { cwd: appDir, stdio: 'inherit' });
if (b.status !== 0) process.exit(b.status ?? 1);

fs.cpSync(path.join(appDir, 'src/main/db/migrations'), path.join(salida, 'migrations'), { recursive: true });
fs.writeFileSync(path.join(salida, 'package.json'), JSON.stringify({
  name: `gestion-${app}-hub-nube`,
  version: pkgApp.version,
  private: true,
  description: `Hub en la nube de Gestión Pymes (${app}). Ver docs/hub-nube-linux.md.`,
  main: 'hub-nube.cjs',
  engines: { node: '>=20' },
  // pg: el driver de Postgres. better-sqlite3: lo importa el núcleo al cargar, pero la nube no abre ninguna base SQLite.
  dependencies: { pg: '^8.13.1', 'better-sqlite3': pkgApp.dependencies?.['better-sqlite3'] ?? '^12.0.0' },
}, null, 2) + '\n');

// Humo: el paquete carga y responde `huella` sin Postgres ni `pg` instalados.
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'hub-nube-humo-'));
const h = spawnSync(process.execPath, [path.join(salida, 'hub-nube.cjs'), 'huella'], { encoding: 'utf8', env: { ...process.env, GESTION_HUB_DIR: tmp } });
fs.rmSync(tmp, { recursive: true, force: true });
if (h.status !== 0 || !/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/m.test(h.stdout)) {
  console.error(`✗ el paquete no arranca: ${h.stderr || h.stdout}`);
  process.exit(1);
}
// Los archivos de systemd y de la copia los escribe el propio paquete (el mismo comando sirve en el servidor).
const sis = spawnSync(process.execPath, [path.join(salida, 'hub-nube.cjs'), 'sistema', path.join(salida, 'sistema')], {
  encoding: 'utf8', env: { ...process.env, GESTION_HUB_PUERTO: puertoTxt },
});
if (sis.status !== 0) { console.error(`✗ sistema: ${sis.stderr || sis.stdout}`); process.exit(1); }
console.log(`✓ ${path.relative(appDir, salida)} listo (versión ${pkgApp.version}); el paquete arranca (huella).`);
