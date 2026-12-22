import { combinarRegistros, registroSyncCore, type RegistroSync } from '@core/db';

/**
 * Tipo de sync de cada tabla propia de Servicios (ADR-150 §3). La 1.0 funciona en una sola PC, pero toda tabla
 * nueva se declara igual, para poder sumar cajas sin migrar datos. Lo exige `b2-sync-fields.test.ts`.
 */
export const REGISTRO_SYNC_SERVICIOS: RegistroSync = {};

/** Registro completo de Servicios: núcleo + app. */
export function registroSyncServicios(): RegistroSync {
  return combinarRegistros(registroSyncCore(), REGISTRO_SYNC_SERVICIOS);
}
