// WSFEv1: último número, pedido de CAE y consulta (ADR-162; referencia §4). Sobres armados a mano, con los campos en
// el orden del WSDL vigente.
import { datosCbteTipo } from '@ferreteria/shared';
import { categoriaWsfe, ErrorArca, ocultar } from './errores';
import { enviarSoap } from './soap';
import type { Autenticador, ClienteArca, MensajeArca, PedidoCae, ResultadoCae } from './tipos';
import { buscar, elemento, texto, todos, type NodoXml, type Xml } from './xml';

const NS = 'http://ar.gov.afip.dif.FEV1/';
const TIMEOUT_MS = 15_000;

export interface OpcionesWsfe {
  readonly url: string;
  /** CUIT del comercio, 11 dígitos. */
  readonly cuit: string;
  readonly autenticador: Autenticador;
  readonly timeoutMs?: number;
}

/** Centavos → `123.45`, sin pasar por decimales binarios. */
const importe = (centavos: number) => `${Math.floor(centavos / 100)}.${String(centavos % 100).padStart(2, '0')}`;

const mensajes = (nodo: NodoXml, ocultos: readonly string[], ...ruta: string[]): MensajeArca[] =>
  todos(nodo, ...ruta).map((n) => ({ codigo: Number(texto(n, 'Code')), mensaje: ocultar(texto(n, 'Msg') ?? '', ocultos) }));

const invalida = () => new ErrorArca('desconocido', 'RESPUESTA_INVALIDA');

/** El pago no puede vencer antes de la fecha del comprobante. */
const serviciosValidos = (fecha: string, s: NonNullable<PedidoCae['servicio']>) =>
  [s.desde, s.hasta, s.vencimientoPago].every((d) => /^\d{8}$/.test(d)) && s.desde <= s.hasta && s.vencimientoPago >= fecha;

/** Lo mínimo para no mandar un pedido que delate un error nuestro. El resto lo valida ARCA. */
function validar(p: PedidoCae): void {
  const { totalCentavos, ...partes } = p.importes;
  const suma = partes.netoCentavos + partes.ivaCentavos + partes.exentoCentavos + partes.noGravadoCentavos;
  const montos = [totalCentavos, partes.netoCentavos, partes.ivaCentavos, partes.exentoCentavos, partes.noGravadoCentavos,
    ...partes.alicuotas.flatMap((a) => [a.baseCentavos, a.importeCentavos])];
  const malo = !(Number.isInteger(p.numero) && p.numero >= 1 && p.numero <= 99_999_999) ? 'numero'
    : !/^\d{8}$/.test(p.fecha) ? 'fecha'
      : !/^\d{1,11}$/.test(p.docNumero) ? 'docNumero'
        : suma !== totalCentavos || montos.some((m) => !Number.isSafeInteger(m) || m < 0) ? 'importes'
          : datosCbteTipo(p.cbteTipo).clase !== 'factura' && !p.asociados?.length ? 'asociados'
            : p.servicio && !serviciosValidos(p.fecha, p.servicio) ? 'servicio'
              : null;
  if (malo) throw new Error(`PEDIDO_CAE_INVALIDO: ${malo}`);
}

function armarDetalle(p: PedidoCae): Xml {
  const i = p.importes;
  const opcional = (nombre: string, hijos: Xml[]) => (hijos.length ? [elemento(nombre, ...hijos)] : []);
  return elemento('FECAEDetRequest',
    elemento('Concepto', p.servicio?.concepto ?? 1), // 1: productos
    elemento('DocTipo', p.docTipo),
    elemento('DocNro', p.docNumero),
    elemento('CbteDesde', p.numero),
    elemento('CbteHasta', p.numero),
    elemento('CbteFch', p.fecha),
    elemento('ImpTotal', importe(i.totalCentavos)),
    elemento('ImpTotConc', importe(i.noGravadoCentavos)),
    elemento('ImpNeto', importe(i.netoCentavos)),
    elemento('ImpOpEx', importe(i.exentoCentavos)),
    elemento('ImpTrib', importe(0)),
    elemento('ImpIVA', importe(i.ivaCentavos)),
    ...(p.servicio ? [
      elemento('FchServDesde', p.servicio.desde), elemento('FchServHasta', p.servicio.hasta), elemento('FchVtoPago', p.servicio.vencimientoPago),
    ] : []),
    elemento('MonId', 'PES'),
    elemento('MonCotiz', 1),
    elemento('CondicionIVAReceptorId', p.condicionIvaReceptorId),
    ...opcional('CbtesAsoc', (p.asociados ?? []).map((a) => elemento('CbteAsoc',
      elemento('Tipo', a.cbteTipo), elemento('PtoVta', a.puntoVenta), elemento('Nro', a.numero), elemento('CbteFch', a.fecha)))),
    ...opcional('Iva', i.alicuotas.map((a) => elemento('AlicIva',
      elemento('Id', a.alicuotaId), elemento('BaseImp', importe(a.baseCentavos)), elemento('Importe', importe(a.importeCentavos))))));
}

export function crearClienteWsfe(o: OpcionesWsfe): ClienteArca {
  if (!/^\d{11}$/.test(o.cuit)) throw new Error('CUIT_INVALIDO');

  async function llamar(operacion: string, cuerpo: readonly Xml[], secretos: readonly string[]): Promise<NodoXml> {
    const r = await enviarSoap({
      url: o.url, accion: NS + operacion, timeoutMs: o.timeoutMs ?? TIMEOUT_MS, secretos,
      cuerpo: elemento(`${operacion} xmlns="${NS}"`, ...cuerpo),
    });
    const resultado = buscar(r, `${operacion}Result`);
    if (!resultado) throw invalida();
    return resultado;
  }

  /**
   * Llama con el ticket y saca como error lo que no es un rechazo de datos. `rechazoEsError` queda en `false` solo para el
   * pedido de CAE, donde un rechazo es una respuesta válida.
   */
  async function conTicket<T>(operacion: string, cuerpo: readonly Xml[], leer: (r: NodoXml, secretos: readonly string[]) => T, rechazoEsError = true): Promise<T> {
    let ticket = await o.autenticador.ticket();
    for (let intento = 1; ; intento++) {
      const secretos = [ticket.token, ticket.sign];
      const auth = elemento('Auth', elemento('Token', ticket.token), elemento('Sign', ticket.sign), elemento('Cuit', o.cuit));
      const r = await llamar(operacion, [auth, ...cuerpo], secretos);
      const errores = mensajes(r, secretos, 'Errors', 'Err').map((e) => ({ ...e, categoria: categoriaWsfe(e.codigo) }));
      const grave = errores.find((e) => e.categoria !== 'rechazo') ?? (rechazoEsError ? errores[0] : undefined);
      if (!grave) return leer(r, secretos);
      const nuevo = grave.categoria === 'autenticacion' && intento === 1 ? await o.autenticador.renovar(ticket) : null;
      if (!nuevo) throw new ErrorArca(grave.categoria, String(grave.codigo), grave.mensaje);
      ticket = nuevo;
    }
  }

  /** Una consulta sin respuesta no cambió nada en ARCA: se puede repetir. */
  async function consulta<T>(pedido: Promise<T>): Promise<T> {
    try {
      return await pedido;
    } catch (e) {
      if (e instanceof ErrorArca && e.categoria === 'desconocido') throw new ErrorArca('transitorio', e.codigo);
      throw e;
    }
  }

  /** Lo mismo, con «no hay datos» (602) como respuesta válida. */
  async function consultaOpcional<T>(pedido: Promise<T>, vacio: T): Promise<T> {
    try {
      return await consulta(pedido);
    } catch (e) {
      if (e instanceof ErrorArca && e.categoria === 'no_existe') return vacio;
      throw e;
    }
  }

  function leerCae(r: NodoXml, p: PedidoCae, secretos: readonly string[]): ResultadoCae {
    const eventos = mensajes(r, secretos, 'Events', 'Evt');
    const detalle = buscar(r, 'FeDetResp', 'FECAEDetResponse');
    const observaciones = detalle ? mensajes(detalle, secretos, 'Observaciones', 'Obs') : [];
    const resultado = (detalle && texto(detalle, 'Resultado')) ?? texto(r, 'FeCabResp', 'Resultado');
    const errores = mensajes(r, secretos, 'Errors', 'Err');
    if (resultado === 'R' || (!detalle && errores.length > 0)) return { resultado: 'rechazado', motivos: [...errores, ...observaciones], eventos };
    const cae = detalle && texto(detalle, 'CAE');
    const caeVencimiento = detalle && texto(detalle, 'CAEFchVto');
    const esEste = detalle && Number(texto(detalle, 'CbteDesde')) === p.numero
      && Number(texto(r, 'FeCabResp', 'PtoVta')) === p.puntoVenta && Number(texto(r, 'FeCabResp', 'CbteTipo')) === p.cbteTipo;
    if (resultado !== 'A' || !esEste || !/^\d{14}$/.test(cae ?? '') || !/^\d{8}$/.test(caeVencimiento ?? '')) throw invalida();
    return { resultado: 'aprobado', numero: p.numero, fecha: texto(detalle, 'CbteFch') || p.fecha, cae: cae!, caeVencimiento: caeVencimiento!, observaciones, eventos };
  }

  return {
    async estado() {
      const r = await consulta(llamar('FEDummy', [], []));
      return { aplicacion: texto(r, 'AppServer') ?? '', base: texto(r, 'DbServer') ?? '', autenticacion: texto(r, 'AuthServer') ?? '' };
    },

    ultimoAutorizado: (puntoVenta, cbteTipo) => consulta(conTicket('FECompUltimoAutorizado',
      [elemento('PtoVta', puntoVenta), elemento('CbteTipo', cbteTipo)], (r) => {
        const numero = texto(r, 'CbteNro');
        if (!numero || !/^\d+$/.test(numero)) throw invalida();
        return Number(numero);
      })),

    async solicitarCae(p) {
      validar(p);
      return conTicket('FECAESolicitar', [elemento('FeCAEReq',
        elemento('FeCabReq', elemento('CantReg', 1), elemento('PtoVta', p.puntoVenta), elemento('CbteTipo', p.cbteTipo)),
        elemento('FeDetReq', armarDetalle(p)))], (r, secretos) => leerCae(r, p, secretos), false);
    },

    consultar: (puntoVenta, cbteTipo, numero) => consultaOpcional(conTicket('FECompConsultar',
      [elemento('FeCompConsReq', elemento('CbteTipo', cbteTipo), elemento('CbteNro', numero), elemento('PtoVta', puntoVenta))], (r) => {
        const c = buscar(r, 'ResultGet');
        const t = (campo: string) => (c && texto(c, campo)) ?? '';
        const total = Math.round(Number(t('ImpTotal') || NaN) * 100);
        if (Number(t('CbteDesde')) !== numero || Number(t('PtoVta')) !== puntoVenta || Number(t('CbteTipo')) !== cbteTipo
          || !Number.isSafeInteger(total) || !t('CodAutorizacion')) throw invalida();
        return {
          puntoVenta, cbteTipo, numero, fecha: t('CbteFch'), docTipo: Number(t('DocTipo')), docNumero: t('DocNro'),
          totalCentavos: total, cae: t('CodAutorizacion'), caeVencimiento: t('FchVto'), resultado: t('Resultado'),
        };
      }), null),

    puntosVenta: () => consultaOpcional(conTicket('FEParamGetPtosVenta', [], (r) =>
      todos(r, 'ResultGet', 'PtoVenta').map((p) => ({
        numero: Number(texto(p, 'Nro')), tipo: texto(p, 'EmisionTipo') ?? '',
        habilitado: texto(p, 'Bloqueado') !== 'S' && ['', 'NULL'].includes(texto(p, 'FchBaja') ?? ''),
      }))), []),
  };
}
