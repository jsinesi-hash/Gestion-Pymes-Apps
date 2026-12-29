import type { Seccion } from '@core/ui';

export const CRUMBS_SERVICIOS: Seccion[] = [
  { grupo: 'Agenda', base: '/agenda', baseLabel: 'Agenda' },
  { grupo: 'Cobrar', base: '/cobrar', baseLabel: 'Cobrar' },
  { grupo: 'Caja', base: '/caja', baseLabel: 'Caja' },
  { grupo: 'Caja', base: '/comprobantes', baseLabel: 'Comprobantes' },
  { grupo: 'Clientes', base: '/clientes', baseLabel: 'Clientes' },
  { grupo: 'Clientes', base: '/credito', baseLabel: 'Cuentas corrientes' },
  { grupo: 'Servicios', base: '/servicios/catalogo', baseLabel: 'Catálogo' },
  { grupo: 'Servicios', base: '/servicios/categorias', baseLabel: 'Categorías' },
  { grupo: 'Stock', base: '/stock', baseLabel: 'Stock' },
  { grupo: 'Equipo', base: '/equipo/empleados', baseLabel: 'Empleados' },
  { grupo: 'Equipo', base: '/equipo/recursos', baseLabel: 'Recursos' },
  { grupo: 'Equipo', base: '/equipo/feriados', baseLabel: 'Feriados' },
  { grupo: 'Equipo', base: '/equipo/comisiones', baseLabel: 'Comisiones' },
  { grupo: 'Sistema', base: '/config/mi-cuenta', baseLabel: 'Mi cuenta' },
  { grupo: 'Sistema', base: '/config/usuarios', baseLabel: 'Usuarios' },
  { grupo: 'Sistema', base: '/config/roles-permisos', baseLabel: 'Roles y permisos' },
  { grupo: 'Sistema', base: '/config/backup-restore', baseLabel: 'Backup/Restore' },
  { grupo: 'Sistema', base: '/config/smtp', baseLabel: 'Email / SMTP' },
  { grupo: 'Sistema', base: '/config/facturacion', baseLabel: 'Facturación ARCA' },
];
