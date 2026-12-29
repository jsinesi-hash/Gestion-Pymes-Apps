// Si un turno entra en la agenda de un día. Puro: lo usan la pantalla y el proceso principal, que lo vuelve a
// correr dentro de la transacción. Todo en minutos del día; los intervalos no incluyen el minuto final.
import { MINUTOS_DIA } from './horarios';
import { duracionTotal, type Tramo } from './servicios';

export type Intervalo = { desde_min: number; hasta_min: number };
/** Un rato ocupado de un empleado o de un recurso. */
export type Ocupacion = Intervalo & { empleado_id: string | null; recurso_id: string | null };

/** Cómo viene el día, sin contar el turno que se está guardando. */
export type Jornada = {
  /** Feriado en el que no se atiende. */
  cerrado: boolean;
  franjas: ReadonlyMap<string, readonly Intervalo[]>;
  ausencias: ReadonlyMap<string, readonly Intervalo[]>;
  ocupaciones: readonly Ocupacion[];
};

export type Pedido = {
  empleado_id: string;
  tramos: readonly Tramo[];
  /** Elegido a mano; `null` = el primero libre de `recursos`. */
  recurso_id: string | null;
  recursos: readonly string[];
};
export type Ubicado = { empleado_id: string; recurso_id: string | null; inicio_min: number; tramos: readonly Tramo[] };

export const MOTIVOS = ['feriado', 'fuera_de_horario', 'ausente', 'empleado_ocupado', 'recurso_ocupado'] as const;
export type Conflicto = { motivo: (typeof MOTIVOS)[number]; empleado_id: string | null; recurso_id: string | null };

/** Cada cuánto se ofrece un hueco. */
export const PASO_MIN = 15;

const sePisan = (a: Intervalo, b: Intervalo) => a.desde_min < b.hasta_min && b.desde_min < a.hasta_min;

export function finDe(u: Pick<Ubicado, 'inicio_min' | 'tramos'>): number {
  return u.inicio_min + duracionTotal(u.tramos);
}

/** Qué ratos ocupa. En una espera el empleado queda libre aunque la cabina siga en uso. */
export function ocupacionDe(u: Ubicado): Ocupacion[] {
  const ratos: Ocupacion[] = [];
  let desde_min = u.inicio_min;
  for (const t of u.tramos) {
    const hasta_min = desde_min + t.minutos;
    if (t.ocupa_empleado) ratos.push({ empleado_id: u.empleado_id, recurso_id: null, desde_min, hasta_min });
    if (t.ocupa_recurso && u.recurso_id) ratos.push({ empleado_id: null, recurso_id: u.recurso_id, desde_min, hasta_min });
    desde_min = hasta_min;
  }
  return ratos;
}

const recursoLibre = (u: Ubicado, ocupaciones: readonly Ocupacion[]) =>
  !ocupacionDe(u).some((o) => o.recurso_id && ocupaciones.some((x) => x.recurso_id === o.recurso_id && sePisan(x, o)));

/** Pone los servicios uno detrás del otro y elige el recurso de los que no lo traen. */
export function ubicar(inicio_min: number, pedidos: readonly Pedido[], jornada: Jornada): Ubicado[] {
  const ocupaciones = [...jornada.ocupaciones];
  let inicio = inicio_min;
  return pedidos.map((p) => {
    const con = (recurso_id: string | null): Ubicado => ({ empleado_id: p.empleado_id, recurso_id, inicio_min: inicio, tramos: p.tramos });
    // Sin ninguno libre queda el primero, y `buscarConflictos` lo informa. Sin recursos cargados no se controla.
    const u = con(p.recurso_id ?? p.recursos.find((r) => recursoLibre(con(r), ocupaciones)) ?? p.recursos[0] ?? null);
    ocupaciones.push(...ocupacionDe(u));
    inicio = finDe(u);
    return u;
  });
}

/** Une las franjas pegadas: 9 a 13 y 13 a 18 es atender de corrido. */
export function unirFranjas(franjas: readonly Intervalo[]): Intervalo[] {
  const unidas: Intervalo[] = [];
  for (const f of [...franjas].sort((a, b) => a.desde_min - b.desde_min)) {
    const ultima = unidas.at(-1);
    if (ultima && f.desde_min <= ultima.hasta_min) ultima.hasta_min = Math.max(ultima.hasta_min, f.hasta_min);
    else unidas.push({ ...f });
  }
  return unidas;
}

/** Por qué no entra; vacío = entra. Un mismo motivo para la misma persona o recurso sale una sola vez. */
export function buscarConflictos(ubicados: readonly Ubicado[], jornada: Jornada): Conflicto[] {
  const encontrados = new Map<string, Conflicto>();
  const anotar = (motivo: Conflicto['motivo'], empleado_id: string | null, recurso_id: string | null = null) =>
    encontrados.set(`${motivo}:${empleado_id ?? recurso_id ?? ''}`, { motivo, empleado_id, recurso_id });
  // Suma lo que el propio turno va ocupando: dos servicios del mismo turno tampoco se pueden pisar.
  const ocupaciones = [...jornada.ocupaciones];

  if (jornada.cerrado) anotar('feriado', null);
  for (const u of ubicados) {
    const ratos = ocupacionDe(u);
    const franjas = unirFranjas(jornada.franjas.get(u.empleado_id) ?? []);
    const ausencias = jornada.ausencias.get(u.empleado_id) ?? [];
    for (const r of ratos) {
      const pisado = ocupaciones.some((o) => sePisan(o, r) && (r.empleado_id ? o.empleado_id === r.empleado_id : o.recurso_id === r.recurso_id));
      if (r.recurso_id) {
        if (pisado) anotar('recurso_ocupado', null, r.recurso_id);
        continue;
      }
      if (!jornada.cerrado && !franjas.some((f) => f.desde_min <= r.desde_min && r.hasta_min <= f.hasta_min)) anotar('fuera_de_horario', u.empleado_id);
      if (ausencias.some((a) => sePisan(a, r))) anotar('ausente', u.empleado_id);
      if (pisado) anotar('empleado_ocupado', u.empleado_id);
    }
    ocupaciones.push(...ratos);
  }
  return [...encontrados.values()];
}

/** Horas de inicio en las que los servicios entran sin ningún conflicto. */
export function huecosLibres(pedidos: readonly Pedido[], jornada: Jornada, desde_min = 0): number[] {
  const total = pedidos.reduce((suma, p) => suma + duracionTotal(p.tramos), 0);
  const huecos: number[] = [];
  for (let inicio = Math.ceil(desde_min / PASO_MIN) * PASO_MIN; inicio + total <= MINUTOS_DIA; inicio += PASO_MIN) {
    if (buscarConflictos(ubicar(inicio, pedidos, jornada), jornada).length === 0) huecos.push(inicio);
  }
  return huecos;
}
