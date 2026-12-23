import type { IpcMain } from 'electron';
import type { Navegacion } from '@ferreteria/shared';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import type * as coreSchema from '@core/db';
import { registerAuthHandlers } from './ipc/auth';
import type { EnviadorCorreo } from './auth/recuperacion';
import { registerPreferenciasHandlers } from './ipc/preferencias';
import { registerParametrosHandlers } from './ipc/parametros';
import { registerGeoHandlers } from './ipc/geo';
import { registerImpuestoHandlers } from './ipc/impuesto';
import { registerClienteHandlers } from './ipc/cliente';
import { registerCtaCteHandlers } from './ipc/ctacte';
import { registerProveedorHandlers, type ProveedorHooks } from './ipc/proveedor';
import { registerCajaHandlers, type CajaHooks } from './ipc/caja';
import { registerBackupHandlers } from './ipc/backup';
import { registerRestoreHandlers } from './ipc/restore';
import { registerDialogHandlers } from './ipc/dialog';
import { registerMenuHandlers } from './ipc/menu';
import { registerSistemaHandlers } from './ipc/sistema';
import { registerSmtpHandlers } from './ipc/smtp';
import { registerArcaHandlers } from './ipc/arca';
import type { LineasDeVenta } from './arca/comprobantes';
import { registerHubLocalHandlers, registerSyncHandlers } from './ipc/sync';
import type { OpcionesSyncTerminal } from './sync/terminal-sync';
import type { OpcionesHubLocal } from './sync/hub-local';
import type { DbSync } from './sync/cliente';
import { crearEnviadorSmtpReal } from './correo/enviador-smtp';
import { registerVentaListByCajaHandler } from './venta/listar-por-caja';
import { registerPrintHtmlHandler, type ImpresorHtml } from './ipc/print';
import { registerExportarHandlers, crearExportarEjecutar, EXPORTADORES_CORE, type Exportador } from './ipc/exportar';

export type CoreHandlersOpts = {
  migrationsFolder: string;
  navegacion: Navegacion;
  exportadores?: readonly Exportador[];
  caja?: CajaHooks;
  proveedor?: ProveedorHooks;
  imprimirHtml?: ImpresorHtml;
  /** Facturar una venta ya hecha (ADR-162): de dónde salen sus líneas. Sin esto, FACTURAR_NO_CONFIGURADO. */
  lineasDeVenta?: LineasDeVenta;
  /** Reconstruye el menú nativo según la sesión; la app lo inyecta (el core no conoce su menú). */
  reconstruirMenu?: () => void;
  /**
   * Correo saliente (recuperación de contraseña, ADR-137). Por defecto, el SMTP que el Supervisor configura en
   * Configuración → Email / SMTP (ADR-142); la recuperación solo se ofrece si está completo. Override para pruebas.
   */
  enviadorCorreo?: EnviadorCorreo;
  /**
   * Modo distribuido (F2 PR4): esquema, registro de sync y proyecciones de la app. Sin esto los canales
   * `sync:*` existen pero responden SYNC_NO_CONFIGURADO (los tests de permisos no lo pasan).
   */
  sync?: OpcionesSyncTerminal;
  /** «Usar esta PC como servidor» (F2 PR6): cómo se lanza el hub de la app. Sin esto, HUB_LOCAL_NO_CONFIGURADO. */
  hubLocal?: OpcionesHubLocal;
};

/** Registra TODOS los canales IPC universales. Lo llama el main/index.ts de cada app. */
export function registerCoreHandlers(ipcMain: IpcMain, db: BetterSQLite3Database<typeof coreSchema>, opts: CoreHandlersOpts): void {
  registerAuthHandlers(ipcMain, db, opts.enviadorCorreo ?? crearEnviadorSmtpReal(db));
  registerPreferenciasHandlers(ipcMain, db, opts.navegacion);
  registerParametrosHandlers(ipcMain, db);
  registerGeoHandlers(ipcMain, db);
  registerImpuestoHandlers(ipcMain, db);
  registerClienteHandlers(ipcMain, db);
  registerCtaCteHandlers(ipcMain, db);
  registerProveedorHandlers(ipcMain, db, opts.proveedor ?? {});
  registerCajaHandlers(ipcMain, db, opts.caja ?? {});
  registerBackupHandlers(ipcMain, db);
  registerRestoreHandlers(ipcMain, db, { migrationsFolder: opts.migrationsFolder });
  registerDialogHandlers(ipcMain);
  registerVentaListByCajaHandler(ipcMain, db as never);
  registerMenuHandlers(ipcMain, opts.reconstruirMenu);
  registerSistemaHandlers(ipcMain);
  registerSmtpHandlers(ipcMain, db);
  registerArcaHandlers(ipcMain, db, opts.lineasDeVenta);
  registerSyncHandlers(ipcMain, db as unknown as DbSync, opts.sync);
  registerHubLocalHandlers(ipcMain, opts.hubLocal);
  registerExportarHandlers(ipcMain, db, crearExportarEjecutar([...EXPORTADORES_CORE, ...(opts.exportadores ?? [])]));
  if (opts.imprimirHtml) registerPrintHtmlHandler(ipcMain, opts.imprimirHtml);
}
