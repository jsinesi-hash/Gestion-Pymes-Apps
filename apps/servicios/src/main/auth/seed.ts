import type { PermisoDef, SeedAuthOpts } from '@core/main';

export const PERMISOS_SERVICIOS: readonly PermisoDef[] = [
  // Empleados con sus horarios y ausencias, feriados y recursos. Solo Supervisor.
  { codigo: 'empleado.gestionar', modulo: 'equipo' },
  // Catálogo de servicios y sus categorías, con los precios. Solo Supervisor.
  { codigo: 'servicio.gestionar', modulo: 'servicios' },
  { codigo: 'turno.gestionar', modulo: 'turnos' },
  // Sin este, el main limita a la agenda propia.
  { codigo: 'turno.ver_todos', modulo: 'turnos' },
  { codigo: 'articulo.gestionar', modulo: 'stock' },
  { codigo: 'stock.ajustar', modulo: 'stock' },
  // Cuánto gana cada empleado y pagarle. Solo Supervisor.
  { codigo: 'comision.ver', modulo: 'equipo' },
  { codigo: 'comision.pagar', modulo: 'equipo' },
  // Datos de salud. La recepción no los ve; sin `turno.ver_todos`, solo los de los clientes propios.
  { codigo: 'ficha.ver', modulo: 'ficha' },
  { codigo: 'ficha.editar', modulo: 'ficha' },
];

export const OPERADOR_PERMISOS_SERVICIOS: readonly string[] = ['turno.gestionar', 'turno.ver_todos', 'articulo.gestionar', 'stock.ajustar'];

/** PROFESIONAL atiende y ve solo lo suyo, con la ficha de sus clientes: no opera la caja ni ve las cuentas. */
export const SEED_AUTH_SERVICIOS: SeedAuthOpts = {
  permisos: PERMISOS_SERVICIOS,
  operador: OPERADOR_PERMISOS_SERVICIOS,
  roles: [{ nombre: 'PROFESIONAL', descripcion: 'Atiende turnos y ve solo su agenda', permisos: ['turno.gestionar', 'ficha.ver', 'ficha.editar'] }],
};
