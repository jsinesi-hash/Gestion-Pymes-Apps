import { bridge } from '@core/ui';
import type { Excepcion, Tramo } from '../../../common/servicios';
import type { Recurso } from '../equipo/api';

export type Categoria = { id: string; nombre: string; orden: number; activo: boolean };
export type Servicio = {
  id: string; nombre: string; categoria_id: string | null; categoria_nombre: string | null;
  precio_centavos: number; precio_a_confirmar: boolean; impuesto_id: string; tipo_recurso: Recurso['tipo'] | null;
  activo: boolean; tramos: Tramo[]; duracion_min: number; empleados: string[];
};
export type ImpuestoServicio = { id: string; nombre: string; predeterminado: boolean };
export type ServicioDeEmpleado =
  Pick<Servicio, 'id' | 'nombre' | 'categoria_nombre' | 'precio_centavos' | 'precio_a_confirmar' | 'tramos'> & { hace: boolean; excepcion: Excepcion };

export const listarCategorias = (): Promise<Categoria[]> => bridge().categoriaServicio.list();
export const listarServicios = (): Promise<Servicio[]> => bridge().servicio.list();
export const listarImpuestos = (): Promise<ImpuestoServicio[]> => bridge().servicio.impuestos();
export const listarServiciosDe = (empleado_id: string): Promise<ServicioDeEmpleado[]> => bridge().empleado.servicios({ empleado_id });
