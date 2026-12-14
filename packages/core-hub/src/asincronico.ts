// F4 PR1 (ADR-161): el almacenamiento del hub en SQLite es síncrono (better-sqlite3) y en Postgres es asíncrono.
// El servidor espera (`await`) cada operación, así que el contrato acepta las dos formas: una implementación
// devuelve el valor o una promesa del valor. Las de SQLite siguen síncronas y quien las usa directo (los
// comandos, los tests) no cambia.

/** El mismo contrato que `I`, con cada método devolviendo el valor o una promesa del valor. */
export type Asincronico<I> = {
  [K in keyof I]: I[K] extends (...args: infer A) => infer R ? (...args: A) => R | Promise<R> : I[K];
};
