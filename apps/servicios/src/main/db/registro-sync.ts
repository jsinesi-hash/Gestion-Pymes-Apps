import { combinarRegistros, registroSyncCore, type RegistroSync } from '@core/db';
import { REGISTRO_SYNC_STOCK } from '@core/stock/schema';

/**
 * Tipo de sync de cada tabla propia de Servicios (ADR-150 §3). La 1.0 funciona en una sola PC, pero toda tabla
 * nueva se declara igual, para poder sumar cajas sin migrar datos. Lo exige `b2-sync-fields.test.ts`.
 */
export const REGISTRO_SYNC_SERVICIOS: RegistroSync = {
  empleado: { tipo: 'maestro' },
  empleado_horario: { tipo: 'maestro' },
  empleado_ausencia: { tipo: 'maestro' },
  feriado: { tipo: 'maestro' },
  recurso: { tipo: 'maestro' },
  categoria_servicio: { tipo: 'maestro' },
  servicio: { tipo: 'maestro' },
  servicio_tramo: { tipo: 'maestro' },
  empleado_servicio: { tipo: 'maestro' },
  ...REGISTRO_SYNC_STOCK,
  articulo_venta: { tipo: 'maestro' },
  servicio_insumo: { tipo: 'maestro' },
  turno: { tipo: 'maestro' },
  turno_servicio: { tipo: 'maestro' },
  turno_evento: { tipo: 'libro' },
  venta_linea: { tipo: 'libro' },
  sena: { tipo: 'maestro' },
  propina: { tipo: 'libro' },
  comision_movimiento: { tipo: 'libro' },
  propina_entrega: { tipo: 'libro' },
  ficha_cliente: { tipo: 'maestro' },
  ficha_evolucion: { tipo: 'libro' },
  ficha_acceso: { tipo: 'libro' },
  // Lo que avisó esta PC.
  recordatorio: { tipo: 'local' },
  // Se rehace desde `turno_servicio`.
  turno_ocupacion: { tipo: 'local' },
};

/** Registro completo de Servicios: núcleo + app. */
export function registroSyncServicios(): RegistroSync {
  return combinarRegistros(registroSyncCore(), REGISTRO_SYNC_SERVICIOS);
}
