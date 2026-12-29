import type { IpcMain } from 'electron';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { registerCoreHandlers, ipcConPoliticas, type ImpresorHtml } from '@core/main';
import type * as schema from '../db/schema';
import { navegacionServicios } from '../../common/navegacion';
import { registerCatalogoHandlers } from './catalogo';
import { registerComisionHandlers } from './comision';
import { registerEquipoHandlers } from './equipo';
import { registerFichaHandlers } from './ficha';
import { POLITICAS_CANALES_SERVICIOS } from './politicas-canales';
import { registerRecordatorioHandlers, type AbrirEnlace } from './recordatorio';
import { EXPORTADORES_SERVICIOS, registerReporteHandlers } from './reporte';
import { registerSenaHandlers } from './sena';
import { registerStockHandlers } from './stock';
import { registerTurnoHandlers } from './turnos';
import { lineasFiscalesServicios, registerVentaHandlers } from './venta';

type Db = BetterSQLite3Database<typeof schema>;

export type RegistrarServiciosDeps = {
  migrationsFolder: string;
  imprimirHtml: ImpresorHtml;
  /** Abre una dirección en el navegador de la PC. */
  abrirEnlace: AbrirEnlace;
};

/**
 * Registra todos los canales IPC de Servicios, cada uno con su política (ADR-145). Vive aparte de `index.ts`
 * para que el test de permisos registre exactamente los mismos canales. La 1.0 funciona en una sola PC: no se
 * pasan `sync` ni `hubLocal`.
 */
export function registrarHandlersServicios(ipcMain: IpcMain, db: Db, deps: RegistrarServiciosDeps): void {
  const ipc = ipcConPoliticas(ipcMain, POLITICAS_CANALES_SERVICIOS);
  registerCoreHandlers(ipc, db, {
    migrationsFolder: deps.migrationsFolder,
    navegacion: navegacionServicios,
    exportadores: EXPORTADORES_SERVICIOS,
    lineasDeVenta: (tx, ventaId) => lineasFiscalesServicios(tx as unknown as Db, ventaId),
    imprimirHtml: deps.imprimirHtml,
  });
  registerEquipoHandlers(ipc, db);
  registerCatalogoHandlers(ipc, db);
  registerTurnoHandlers(ipc, db);
  registerStockHandlers(ipc, db);
  registerVentaHandlers(ipc, db);
  registerSenaHandlers(ipc, db);
  registerComisionHandlers(ipc, db);
  registerFichaHandlers(ipc, db);
  registerRecordatorioHandlers(ipc, db, deps.abrirEnlace);
  registerReporteHandlers(ipc, db);
}
