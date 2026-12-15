// F4 PR2 (ADR-161): los tests de contrato del hub corren contra los dos motores. Cada motor abre el almacén, las
// terminales y la coordinación con la misma interfaz asíncrona (SQLite se envuelve: un error síncrono pasa a ser una
// promesa rechazada) y ofrece cómo leer una fila tal como la ve una caja (booleanos como 0/1).
import Database from 'better-sqlite3';
import path from 'node:path';
import { PGlite } from '@electric-sql/pglite';
import { abrirAlmacenHub } from '../almacen';
import { abrirTerminales } from '../terminales';
import { abrirCoordinacion } from '../coordinacion';
import { abrirAlmacenHubPostgres, type AlmacenHubPostgres } from '../postgres/almacen';
import { abrirCoordinacionPostgres, abrirTerminalesPostgres, type CoordinacionHubPostgres, type RegistroTerminalesPostgres } from '../postgres/terminales-coordinacion';
import { clienteSobreConexion, type ClienteSql } from '../postgres/cliente';
import { clienteSobrePool, type PoolPg } from '../postgres/pool';
import { esquemaPrueba, registroPrueba } from './esquema';

export const MIGRACIONES_PRUEBA = path.resolve(__dirname, 'migraciones');

export interface HubDePrueba {
  readonly hub: AlmacenHubPostgres;
  readonly terminales: RegistroTerminalesPostgres;
  readonly coordinacion: CoordinacionHubPostgres;
  /** Una fila de una tabla, con los booleanos como 0/1. */
  fila(tabla: string, id: string): Promise<Record<string, unknown> | undefined>;
  /** Una consulta de una fila; los parámetros van como `$1`, `$2` (en SQLite se traducen a `?`). */
  una<T = Record<string, unknown>>(sql: string, params?: unknown[]): Promise<T | undefined>;
  /** Todas las filas de una consulta sin parámetros. */
  todas(sql: string): Promise<Record<string, unknown>[]>;
  /** SQL que no devuelve filas (sembrar datos que no vienen de una caja). */
  ejecutar(sql: string): Promise<void>;
  /** Vuelve a abrir el almacén sobre la misma base (como un reinicio del hub). */
  reabrir(): Promise<HubDePrueba>;
  cerrar(): Promise<void>;
}

export interface Motor { readonly nombre: string; abrir(): Promise<HubDePrueba> }

const comoTerminal = (f: Record<string, unknown> | undefined) =>
  f && Object.fromEntries(Object.entries(f).map(([k, v]) => [k, typeof v === 'boolean' ? (v ? 1 : 0) : v]));

/** Envuelve un objeto síncrono para que cada método devuelva una promesa (también sus errores). */
function asincronico<T extends object>(o: T): { [K in keyof T]: T[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never } {
  return new Proxy(o, {
    get: (obj, k) => {
      const v = (obj as Record<string | symbol, unknown>)[k];
      return typeof v === 'function' ? (...a: unknown[]) => Promise.resolve().then(() => (v as (...x: unknown[]) => unknown).apply(obj, a)) : v;
    },
  }) as never;
}

const opciones = { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA };

function hubSqlite(sqlite: Database.Database): HubDePrueba {
  return {
    hub: asincronico(abrirAlmacenHub(sqlite, opciones)),
    terminales: asincronico(abrirTerminales(sqlite)),
    coordinacion: asincronico(abrirCoordinacion(sqlite)),
    fila: async (tabla, id) => comoTerminal(sqlite.prepare(`select * from "${tabla}" where id = ?`).get(id) as Record<string, unknown> | undefined),
    una: async (sql, params = []) => sqlite.prepare(sql.replace(/\$\d+/g, '?')).get(...params) as never,
    todas: async (sql) => sqlite.prepare(sql).all() as Record<string, unknown>[],
    ejecutar: async (sql) => { sqlite.exec(sql); },
    reabrir: async () => hubSqlite(sqlite),
    cerrar: async () => { sqlite.close(); },
  };
}

/**
 * Un `Pool` de `pg` sobre PGlite (una sola conexión real): alcanza para probar el cliente del pool (transacciones por
 * conexión, savepoints y el lock por negocio) con los mismos tests, en serie.
 */
export function poolSobre(pg: PGlite): PoolPg {
  // Como `pg`: sin parámetros va por el protocolo simple, que acepta varias sentencias (el DDL); con, por el extendido.
  const query = async (sql: string, params?: unknown[]) => {
    const r = params?.length ? await pg.query(sql, params) : (await pg.exec(sql)).at(-1);
    return { rows: r?.rows ?? [], rowCount: r?.affectedRows ?? null };
  };
  return { query, connect: async () => ({ query, release: () => undefined }), end: async () => undefined };
}

async function hubPostgres(pg: PGlite, conPool = false): Promise<HubDePrueba> {
  const c: ClienteSql = conPool ? clienteSobrePool(poolSobre(pg)) : clienteSobreConexion(pg);
  return {
    hub: await abrirAlmacenHubPostgres(c, opciones),
    terminales: abrirTerminalesPostgres(c),
    coordinacion: abrirCoordinacionPostgres(c),
    fila: async (tabla, id) => comoTerminal((await c.consulta(`select * from "${tabla}" where id = $1`, [id])).filas[0]),
    una: async (sql, params) => (await c.consulta(sql, params)).filas[0] as never,
    todas: async (sql) => (await c.consulta(sql)).filas,
    ejecutar: (sql) => c.ejecutar(sql),
    reabrir: () => hubPostgres(pg, conPool),
    cerrar: () => pg.close(),
  };
}

export const MOTORES: readonly Motor[] = [
  { nombre: 'SQLite', abrir: async () => hubSqlite(new Database(':memory:')) },
  { nombre: 'Postgres (PGlite)', abrir: async () => hubPostgres(new PGlite()) },
  // F4 PR4: el cliente del pool de `pg` (el del servidor en la nube), sobre PGlite.
  { nombre: 'Postgres con pool (PGlite)', abrir: async () => hubPostgres(new PGlite(), true) },
];
