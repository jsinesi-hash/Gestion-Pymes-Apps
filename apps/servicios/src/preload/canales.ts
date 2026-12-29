// Catálogo de canales propios de Servicios (puro: sin 'electron'). Lo usa el preload y, por `typeof`, el renderer
// para tipar `bridge()`. Cada módulo agrega su namespace acá.
import type { Invoke } from '@core/preload';

type PagoEmpleado = { empleado_id: string; caja_id: string; monto_centavos: number; medio: string };

export function canalesServicios(invoke: Invoke) {
  return {
    empleado: {
      list: () => invoke('empleado:list'),
      usuarios: () => invoke('empleado:usuarios'),
      guardar: (p: unknown) => invoke('empleado:guardar', p),
      activar: (p: { id: string; activo: boolean }) => invoke('empleado:activar', p),
      horario: (p: { empleado_id: string }) => invoke('empleado:horario', p),
      guardarHorario: (p: unknown) => invoke('empleado:guardarHorario', p),
      ausencias: (p: { empleado_id: string }) => invoke('empleado:ausencias', p),
      guardarAusencia: (p: unknown) => invoke('empleado:guardarAusencia', p),
      eliminarAusencia: (p: { id: string }) => invoke('empleado:eliminarAusencia', p),
      servicios: (p: { empleado_id: string }) => invoke('empleado:servicios', p),
      guardarServicios: (p: unknown) => invoke('empleado:guardarServicios', p),
    },
    feriado: {
      list: () => invoke('feriado:list'),
      guardar: (p: unknown) => invoke('feriado:guardar', p),
      eliminar: (p: { id: string }) => invoke('feriado:eliminar', p),
    },
    recurso: {
      list: () => invoke('recurso:list'),
      guardar: (p: unknown) => invoke('recurso:guardar', p),
      activar: (p: { id: string; activo: boolean }) => invoke('recurso:activar', p),
    },
    categoriaServicio: {
      list: () => invoke('categoriaServicio:list'),
      guardar: (p: unknown) => invoke('categoriaServicio:guardar', p),
      activar: (p: { id: string; activo: boolean }) => invoke('categoriaServicio:activar', p),
    },
    servicio: {
      list: () => invoke('servicio:list'),
      impuestos: () => invoke('servicio:impuestos'),
      guardar: (p: unknown) => invoke('servicio:guardar', p),
      activar: (p: { id: string; activo: boolean }) => invoke('servicio:activar', p),
      insumos: (p: { servicio_id: string }) => invoke('servicio:insumos', p),
      guardarInsumos: (p: unknown) => invoke('servicio:guardarInsumos', p),
    },
    articulo: {
      list: () => invoke('articulo:list'),
      impuestos: () => invoke('articulo:impuestos'),
      guardar: (p: unknown) => invoke('articulo:guardar', p),
      activar: (p: { id: string; activo: boolean }) => invoke('articulo:activar', p),
      movimientos: (p: { articulo_id: string }) => invoke('articulo:movimientos', p),
      mover: (p: unknown) => invoke('articulo:mover', p),
    },
    // Se suma al `venta` del núcleo.
    venta: {
      opciones: () => invoke('venta:opciones'),
      turno: (p: { turno_id: string }) => invoke('venta:turno', p),
      confirmar: (p: unknown) => invoke('venta:confirmar', p),
      get: (p: { id: string }) => invoke('venta:get', p),
      anular: (p: unknown) => invoke('venta:anular', p),
    },
    sena: {
      cobrar: (p: { turno_id: string; caja_id: string; monto_centavos: number; medio: string }) => invoke('sena:cobrar', p),
      devolver: (p: { id: string; caja_id: string; medio: string }) => invoke('sena:devolver', p),
    },
    comision: {
      resumen: (p: { desde: string; hasta: string }) => invoke('comision:resumen', p),
      movimientos: (p: { empleado_id: string; desde: string; hasta: string }) => invoke('comision:movimientos', p),
      pagar: (p: PagoEmpleado) => invoke('comision:pagar', p),
      entregarPropina: (p: PagoEmpleado) => invoke('comision:entregarPropina', p),
    },
    turno: {
      list: (p: { desde: string; hasta: string; empleado_id?: string }) => invoke('turno:list', p),
      opciones: () => invoke('turno:opciones'),
      jornada: (p: { desde: string; hasta: string }) => invoke('turno:jornada', p),
      clientes: () => invoke('turno:clientes'),
      clienteNuevo: (p: { nombre: string; apellido: string; telefono: string }) => invoke('turno:clienteNuevo', p),
      huecos: (p: unknown) => invoke('turno:huecos', p),
      guardar: (p: unknown) => invoke('turno:guardar', p),
      estado: (p: { id: string; estado: string; motivo?: string; sena_destino?: string; caja_id?: string; medio?: string }) => invoke('turno:estado', p),
      historial: (p: { cliente_id: string }) => invoke('turno:historial', p),
    },
    ficha: {
      get: (p: { cliente_id: string }) => invoke('ficha:get', p),
      guardar: (p: unknown) => invoke('ficha:guardar', p),
      evolucion: (p: unknown) => invoke('ficha:evolucion', p),
      empleados: () => invoke('ficha:empleados'),
      accesos: (p: { cliente_id: string }) => invoke('ficha:accesos', p),
    },
    recordatorio: {
      whatsapp: (p: { turno_id: string }) => invoke('recordatorio:whatsapp', p),
      turno: (p: { turno_id: string }) => invoke('recordatorio:turno', p),
      ultimos: () => invoke('recordatorio:ultimos'),
    },
    reporte: {
      ingresos: (p: { desde: string; hasta: string }) => invoke('reporte:ingresos', p),
      agenda: (p: { desde: string; hasta: string }) => invoke('reporte:agenda', p),
    },
  };
}
