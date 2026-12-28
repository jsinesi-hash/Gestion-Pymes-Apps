import { fechaCorta, minutosAHora } from '../../../common/horarios';

export type TurnoAfuera = { fecha: string; inicio_min: number };
const MAX = 6;

/** Después de cambiar un horario, una ausencia o un feriado: los turnos ya dados que dejaron de entrar. */
export function AvisoTurnos({ turnos }: Readonly<{ turnos: readonly TurnoAfuera[] }>) {
  if (turnos.length === 0) return null;
  const lista = turnos.slice(0, MAX).map((t) => `${fechaCorta(t.fecha)} ${minutosAHora(t.inicio_min)}`).join(', ');
  return (
    <div className="alert-warn" role="alert">
      Se guardó, pero {turnos.length === 1 ? 'un turno ya dado quedó' : `${turnos.length} turnos ya dados quedaron`} afuera: {lista}
      {turnos.length > MAX && ` y ${turnos.length - MAX} más`}. Movelos o cancelalos desde la Agenda.
    </div>
  );
}
