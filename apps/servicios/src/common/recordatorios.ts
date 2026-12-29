import { fechaCorta, minutosAHora, DIAS, diaSemana } from './horarios';
import type { EstadoTurno } from './turnos';

// Recordatorios de turno. Puro: lo usan la pantalla y el proceso principal.

export const PLANTILLA_DE_FABRICA = 'Hola {nombre}, te recordamos tu turno del {fecha} a las {hora}. Si no podés venir, avisanos.';
export const HORAS_ANTES = { min: 1, max: 168, fabrica: 24 } as const;

/** Completa la plantilla. El servicio no está entre los datos: el mensaje no dice qué se va a hacer el cliente. */
export function armarMensaje(plantilla: string, t: { nombre: string; fecha: string; inicio_min: number }): string {
  const datos: Record<string, string> = {
    nombre: t.nombre, fecha: `${DIAS[diaSemana(t.fecha)]!.toLowerCase()} ${fechaCorta(t.fecha)}`, hora: minutosAHora(t.inicio_min),
  };
  return plantilla.replace(/\{(nombre|fecha|hora)\}/g, (_, clave: string) => datos[clave]!);
}

/** Milisegundos hasta que empieza el turno, en la hora de la PC. Negativo si ya empezó. */
export function faltaPara(t: { fecha: string; inicio_min: number }, ahora: Date): number {
  const [anio, mes, dia] = t.fecha.split('-').map(Number) as [number, number, number];
  return new Date(anio, mes - 1, dia, 0, t.inicio_min).getTime() - ahora.getTime();
}

export const seRecuerda = (t: { fecha: string; inicio_min: number; estado: EstadoTurno }, ahora: Date) =>
  (t.estado === 'reservado' || t.estado === 'confirmado') && faltaPara(t, ahora) > 0;

// Características de tres cifras. Buenos Aires tiene dos (11) y todas las demás, cuatro.
const DE_TRES = new Set((
  '220 221 223 230 236 237 249 260 261 263 264 266 280 291 294 297 298 299 336 341 342 343 345 348 351 353 358 362 364 370 376 379 380 381 383 385 387 388'
).split(' '));

/**
 * El número como lo pide WhatsApp: país y número, solo cifras. Los argentinos llevan un 9 y van sin 0 ni 15.
 * `null` si le falta la característica. Uno de otro país se reconoce por el `+`.
 */
export function numeroWhatsapp(telefono: string): string | null {
  const cifras = telefono.replace(/\D/g, '');
  if (telefono.trim().startsWith('+') && !cifras.startsWith('54')) return cifras.length >= 8 && cifras.length <= 15 ? cifras : null;
  let n = cifras;
  if (n.length > 10 && n.startsWith('54')) n = n.slice(2);
  if (n.length === 11 && n.startsWith('9')) n = n.slice(1);
  n = n.replace(/^0/, '');
  if (n.length === 12) {
    const area = n.startsWith('11') ? 2 : DE_TRES.has(n.slice(0, 3)) ? 3 : 4;
    if (n.slice(area, area + 2) === '15') n = n.slice(0, area) + n.slice(area + 2);
  }
  return n.length === 10 ? `549${n}` : null;
}
