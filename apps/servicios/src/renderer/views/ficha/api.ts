import { bridge } from '@core/ui';
import type { EstadoTurno } from '../../../common/turnos';

export const CAMPOS_FICHA = [
  ['alergias', 'Alergias'], ['medicacion', 'Medicación'], ['antecedentes', 'Antecedentes'], ['contraindicaciones', 'Contraindicaciones'], ['notas', 'Notas'],
] as const;
export type DatosFicha = Record<(typeof CAMPOS_FICHA)[number][0], string>;
export type Evolucion = {
  id: string; fecha: string; turno_id: string | null; empleado_id: string | null; empleado_nombre: string | null;
  zona: string | null; tratamiento: string; productos: string | null; observaciones: string | null;
  corrige_id: string | null; usuario_nombre: string; registrada_en: Date;
};
export type Ficha = { cliente_nombre: string; datos: DatosFicha; evoluciones: Evolucion[] };
export type EvolucionPedida = {
  cliente_id: string; fecha: string; empleado_id: string | null; turno_id: string | null; corrige_id: string | null;
  zona: string; tratamiento: string; productos: string; observaciones: string;
};
export type Visita = { id: string; fecha: string; inicio_min: number; estado: EstadoTurno; cobrado: boolean; servicio: string; empleado_nombre: string };

export const abrirFicha = (cliente_id: string): Promise<Ficha> => bridge().ficha.get({ cliente_id });
export const guardarDatos = (p: DatosFicha & { cliente_id: string }): Promise<Ficha> => bridge().ficha.guardar(p);
export const guardarEvolucion = (p: EvolucionPedida): Promise<Ficha> => bridge().ficha.evolucion(p);
export const traerEmpleados = (): Promise<{ id: string; nombre: string }[]> => bridge().ficha.empleados();
export const traerAccesos = (cliente_id: string): Promise<{ id: string; fecha: Date; usuario_nombre: string }[]> => bridge().ficha.accesos({ cliente_id });
export const traerHistorial = (cliente_id: string): Promise<Visita[]> => bridge().turno.historial({ cliente_id });

export const fechaHora = (d: Date) => new Date(d).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hour12: false });

/** Las vigentes, cada una con las versiones que reemplazó, de la más nueva a la más vieja. */
export function conVersiones(evoluciones: readonly Evolucion[]): { vigente: Evolucion; anteriores: Evolucion[] }[] {
  const porId = new Map(evoluciones.map((e) => [e.id, e]));
  const corregidas = new Set(evoluciones.map((e) => e.corrige_id));
  return evoluciones.filter((e) => !corregidas.has(e.id)).map((vigente) => {
    const anteriores: Evolucion[] = [];
    for (let e = porId.get(vigente.corrige_id ?? ''); e; e = porId.get(e.corrige_id ?? '')) anteriores.push(e);
    return { vigente, anteriores };
  });
}
