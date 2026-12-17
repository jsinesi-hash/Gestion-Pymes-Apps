// F4 PR2 (ADR-161): el almacén del hub en Postgres. Mismas reglas que el de SQLite (`../almacen.ts`, ADR-150 §4 a §6,
// F3 PR1, ADR-160): last-write-wins con log de conflictos, idempotencia por (tabla, id, versión, origen), cambios en
// espera cuando falta una referencia, reponer tras una restauración y época de la base. Lo que cambia es el motor:
// asíncrono, booleanos de verdad, errores con códigos de Postgres y FK diferidas que se verifican antes del COMMIT.
// Los tests de contrato corren lo mismo contra los dos almacenes.
import { randomUUID } from 'node:crypto';
import { is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { columnasBooleanas } from '@core/db';
import {
  aSqlite, NO_SON_CONTENIDO, sonIguales, tablasDelHub,
  type AlmacenHub, type CambioEntrante, type CambioRegistrado, type ConflictoHub, type EpocaHub, type EstadoCambio,
  type OpcionesAlmacen, type ResultadoCambio, type TablaHub,
} from '../almacen';
import type { ClienteSql } from './cliente';
import { prepararEsquemaPostgres } from './esquema';

/** El almacén Postgres: el contrato del hub, con promesas. */
export type AlmacenHubPostgres = { [K in keyof AlmacenHub]: AlmacenHub[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };

interface Referencia { readonly columna: string; readonly tabla: string; readonly destino: string }

const q = (n: string) => `"${n}"`;
const DESHACER = Symbol('DESHACER');
const codigo = (e: unknown) => String((e as { code?: string } | null)?.code ?? '');
/** 23505 = unique_violation; el resto de la clase 23 (restricciones) salvo las FK, que se tratan aparte. */
const esUnicidad = (e: unknown) => codigo(e) === '23505';
const esRestriccion = (e: unknown) => codigo(e).startsWith('23') && codigo(e) !== '23503';

export async function abrirAlmacenHubPostgres(c: ClienteSql, opts: Omit<OpcionesAlmacen, 'migracionesHub'>): Promise<AlmacenHubPostgres> {
  await prepararEsquemaPostgres(c, opts);
  const tablas = tablasDelHub(opts.schema, opts.registro);
  const booleanas = columnasBooleanas(opts.schema);

  // FK entre tablas del hub, por tabla hija (las que apuntan a tablas `local` no existen en el hub).
  const referencias = new Map<string, Referencia[]>();
  for (const v of Object.values(opts.schema)) {
    if (!is(v, SQLiteTable)) continue;
    const cfg = getTableConfig(v);
    if (!tablas.has(cfg.name)) continue;
    for (const fk of cfg.foreignKeys) {
      const ref = fk.reference();
      const destino = getTableConfig(ref.foreignTable).name;
      if (!tablas.has(destino) || ref.columns.length !== 1) continue;
      const lista = referencias.get(cfg.name) ?? [];
      lista.push({ columna: ref.columns[0]!.name, tabla: cfg.name, destino });
      referencias.set(cfg.name, lista);
    }
  }

  function tabla(nombre: string): TablaHub {
    const t = tablas.get(nombre);
    if (!t) throw new Error(`TABLA_NO_SINCRONIZA: ${nombre}`);
    return t;
  }

  function normalizar(cambio: CambioEntrante): { t: TablaHub; id: string; version: number; updated_at: number; fila: Record<string, unknown> } {
    const t = tabla(cambio.tabla);
    const f = cambio.fila ?? {};
    const id = f['id'];
    const version = f['version'];
    const updated_at = f['updated_at'];
    if (typeof id !== 'string' || !Number.isInteger(version) || typeof updated_at !== 'number') throw new Error(`CAMBIO_INVALIDO: ${cambio.tabla}`);
    const fila: Record<string, unknown> = {};
    for (const [col, valor] of Object.entries(f)) {
      if (!t.columnas.has(col)) throw new Error(`COLUMNA_DESCONOCIDA: ${t.nombre}.${col}`);
      if (t.proyectadas.has(col)) continue;
      fila[col] = valor;
    }
    if (t.columnas.has('sync_state')) fila['sync_state'] = 'synced';
    return { t, id, version: version as number, updated_at, fila };
  }

  /** Valor tal como va a Postgres: booleanos de verdad, objetos como JSON (igual que en SQLite). */
  function aPostgres(t: TablaHub, col: string, v: unknown): unknown {
    if (booleanas.get(t.nombre)?.has(col) && v != null) return v === true || v === 1 || v === '1';
    return aSqlite(v);
  }

  /** La fila tal como la ve una terminal (booleanos como 0/1, la forma de SQLite). */
  function aTerminal(t: TablaHub, fila: Record<string, unknown>): Record<string, unknown> {
    const bool = booleanas.get(t.nombre);
    if (!bool?.size) return fila;
    const out = { ...fila };
    for (const col of bool) if (typeof out[col] === 'boolean') out[col] = out[col] ? 1 : 0;
    return out;
  }

  function sinProyectadas(t: TablaHub, fila: Record<string, unknown>): Record<string, unknown> {
    const out: Record<string, unknown> = {};
    for (const col of t.datos) if (col in fila) out[col] = fila[col];
    return out;
  }

  async function leerFila(tx: ClienteSql, t: TablaHub, id: string): Promise<Record<string, unknown> | undefined> {
    const r = await tx.consulta(`SELECT * FROM ${q(t.nombre)} WHERE "id" = $1`, [id]);
    return r.filas[0] ? aTerminal(t, r.filas[0]) : undefined;
  }

  async function guardar(tx: ClienteSql, t: TablaHub, fila: Record<string, unknown>): Promise<void> {
    const cols = Object.keys(fila);
    const relleno = t.proyectadasSinDefault.filter((col) => !(col in fila));
    const todas = [...cols, ...relleno];
    const valores = [...cols.map((col) => aPostgres(t, col, fila[col])), ...relleno.map(() => 0)];
    const set = cols.filter((col) => col !== 'id').map((col) => `${q(col)} = excluded.${q(col)}`).join(', ');
    await tx.consulta(
      `INSERT INTO ${q(t.nombre)} (${todas.map(q).join(', ')}) VALUES (${todas.map((_, i) => `$${i + 1}`).join(', ')})` +
      (set ? ` ON CONFLICT ("id") DO UPDATE SET ${set}` : ' ON CONFLICT ("id") DO NOTHING'),
      valores,
    );
  }

  async function ultimo(tx: ClienteSql, t: string, id: string) {
    const r = await tx.consulta<{ seq: number; origin_id: string; version: number; updated_at: number }>(
      'SELECT seq, origin_id, version, updated_at FROM hub_cambio WHERE tabla = $1 AND fila_id = $2 ORDER BY seq DESC LIMIT 1', [t, id]);
    return r.filas[0];
  }

  async function recibido(tx: ClienteSql, t: string, id: string, version: number, origen: string) {
    const r = await tx.consulta<{ resultado: EstadoCambio; seq: number | null }>(
      'SELECT resultado, seq FROM hub_recibido WHERE tabla = $1 AND fila_id = $2 AND version = $3 AND origin_id = $4', [t, id, version, origen]);
    return r.filas[0];
  }

  const marcarRecibido = (tx: ClienteSql, t: string, id: string, version: number, origen: string, resultado: EstadoCambio, seq: number | null) =>
    tx.consulta('INSERT INTO hub_recibido (tabla, fila_id, version, origin_id, resultado, seq) VALUES ($1, $2, $3, $4, $5, $6)', [t, id, version, origen, resultado, seq]);

  async function registrarCambio(tx: ClienteSql, t: TablaHub, id: string, version: number, origen: string, updated_at: number, fila: Record<string, unknown>, ahora: number): Promise<number> {
    const r = await tx.consulta<{ seq: number }>(
      'INSERT INTO hub_cambio (tabla, fila_id, version, origin_id, updated_at, fila, recibido_en) VALUES ($1, $2, $3, $4, $5, $6, $7) RETURNING seq',
      [t.nombre, id, version, origen, updated_at, JSON.stringify(fila), ahora]);
    return Number(r.filas[0]!.seq);
  }

  async function conflicto(tx: ClienteSql, tipo: ConflictoHub['tipo'], t: TablaHub, id: string, origen: string, entrante: unknown, actual: unknown, detalle: string | null, ahora: number): Promise<number> {
    const r = await tx.consulta<{ id: number }>(
      'INSERT INTO hub_conflicto (tipo, tabla, fila_id, origin_id, fila_entrante, fila_actual, detalle, fecha) VALUES ($1, $2, $3, $4, $5, $6, $7, $8) RETURNING id',
      [tipo, t.nombre, id, origen, JSON.stringify(entrante), actual == null ? null : JSON.stringify(actual), detalle, ahora]);
    return Number(r.filas[0]!.id);
  }

  function gana(origen: string, version: number, updated_at: number, u: { origin_id: string; version: number; updated_at: number }): boolean {
    if (origen === u.origin_id) return version > u.version;
    if (updated_at !== u.updated_at) return updated_at > u.updated_at;
    return origen < u.origin_id;
  }

  function masNueva(origen: string, version: number, updated_at: number, actual: Record<string, unknown>): boolean {
    const v = Number(actual['version']);
    if (version !== v) return version > v;
    const u = Number(actual['updated_at']);
    if (updated_at !== u) return updated_at > u;
    return origen < String(actual['origin_id']);
  }

  async function aplicarUno(tx: ClienteSql, origen: string, cambio: CambioEntrante, ahora: number, reponer = false): Promise<ResultadoCambio> {
    const { t, id, version, updated_at, fila } = normalizar(cambio);
    const previo = await recibido(tx, t.nombre, id, version, origen);
    if (previo) return { estado: previo.resultado, ...(previo.seq != null ? { seq: Number(previo.seq) } : {}), duplicado: true };

    const actual = await leerFila(tx, t, id);
    const u = await ultimo(tx, t.nombre, id);
    const igual = actual !== undefined && (u !== undefined || t.tipo === 'libro')
      && t.datos.every((col) => NO_SON_CONTENIDO.has(col) || !(col in fila) || sonIguales(actual[col], fila[col]));
    if (igual) {
      await marcarRecibido(tx, t.nombre, id, version, origen, 'aplicado', u?.seq ?? null);
      return { estado: 'aplicado', ...(u ? { seq: Number(u.seq) } : {}), duplicado: true };
    }

    let resultado: ResultadoCambio;
    if (actual && t.tipo === 'libro') {
      const cid = await conflicto(tx, 'integridad', t, id, origen, fila, sinProyectadas(t, actual), 'LIBRO_CON_OTRO_CONTENIDO', ahora);
      resultado = { estado: 'integridad', conflicto_id: cid };
    } else if (reponer && actual && !masNueva(origen, version, updated_at, actual)) {
      return { estado: 'perdio' };
    } else if (!reponer && actual && u && !gana(origen, version, updated_at, u)) {
      const vigente = sinProyectadas(t, actual);
      const cid = await conflicto(tx, 'lww', t, id, origen, fila, vigente, null, ahora);
      const seq = await registrarCambio(tx, t, id, Number(actual['version']), u.origin_id, Number(actual['updated_at']), vigente, ahora);
      resultado = { estado: 'perdio', seq, conflicto_id: cid };
    } else {
      try {
        await tx.transaccion((sp) => guardar(sp, t, fila));
      } catch (e) {
        if (!esRestriccion(e)) throw e;
        const tipo = esUnicidad(e) ? 'unicidad' : 'integridad';
        const cid = await conflicto(tx, tipo, t, id, origen, fila, null, (e as Error).message, ahora);
        await marcarRecibido(tx, t.nombre, id, version, origen, tipo, null);
        return { estado: tipo, conflicto_id: cid };
      }
      const guardada = sinProyectadas(t, (await leerFila(tx, t, id))!);
      resultado = { estado: 'aplicado', seq: await registrarCambio(tx, t, id, version, origen, updated_at, guardada, ahora) };
      await tx.consulta(
        `UPDATE hub_conflicto SET resuelto = 1, resolucion = 'corregido', resuelto_por = $1, resuelto_en = $2
         WHERE tipo = 'unicidad' AND tabla = $3 AND fila_id = $4 AND resuelto = 0`, [origen, ahora, t.nombre, id]);
      if (!reponer && actual && u && u.origin_id !== origen && version <= u.version) {
        await conflicto(tx, 'lww', t, id, origen, fila, sinProyectadas(t, actual), 'GANO_EL_ENTRANTE', ahora);
      }
    }
    await marcarRecibido(tx, t.nombre, id, version, origen, resultado.estado, resultado.seq ?? null);
    return resultado;
  }

  /**
   * Filas de esos cambios cuya referencia no existe (el padre no está en el hub), como `tabla\0id`. Reemplaza a
   * `PRAGMA foreign_key_check`: Postgres verifica las FK diferidas en el COMMIT sin decir cuál falló.
   */
  async function referenciasRotas(tx: ClienteSql, filas: Iterable<{ tabla: string; id: string }>): Promise<Set<string>> {
    const porTabla = new Map<string, string[]>();
    for (const f of filas) { const l = porTabla.get(f.tabla) ?? []; l.push(f.id); porTabla.set(f.tabla, l); }
    const out = new Set<string>();
    for (const [nombre, ids] of porTabla) {
      for (const r of referencias.get(nombre) ?? []) {
        const rotas = await tx.consulta<{ id: string }>(
          `SELECT h."id" FROM ${q(r.tabla)} h WHERE h."id" = ANY($1) AND h.${q(r.columna)} IS NOT NULL
           AND NOT EXISTS (SELECT 1 FROM ${q(r.destino)} p WHERE p."id" = h.${q(r.columna)})`, [ids]);
        for (const x of rotas.filas) out.add(`${nombre}\0${x.id}`);
      }
    }
    return out;
  }

  async function esperar(tx: ClienteSql, origen: string, cambio: CambioEntrante, ahora: number): Promise<ResultadoCambio> {
    const { t, id, version } = normalizar(cambio);
    const previo = await recibido(tx, t.nombre, id, version, origen);
    if (previo) return { estado: previo.resultado, ...(previo.seq != null ? { seq: Number(previo.seq) } : {}), duplicado: true };
    await tx.consulta('INSERT INTO hub_en_espera (origin_id, tabla, fila_id, version, cambio, recibido_en) VALUES ($1, $2, $3, $4, $5, $6) ON CONFLICT DO NOTHING',
      [origen, t.nombre, id, version, JSON.stringify(cambio), ahora]);
    await marcarRecibido(tx, t.nombre, id, version, origen, 'en_espera', null);
    return { estado: 'en_espera' };
  }

  const olvidarRecibido = (tx: ClienteSql, t: string, id: string, version: number, origen: string) =>
    tx.consulta('DELETE FROM hub_recibido WHERE tabla = $1 AND fila_id = $2 AND version = $3 AND origin_id = $4', [t, id, version, origen]);

  /** Aplica los cambios en espera cuya referencia ya llegó; repite mientras alguno entre (cadenas). */
  async function reintentarEnEspera(tx: ClienteSql, ahora: number): Promise<void> {
    for (let avanzo = true; avanzo;) {
      avanzo = false;
      const pendientes = (await tx.consulta<{ id: number; origin_id: string; tabla: string; fila_id: string; version: number; cambio: string }>(
        'SELECT id, origin_id, tabla, fila_id, version, cambio FROM hub_en_espera ORDER BY id')).filas;
      for (const p of pendientes) {
        const u = await ultimo(tx, p.tabla, p.fila_id);
        if (u && u.origin_id === p.origin_id && Number(u.version) >= Number(p.version)) {
          await tx.consulta('DELETE FROM hub_en_espera WHERE id = $1', [p.id]);
          await olvidarRecibido(tx, p.tabla, p.fila_id, Number(p.version), p.origin_id);
          await marcarRecibido(tx, p.tabla, p.fila_id, Number(p.version), p.origin_id, 'aplicado', u.seq);
          continue;
        }
        let entro = false;
        try {
          await tx.transaccion(async (sp) => {
            await olvidarRecibido(sp, p.tabla, p.fila_id, Number(p.version), p.origin_id);
            await aplicarUno(sp, p.origin_id, JSON.parse(p.cambio) as CambioEntrante, ahora);
            if ((await referenciasRotas(sp, [{ tabla: p.tabla, id: p.fila_id }])).size > 0) throw DESHACER;
            await sp.consulta('DELETE FROM hub_en_espera WHERE id = $1', [p.id]);
          });
          entro = true;
        } catch (e) {
          if (e !== DESHACER) throw e;
        }
        if (entro) avanzo = true;
      }
    }
  }

  /**
   * Aplica un lote en una transacción. Antes del COMMIT busca referencias rotas entre las filas del lote: si hay, se
   * deshace y se vuelve a aplicar con esos cambios en espera (F3 PR1), como hace SQLite con `foreign_key_check`.
   */
  async function aplicarLoteInterno(origenes: readonly string[], cambios: readonly CambioEntrante[], ahora: number, reponer = false): Promise<ResultadoCambio[]> {
    const claves = cambios.map((cambio) => { const n = normalizar(cambio); return { tabla: n.t.nombre, id: n.id }; });
    const enEspera = new Set<number>();
    for (;;) {
      let rotas: Set<string> | null = null;
      try {
        return await c.transaccion(async (tx) => {
          const res: (ResultadoCambio | null)[] = [];
          for (let i = 0; i < cambios.length; i++) res.push(enEspera.has(i) ? null : await aplicarUno(tx, origenes[i]!, cambios[i]!, ahora, reponer));
          const r = await referenciasRotas(tx, claves.filter((_, i) => !enEspera.has(i)));
          if (r.size > 0) { rotas = r; throw DESHACER; }
          const out: ResultadoCambio[] = [];
          for (let i = 0; i < res.length; i++) out.push(res[i] ?? await esperar(tx, origenes[i]!, cambios[i]!, ahora));
          await reintentarEnEspera(tx, ahora);
          return out;
        });
      } catch (e) {
        if (e === DESHACER && rotas) {
          const antes = enEspera.size;
          const r: Set<string> = rotas;
          claves.forEach((k, i) => { if (r.has(`${k.tabla}\0${k.id}`)) enEspera.add(i); });
          if (enEspera.size === antes) throw new Error('LOTE_FK_ROTA');
          continue;
        }
        if (codigo(e) === '23503') throw new Error('LOTE_FK_ROTA');
        throw e;
      }
    }
  }

  const ultimoCursorEn = async (tx: ClienteSql) =>
    Number((await tx.consulta<{ s: number }>('SELECT COALESCE(MAX(seq), 0) AS s FROM hub_cambio')).filas[0]!.s);

  // ADR-160: la base nueva recibe su época al abrirse.
  await c.consulta('INSERT INTO hub_epoca (id, epoca, desde_ms, cursor_al_restaurar) VALUES (1, $1, $2, NULL) ON CONFLICT (id) DO NOTHING', [randomUUID(), Date.now()]);
  const leerEpoca = async (tx: ClienteSql): Promise<EpocaHub> => {
    const f = (await tx.consulta<{ epoca: string; desde_ms: number; cursor_al_restaurar: number | null }>(
      'SELECT epoca, desde_ms, cursor_al_restaurar FROM hub_epoca WHERE id = 1')).filas[0]!;
    return { epoca: f.epoca, desde_ms: Number(f.desde_ms), cursor_al_restaurar: f.cursor_al_restaurar == null ? null : Number(f.cursor_al_restaurar) };
  };
  let epocaVigente = await leerEpoca(c);
  // F4 PR5: en la nube, `nueva-epoca` corre en otro proceso mientras el servidor atiende. La época se vuelve a leer de
  // la base cada pocos segundos, así las cajas ven el cambio sin reiniciar el servicio.
  let epocaLeidaMs = Date.now();
  const RELEER_EPOCA_MS = 5_000;

  const aConflicto = (f: Record<string, unknown>): ConflictoHub => ({
    ...(f as unknown as ConflictoHub), id: Number(f['id']), fecha: Number(f['fecha']), resuelto: Number(f['resuelto']),
    resuelto_en: f['resuelto_en'] == null ? null : Number(f['resuelto_en']),
  });

  return {
    async aplicarLote(origen, cambios, ahora = Math.floor(Date.now() / 1000)) {
      for (const cambio of cambios) normalizar(cambio);
      return aplicarLoteInterno(cambios.map(() => origen), cambios, ahora);
    },

    async reponerLote(cambios, ahora = Math.floor(Date.now() / 1000)) {
      const origenes = cambios.map((cambio) => {
        normalizar(cambio);
        const o = cambio.fila?.['origin_id'];
        if (typeof o !== 'string' || !o) throw new Error(`CAMBIO_INVALIDO: ${cambio.tabla} sin origin_id`);
        return o;
      });
      return aplicarLoteInterno(origenes, cambios, ahora, true);
    },

    async cambiosDesde(cursor, limite) {
      const filas = (await c.consulta<Omit<CambioRegistrado, 'fila'> & { fila: string }>(
        'SELECT seq, tabla, fila_id, version, origin_id, updated_at, fila FROM hub_cambio WHERE seq > $1 ORDER BY seq LIMIT $2', [cursor, limite + 1])).filas;
      const hayMas = filas.length > limite;
      const cambios = filas.slice(0, limite).map((f) => ({
        ...f, seq: Number(f.seq), version: Number(f.version), updated_at: Number(f.updated_at), fila: JSON.parse(f.fila) as Record<string, unknown>,
      }));
      return { cambios, hasta: cambios.length ? cambios[cambios.length - 1]!.seq : cursor, hayMas };
    },

    async snapshot() {
      // El cursor y las filas son de un mismo instante: con el pool, la transacción toma el mismo lock del negocio que sus
      // escrituras (`clienteSobrePool`), así que nada del negocio se confirma mientras se lee; con una sola conexión, las
      // transacciones van en cola. (F4 PR5: `SET TRANSACTION ISOLATION LEVEL` acá fallaba en un Postgres real, porque el
      // pool ya corrió el lock; PGlite no lo detectaba.)
      return c.transaccion(async (tx) => {
        const cursor = await ultimoCursorEn(tx);
        const out: { tabla: string; filas: Record<string, unknown>[] }[] = [];
        for (const n of [...tablas.keys()].sort()) {
          const t = tablas.get(n)!;
          const filas = (await tx.consulta(`SELECT ${t.datos.map(q).join(', ')} FROM ${q(n)} ORDER BY "id"`)).filas.map((f) => aTerminal(t, f));
          out.push({ tabla: n, filas });
        }
        return { cursor, tablas: out };
      });
    },

    async conflictos() {
      return (await c.consulta('SELECT * FROM hub_conflicto ORDER BY id')).filas.map(aConflicto);
    },

    async listarConflictos(f) {
      const limite = Math.min(Math.max(Math.trunc(f.limite ?? 50), 1), 200);
      const donde: string[] = [];
      const args: unknown[] = [];
      const p = (v: unknown) => { args.push(v); return `$${args.length}`; };
      if (f.id != null) donde.push(`id = ${p(f.id)}`);
      if (f.pendientes) donde.push('resuelto = 0');
      if (f.tipo) donde.push(`tipo = ${p(f.tipo)}`);
      if (f.antesDeId != null) donde.push(`id < ${p(f.antesDeId)}`);
      const filas = (await c.consulta(
        `SELECT * FROM hub_conflicto ${donde.length ? `WHERE ${donde.join(' AND ')}` : ''} ORDER BY id DESC LIMIT ${p(limite + 1)}`, args)).filas.map(aConflicto);
      const enEspera = Number((await c.consulta<{ n: number }>('SELECT COUNT(*) AS n FROM hub_en_espera')).filas[0]!.n);
      return { conflictos: filas.slice(0, limite), hayMas: filas.length > limite, enEspera };
    },

    async resolverConflicto(id, r, ahora = Math.floor(Date.now() / 1000)) {
      return c.transaccion(async (tx) => {
        const fila = (await tx.consulta('SELECT * FROM hub_conflicto WHERE id = $1', [id])).filas[0];
        if (!fila) throw new Error('CONFLICTO_INEXISTENTE');
        const cf = aConflicto(fila);
        if (cf.resuelto) throw new Error('CONFLICTO_YA_RESUELTO');
        const validas: Record<ConflictoHub['tipo'], readonly string[]> = { lww: ['revisado', 'recuperado'], integridad: ['revisado'], unicidad: [] };
        if (!validas[cf.tipo].includes(r.resolucion)) throw new Error('RESOLUCION_NO_VALIDA');
        const por = String(r.por ?? '').trim().slice(0, 120);
        if (!por) throw new Error('RESOLUCION_SIN_AUTOR');
        await tx.consulta('UPDATE hub_conflicto SET resuelto = 1, resolucion = $1, resuelto_por = $2, resuelto_en = $3 WHERE id = $4', [r.resolucion, por, ahora, id]);
        return aConflicto((await tx.consulta('SELECT * FROM hub_conflicto WHERE id = $1', [id])).filas[0]!);
      });
    },

    ultimoCursor: () => ultimoCursorEn(c),

    async epoca() {
      if (Date.now() - epocaLeidaMs > RELEER_EPOCA_MS) { epocaVigente = await leerEpoca(c); epocaLeidaMs = Date.now(); }
      return epocaVigente;
    },

    async nuevaEpoca(ahoraMs = Date.now()) {
      await c.transaccion(async (tx) => {
        await tx.consulta('UPDATE hub_epoca SET epoca = $1, desde_ms = $2, cursor_al_restaurar = $3 WHERE id = 1', [randomUUID(), ahoraMs, await ultimoCursorEn(tx)]);
      });
      epocaVigente = await leerEpoca(c);
      return epocaVigente;
    },
  };
}
