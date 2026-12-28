// Estados de un turno. Puro: lo usan la pantalla y el proceso principal.

export const ESTADOS_TURNO = ['reservado', 'confirmado', 'en_atencion', 'finalizado', 'cancelado', 'ausente'] as const;
export type EstadoTurno = (typeof ESTADOS_TURNO)[number];

/** A qué estados se puede pasar desde cada uno. */
export const SIGUIENTES: Readonly<Record<EstadoTurno, readonly EstadoTurno[]>> = {
  reservado: ['confirmado', 'en_atencion', 'cancelado', 'ausente'],
  confirmado: ['en_atencion', 'cancelado', 'ausente'],
  en_atencion: ['finalizado'],
  finalizado: [],
  cancelado: [],
  ausente: [],
};

/** Los que dejan libre el lugar en la agenda. */
export const liberaAgenda = (estado: EstadoTurno) => estado === 'cancelado' || estado === 'ausente';
/** Un turno terminado ya no se mueve ni se edita. */
export const esEditable = (estado: EstadoTurno) => SIGUIENTES[estado].length > 0;

export const NOMBRE_ESTADO: Readonly<Record<EstadoTurno, string>> = {
  reservado: 'Reservado', confirmado: 'Confirmado', en_atencion: 'En atención', finalizado: 'Finalizado', cancelado: 'Cancelado', ausente: 'No vino',
};
