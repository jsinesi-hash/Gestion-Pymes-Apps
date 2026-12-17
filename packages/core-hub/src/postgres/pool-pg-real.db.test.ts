import { describe, it, expect, vi, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { clienteSobrePool, type PoolPg } from './pool';
import { abrirAlmacenHubPostgres } from './almacen';
import { poolSobre, MIGRACIONES_PRUEBA } from '../__fixtures__/motores';
import { esquemaPrueba, registroPrueba } from '../__fixtures__/esquema';

// F4 PR5 (ADR-161): dos fallas que la prueba de punta a punta contra un Postgres real encontró y los tests de contrato
// sobre PGlite no veían.
// 1. Postgres exige que `SET TRANSACTION ISOLATION LEVEL` sea lo primero de la transacción; el pool ya corrió
//    `SET LOCAL search_path` y el lock del negocio, así que el snapshot fallaba con 500 en cada caja nueva. PGlite en el
//    mismo proceso lo aceptaba, por eso acá se revisa el orden de las sentencias.
// 2. `nueva-epoca` es otro proceso: el servidor, que tenía la época en memoria, no se enteraba hasta reiniciarse.
const opciones = { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA };

function poolQueAnota(pg: PGlite): { pool: PoolPg; sentencias: string[] } {
  const base = poolSobre(pg);
  const sentencias: string[] = [];
  const anotar = (q: PoolPg['query']): PoolPg['query'] => (sql, params) => { sentencias.push(sql); return q(sql, params); };
  return {
    sentencias,
    pool: { ...base, query: anotar(base.query), connect: async () => { const cx = await base.connect(); return { ...cx, query: anotar(cx.query) }; } },
  };
}

describe('almacén de Postgres con el pool de pg', () => {
  afterEach(() => { vi.useRealTimers(); });

  it('el snapshot no cambia el aislamiento después de tomar el lock del negocio', async () => {
    const pg = new PGlite();
    const { pool, sentencias } = poolQueAnota(pg);
    await pg.exec('CREATE SCHEMA n_prueba');
    // Como en la nube: cada negocio en su esquema, y ahí el pool toma el lock del negocio.
    const hub = await abrirAlmacenHubPostgres(clienteSobrePool(pool).enEsquema('n_prueba'), opciones);
    sentencias.length = 0;
    await hub.snapshot();
    const lock = sentencias.findIndex((s) => s.includes('pg_advisory_xact_lock'));
    expect(lock).toBeGreaterThanOrEqual(0);
    expect(sentencias.slice(lock).some((s) => /SET TRANSACTION/i.test(s))).toBe(false);
    await pg.close();
  });

  it('ve la época nueva que otro proceso escribió, sin reiniciar', async () => {
    const pg = new PGlite();
    const servidor = await abrirAlmacenHubPostgres(clienteSobrePool(poolSobre(pg)), opciones);
    const antes = (await servidor.epoca()).epoca;
    // El comando del operador abre su propio almacén sobre la misma base, como `hub-nube.cjs nueva-epoca`.
    const operador = await abrirAlmacenHubPostgres(clienteSobrePool(poolSobre(pg)), opciones);
    const nueva = (await operador.nuevaEpoca()).epoca;
    expect(nueva).not.toBe(antes);
    expect((await servidor.epoca()).epoca).toBe(antes); // dentro de los 5 s todavía usa la que leyó
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(Date.now() + 6_000);
    expect((await servidor.epoca()).epoca).toBe(nueva);
    await pg.close();
  });
});
