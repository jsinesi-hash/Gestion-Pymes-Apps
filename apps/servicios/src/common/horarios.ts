// Horarios y fechas de la agenda. Puro: lo usan la pantalla y el proceso principal.

/** 0 = domingo, como `Date.getDay()`. */
export const DIAS = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'] as const;
/** Orden en que se muestran: la semana empieza el lunes. */
export const DIAS_SEMANA = [1, 2, 3, 4, 5, 6, 0] as const;

/** Los horarios se guardan en minutos desde las 00:00. 1440 = las 24:00. */
export const MINUTOS_DIA = 1440;

export type Franja = { dia_semana: number; desde_min: number; hasta_min: number };

export function minutosAHora(min: number): string {
  return `${String(Math.floor(min / 60)).padStart(2, '0')}:${String(min % 60).padStart(2, '0')}`;
}

/** `null` si no es una hora válida. */
export function horaAMinutos(hora: string): number | null {
  const m = /^(\d{2}):(\d{2})$/.exec(hora);
  if (!m) return null;
  const min = Number(m[1]) * 60 + Number(m[2]);
  return Number(m[2]) < 60 && min <= MINUTOS_DIA ? min : null;
}

export type ErrorFranja = { codigo: 'FRANJA_INVERTIDA' | 'FRANJAS_PISADAS'; dia_semana: number };

/** El primer problema del horario, o `null`. Dos franjas pegadas (9 a 13 y 13 a 18) no se pisan. */
export function revisarFranjas(franjas: readonly Franja[]): ErrorFranja | null {
  const orden = [...franjas].sort((a, b) => a.dia_semana - b.dia_semana || a.desde_min - b.desde_min);
  for (const [i, f] of orden.entries()) {
    if (f.hasta_min <= f.desde_min) return { codigo: 'FRANJA_INVERTIDA', dia_semana: f.dia_semana };
    const previa = orden[i - 1];
    if (previa && previa.dia_semana === f.dia_semana && previa.hasta_min > f.desde_min) {
      return { codigo: 'FRANJAS_PISADAS', dia_semana: f.dia_semana };
    }
  }
  return null;
}

/** Fecha de calendario `AAAA-MM-DD` que existe (rechaza el 30 de febrero). */
export function esFecha(v: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(v)) return false;
  const d = new Date(`${v}T00:00:00Z`);
  return !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === v;
}

/** Día de la semana de una fecha de calendario (0 = domingo). */
export function diaSemana(fecha: string): number {
  return new Date(`${fecha}T00:00:00Z`).getUTCDay();
}

/** Corre una fecha de calendario; `dias` puede ser negativo. */
export function sumarDias(fecha: string, dias: number): string {
  const d = new Date(`${fecha}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + dias);
  return d.toISOString().slice(0, 10);
}

/** La fecha de calendario de un instante, en la hora de la PC. */
export function fechaDe(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** `2026-12-25` → `25/12/2026`. */
export function fechaCorta(v: string): string {
  return v.split('-').reverse().join('/');
}
