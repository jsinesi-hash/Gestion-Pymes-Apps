import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { ValidationError, getOriginId, str } from '@core/main';
import { esFecha } from '../../common/horarios';
import type * as schema from '../db/schema';

export type Db = BetterSQLite3Database<typeof schema>;
type Datos = Record<string, unknown>;

export const datos = (payload: unknown) => (payload ?? {}) as Datos;

// Campos de sync y de auditoría que lleva cada alta y cada cambio.
export const alta = (now: Date) => ({ version: 1, origin_id: getOriginId(), sync_state: 'pending' as const, updated_at: now });
export const cambio = (version: number, now: Date) => ({ version: version + 1, sync_state: 'pending' as const, updated_at: now });
export const creado = (usuarioId: string, now: Date) => ({ usuario_creacion_id: usuarioId, fecha_creacion: now });
export const modificado = (usuarioId: string, now: Date) => ({ usuario_modificacion_id: usuarioId, fecha_actualizacion: now });

export const existe = <T>(fila: T | undefined): T => {
  if (!fila) throw new Error('NOT_FOUND');
  return fila;
};

export function fecha(v: unknown, campo: string): string {
  const s = str(v, campo);
  if (!esFecha(s)) throw new ValidationError(campo, 'FECHA');
  return s;
}

export function agrupar<T, V>(filas: readonly T[], clave: (fila: T) => string, valor: (fila: T) => V): Map<string, V[]> {
  const grupos = new Map<string, V[]>();
  for (const f of filas) {
    const grupo = grupos.get(clave(f));
    if (grupo) grupo.push(valor(f));
    else grupos.set(clave(f), [valor(f)]);
  }
  return grupos;
}

/** Compara en JS y no con `lower()`: el de SQLite no pasa a minúscula las letras con acento. */
export function exigirNombreLibre(otras: readonly { nombre: string }[], nombre: string, error: string): void {
  if (otras.some((x) => x.nombre.toLowerCase() === nombre.toLowerCase())) throw new Error(error);
}
