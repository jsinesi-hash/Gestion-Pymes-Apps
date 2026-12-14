// Coordinación entre terminales (ADR-152 §2, ADR-154 §2; F2 PR5). El hub no corre lógica de dominio
// (ADR-149 §1): solo otorga el permiso de terminal coordinadora, con vencimiento, y reparte bloques de
// correlativos por serie. Qué hace la coordinadora y qué numera cada serie lo decide la app.
import type { Asincronico } from './asincronico';
import type * as BetterSqlite3 from 'better-sqlite3';

export interface PermisoCoordinadora {
  /** ¿La terminal que pidió es la coordinadora? */
  readonly coordinadora: boolean;
  /** Terminal que tiene el permiso. */
  readonly origin_id: string;
  /** Cuánto le queda al permiso vigente, en ms (la terminal no compara relojes con el hub). */
  readonly vigencia_ms: number;
}

export interface BloqueAsignado { readonly serie: string; readonly desde: number; readonly hasta: number }

/** F3 PR4 (ADR-155 §3 y §4): resultado de abrir el turno compartido (si no abrió, el que ya está abierto). */
export interface AperturaCajaCompartida { readonly abierta: boolean; readonly caja_id: string; readonly origin_id: string }
/** `cerrada: false` = hay otro turno abierto (`caja_id`); sin turno abierto no hay nada que cerrar. */
export interface CierreCajaCompartida { readonly cerrada: boolean; readonly caja_id: string | null }
export interface TurnoCompartido { readonly caja_id: string; readonly origin_id: string; readonly abierta_en_ms: number }
export interface BloqueHub extends BloqueAsignado { readonly origin_id: string; readonly asignado_en: number }

export interface CoordinacionHubSqlite {
  /** Otorga o renueva el permiso si está libre, vencido o ya es de esa terminal. */
  pedirCoordinadora(origen: string, ahoraMs?: number): PermisoCoordinadora;
  /** Libera el permiso si es de esa terminal (al desemparejar o revocar). */
  soltarCoordinadora(origen: string): void;
  /**
   * Siguiente bloque de la serie: empieza después del último repartido y nunca antes de `minimo` (el
   * próximo número que la terminal sabe libre, por lo que ya vio en su base).
   */
  asignarBloque(serie: string, origen: string, p: { minimo: number; tamano: number }, ahoraMs?: number): BloqueAsignado;
  bloques(): BloqueHub[];
  /**
   * ADR-160: bloques que una caja declara tener, al reenviar lo suyo después de una restauración. Se anotan si
   * el hub no los tenía (la copia era anterior), para no volver a repartir esos números.
   */
  declararBloques(origen: string, bloques: readonly BloqueAsignado[], ahoraMs?: number): void;
  /**
   * F3 PR4 (ADR-155 §4): abrir y cerrar un turno compartido pasa por el hub, para que no haya dos abiertos.
   * Abrir el mismo turno otra vez (un reintento tras un corte) es idempotente.
   */
  abrirCajaCompartida(cajaId: string, origen: string, ahoraMs?: number): AperturaCajaCompartida;
  cerrarCajaCompartida(cajaId: string): CierreCajaCompartida;
  cajaCompartida(): TurnoCompartido | null;
}

export const VIGENCIA_COORDINADORA_MS = 120_000;
export const SERIE_VALIDA = /^[a-z][a-z0-9_]{0,31}$/;
export const CAJA_VALIDA = /^[A-Za-z0-9-]{1,64}$/;
export const TAMANO_MAXIMO = 100_000;

/** El contrato que usa el servidor (F4, ADR-161): SQLite lo cumple síncrono y Postgres con promesas. */
export type CoordinacionHub = Asincronico<CoordinacionHubSqlite>;

export function abrirCoordinacion(sqlite: BetterSqlite3.Database, o: { vigenciaMs?: number } = {}): CoordinacionHubSqlite {
  const vigencia = o.vigenciaMs ?? VIGENCIA_COORDINADORA_MS;
  const stActual = sqlite.prepare('SELECT origin_id, vence_en_ms FROM hub_coordinadora WHERE id = 1');
  const stOtorgar = sqlite.prepare(
    'INSERT INTO hub_coordinadora (id, origin_id, vence_en_ms) VALUES (1, ?, ?) ' +
    'ON CONFLICT (id) DO UPDATE SET origin_id = excluded.origin_id, vence_en_ms = excluded.vence_en_ms',
  );
  const stUltimo = sqlite.prepare('SELECT MAX(hasta) AS hasta FROM hub_bloque WHERE serie = ?');
  const stInsertar = sqlite.prepare('INSERT INTO hub_bloque (serie, desde, hasta, origin_id, asignado_en) VALUES (?, ?, ?, ?, ?)');

  const pedir = sqlite.transaction((origen: string, ahora: number): PermisoCoordinadora => {
    const actual = stActual.get() as { origin_id: string; vence_en_ms: number } | undefined;
    if (actual && actual.origin_id !== origen && actual.vence_en_ms > ahora) {
      return { coordinadora: false, origin_id: actual.origin_id, vigencia_ms: actual.vence_en_ms - ahora };
    }
    stOtorgar.run(origen, ahora + vigencia);
    return { coordinadora: true, origin_id: origen, vigencia_ms: vigencia };
  });

  const asignar = sqlite.transaction((serie: string, origen: string, minimo: number, tamano: number, ahora: number): BloqueAsignado => {
    const ultimo = (stUltimo.get(serie) as { hasta: number | null }).hasta ?? 0;
    const desde = Math.max(ultimo + 1, minimo);
    const hasta = desde + tamano - 1;
    stInsertar.run(serie, desde, hasta, origen, ahora);
    return { serie, desde, hasta };
  });

  const stTurno = sqlite.prepare('SELECT caja_id, origin_id, abierta_en_ms FROM hub_caja_compartida WHERE id = 1');
  const abrirTurno = sqlite.transaction((cajaId: string, origen: string, ahora: number): AperturaCajaCompartida => {
    const t = stTurno.get() as TurnoCompartido | undefined;
    if (t) return { abierta: t.caja_id === cajaId, caja_id: t.caja_id, origin_id: t.origin_id };
    sqlite.prepare('INSERT INTO hub_caja_compartida (id, caja_id, origin_id, abierta_en_ms) VALUES (1, ?, ?, ?)').run(cajaId, origen, ahora);
    return { abierta: true, caja_id: cajaId, origin_id: origen };
  });
  const cerrarTurno = sqlite.transaction((cajaId: string): CierreCajaCompartida => {
    const t = stTurno.get() as TurnoCompartido | undefined;
    if (t && t.caja_id !== cajaId) return { cerrada: false, caja_id: t.caja_id };
    sqlite.prepare('DELETE FROM hub_caja_compartida WHERE id = 1').run();
    return { cerrada: true, caja_id: null };
  });

  return {
    abrirCajaCompartida(cajaId, origen, ahoraMs = Date.now()) {
      if (!CAJA_VALIDA.test(cajaId)) throw new Error('CAJA_INVALIDA');
      return abrirTurno(cajaId, origen, ahoraMs);
    },
    cerrarCajaCompartida(cajaId) {
      if (!CAJA_VALIDA.test(cajaId)) throw new Error('CAJA_INVALIDA');
      return cerrarTurno(cajaId);
    },
    cajaCompartida: () => (stTurno.get() as TurnoCompartido | undefined) ?? null,
    pedirCoordinadora: (origen, ahoraMs = Date.now()) => pedir(origen, ahoraMs),
    soltarCoordinadora(origen) {
      sqlite.prepare('DELETE FROM hub_coordinadora WHERE id = 1 AND origin_id = ?').run(origen);
    },
    asignarBloque(serie, origen, p, ahoraMs = Date.now()) {
      const entero = (n: unknown, min: number, max: number) => Number.isSafeInteger(n) && (n as number) >= min && (n as number) <= max;
      if (!SERIE_VALIDA.test(serie) || !entero(p.tamano, 1, TAMANO_MAXIMO) || !entero(p.minimo, 1, Number.MAX_SAFE_INTEGER - TAMANO_MAXIMO)) {
        throw new Error('BLOQUE_INVALIDO');
      }
      return asignar(serie, origen, p.minimo, p.tamano, ahoraMs);
    },
    declararBloques(origen, bloques, ahoraMs = Date.now()) {
      for (const b of bloques) {
        const entero = (n: unknown) => Number.isSafeInteger(n) && (n as number) >= 1;
        if (!SERIE_VALIDA.test(String(b?.serie ?? '')) || !entero(b.desde) || !entero(b.hasta) || b.hasta < b.desde || b.hasta - b.desde >= TAMANO_MAXIMO) {
          throw new Error('BLOQUE_INVALIDO');
        }
      }
      sqlite.transaction(() => {
        const st = sqlite.prepare('INSERT OR IGNORE INTO hub_bloque (serie, desde, hasta, origin_id, asignado_en) VALUES (?, ?, ?, ?, ?)');
        for (const b of bloques) st.run(b.serie, b.desde, b.hasta, origen, ahoraMs);
      })();
    },
    bloques() {
      return sqlite.prepare('SELECT serie, desde, hasta, origin_id, asignado_en FROM hub_bloque ORDER BY serie, desde').all() as BloqueHub[];
    },
  };
}
