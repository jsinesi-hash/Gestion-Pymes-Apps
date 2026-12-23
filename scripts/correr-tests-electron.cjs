'use strict';
// Corre los tests del main process usando el runtime de Electron (mismo NMV que
// better-sqlite3 compilado). ELECTRON_RUN_AS_NODE=1 hace que electron.exe se comporte
// como Node.js puro: sin UI, sin Vite, sin IPC.
// Lo usan los `scripts/test-node.cjs` de cada app y paquete.
const { spawnSync } = require('child_process');
const path = require('path');
const fs = require('fs');
const os = require('os');

/**
 * Código de salida del runner. Un 0 de Electron no alcanza: también sale con 0 si se queda sin
 * trabajo pendiente antes de que vitest termine (una promesa que nadie resuelve). Por eso se exige
 * además la constancia que deja `reporter-fin.mjs` al final de la corrida.
 */
function evaluar(result, termino) {
  if (termino && result.status !== null) return { codigo: result.status, mensaje: null };

  const causas = [
    result.error && `falló la ejecución de Electron (${result.error.message})`,
    result.signal && `el proceso terminó por la señal ${result.signal}`,
    result.status !== null && `el proceso salió con código ${result.status}`,
  ].filter(Boolean);
  return {
    codigo: result.status || 1,
    mensaje: `[test-node] ${causas.join('; ')}, sin terminar la suite. La corrida no vale como aprobada.`,
  };
}

function correrTestsElectron(clientDir, argv) {
  // electron y vitest se resuelven desde la raíz (layout hoisted del monorepo).
  const electronExe = require('electron');

  // Localiza el CLI de vitest desde su propio package.json (compatible con cualquier versión)
  const vitestPkgPath  = require.resolve('vitest/package.json');
  const vitestPkg      = JSON.parse(fs.readFileSync(vitestPkgPath, 'utf8'));
  const vitestBinEntry = typeof vitestPkg.bin === 'string' ? vitestPkg.bin : vitestPkg.bin.vitest;
  const vitestCli      = path.resolve(path.dirname(vitestPkgPath), vitestBinEntry);

  // --serial: corre en un único fork, sin paralelismo de archivos. El runner es flaky en
  // paralelo en Windows con carga alta (ver ADR-091, aprendizaje 4). Cualquier otro argumento
  // se reenvía a vitest (p. ej. la ruta de un archivo de test puntual).
  const serial = argv.includes('--serial');
  const extra = argv.filter(a => a !== '--serial');
  // Pasar un --reporter reemplaza al de fábrica: se repone, salvo que se haya pedido otro.
  const eligeReporter = extra.some(a => a === '--reporter' || a.startsWith('--reporter='));
  const args = [vitestCli, 'run', '--config', 'vitest.node.config.ts',
    ...(eligeReporter ? [] : ['--reporter=default']),
    `--reporter=${path.join(__dirname, 'reporter-fin.mjs')}`,
    ...(serial ? ['--pool=forks', '--poolOptions.forks.singleFork=true', '--no-file-parallelism'] : []),
    ...extra];

  const dirConstancia = fs.mkdtempSync(path.join(os.tmpdir(), 'test-node-'));
  const constancia = path.join(dirConstancia, 'fin');
  let resultado;
  try {
    const result = spawnSync(electronExe, args, {
      cwd: clientDir,
      stdio: 'inherit',
      env: { ...process.env, ELECTRON_RUN_AS_NODE: '1', TEST_NODE_CONSTANCIA: constancia },
    });
    resultado = evaluar(result, fs.existsSync(constancia));
  } finally {
    fs.rmSync(dirConstancia, { recursive: true, force: true });
  }

  if (resultado.mensaje) console.error(`\n${resultado.mensaje}`);
  process.exit(resultado.codigo);
}

module.exports = correrTestsElectron;
module.exports.evaluar = evaluar;
