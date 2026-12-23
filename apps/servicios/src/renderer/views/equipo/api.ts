import { bridge } from '@core/ui';
import type { Franja } from '../../../common/horarios';

export type Empleado = {
  id: string; nombre: string; apellido: string; telefono: string | null; color: string;
  usuario_id: string | null; usuario_nombre: string | null; comision_pct: number; activo: boolean;
};
export type UsuarioAsignable = { id: string; nombre_completo: string; nombre_usuario: string };

export const TIPOS_AUSENCIA = { franco: 'Franco', vacaciones: 'Vacaciones', licencia: 'Licencia', otro: 'Otro' } as const;
export type Ausencia = {
  id: string; fecha_desde: string; fecha_hasta: string; desde_min: number | null; hasta_min: number | null;
  tipo: keyof typeof TIPOS_AUSENCIA; nota: string | null;
};
export type Feriado = { id: string; fecha: string; descripcion: string; atiende: boolean };

export const TIPOS_RECURSO = { cabina: 'Cabina', equipo: 'Equipo', box: 'Box' } as const;
export type Recurso = { id: string; nombre: string; tipo: keyof typeof TIPOS_RECURSO; activo: boolean };

export const listarEmpleados = (): Promise<Empleado[]> => bridge().empleado.list();
export const listarUsuarios = (): Promise<UsuarioAsignable[]> => bridge().empleado.usuarios();
export const listarHorario = (empleado_id: string): Promise<Franja[]> => bridge().empleado.horario({ empleado_id });
export const listarAusencias = (empleado_id: string): Promise<Ausencia[]> => bridge().empleado.ausencias({ empleado_id });
export const listarFeriados = (): Promise<Feriado[]> => bridge().feriado.list();
export const listarRecursos = (): Promise<Recurso[]> => bridge().recurso.list();
