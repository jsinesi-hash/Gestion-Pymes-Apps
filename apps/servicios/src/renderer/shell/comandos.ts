import type { Comando } from '@core/ui';

export const COMANDOS_ACCION: Comando[] = [
  { label: 'Vender o cobrar', to: '/cobrar', permiso: 'venta.crear' },
  { label: 'Abrir caja', to: '/caja', permiso: 'caja.operar' },
  { label: 'Nuevo cliente', to: '/clientes/nuevo', permiso: 'ctacte.cobrar' },
];

export const COMANDOS_NAV: Comando[] = [
  { label: 'Agenda', to: '/agenda', permiso: 'turno.gestionar' },
  { label: 'Caja', to: '/caja', permiso: 'caja.operar' },
  { label: 'Clientes', to: '/clientes', permiso: 'ctacte.cobrar' },
  { label: 'Cuentas corrientes', to: '/credito', permiso: 'ctacte.cobrar' },
  { label: 'Servicios', to: '/servicios/catalogo', permiso: 'servicio.gestionar' },
  { label: 'Categorías de servicios', to: '/servicios/categorias', permiso: 'servicio.gestionar' },
  { label: 'Stock', to: '/stock', permiso: 'articulo.gestionar' },
  { label: 'Empleados', to: '/equipo/empleados', permiso: 'empleado.gestionar' },
  { label: 'Recursos', to: '/equipo/recursos', permiso: 'empleado.gestionar' },
  { label: 'Feriados', to: '/equipo/feriados', permiso: 'empleado.gestionar' },
  { label: 'Comisiones y propinas', to: '/equipo/comisiones', permiso: 'comision.ver' },
  { label: 'Reportes', to: '/reportes', permiso: 'dashboard.ver' },
];
