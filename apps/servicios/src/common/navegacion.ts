import { crearNavegacion } from '@ferreteria/shared';

export const navegacionServicios = crearNavegacion({
  rutas: [
    { path: '/agenda', label: 'Agenda', permiso: 'turno.gestionar' },
    { path: '/cobrar', label: 'Cobrar', permiso: 'venta.crear' },
    { path: '/caja', label: 'Caja', permiso: 'caja.operar' },
    { path: '/clientes', label: 'Clientes', permiso: 'ctacte.cobrar' },
    { path: '/credito', label: 'Cuentas corrientes', permiso: 'ctacte.cobrar' },
    { path: '/stock', label: 'Stock', permiso: 'articulo.gestionar' },
    { path: '/config/mi-cuenta', label: 'Mi cuenta' },
  ],
  inicioPorRol: { SUPERVISOR: '/agenda', OPERADOR: '/agenda', PROFESIONAL: '/agenda' },
  // Es también el inicio de fábrica. A quien no maneja turnos, la agenda lo manda a «Mi cuenta».
  inicioFallback: '/agenda',
});
