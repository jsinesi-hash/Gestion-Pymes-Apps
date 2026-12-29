/** Los medios de una seña o una propina: los que entran a la caja en el momento. */
export const MEDIOS_CAJA = ['efectivo', 'tarjeta', 'transferencia'] as const;
export type MedioCaja = (typeof MEDIOS_CAJA)[number];
export const NOMBRE_MEDIO: Readonly<Record<MedioCaja, string>> = { efectivo: 'Efectivo', tarjeta: 'Tarjeta', transferencia: 'Transferencia' };

/** `vigente` es para su turno; `a_favor`, para cualquier compra del cliente. */
export const ESTADOS_SENA = ['vigente', 'aplicada', 'a_favor', 'perdida', 'devuelta'] as const;
export type EstadoSena = (typeof ESTADOS_SENA)[number];
export const NOMBRE_SENA: Readonly<Record<EstadoSena, string>> = {
  vigente: 'para este turno', aplicada: 'usada', a_favor: 'a favor del cliente', perdida: 'perdida por el cliente', devuelta: 'devuelta',
};
export const senaDisponible = (estado: EstadoSena) => estado === 'vigente' || estado === 'a_favor';

/** Qué se hace con la seña de un turno que se cancela o al que el cliente no vino. */
export const DESTINOS_SENA = ['a_favor', 'perdida', 'devuelta'] as const;
export type DestinoSena = (typeof DESTINOS_SENA)[number];
