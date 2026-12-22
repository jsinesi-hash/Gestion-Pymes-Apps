import { crearNavegacion } from '@ferreteria/shared';

export const navegacionServicios = crearNavegacion({
  rutas: [
    { path: '/caja', label: 'Caja', permiso: 'caja.operar' },
    { path: '/clientes', label: 'Clientes', permiso: 'ctacte.cobrar' },
    { path: '/credito', label: 'Cuentas corrientes', permiso: 'ctacte.cobrar' },
    { path: '/config/mi-cuenta', label: 'Mi cuenta' },
  ],
  inicioPorRol: { SUPERVISOR: '/caja', OPERADOR: '/caja' },
  // Para quien no puede abrir su pantalla por rol (hoy, PROFESIONAL: su agenda llega con los turnos).
  inicioFallback: '/config/mi-cuenta',
});
