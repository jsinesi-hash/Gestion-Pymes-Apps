// Cuánto dura, cuánto sale y qué comisión deja un servicio. Puro: lo usan la pantalla y el proceso principal.
import { MINUTOS_DIA } from './horarios';

/** Una parte del servicio. En una tintura: aplicar, esperar (el empleado queda libre) y enjuagar. */
export type Tramo = { minutos: number; ocupa_empleado: boolean; ocupa_recurso: boolean };

export type BaseServicio = { precio_centavos: number; precio_a_confirmar: boolean; tramos: readonly Tramo[] };

/** Lo que un empleado tiene distinto del general. `null` = igual que el general. */
export type Excepcion = { precio_centavos: number | null; duracion_pct: number | null; comision_pct: number | null };

export type Condiciones = {
  /** `null` = a confirmar: hay que cargarlo antes de cobrar. */
  precio_centavos: number | null;
  tramos: Tramo[];
  duracion_min: number;
  comision_pct: number;
};

export function duracionTotal(tramos: readonly Tramo[]): number {
  return tramos.reduce((total, t) => total + t.minutos, 0);
}

/** `pct` 120 = tarda un 20 % más. Cada tramo queda en minutos enteros y nunca en cero. */
function ajustarTramos(tramos: readonly Tramo[], pct: number | null): Tramo[] {
  return tramos.map((t) => ({ ...t, minutos: pct == null ? t.minutos : Math.max(1, Math.round((t.minutos * pct) / 100)) }));
}

/** Precio, duración y comisión de un servicio hecho por un empleado. */
export function condicionesServicio(
  servicio: BaseServicio, empleado: { comision_pct: number }, excepcion: Excepcion | null = null,
): Condiciones {
  const tramos = ajustarTramos(servicio.tramos, excepcion?.duracion_pct ?? null);
  return {
    precio_centavos: excepcion?.precio_centavos ?? (servicio.precio_a_confirmar ? null : servicio.precio_centavos),
    tramos,
    duracion_min: duracionTotal(tramos),
    comision_pct: excepcion?.comision_pct ?? empleado.comision_pct,
  };
}

export type ErrorTramos = 'SERVICIO_SIN_DURACION' | 'SERVICIO_MUY_LARGO' | 'SERVICIO_SIN_ATENCION' | 'SERVICIO_RECURSO_SIN_USO';

/** El primer problema de los tramos, o `null`. */
export function revisarTramos(tramos: readonly Tramo[], usaRecurso: boolean): ErrorTramos | null {
  if (tramos.length === 0 || tramos.some((t) => t.minutos < 1)) return 'SERVICIO_SIN_DURACION';
  if (duracionTotal(tramos) > MINUTOS_DIA) return 'SERVICIO_MUY_LARGO';
  if (!tramos.some((t) => t.ocupa_empleado)) return 'SERVICIO_SIN_ATENCION';
  if (usaRecurso && !tramos.some((t) => t.ocupa_recurso)) return 'SERVICIO_RECURSO_SIN_USO';
  return null;
}

/** 45 → `45 min`; 90 → `1 h 30 min`. */
export function duracionTexto(min: number): string {
  const horas = Math.floor(min / 60);
  const resto = min % 60;
  return [horas > 0 && `${horas} h`, (resto > 0 || horas === 0) && `${resto} min`].filter(Boolean).join(' ');
}
