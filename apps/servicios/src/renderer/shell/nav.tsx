import type { NavGroup } from '@core/ui';

const I = (d: string) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
    <path d={d} />
  </svg>
);

// Íconos multi-trazo (círculos + paths): `I(d)` solo dibuja UN path y deja ícono truncado.
const S = (children: JSX.Element | JSX.Element[]) => (
  <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">{children}</svg>
);
const SVG_CLIENTES = S([<path key="a" d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />, <circle key="b" cx="9" cy="7" r="4" />, <path key="c" d="M23 21v-2a4 4 0 00-3-3.87" />, <path key="d" d="M16 3.13a4 4 0 010 7.75" />]);
const SVG_MI_CUENTA = S([<path key="a" d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />, <circle key="b" cx="12" cy="7" r="4" />]);
const SVG_SISTEMA = S(<path d="M14.7 6.3a1 1 0 000 1.4l1.6 1.6a1 1 0 001.4 0l3.77-3.77a6 6 0 01-7.94 7.94l-6.91 6.91a2.12 2.12 0 01-3-3l6.91-6.91a6 6 0 017.94-7.94l-3.76 3.76z" />);
const SVG_BACKUP = S([<ellipse key="a" cx="12" cy="5" rx="9" ry="3" />, <path key="b" d="M21 12c0 1.66-4 3-9 3s-9-1.34-9-3" />, <path key="c" d="M3 5v14c0 1.66 4 3 9 3s9-1.34 9-3V5" />]);

const SVG_STOCK = I('M3 7l9-4 9 4v10l-9 4-9-4zM3 7l9 4 9-4M12 11v10');
const SVG_COBRAR = I('M12 2v20M17 6H9.5a3.5 3.5 0 000 7h5a3.5 3.5 0 010 7H6');
const SVG_REPORTES = I('M4 20V10M10 20V4M16 20v-7M22 20H2');
const SVG_AGENDA = I('M3 5h18v16H3zM3 10h18M8 3v4M16 3v4M12 13v3l2 1');

const NAV_SERVICIOS: NavGroup[] = [
  {
    key: 'agenda',
    label: 'Agenda',
    icon: SVG_AGENDA,
    standalone: true,
    permiso: 'turno.gestionar',
    items: [{ label: 'Agenda', to: '/agenda', icon: SVG_AGENDA, permiso: 'turno.gestionar' }],
  },
  {
    key: 'cobrar',
    label: 'Cobrar',
    icon: SVG_COBRAR,
    standalone: true,
    permiso: 'venta.crear',
    items: [{ label: 'Cobrar', to: '/cobrar', icon: SVG_COBRAR, permiso: 'venta.crear' }],
  },
  {
    key: 'caja',
    label: 'Caja',
    icon: I('M2 5h20v14H2zM2 10h20'),
    standalone: true,
    permiso: 'caja.operar',
    items: [{ label: 'Caja', to: '/caja', icon: I('M2 5h20v14H2zM2 10h20'), permiso: 'caja.operar' }],
  },
  {
    key: 'clientes',
    label: 'Clientes',
    icon: SVG_CLIENTES,
    permiso: 'ctacte.cobrar',
    items: [
      { label: 'Clientes', to: '/clientes', icon: SVG_CLIENTES, permiso: 'ctacte.cobrar' },
      { label: 'Cuentas corrientes', to: '/credito', icon: I('M1 4h22v16H1zM1 10h22'), permiso: 'ctacte.cobrar' },
    ],
  },
  {
    key: 'servicios',
    label: 'Servicios',
    icon: I('M4 4h7l9 9-7 7-9-9zM8 8h.01'),
    permiso: 'servicio.gestionar',
    items: [
      { label: 'Catálogo', to: '/servicios/catalogo', icon: I('M4 4h7l9 9-7 7-9-9zM8 8h.01'), permiso: 'servicio.gestionar' },
      { label: 'Categorías', to: '/servicios/categorias', icon: I('M4 6h16M4 12h16M4 18h10'), permiso: 'servicio.gestionar' },
    ],
  },
  {
    key: 'stock',
    label: 'Stock',
    icon: SVG_STOCK,
    standalone: true,
    permiso: 'articulo.gestionar',
    items: [{ label: 'Stock', to: '/stock', icon: SVG_STOCK, permiso: 'articulo.gestionar' }],
  },
  {
    key: 'equipo',
    label: 'Equipo',
    icon: I('M4 7h16v13H4zM9 7V4h6v3M4 12h16'),
    items: [
      { label: 'Empleados', to: '/equipo/empleados', icon: SVG_MI_CUENTA, permiso: 'empleado.gestionar' },
      { label: 'Recursos', to: '/equipo/recursos', icon: I('M3 21V8l9-5 9 5v13M9 21v-7h6v7'), permiso: 'empleado.gestionar' },
      { label: 'Feriados', to: '/equipo/feriados', icon: I('M3 5h18v16H3zM3 10h18M8 3v4M16 3v4'), permiso: 'empleado.gestionar' },
      { label: 'Comisiones', to: '/equipo/comisiones', icon: I('M19 5L5 19M8 7h.01M16 17h.01'), permiso: 'comision.ver' },
    ],
  },
  {
    key: 'reportes',
    label: 'Reportes',
    icon: SVG_REPORTES,
    standalone: true,
    permiso: 'dashboard.ver',
    items: [{ label: 'Reportes', to: '/reportes', icon: SVG_REPORTES, permiso: 'dashboard.ver' }],
  },
  {
    key: 'sistema',
    label: 'Sistema',
    icon: SVG_SISTEMA,
    items: [
      { label: 'Mi cuenta', to: '/config/mi-cuenta', icon: SVG_MI_CUENTA },
      { label: 'Usuarios', to: '/config/usuarios', icon: SVG_CLIENTES, permiso: 'usuario.administrar' },
      { label: 'Roles y permisos', to: '/config/roles-permisos', icon: SVG_CLIENTES, permiso: 'usuario.administrar' },
      { label: 'Backup/Restore', to: '/config/backup-restore', icon: SVG_BACKUP, permiso: 'backup.crear' },
      { label: 'Email / SMTP', to: '/config/smtp', icon: SVG_SISTEMA, permiso: 'config.fiscal' },
      { label: 'Recordatorios', to: '/config/recordatorios', icon: SVG_AGENDA, permiso: 'config.fiscal' },
      { label: 'Facturación ARCA', to: '/config/facturacion', icon: SVG_SISTEMA, permiso: 'config.fiscal' },
    ],
  },
];

/** ADR-162: con la facturación de ARCA encendida, Caja pasa a ser un grupo con «Comprobantes». */
export function buildNavServicios(flags: { comprobantes: boolean }): NavGroup[] {
  if (!flags.comprobantes) return NAV_SERVICIOS;
  return NAV_SERVICIOS.map((g) => (g.key !== 'caja' ? g : {
    key: g.key, label: g.label, icon: g.icon,
    items: [...g.items, { label: 'Comprobantes', to: '/comprobantes', icon: I('M6 2h12v20l-3-2-3 2-3-2-3 2zM9 7h6M9 11h6M9 15h4'), permiso: 'comprobante.emitir' }],
  }));
}
