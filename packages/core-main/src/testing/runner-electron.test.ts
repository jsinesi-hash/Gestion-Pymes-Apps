import { spawn, spawnSync } from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import os from 'node:os';
import path from 'node:path';
import { afterAll, describe, expect, it } from 'vitest';

// El runner de los tests del main process (`scripts/correr-tests-electron.cjs`) no puede dar por
// aprobada una corrida que se cortó. Se prueba con Electron y vitest de verdad sobre proyectos mínimos.
const RAIZ = path.resolve(__dirname, '../../../..');
const RUNNER = path.join(RAIZ, 'scripts/correr-tests-electron.cjs');
const requerir = createRequire(__filename);

const temporales: string[] = [];
afterAll(() => {
  for (const dir of temporales) fs.rmSync(dir, { recursive: true, force: true });
});

function proyecto(archivos: Record<string, string>, globalSetup?: string): string {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'runner-electron-'));
  temporales.push(dir);
  const todos: Record<string, string> = {
    ...archivos,
    'vitest.node.config.ts': `export default { test: { globals: true, include: ['*.test.js'], ${
      globalSetup ? "globalSetup: ['./preparar.mjs']" : ''
    } } }`,
    ...(globalSetup ? { 'preparar.mjs': `export default () => ${globalSetup}` } : {}),
  };
  for (const [nombre, contenido] of Object.entries(todos)) {
    fs.writeFileSync(path.join(dir, nombre), contenido);
  }
  return dir;
}

function correr(dir: string, ...args: string[]): Promise<{ codigo: number | null; salida: string }> {
  // Sin lo que este vitest deja en el entorno: el de adentro es otra corrida.
  const env = Object.fromEntries(
    Object.entries(process.env).filter(([k]) => !/^(VITEST|TINYPOOL|NODE_OPTIONS|TEST$)/.test(k)),
  );
  return new Promise((resolve, reject) => {
    const hijo = spawn(
      process.execPath,
      ['-e', 'require(process.argv[1])(process.argv[2], process.argv.slice(3))', RUNNER, dir, '--serial', ...args],
      { env },
    );
    let salida = '';
    hijo.stdout.on('data', (d) => (salida += d));
    hijo.stderr.on('data', (d) => (salida += d));
    hijo.on('error', reject);
    hijo.on('close', (codigo) => resolve({ codigo, salida }));
  });
}

const PASA = { 'a.test.js': "test('pasa', () => {})" };

describe.concurrent('runner de tests bajo Electron', { timeout: 120_000 }, () => {
  it('sale con 0 cuando la suite termina y pasa', async ({ expect }) => {
    const r = await correr(proyecto(PASA));
    expect(r.salida).toContain('Test Files');
    expect(r.codigo).toBe(0);
  });

  it('sale con 1 cuando un test falla', async ({ expect }) => {
    const r = await correr(proyecto({ 'a.test.js': "test('falla', () => { throw new Error('x') })" }));
    expect(r.codigo).toBe(1);
  });

  it('falla si Electron se queda sin trabajo y sale con 0 antes de terminar', async ({ expect }) => {
    const r = await correr(proyecto(PASA, 'new Promise(() => {})'));
    expect(r.salida).toContain('sin terminar la suite');
    expect(r.codigo).toBe(1);
  });

  it('falla si el proceso muere con código 0', async ({ expect }) => {
    const r = await correr(proyecto(PASA, 'process.reallyExit(0)'));
    expect(r.salida).toContain('sin terminar la suite');
    expect(r.codigo).toBe(1);
  });

  it('falla si matan el proceso', async ({ expect }) => {
    const r = await correr(proyecto(PASA, "process.kill(process.pid, 'SIGKILL')"));
    expect(r.salida).toContain('sin terminar la suite');
    expect(r.codigo).not.toBe(0);
  });

  it('falla si el filtro no encuentra ningún test', async ({ expect }) => {
    const r = await correr(proyecto(PASA), 'no-existe.test.js');
    expect(r.codigo).toBe(1);
  });
});

describe('evaluar', () => {
  const cargar = () =>
    requerir(RUNNER) as {
      evaluar: (r: object, termino: boolean) => { codigo: number; mensaje: string | null };
    };

  it('informa la señal cuando no hay código', () => {
    const r = spawnSync(process.execPath, ['-e', 'setInterval(() => {}, 1000)'], { timeout: 300 });
    expect(r.status).toBeNull();
    const { codigo, mensaje } = cargar().evaluar(r, false);
    expect(codigo).toBe(1);
    expect(mensaje).toContain('SIGTERM');
  });

  it('informa el error cuando el proceso no se pudo lanzar', () => {
    const r = spawnSync(path.join(RAIZ, 'no-existe.exe'));
    expect(r.status).toBeNull();
    const { codigo, mensaje } = cargar().evaluar(r, false);
    expect(codigo).toBe(1);
    expect(mensaje).toContain('ENOENT');
  });

  it('no toca el código de una suite que terminó', () => {
    expect(cargar().evaluar({ status: 0, signal: null }, true)).toEqual({ codigo: 0, mensaje: null });
    expect(cargar().evaluar({ status: 1, signal: null }, true)).toEqual({ codigo: 1, mensaje: null });
  });
});

it('todos los test-node.cjs del monorepo usan el runner compartido', () => {
  const scripts = ['apps', 'packages'].flatMap((grupo) =>
    fs
      .readdirSync(path.join(RAIZ, grupo))
      .map((p) => path.join(RAIZ, grupo, p, 'scripts/test-node.cjs'))
      .filter((f) => fs.existsSync(f)),
  );
  expect(scripts.length).toBeGreaterThanOrEqual(4);
  const propios = scripts.filter((f) => !fs.readFileSync(f, 'utf8').includes('correr-tests-electron.cjs'));
  expect(propios).toEqual([]);
});
