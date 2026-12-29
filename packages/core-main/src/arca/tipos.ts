// Contrato del cliente de ARCA (ADR-162). Las fechas van como las usa ARCA, `yyyymmdd`; los importes, en centavos.
import type { ImportesFiscales } from '@ferreteria/shared';

export type AmbienteArca = 'homologacion' | 'produccion';

export interface TicketAcceso {
  /** Servicio, dirección y certificado para los que sirve: uno guardado con otra clave no se usa. */
  readonly clave: string;
  readonly token: string;
  readonly sign: string;
  /** Milisegundos Unix. */
  readonly expira: number;
  readonly obtenido: number;
}

/** Dónde queda el ticket entre reinicios. Va cifrado y fuera de la base (ADR-162, Seguridad). */
export interface AlmacenTicket {
  leer(): TicketAcceso | null;
  guardar(ticket: TicketAcceso): void;
}

export interface Autenticador {
  /** Ticket vigente. Con `margenMs` pide uno nuevo si al actual le queda menos que eso. */
  ticket(margenMs?: number): Promise<TicketAcceso>;
  /** Reemplaza un ticket que ARCA no aceptó; `null` si es muy reciente para pedir otro. */
  renovar(usado: TicketAcceso): Promise<TicketAcceso | null>;
  /** Vuelve a permitir pedidos después de un error que alguien tenía que resolver (certificado, permisos, reloj). */
  olvidarError(): void;
}

export interface MensajeArca {
  readonly codigo: number;
  readonly mensaje: string;
}

export interface ComprobanteAsociado {
  readonly cbteTipo: number;
  readonly puntoVenta: number;
  readonly numero: number;
  readonly fecha: string;
}

export interface PedidoCae {
  readonly puntoVenta: number;
  readonly cbteTipo: number;
  readonly numero: number;
  readonly fecha: string;
  readonly docTipo: number;
  readonly docNumero: string;
  readonly condicionIvaReceptorId: number;
  readonly importes: ImportesFiscales;
  /** Si hay servicios: concepto y fechas. Sin esto, son productos (concepto 1). */
  readonly servicio?: { readonly concepto: 2 | 3; readonly desde: string; readonly hasta: string; readonly vencimientoPago: string };
  /** Obligatorio en notas de crédito y débito. */
  readonly asociados?: readonly ComprobanteAsociado[];
}

export type ResultadoCae =
  | {
    readonly resultado: 'aprobado';
    readonly numero: number;
    readonly fecha: string;
    readonly cae: string;
    readonly caeVencimiento: string;
    readonly observaciones: readonly MensajeArca[];
    readonly eventos: readonly MensajeArca[];
  }
  | { readonly resultado: 'rechazado'; readonly motivos: readonly MensajeArca[]; readonly eventos: readonly MensajeArca[] };

export interface ComprobanteArca {
  readonly puntoVenta: number;
  readonly cbteTipo: number;
  readonly numero: number;
  readonly fecha: string;
  readonly docTipo: number;
  readonly docNumero: string;
  readonly totalCentavos: number;
  readonly cae: string;
  readonly caeVencimiento: string;
  readonly resultado: string;
}

export interface PuntoVentaArca {
  readonly numero: number;
  readonly tipo: string;
  readonly habilitado: boolean;
}

/** Todas las operaciones fallan con `ErrorArca`; su `categoria` dice qué hacer. */
export interface ClienteArca {
  estado(): Promise<{ aplicacion: string; base: string; autenticacion: string }>;
  ultimoAutorizado(puntoVenta: number, cbteTipo: number): Promise<number>;
  /**
   * Un rechazo es un resultado, no un error. Con categoría `desconocido` el CAE puede haberse otorgado: hay que
   * consultar ese número antes de volver a pedirlo.
   */
  solicitarCae(pedido: PedidoCae): Promise<ResultadoCae>;
  consultar(puntoVenta: number, cbteTipo: number, numero: number): Promise<ComprobanteArca | null>;
  puntosVenta(): Promise<PuntoVentaArca[]>;
}
