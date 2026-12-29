import { bridge } from '@core/ui';
import type { Periodo } from './PeriodoCampos';


export type ResumenEmpleado = {
  empleado_id: string; nombre: string; activo: boolean; base_centavos: number; comision_centavos: number; pagado_centavos: number; saldo_centavos: number;
  propinas_centavos: number; propinas_pendientes_centavos: number;
};
export type MovimientoEmpleado = {
  id: string; fecha: Date; tipo: 'devengo' | 'reversa' | 'pago' | 'propina' | 'propina_devuelta' | 'propina_entregada';
  detalle: string | null; venta: string | null; base_centavos: number | null; porcentaje: number | null; monto_centavos: number;
};

export const traerResumen = (p: Periodo): Promise<ResumenEmpleado[]> => bridge().comision.resumen(p);
export const traerMovimientos = (p: Periodo & { empleado_id: string }): Promise<MovimientoEmpleado[]> => bridge().comision.movimientos(p);
