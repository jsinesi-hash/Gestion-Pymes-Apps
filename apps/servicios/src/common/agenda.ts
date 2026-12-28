// Cuentas para dibujar la agenda. Puro.
import type { Intervalo } from './disponibilidad';
import { MINUTOS_DIA, diaSemana, sumarDias } from './horarios';

/** Los siete días, de lunes a domingo, de la semana de esa fecha. */
export function semanaDe(fecha: string): string[] {
  const lunes = sumarDias(fecha, -((diaSemana(fecha) + 6) % 7));
  return Array.from({ length: 7 }, (_, i) => sumarDias(lunes, i));
}

/** Horas enteras que hay que mostrar para que entre todo. Sin nada cargado, de 9 a 18. */
export function rangoVisible(ratos: readonly Intervalo[]): Intervalo {
  if (ratos.length === 0) return { desde_min: 9 * 60, hasta_min: 18 * 60 };
  return {
    desde_min: Math.floor(Math.min(...ratos.map((r) => r.desde_min)) / 60) * 60,
    hasta_min: Math.min(MINUTOS_DIA, Math.ceil(Math.max(...ratos.map((r) => r.hasta_min)) / 60) * 60),
  };
}

export type EnCarril<T> = { bloque: T; carril: number; carriles: number };

/** Reparte el ancho entre los bloques que se pisan. Los que no se pisan con nadie lo usan entero. */
export function enCarriles<T extends Intervalo>(bloques: readonly T[]): EnCarril<T>[] {
  const ubicados: EnCarril<T>[] = [];
  let grupo: EnCarril<T>[] = [];
  let finGrupo = -1;
  /** Hasta dónde está ocupado cada carril del grupo. */
  let fines: number[] = [];
  const cerrar = () => { for (const u of grupo) u.carriles = fines.length; };
  for (const bloque of [...bloques].sort((a, b) => a.desde_min - b.desde_min || b.hasta_min - a.hasta_min)) {
    if (bloque.desde_min >= finGrupo) {
      cerrar();
      grupo = [];
      fines = [];
    }
    const libre = fines.findIndex((fin) => fin <= bloque.desde_min);
    const carril = libre === -1 ? fines.length : libre;
    fines[carril] = bloque.hasta_min;
    finGrupo = Math.max(finGrupo, bloque.hasta_min);
    const u = { bloque, carril, carriles: 1 };
    grupo.push(u);
    ubicados.push(u);
  }
  cerrar();
  return ubicados;
}
