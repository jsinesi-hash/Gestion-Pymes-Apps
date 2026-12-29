import { POLITICAS_CANALES_CORE, type PoliticasCanales } from '@core/main';

// ADR-145: qué exige cada canal IPC. Un canal que no figure acá no arranca.
export const POLITICAS_CANALES_SERVICIOS: PoliticasCanales = {
  ...POLITICAS_CANALES_CORE,

  'empleado:list': 'permiso:empleado.gestionar',
  'empleado:usuarios': 'permiso:empleado.gestionar',
  'empleado:guardar': 'permiso:empleado.gestionar',
  'empleado:activar': 'permiso:empleado.gestionar',
  'empleado:horario': 'permiso:empleado.gestionar',
  'empleado:guardarHorario': 'permiso:empleado.gestionar',
  'empleado:ausencias': 'permiso:empleado.gestionar',
  'empleado:guardarAusencia': 'permiso:empleado.gestionar',
  'empleado:eliminarAusencia': 'permiso:empleado.gestionar',
  'feriado:list': 'permiso:empleado.gestionar',
  'feriado:guardar': 'permiso:empleado.gestionar',
  'feriado:eliminar': 'permiso:empleado.gestionar',
  'recurso:list': 'permiso:empleado.gestionar',
  'recurso:guardar': 'permiso:empleado.gestionar',
  'recurso:activar': 'permiso:empleado.gestionar',
  'empleado:servicios': 'permiso:empleado.gestionar',
  'empleado:guardarServicios': 'permiso:empleado.gestionar',

  'categoriaServicio:list': 'permiso:servicio.gestionar',
  'categoriaServicio:guardar': 'permiso:servicio.gestionar',
  'categoriaServicio:activar': 'permiso:servicio.gestionar',
  'servicio:list': 'permiso:servicio.gestionar',
  'servicio:impuestos': 'permiso:servicio.gestionar',
  'servicio:guardar': 'permiso:servicio.gestionar',
  'servicio:activar': 'permiso:servicio.gestionar',
  'servicio:insumos': 'permiso:servicio.gestionar',
  'servicio:guardarInsumos': 'permiso:servicio.gestionar',

  'articulo:list': 'permiso:articulo.gestionar',
  'articulo:impuestos': 'permiso:articulo.gestionar',
  'articulo:guardar': 'permiso:articulo.gestionar',
  'articulo:activar': 'permiso:articulo.gestionar',
  'articulo:movimientos': 'permiso:articulo.gestionar',
  'articulo:mover': 'permiso:stock.ajustar',

  'venta:opciones': 'permiso:venta.crear',
  'venta:turno': 'permiso:venta.crear',
  'venta:confirmar': 'permiso:venta.crear',
  'venta:get': 'permiso:venta.crear',
  'venta:anular': 'permiso:venta.anular',
  'sena:cobrar': 'permiso:venta.crear',
  'sena:devolver': 'permiso:venta.crear',

  'comision:resumen': 'permiso:comision.ver',
  'comision:movimientos': 'permiso:comision.ver',
  'comision:pagar': 'permiso:comision.pagar',
  'comision:entregarPropina': 'permiso:comision.pagar',

  // Sin `turno.ver_todos`, cada handler limita a la agenda del empleado del usuario.
  'turno:list': 'permiso:turno.gestionar',
  'turno:opciones': 'permiso:turno.gestionar',
  'turno:jornada': 'permiso:turno.gestionar',
  'turno:clientes': 'permiso:turno.gestionar',
  'turno:clienteNuevo': 'permiso:turno.gestionar',
  'turno:huecos': 'permiso:turno.gestionar',
  'turno:guardar': 'permiso:turno.gestionar',
  'turno:estado': 'permiso:turno.gestionar',
  'turno:historial': 'permiso:turno.gestionar',

  // Datos de salud: ningún otro canal los devuelve.
  'ficha:get': 'permiso:ficha.ver',
  'ficha:guardar': 'permiso:ficha.editar',
  'ficha:evolucion': 'permiso:ficha.editar',
  'ficha:empleados': 'permiso:ficha.editar',
  'ficha:accesos': 'permiso:usuario.administrar',

  'recordatorio:whatsapp': 'permiso:turno.gestionar',
  'recordatorio:turno': 'permiso:turno.gestionar',
  'recordatorio:ultimos': 'permiso:config.fiscal',

  'reporte:ingresos': 'permiso:dashboard.ver',
  'reporte:agenda': 'permiso:dashboard.ver',
};
