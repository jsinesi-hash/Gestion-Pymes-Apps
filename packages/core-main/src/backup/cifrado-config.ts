// Con qué clave se cifran las copias de esta PC (ADR-168). Aparte de `clave-backup.ts` (que usa Electron)
// para que los engines se puedan probar en Node, igual que `firma-config.ts`.
import type { EstadoClaveBackup } from '@ferreteria/shared';
import { leerFlag, type DbConfig } from '../configuracion';
import type { LlavesBackup } from './cifrado';

/**
 * Marca en la base de que las copias llevan contraseña. La clave no viaja con la base: sin esta marca,
 * al restaurar en una PC nueva las copias volverían a salir sin cifrar y nadie se enteraría.
 */
export const PARAMETRO_CON_CLAVE = 'backup_con_clave';

export interface AlmacenClaveBackup {
  /** `null` si no hay nada guardado; lanza si hay algo y no se puede abrir. */
  leer(): LlavesBackup | null;
  guardar(llaves: LlavesBackup): void;
  borrar(): void;
}

let almacen: AlmacenClaveBackup | null = null;

export function configurarCifradoBackup(a: AlmacenClaveBackup | null): void {
  almacen = a;
}

export function almacenClaveBackup(): AlmacenClaveBackup {
  if (!almacen) throw new Error('SAFE_STORAGE_NO_DISPONIBLE');
  return almacen;
}

export function leerClaveBackup(db: DbConfig): { estado: EstadoClaveBackup['estado']; llaves: LlavesBackup | null } {
  let llaves: LlavesBackup | null;
  try {
    llaves = almacen?.leer() ?? null;
  } catch (e) {
    console.error('[backup] no se pudo leer la clave de los backups:', (e as Error).message);
    return { estado: 'ilegible', llaves: null };
  }
  if (llaves) return { estado: 'activa', llaves };
  return { estado: leerFlag(db, PARAMETRO_CON_CLAVE) ? 'ilegible' : 'sin_clave', llaves: null };
}
