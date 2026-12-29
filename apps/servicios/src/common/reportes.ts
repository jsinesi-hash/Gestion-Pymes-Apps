import type { DefinicionExport } from '@ferreteria/shared';

// Reportes de Servicios: la forma de los datos y cómo se exportan. Los importes viajan en centavos y se exportan en pesos.

export type FilaIngreso = { id: string; nombre: string; cantidad: number; importe_centavos: number };
export type Ingresos = { ventas: number; total_centavos: number; servicios: FilaIngreso[]; empleados: FilaIngreso[]; productos: FilaIngreso[] };
export type FilaAgenda = {
  empleado_id: string; nombre: string; atendidos: number; pendientes: number; ausentes: number; cancelados: number;
  disponible_min: number; ocupado_min: number;
};
export type ReporteAgenda = { empleados: FilaAgenda[]; faltaron: { cliente_id: string; nombre: string; turnos: number }[] };

/** Porcentaje entero, o `null` si no tenía horario en esas fechas. Pasa de 100 si atendió fuera de su horario. */
export const ocupacionPct = (f: Pick<FilaAgenda, 'disponible_min' | 'ocupado_min'>) => (f.disponible_min > 0 ? Math.round((f.ocupado_min / f.disponible_min) * 100) : null);
/** `90` → `1,5`. */
export const enHoras = (min: number) => (min / 60).toLocaleString('es-AR', { maximumFractionDigits: 1 });

const importe = (campo: string, label: string) => ({
  campo, label, formato: (c: number) => (c / 100).toFixed(2).replace('.', ','), formatoXlsx: (c: number) => c / 100,
});
const horas = (campo: string, label: string) => ({
  campo, label, formato: (m: number) => (m / 60).toFixed(2).replace('.', ','), formatoXlsx: (m: number) => Math.round((m / 60) * 100) / 100,
});
// eslint-disable-next-line @typescript-eslint/no-explicit-any
const definir = (entidad: string, label: string, columnas: any[]): DefinicionExport<any> => ({
  entidad, label, permiso: 'export.supervisor', perfiles: [{ id: 'completo', label: 'Completo', permiso: 'export.supervisor', columnas }],
});
const ingreso = (que: string) => [{ campo: 'nombre', label: que }, { campo: 'cantidad', label: 'Cantidad' }, importe('importe_centavos', 'Importe')];

export const EXPORT_INGRESOS = {
  servicios: definir('reporte_servicios', 'Ingresos por servicio', ingreso('Servicio')),
  empleados: definir('reporte_empleados', 'Ingresos por empleado', ingreso('Empleado')),
  productos: definir('reporte_productos', 'Ingresos por producto', ingreso('Producto')),
} as const;
export const EXPORT_AGENDA = definir('reporte_agenda', 'Ocupación y ausencias', [
  { campo: 'nombre', label: 'Empleado' }, { campo: 'atendidos', label: 'Atendidos' }, { campo: 'pendientes', label: 'Sin finalizar' },
  { campo: 'ausentes', label: 'No vinieron' }, { campo: 'cancelados', label: 'Cancelados' },
  horas('disponible_min', 'Horas de horario'), horas('ocupado_min', 'Horas ocupadas'),
]);
export const EXPORT_COMISIONES = definir('reporte_comisiones', 'Comisiones y propinas', [
  { campo: 'nombre', label: 'Empleado' }, importe('base_centavos', 'Cobrado por servicios'), importe('comision_centavos', 'Comisión'), importe('pagado_centavos', 'Comisión pagada'),
  importe('saldo_centavos', 'Comisión por pagar hoy'), importe('propinas_centavos', 'Propinas'), importe('propinas_pendientes_centavos', 'Propina por entregar hoy'),
]);
