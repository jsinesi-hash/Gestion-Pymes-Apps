// F4 PR2 (ADR-161): emparejamiento de cajas (ADR-150 §2) y coordinación (ADR-152, ADR-154, ADR-155 §4) en Postgres.
// Mismas reglas que `../terminales.ts` y `../coordinacion.ts`; las tablas las crea `prepararEsquemaPostgres`.
import { randomBytes, randomInt } from 'node:crypto';
import {
  CAJA_VALIDA, SERIE_VALIDA, TAMANO_MAXIMO, VIGENCIA_COORDINADORA_MS,
  type CoordinacionHub, type TurnoCompartido,
} from '../coordinacion';
import { ALFABETO, normalizarCodigo, ORIGIN_VALIDO, sha256, VIGENCIA_CODIGO_MIN, type RegistroTerminales, type TerminalHub } from '../terminales';
import type { ClienteSql } from './cliente';

type ConPromesas<I> = { [K in keyof I]: I[K] extends (...a: infer A) => infer R ? (...a: A) => Promise<Awaited<R>> : never };
export type RegistroTerminalesPostgres = ConPromesas<RegistroTerminales>;
export type CoordinacionHubPostgres = ConPromesas<CoordinacionHub>;

const ahoraS = () => Math.floor(Date.now() / 1000);
const num = (v: unknown) => (v == null ? null : Number(v));

export function abrirTerminalesPostgres(c: ClienteSql): RegistroTerminalesPostgres {
  async function originLibre(tx: ClienteSql, propuesto: string | undefined): Promise<string> {
    const tomado = async (o: string) => (await tx.consulta('SELECT 1 FROM hub_terminal WHERE origin_id = $1', [o])).filas.length > 0;
    if (propuesto && ORIGIN_VALIDO.test(propuesto) && !(await tomado(propuesto))) return propuesto;
    for (let n = 1; ; n++) if (!(await tomado(`C${n}`))) return `C${n}`;
  }

  return {
    async generarCodigo(ahora = ahoraS(), minutos = VIGENCIA_CODIGO_MIN) {
      const crudo = Array.from({ length: 8 }, () => ALFABETO[randomInt(ALFABETO.length)]).join('');
      const vence_en = ahora + minutos * 60;
      await c.consulta('INSERT INTO hub_codigo (codigo_hash, creado_en, vence_en) VALUES ($1, $2, $3)', [sha256(crudo), ahora, vence_en]);
      return { codigo: `${crudo.slice(0, 4)}-${crudo.slice(4)}`, vence_en };
    },

    emparejar(codigo, datos, ahora = ahoraS()) {
      return c.transaccion(async (tx) => {
        const hash = sha256(normalizarCodigo(codigo));
        const fila = (await tx.consulta<{ vence_en: number; usado_en: number | null }>(
          'SELECT vence_en, usado_en FROM hub_codigo WHERE codigo_hash = $1 FOR UPDATE', [hash])).filas[0];
        if (!fila) throw new Error('CODIGO_INVALIDO');
        if (fila.usado_en != null) throw new Error('CODIGO_USADO');
        if (ahora > Number(fila.vence_en)) throw new Error('CODIGO_VENCIDO');
        const nombre = String(datos.nombre ?? '').trim().slice(0, 60) || 'Terminal';
        const origin_id = await originLibre(tx, datos.origin_id_propuesto);
        const credencial = randomBytes(32).toString('base64url');
        await tx.consulta('UPDATE hub_codigo SET usado_en = $1, origin_id = $2 WHERE codigo_hash = $3', [ahora, origin_id, hash]);
        await tx.consulta('INSERT INTO hub_terminal (origin_id, nombre, credencial_hash, emparejada_en) VALUES ($1, $2, $3, $4)',
          [origin_id, nombre, sha256(credencial), ahora]);
        return { origin_id, credencial };
      });
    },

    async autenticar(credencial, ahora = ahoraS(), versiones) {
      if (!credencial) return null;
      const r = await c.consulta<{ origin_id: string }>(
        `UPDATE hub_terminal SET ultimo_contacto = $1, version_protocolo = COALESCE($2, version_protocolo),
         version_esquema = COALESCE($3, version_esquema) WHERE credencial_hash = $4 AND revocada_en IS NULL RETURNING origin_id`,
        [ahora, versiones?.protocolo ?? null, versiones?.esquema ?? null, sha256(credencial)]);
      return r.filas[0] ? { origin_id: r.filas[0].origin_id } : null;
    },

    async revocar(origin_id, ahora = ahoraS()) {
      const r = await c.consulta('UPDATE hub_terminal SET revocada_en = $1 WHERE origin_id = $2 AND revocada_en IS NULL', [ahora, origin_id]);
      if (r.cambiadas === 0 && (await c.consulta('SELECT 1 FROM hub_terminal WHERE origin_id = $1', [origin_id])).filas.length === 0) {
        throw new Error('TERMINAL_INEXISTENTE');
      }
    },

    async listar() {
      const filas = (await c.consulta<TerminalHub>(
        'SELECT origin_id, nombre, emparejada_en, revocada_en, ultimo_contacto, version_protocolo, version_esquema FROM hub_terminal ORDER BY origin_id')).filas;
      return filas.map((t) => ({
        ...t, emparejada_en: Number(t.emparejada_en), revocada_en: num(t.revocada_en), ultimo_contacto: num(t.ultimo_contacto),
        version_protocolo: num(t.version_protocolo), version_esquema: num(t.version_esquema),
      }));
    },
  };
}

export function abrirCoordinacionPostgres(c: ClienteSql, o: { vigenciaMs?: number } = {}): CoordinacionHubPostgres {
  const vigencia = o.vigenciaMs ?? VIGENCIA_COORDINADORA_MS;
  const leerTurno = async (tx: ClienteSql): Promise<TurnoCompartido | null> => {
    const f = (await tx.consulta<TurnoCompartido>('SELECT caja_id, origin_id, abierta_en_ms FROM hub_caja_compartida WHERE id = 1')).filas[0];
    return f ? { ...f, abierta_en_ms: Number(f.abierta_en_ms) } : null;
  };
  const entero = (n: unknown, min: number, max: number) => Number.isSafeInteger(n) && (n as number) >= min && (n as number) <= max;

  return {
    pedirCoordinadora(origen, ahoraMs = Date.now()) {
      return c.transaccion(async (tx) => {
        await tx.ejecutar('LOCK TABLE hub_coordinadora IN EXCLUSIVE MODE');
        const actual = (await tx.consulta<{ origin_id: string; vence_en_ms: number }>('SELECT origin_id, vence_en_ms FROM hub_coordinadora WHERE id = 1')).filas[0];
        if (actual && actual.origin_id !== origen && Number(actual.vence_en_ms) > ahoraMs) {
          return { coordinadora: false, origin_id: actual.origin_id, vigencia_ms: Number(actual.vence_en_ms) - ahoraMs };
        }
        await tx.consulta(
          'INSERT INTO hub_coordinadora (id, origin_id, vence_en_ms) VALUES (1, $1, $2) ON CONFLICT (id) DO UPDATE SET origin_id = excluded.origin_id, vence_en_ms = excluded.vence_en_ms',
          [origen, ahoraMs + vigencia]);
        return { coordinadora: true, origin_id: origen, vigencia_ms: vigencia };
      });
    },

    async soltarCoordinadora(origen) {
      await c.consulta('DELETE FROM hub_coordinadora WHERE id = 1 AND origin_id = $1', [origen]);
    },

    asignarBloque(serie, origen, p, ahoraMs = Date.now()) {
      if (!SERIE_VALIDA.test(serie) || !entero(p.tamano, 1, TAMANO_MAXIMO) || !entero(p.minimo, 1, Number.MAX_SAFE_INTEGER - TAMANO_MAXIMO)) {
        return Promise.reject(new Error('BLOQUE_INVALIDO'));
      }
      return c.transaccion(async (tx) => {
        await tx.ejecutar('LOCK TABLE hub_bloque IN EXCLUSIVE MODE');
        const ultimo = Number((await tx.consulta<{ hasta: number | null }>('SELECT MAX(hasta) AS hasta FROM hub_bloque WHERE serie = $1', [serie])).filas[0]?.hasta ?? 0);
        const desde = Math.max(ultimo + 1, p.minimo);
        const hasta = desde + p.tamano - 1;
        await tx.consulta('INSERT INTO hub_bloque (serie, desde, hasta, origin_id, asignado_en) VALUES ($1, $2, $3, $4, $5)', [serie, desde, hasta, origen, ahoraMs]);
        return { serie, desde, hasta };
      });
    },

    async declararBloques(origen, bloques, ahoraMs = Date.now()) {
      for (const b of bloques) {
        const ok = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 1;
        if (!SERIE_VALIDA.test(String(b?.serie ?? '')) || !ok(b.desde) || !ok(b.hasta) || b.hasta < b.desde || b.hasta - b.desde >= TAMANO_MAXIMO) {
          throw new Error('BLOQUE_INVALIDO');
        }
      }
      await c.transaccion(async (tx) => {
        for (const b of bloques) {
          await tx.consulta('INSERT INTO hub_bloque (serie, desde, hasta, origin_id, asignado_en) VALUES ($1, $2, $3, $4, $5) ON CONFLICT DO NOTHING',
            [b.serie, b.desde, b.hasta, origen, ahoraMs]);
        }
      });
    },

    async bloques() {
      const filas = (await c.consulta<{ serie: string; desde: number; hasta: number; origin_id: string; asignado_en: number }>(
        'SELECT serie, desde, hasta, origin_id, asignado_en FROM hub_bloque ORDER BY serie, desde')).filas;
      return filas.map((b) => ({ ...b, desde: Number(b.desde), hasta: Number(b.hasta), asignado_en: Number(b.asignado_en) }));
    },

    abrirCajaCompartida(cajaId, origen, ahoraMs = Date.now()) {
      if (!CAJA_VALIDA.test(cajaId)) return Promise.reject(new Error('CAJA_INVALIDA'));
      return c.transaccion(async (tx) => {
        await tx.ejecutar('LOCK TABLE hub_caja_compartida IN EXCLUSIVE MODE');
        const t = await leerTurno(tx);
        if (t) return { abierta: t.caja_id === cajaId, caja_id: t.caja_id, origin_id: t.origin_id };
        await tx.consulta('INSERT INTO hub_caja_compartida (id, caja_id, origin_id, abierta_en_ms) VALUES (1, $1, $2, $3)', [cajaId, origen, ahoraMs]);
        return { abierta: true, caja_id: cajaId, origin_id: origen };
      });
    },

    cerrarCajaCompartida(cajaId) {
      if (!CAJA_VALIDA.test(cajaId)) return Promise.reject(new Error('CAJA_INVALIDA'));
      return c.transaccion(async (tx) => {
        await tx.ejecutar('LOCK TABLE hub_caja_compartida IN EXCLUSIVE MODE');
        const t = await leerTurno(tx);
        if (t && t.caja_id !== cajaId) return { cerrada: false, caja_id: t.caja_id };
        await tx.consulta('DELETE FROM hub_caja_compartida WHERE id = 1');
        return { cerrada: true, caja_id: null };
      });
    },

    cajaCompartida: () => leerTurno(c),
  };
}
