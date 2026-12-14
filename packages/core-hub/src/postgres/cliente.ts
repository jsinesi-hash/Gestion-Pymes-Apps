// F4 PR2 (ADR-161): cliente SQL mínimo para el almacén del hub en Postgres. El almacén no conoce el driver: habla con
// esta interfaz, que hoy implementa PGlite (tests) y en el PR de despliegue implementará `pg` (node-postgres).

export interface ResultadoSql<T> {
  readonly filas: T[];
  /** Filas que cambió un INSERT, UPDATE o DELETE. */
  readonly cambiadas: number;
}

export interface ClienteSql {
  consulta<T = Record<string, unknown>>(sql: string, params?: readonly unknown[]): Promise<ResultadoSql<T>>;
  /** Varias sentencias seguidas, sin parámetros (DDL). */
  ejecutar(sql: string): Promise<void>;
  /**
   * Corre `fn` en una transacción; si ya hay una abierta, en un savepoint (un error deshace solo lo de `fn`). En
   * Postgres un error aborta la transacción entera: lo que puede fallar a propósito (un índice único) va en un savepoint.
   */
  transaccion<T>(fn: (c: ClienteSql) => Promise<T>): Promise<T>;
}

/** Una conexión que corre SQL: lo que ofrecen PGlite y un cliente de `pg`. */
export interface ConexionSql {
  query(sql: string, params?: unknown[]): Promise<{ rows: unknown[]; affectedRows?: number; rowCount?: number | null }>;
  exec(sql: string): Promise<unknown>;
}

/**
 * Cliente sobre una sola conexión. Las transacciones se encolan: dos pedidos del servidor no pueden intercalar sus
 * sentencias en la misma conexión. Lo que corre dentro de una transacción usa el cliente que recibe `fn`.
 * `alAbrir` corre al empezar cada transacción (F4 PR3: el `search_path` del negocio).
 */
export function clienteSobreConexion(conexion: ConexionSql, o: { alAbrir?: string } = {}): ClienteSql {
  let cola: Promise<unknown> = Promise.resolve();
  let savepoints = 0;

  const correr = async <T>(sql: string, params?: readonly unknown[]): Promise<ResultadoSql<T>> => {
    const r = await conexion.query(sql, params ? [...params] : undefined);
    return { filas: r.rows as T[], cambiadas: r.affectedRows ?? r.rowCount ?? 0 };
  };

  // Dentro de una transacción: sin cola (la transacción ya tiene la conexión).
  const enTransaccion: ClienteSql = {
    consulta: correr,
    async ejecutar(sql) { await conexion.exec(sql); },
    async transaccion(fn) {
      const nombre = `sp_${++savepoints}`;
      await conexion.exec(`SAVEPOINT ${nombre}`);
      try {
        const r = await fn(enTransaccion);
        await conexion.exec(`RELEASE SAVEPOINT ${nombre}`);
        return r;
      } catch (e) {
        await conexion.exec(`ROLLBACK TO SAVEPOINT ${nombre}`);
        throw e;
      }
    },
  };

  function enCola<T>(fn: () => Promise<T>): Promise<T> {
    const p = cola.then(fn, fn);
    cola = p.then(() => undefined, () => undefined);
    return p;
  }

  return {
    consulta: (sql, params) => enCola(() => correr(sql, params)),
    ejecutar: (sql) => enCola(async () => { await conexion.exec(sql); }),
    transaccion: (fn) => enCola(async () => {
      await conexion.exec('BEGIN');
      try {
        if (o.alAbrir) await conexion.exec(o.alAbrir);
        const r = await fn(enTransaccion);
        await conexion.exec('COMMIT');
        return r;
      } catch (e) {
        await conexion.exec('ROLLBACK').catch(() => undefined);
        throw e;
      }
    }),
  };
}
