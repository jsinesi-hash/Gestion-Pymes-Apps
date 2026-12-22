// WSAA: ticket de acceso (ADR-162; referencia §3). ARCA pide reusarlo hasta que venza y no insistir ante un error:
// las esperas de acá son las de su especificación.
import { abrirPar, firmarCms, type ParClave } from './cms';
import { ErrorArca } from './errores';
import { enviarSoap } from './soap';
import type { AlmacenTicket, Autenticador, TicketAcceso } from './tipos';
import { elemento, leerXml, texto } from './xml';

const MINUTO = 60_000;
/** Con menos que esto por delante, el ticket ya no se usa. */
const MARGEN_MS = 10 * MINUTO;
const ESPERA_TRANSITORIA_MS = MINUTO;
/** WSAA tardó 10 segundos en contestar un error (medido el 2026-12-21). */
const TIMEOUT_MS = 30_000;

export interface OpcionesAutenticador {
  readonly url: string;
  readonly par: ParClave;
  readonly almacen: AlmacenTicket;
  /** Cuánto tarda ARCA en dar otro ticket si el anterior sigue vigente: 10 minutos en homologación, 2 en producción. */
  readonly ventanaMs: number;
  readonly servicio?: string;
  readonly timeoutMs?: number;
  readonly ahora?: () => number;
  /** Fallas que no impiden facturar, como no poder guardar el ticket. */
  readonly alError?: (error: unknown) => void;
}

/** Hora argentina con su desfasaje: el formato del manual (GMT-3, sin horario de verano). */
const horaArgentina = (ms: number) => new Date(ms - 180 * MINUTO).toISOString().replace('Z', '-03:00');

export function armarTra(servicio: string, ahora: number): string {
  // Diez minutos para cada lado: tolera un reloj algo corrido.
  return `<?xml version="1.0" encoding="UTF-8"?>${elemento('loginTicketRequest version="1.0"',
    elemento('header',
      elemento('uniqueId', Math.floor(ahora / 1000) % 2 ** 32),
      elemento('generationTime', horaArgentina(ahora - 10 * MINUTO)),
      elemento('expirationTime', horaArgentina(ahora + 10 * MINUTO))),
    elemento('service', servicio))}`;
}

export function crearAutenticador(o: OpcionesAutenticador): Autenticador {
  const ahora = o.ahora ?? Date.now;
  const servicio = o.servicio ?? 'wsfe';
  const clave = [servicio, o.url, abrirPar(o.par).certificado.fingerprint256].join('|');
  let actual: TicketAcceso | null = null;
  let enCurso: Promise<TicketAcceso> | null = null;
  let freno: { error: ErrorArca; hasta: number } | null = null;

  const vive = (t: TicketAcceso | null, margen: number): t is TicketAcceso => t !== null && t.expira - margen > ahora();
  const intentar = <T>(f: () => T): T | null => {
    try {
      return f();
    } catch (e) {
      o.alError?.(e);
      return null;
    }
  };

  function frenar(error: unknown): void {
    if (!(error instanceof ErrorArca) || error.categoria === 'sin_conexion') return;
    const espera = error.categoria === 'transitorio' || error.categoria === 'desconocido' ? ESPERA_TRANSITORIA_MS
      : error.categoria === 'ticket_vigente' ? o.ventanaMs
        : Infinity;
    freno = { error, hasta: ahora() + espera };
  }

  async function pedir(): Promise<TicketAcceso> {
    if (freno && ahora() < freno.hasta) throw freno.error;
    freno = null;
    const cms = firmarCms(armarTra(servicio, ahora()), o.par, new Date(ahora()));
    const r = await enviarSoap({
      url: o.url, accion: '', timeoutMs: o.timeoutMs ?? TIMEOUT_MS, secretos: [cms],
      cuerpo: elemento('loginCms xmlns="http://wsaa.view.sua.dvadac.desein.afip.gov"', elemento('in0', cms)),
    });
    const ticket = leerTicket(texto(r, 'loginCmsReturn'));
    if (!vive(ticket, 0)) throw new ErrorArca('reloj', 'TICKET_VENCIDO', 'ARCA devolvió un ticket ya vencido para la hora de esta PC');
    actual = ticket;
    intentar(() => o.almacen.guardar(ticket));
    return ticket;
  }

  function leerTicket(respuesta: string | undefined): TicketAcceso {
    try {
      const ta = leerXml(respuesta ?? '');
      const [token, sign] = [texto(ta, 'credentials', 'token'), texto(ta, 'credentials', 'sign')];
      const expira = Date.parse(texto(ta, 'header', 'expirationTime') ?? '');
      if (token && sign && Number.isFinite(expira)) return { clave, token, sign, expira, obtenido: ahora() };
    } catch {
      // Cae al error de abajo, que no arrastra el contenido.
    }
    throw new ErrorArca('desconocido', 'RESPUESTA_INVALIDA');
  }

  function pedirUno(): Promise<TicketAcceso> {
    enCurso ??= pedir().catch((e: unknown) => {
      if (!freno) frenar(e);
      throw e;
    }).finally(() => { enCurso = null; });
    return enCurso;
  }

  return {
    async ticket(margenMs = MARGEN_MS) {
      if (!actual) {
        const guardado = intentar(() => o.almacen.leer());
        if (guardado?.clave === clave) actual = guardado;
      }
      if (vive(actual, Math.max(margenMs, MARGEN_MS))) return actual;
      const previo = actual;
      try {
        return await pedirUno();
      } catch (e) {
        if (vive(previo, MARGEN_MS)) return previo; // era una renovación por adelantado
        throw e;
      }
    },
    async renovar(usado) {
      if (actual && actual.token !== usado.token) return actual;
      if (ahora() - usado.obtenido < o.ventanaMs) return null;
      return pedirUno();
    },
    olvidarError() {
      // Las esperas que pide ARCA (60 s y la ventana) se cumplen igual.
      if (freno?.hasta === Infinity) freno = null;
    },
  };
}
