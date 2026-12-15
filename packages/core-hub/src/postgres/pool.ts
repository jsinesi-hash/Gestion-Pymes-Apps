// F4 PR4 (ADR-161): cliente SQL sobre un pool de conexiones de `pg` (node-postgres), para el hub en la nube. El paquete no
// depende de `pg`: recibe un objeto con la forma de su `Pool` (lo crea la entrada del servidor, que sí lo instala).
//
// Con varias conexiones, dos transacciones de un mismo negocio podrían confirmar sus números de `hub_cambio` fuera de
// orden y una caja saltearse un cambio (hallazgo de F4 PR2). Por eso cada transacción de un negocio toma un lock de
// transacción por su esquema (`pg_advisory_xact_lock`): las de un negocio van en fila, las de negocios distintos en
// paralelo.
import { ESQUEMA_VALIDO, type ClienteSql, type ClienteSqlConEsquemas, type ResultadoSql } from './cliente';

/** Lo que se usa de un cliente de `pg`. */
export interface ClientePg {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
  release(): void;
}

/** Lo que se usa del `Pool` de `pg`. */
export interface PoolPg {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; rowCount: number | null }>;
  connect(): Promise<ClientePg>;
  end(): Promise<void>;
}

const resultado = <T>(r: { rows: unknown[]; rowCount: number | null }): ResultadoSql<T> => ({ filas: r.rows as T[], cambiadas: r.rowCount ?? 0 });

/** Cliente para lo que corre dentro de una transacción ya abierta en `c`: los savepoints anidan. */
function enTransaccion(c: ClientePg): ClienteSql {
  let savepoints = 0;
  const yo: ClienteSql = {
    consulta: async (sql, params) => resultado(await c.query(sql, params ? [...params] : undefined)),
    async ejecutar(sql) { await c.query(sql); },
    async transaccion(fn) {
      const nombre = `sp_${++savepoints}`;
      await c.query(`SAVEPOINT ${nombre}`);
      try {
        const r = await fn(yo);
        await c.query(`RELEASE SAVEPOINT ${nombre}`);
        return r;
      } catch (e) {
        await c.query(`ROLLBACK TO SAVEPOINT ${nombre}`);
        throw e;
      }
    },
  };
  return yo;
}

export function clienteSobrePool(pool: PoolPg): ClienteSqlConEsquemas {
  async function transaccion<T>(fn: (c: ClienteSql) => Promise<T>, esquema?: string): Promise<T> {
    const c = await pool.connect();
    try {
      await c.query('BEGIN');
      try {
        if (esquema) {
          await c.query(`SET LOCAL search_path TO "${esquema}"`);
          // Un negocio a la vez: el orden de `hub_cambio.seq` es el orden en que se confirman sus cambios.
          await c.query('SELECT pg_advisory_xact_lock(hashtext($1))', [esquema]);
        }
        const r = await fn(enTransaccion(c));
        await c.query('COMMIT');
        return r;
      } catch (e) {
        await c.query('ROLLBACK').catch(() => undefined);
        throw e;
      }
    } finally {
      c.release();
    }
  }

  return {
    consulta: async (sql, params) => resultado(await pool.query(sql, params ? [...params] : undefined)),
    async ejecutar(sql) { await pool.query(sql); },
    transaccion: (fn) => transaccion(fn),
    enEsquema(esquema) {
      if (!ESQUEMA_VALIDO.test(esquema)) throw new Error(`ESQUEMA_INVALIDO: ${esquema}`);
      return {
        consulta: (sql, params) => transaccion((tx) => tx.consulta(sql, params), esquema),
        ejecutar: (sql) => transaccion((tx) => tx.ejecutar(sql), esquema),
        transaccion: (fn) => transaccion(fn, esquema),
      };
    },
  };
}
