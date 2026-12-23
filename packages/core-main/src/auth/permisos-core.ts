export type PermisoDef = { readonly codigo: string; readonly modulo: string };

// Permisos universales (toda app de familia los tiene). Cada app suma los suyos vía runSeed.
export const PERMISOS_CORE: readonly PermisoDef[] = [
  { codigo: 'venta.crear',         modulo: 'ventas' },
  { codigo: 'venta.anular',        modulo: 'ventas' },
  { codigo: 'precio.override',     modulo: 'ventas' },
  { codigo: 'caja.operar',         modulo: 'caja' },
  { codigo: 'ctacte.cobrar',       modulo: 'cuentas' },
  { codigo: 'dashboard.ver',       modulo: 'reportes' },
  { codigo: 'usuario.administrar', modulo: 'admin' },
  { codigo: 'config.fiscal',       modulo: 'admin' },
  { codigo: 'backup.crear',        modulo: 'admin' },
  { codigo: 'backup.restaurar',    modulo: 'admin' },
  { codigo: 'export.basico',       modulo: 'export' },
  { codigo: 'export.supervisor',   modulo: 'export' },
  { codigo: 'proveedor.gestionar', modulo: 'compras' },
  // ADR-146: permisos con significado propio. Solo Supervisor (no van a OPERADOR_PERMISOS_CORE).
  { codigo: 'cliente.baja',              modulo: 'cuentas' },
  { codigo: 'caja.autorizar_diferencia', modulo: 'caja' },
  { codigo: 'ctacte.autorizar_exceso',   modulo: 'cuentas' },
  // F3 PR1 (ADR-159): revisar y resolver los conflictos de sincronización. Solo Supervisor.
  { codigo: 'sync.conflictos',           modulo: 'admin' },
  // R2 PR7 (ADR-162): pantalla de comprobantes, volver a pedir uno y facturar una venta que quedó sin factura. Los dos roles.
  { codigo: 'comprobante.emitir',        modulo: 'ventas' },
  // R2 PR6 (ADR-162): cobrar un importe más sobre una venta facturada. Solo Supervisor.
  { codigo: 'comprobante.nota_debito',   modulo: 'ventas' },
];

export const OPERADOR_PERMISOS_CORE: readonly string[] = [
  'venta.crear', 'caja.operar', 'ctacte.cobrar', 'export.basico', 'comprobante.emitir',
];
