// Configuración de la facturación con ARCA (ADR-162, R2 PR3): datos del emisor, punto de venta y certificado de esta caja, y
// la prueba de conexión. La clave privada entra o se genera acá y no vuelve a salir.
import { app, safeStorage, type IpcMain } from 'electron';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { and, asc, count, desc, eq, inArray, isNotNull, min, sql } from 'drizzle-orm';
import { alicuotaDeId, cbteTipo, letraComprobante, normalizarCuit, urlQrArca, type FacturaImpresa, type FormatoFactura } from '@ferreteria/shared';
import * as schema from '@core/db';
import { requirePermiso, requireSession } from '../auth/guard';
import { crearClienteArca, ErrorArca, esLocal, estadoServidorArca, type AmbienteArca, type ParClave, type UrlsArca } from '../arca';
import { generarPedido, leerCertificado } from '../arca/certificado';
import { abrirPar } from '../arca/cms';
import { crearEmisor } from '../arca/emisor';
import { facturarVenta, leerFiltros, listarComprobantes, repetirNota, TIPOS_FACTURA, type LineasDeVenta } from '../arca/comprobantes';
import { ambienteArca } from '../arca/factura';
import { ALICUOTAS_DEBITO, cobrosDeNotas, crearNotaDebito, MEDIOS_DEBITO } from '../arca/notas';
import { crearSecretosArca, type DepsSecretosArca } from '../arca/secretos';
import { escribirParametro, leerFlag, leerParametro } from '../configuracion';
import { centavos, id, oneOf, optId, optStr, str, ValidationError } from '../validation/core';
import { programarTareaSegura } from '../tareas';
import { cajaGetActivaHandler } from './caja';
import { invalidateCachedParametro } from './parametros-cache';

type Db = BetterSQLite3Database<typeof schema>;
type Campos = Record<string, unknown>;

export interface DepsArca extends DepsSecretosArca {
  /** Direcciones del simulador local, solo en desarrollo. */
  readonly simulador?: UrlsArca;
  readonly esperaMs?: number;
}

const CONDICIONES = ['Responsable Inscripto', 'Monotributo', 'Exento'] as const;
const DIA_MS = 86_400_000;
const HORA_MS = 3_600_000;
/** Lo que espera el mostrador por el CAE antes de seguir con el ticket interno. */
const ESPERA_MOSTRADOR_MS = 8_000;
const POR_PAGINA = 100;
const intentar = <T>(f: () => T): T | null => { try { return f(); } catch { return null; } };

function entero(v: unknown, campo: string, min: number, max: number): number {
  if (typeof v !== 'number' || !Number.isInteger(v)) throw new ValidationError(campo, 'NO_ENTERO');
  if (v < min || v > max) throw new ValidationError(campo, `RANGO:${min}:${max}`);
  return v;
}

function fecha(v: unknown, campo: string): string {
  const s = str(v, campo);
  const d = new Date(`${s}T00:00:00Z`);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(s) || Number.isNaN(d.getTime()) || d.toISOString().slice(0, 10) !== s) throw new ValidationError(campo, 'TIPO');
  return s;
}

type PasoPrueba = {
  paso: 'servidor' | 'ticket' | 'punto_venta';
  /** `falta`: no se probó porque todavía no está lo que necesita. */
  estado: 'ok' | 'error' | 'falta';
  categoria?: string;
  mensaje?: string;
};

export function crearServicioArca(db: Db, deps: DepsArca) {
  const leer = (clave: string) => leerParametro(db, clave) ?? '';
  const ambiente = (): AmbienteArca => ambienteArca(db);
  const secretos = () => crearSecretosArca(deps, ambiente());
  let generando = false;
  let conexion: { clave: string; valor: ReturnType<typeof crearClienteArca> } | null = null;

  function emisor() {
    const monto = leer('arca_monto_identificar_centavos');
    return {
      cuit: leer('arca_cuit'),
      razon_social: leer('arca_razon_social'),
      domicilio_comercial: leer('arca_domicilio_comercial'),
      condicion_iva: leer('arca_condicion_iva'),
      ingresos_brutos: leer('arca_ingresos_brutos'),
      inicio_actividades: leer('arca_inicio_actividades'),
      monto_identificar_centavos: monto === '' ? null : Number(monto),
    };
  }
  const puntoVenta = () => Number(leer('arca_punto_venta')) || null;
  const formato = (): FormatoFactura => (leer('arca_formato_impresion') === 'a4' ? 'a4' : 'rollo');

  function escribir(valores: Record<string, string>, usuarioId: string) {
    // Solo lo que cambió: cada escritura del negocio viaja a las demás cajas.
    const cambios = Object.entries(valores).filter(([clave, valor]) => leer(clave) !== valor);
    db.transaction((tx) => { for (const [clave, valor] of cambios) escribirParametro(tx, clave, valor, usuarioId); });
    for (const [clave] of cambios) invalidateCachedParametro(clave);
  }

  /** Una sola conexión mientras no cambien el certificado, el CUIT ni el ambiente: ARCA da un ticket por ventana. */
  function conectar(par: ParClave) {
    const cuit = leer('arca_cuit');
    const clave = [ambiente(), cuit, leerCertificado(par.certPem).huella].join('|');
    if (conexion?.clave !== clave) {
      conexion = { clave, valor: crearClienteArca({
        ambiente: ambiente(), cuit, par, almacen: secretos().ticket, ...(deps.simulador ? { simulador: deps.simulador } : {}),
        alError: (e) => console.error('[arca] no se pudo usar el ticket guardado:', e instanceof Error ? e.message : e),
      }) };
    }
    return conexion.valor;
  }

  /** Lo que falta para poder encender la facturación. */
  function falta(par: ParClave | null): string[] {
    const e = emisor();
    return [
      ...(['cuit', 'razon_social', 'domicilio_comercial', 'condicion_iva', 'ingresos_brutos', 'inicio_actividades', 'monto_identificar_centavos'] as const).filter((k) => !e[k]),
      ...(puntoVenta() ? [] : ['punto_venta']),
      ...(par && leerCertificado(par.certPem).vence > Date.now() ? [] : ['certificado']),
    ];
  }

  const enCola = and(eq(schema.comprobante.estado, 'pendiente_cae'), eq(schema.comprobante.id, schema.comprobante_envio.comprobante_id));
  const pendientes = () => db.select({ n: count() }).from(schema.comprobante_envio).innerJoin(schema.comprobante, enCola).get()!.n;

  const emisorCae = crearEmisor({ db, ambiente, conectar: () => {
    const par = secretos().par.leer();
    const pv = puntoVenta();
    if (!par) throw new ErrorArca('configuracion', 'SIN_CERTIFICADO');
    if (!pv) throw new ErrorArca('configuracion', 'SIN_PUNTO_VENTA');
    return { cliente: conectar(par).cliente, puntoVenta: pv };
  } });

  type Tipo = (typeof schema.comprobante.$inferSelect)['tipo'];
  const comprobantesDe = (ventaId: string, tipos: Tipo[]) => db.select({ c: schema.comprobante, error: schema.comprobante_envio.ultimo_error }).from(schema.comprobante)
    .leftJoin(schema.comprobante_envio, eq(schema.comprobante_envio.comprobante_id, schema.comprobante.id))
    .where(and(eq(schema.comprobante.venta_id, ventaId), inArray(schema.comprobante.tipo, tipos)));
  const facturaDe = (ventaId: string) => comprobantesDe(ventaId, [...TIPOS_FACTURA])
    .orderBy(sql`${schema.comprobante.estado} = 'anulado'`, desc(schema.comprobante.fecha_emision)).get();
  // `updated_at` desempata: una vez autorizados, los del mismo día tienen la misma fecha.
  const notasDe = (ventaId: string) => comprobantesDe(ventaId, ['nota_credito', 'nota_debito']).orderBy(asc(schema.comprobante.fecha_emision), asc(schema.comprobante.updated_at)).all();
  const ventaDe = (ventaId: string) => db.select().from(schema.venta).where(eq(schema.venta.id, ventaId)).get();

  const describir = ({ c, error }: NonNullable<ReturnType<typeof facturaDe>>) => ({
    id: c.id, estado: c.estado, cbte_tipo: c.cbte_tipo!, punto_venta: c.punto_venta, numero: c.numero === null ? null : Number(c.numero),
    cae: c.cae, cae_vencimiento: c.cae_vencimiento?.getTime() ?? null, de_prueba: c.ambiente !== 'produccion',
    observaciones: c.observaciones_arca, motivo: c.motivo, importe_total_centavos: c.importe_total_centavos,
    // «categoria|mensaje», como lo deja el emisor.
    error: error === null ? null : { categoria: error.slice(0, error.indexOf('|')), mensaje: error.slice(error.indexOf('|') + 1) },
  });

  function estado() {
    requirePermiso('config.fiscal');
    const s = secretos();
    let par: ParClave | null = null;
    let certificado_ilegible = false;
    try { par = s.par.leer(); } catch { certificado_ilegible = true; }
    const cert = par && leerCertificado(par.certPem);
    const pedido = intentar(() => s.pedido.leer());
    return {
      habilitada: leerFlag(db, 'facturacion_arca_habilitada'),
      falta: falta(par),
      pendientes: pendientes(),
      emisor: emisor(),
      punto_venta: puntoVenta(),
      formato: formato(),
      ambiente: ambiente(),
      simulador: deps.simulador !== undefined,
      certificado: cert && { ...cert, dias: Math.ceil((cert.vence - Date.now()) / DIA_MS) },
      certificado_ilegible,
      pedido: pedido && { csrPem: pedido.csrPem, creado: pedido.creado },
    };
  }

  return {
    estado,

    guardarEmisor(payload: unknown) {
      const { userId } = requirePermiso('config.fiscal');
      const p = (payload ?? {}) as Campos;
      const cuit = normalizarCuit(str(p['cuit'], 'cuit'));
      if (!cuit) throw new ValidationError('cuit', 'CUIT');
      const monto = p['monto_identificar_centavos'];
      // Un pedido sin respuesta se consulta con el CUIT con que se hizo: con otro, ARCA diría que no existe y saldría dos veces.
      if (cuit !== leer('arca_cuit') && db.select().from(schema.comprobante_envio).where(isNotNull(schema.comprobante_envio.numero_enviado)).get()) throw new Error('ARCA_ENVIO_EN_CURSO');
      escribir({
        arca_cuit: cuit,
        arca_razon_social: str(p['razon_social'], 'razon_social', { max: 200 }),
        arca_domicilio_comercial: str(p['domicilio_comercial'], 'domicilio_comercial', { max: 200 }),
        arca_condicion_iva: oneOf(p['condicion_iva'], 'condicion_iva', CONDICIONES),
        arca_ingresos_brutos: optStr(p['ingresos_brutos'], 'ingresos_brutos', 40) ?? '',
        arca_inicio_actividades: fecha(p['inicio_actividades'], 'inicio_actividades'),
        arca_monto_identificar_centavos: monto == null ? '' : String(entero(monto, 'monto_identificar_centavos', 1, Number.MAX_SAFE_INTEGER)),
      }, userId);
      return estado();
    },

    guardarCaja(payload: unknown) {
      const { userId } = requirePermiso('config.fiscal');
      const p = (payload ?? {}) as Campos;
      escribir({
        arca_punto_venta: String(entero(p['punto_venta'], 'punto_venta', 1, 99_999)),
        arca_formato_impresion: p['formato'] === undefined ? formato() : oneOf(p['formato'], 'formato', ['rollo', 'a4'] as const),
      }, userId);
      return estado();
    },

    /** Genera la clave y el pedido para subir a ARCA. El certificado en uso no se toca. */
    async generarPedido(payload: unknown) {
      requirePermiso('config.fiscal');
      const p = (payload ?? {}) as Campos;
      const nombre = str(p['nombre'], 'nombre', { max: 64 });
      if (!/^[A-Za-z0-9]+$/.test(nombre)) throw new ValidationError('nombre', 'ALFANUMERICO');
      const { cuit, razon_social: organizacion } = emisor();
      if (!cuit || !organizacion) throw new Error('ARCA_EMISOR_INCOMPLETO');
      const { pedido } = secretos();
      // Reemplazarlo deja sin uso el certificado que ARCA emita para el anterior.
      if (generando || (p['reemplazar'] !== true && intentar(() => pedido.leer()))) throw new Error('ARCA_PEDIDO_PENDIENTE');
      generando = true;
      try {
        pedido.guardar({ ...await generarPedido({ cuit, organizacion, nombre }), creado: Date.now() });
      } finally {
        generando = false;
      }
      return estado();
    },

    /** El certificado que dio ARCA para el pedido (o para la clave en uso) o, con `keyPem`, un par que ya existía. */
    cargarCertificado(payload: unknown) {
      requirePermiso('config.fiscal');
      const p = (payload ?? {}) as Campos;
      const certPem = str(p['certPem'], 'certPem', { max: 20_000 });
      const keyPem = optStr(p['keyPem'], 'keyPem', 20_000);
      const s = secretos();
      const claves = keyPem ? [keyPem] : [s.pedido, s.par].flatMap((a) => intentar(() => a.leer())?.keyPem ?? []);
      if (claves.length === 0) throw new Error('ARCA_SIN_PEDIDO');
      const cert = leerCertificado(certPem);
      if (cert.vence <= Date.now()) throw new Error('CERTIFICADO_VENCIDO');
      if (cert.desde > Date.now()) throw new Error('CERTIFICADO_AUN_NO_VIGENTE');
      const par = claves.map((k) => ({ certPem, keyPem: k })).find((x) => intentar(() => abrirPar(x)));
      if (!par) { abrirPar({ certPem, keyPem: claves[0]! }); throw new Error('CERTIFICADO_ILEGIBLE'); } // da el motivo
      // Puede ser válido: ARCA deja que un CUIT facture por otro si está autorizado. Se confirma a mano.
      if (cert.cuit !== leer('arca_cuit') && p['aceptarOtroCuit'] !== true) throw new Error(`CERTIFICADO_DE_OTRO_CUIT:${cert.cuit ?? ''}`);
      s.par.guardar(par);
      if (intentar(() => s.pedido.leer())?.keyPem === par.keyPem) s.pedido.borrar();
      emisorCae.reintentar();
      return estado();
    },

    async probar(): Promise<{ pasos: PasoPrueba[]; puntos_venta: number[] | null }> {
      requirePermiso('config.fiscal');
      const pasos: PasoPrueba[] = (['servidor', 'ticket', 'punto_venta'] as const).map((paso) => ({ paso, estado: 'falta' }));
      const correr = async (i: number, f: () => Promise<string>): Promise<boolean> => {
        try {
          pasos[i] = { ...pasos[i]!, estado: 'ok', mensaje: await f() };
          return true;
        } catch (e) {
          if (!(e instanceof ErrorArca)) throw e;
          pasos[i] = { ...pasos[i]!, estado: 'error', categoria: e.categoria, mensaje: e.message };
          return false;
        }
      };
      const { condicion_iva, cuit } = emisor();
      const pv = puntoVenta();
      let puntos_venta: number[] | null = null;
      const par = secretos().par.leer();

      const responde = await correr(0, async () => {
        const e = await estadoServidorArca(ambiente(), deps.simulador);
        return Object.values(e).join(', ');
      });
      if (responde && par && cuit) {
        const { cliente, autenticador } = conectar(par);
        autenticador.olvidarError();
        emisorCae.reintentar(); // lo pendiente sale en la próxima pasada, sin esperar
        const autorizado = await correr(1, async () => new Date((await autenticador.ticket()).expira).toISOString());
        if (autorizado) {
          try {
            puntos_venta = (await cliente.puntosVenta()).filter((x) => x.habilitado).map((x) => x.numero);
          } catch (e) {
            if (!(e instanceof ErrorArca)) throw e; // la lista es una ayuda; lo que decide es el paso siguiente
          }
          if (pv && condicion_iva) {
            await correr(2, async () => {
              const tipo = cbteTipo(letraComprobante(oneOf(condicion_iva, 'condicion_iva', CONDICIONES), 'Consumidor Final'), 'factura');
              return String(await cliente.ultimoAutorizado(pv, tipo));
            });
          }
        }
      }
      return { pasos, puntos_venta };
    },

    /**
     * Pasa esta caja de pruebas a producción, o al revés. Queda apagada: el certificado es otro, y encenderla es lo que hace
     * que la próxima venta tenga validez fiscal. Con algo pendiente no se puede, porque nadie lo seguiría pidiendo.
     */
    cambiarAmbiente(payload: unknown) {
      const { userId } = requirePermiso('config.fiscal');
      const nuevo = oneOf((payload as Campos | null)?.['ambiente'], 'ambiente', ['homologacion', 'produccion'] as const);
      if (nuevo === ambiente()) return estado();
      if (nuevo === 'produccion' && deps.simulador) throw new Error('ARCA_SIMULADOR_EN_PRODUCCION');
      if (pendientes() > 0) throw new Error('ARCA_CAMBIO_CON_PENDIENTES');
      escribir({ arca_ambiente: nuevo, facturacion_arca_habilitada: 'false' }, userId);
      return estado();
    },

    /** Apagarla deja de crear facturas en las ventas nuevas; las que ya están pendientes se siguen pidiendo. */
    encender(payload: unknown) {
      const { userId } = requirePermiso('config.fiscal');
      const encendida = (payload as Campos | null)?.['encendida'];
      if (typeof encendida !== 'boolean') throw new ValidationError('encendida', 'TIPO');
      if (encendida && falta(intentar(() => secretos().par.leer())).length > 0) throw new Error('ARCA_CONFIGURACION_INCOMPLETA');
      escribir({ facturacion_arca_habilitada: String(encendida) }, userId);
      return estado();
    },

    /** Tarea de fondo: pide lo pendiente y renueva el ticket con una hora de anticipación, para no hacerlo en el mostrador. */
    async procesar(): Promise<void> {
      const activa = leerFlag(db, 'facturacion_arca_habilitada');
      await emisorCae.procesar(); // también arma las notas de crédito de las ventas anuladas en otra caja
      const par = activa && leer('arca_cuit') ? intentar(() => secretos().par.leer()) : null;
      if (par) await conectar(par).autenticador.ticket(HORA_MS).catch((e: unknown) => { if (!(e instanceof ErrorArca)) throw e; });
    },

    /** La factura de una venta y sus notas. Con `esperar`, si hay algo pendiente lo pide y espera unos segundos el CAE. */
    async factura(payload: unknown) {
      requireSession();
      const p = (payload ?? {}) as Campos;
      const ventaId = id(p['venta_id'], 'venta_id');
      const hayPendiente = () => [facturaDe(ventaId), ...notasDe(ventaId)].some((x) => x?.c.estado === 'pendiente_cae');
      if (p['esperar'] === true && hayPendiente()) {
        let reloj: ReturnType<typeof setTimeout> | undefined;
        const limite = new Promise<void>((listo) => { reloj = setTimeout(listo, deps.esperaMs ?? ESPERA_MOSTRADOR_MS); });
        // La primera pasada puede haber empezado antes de esta venta; la segunda ya la ve.
        const pasadas = emisorCae.procesar().then(() => (hayPendiente() ? emisorCae.procesar() : undefined));
        await Promise.race([pasadas.catch((e: unknown) => console.error('[arca] falló la emisión:', e)), limite]);
        clearTimeout(reloj);
      }
      const f = facturaDe(ventaId);
      return f ? { ...describir(f), venta_anulada: ventaDe(ventaId)?.estado === 'anulada', notas: notasDe(ventaId).map(describir) } : null;
    },

    /** De a 100, con los filtros de la pantalla. */
    comprobantes(payload: unknown) {
      requirePermiso('comprobante.emitir');
      const pagina = entero(((payload ?? {}) as Campos)['pagina'] ?? 0, 'pagina', 0, 100_000);
      const filas = listarComprobantes(db, leerFiltros(payload), POR_PAGINA + 1, pagina * POR_PAGINA);
      return { filas: filas.slice(0, POR_PAGINA), hay_mas: filas.length > POR_PAGINA };
    },

    /** Vuelve a pedir la nota `comprobante_id`; sin ella, factura la venta. El CAE se espera después con `factura`. */
    emitir(payload: unknown, lineasDeVenta: LineasDeVenta | undefined): void {
      requirePermiso('comprobante.emitir');
      const p = (payload ?? {}) as Campos;
      const ventaId = id(p['venta_id'], 'venta_id');
      const notaId = optId(p['comprobante_id'], 'comprobante_id');
      if (notaId) { repetirNota(db, ventaId, notaId); return; }
      if (!lineasDeVenta) throw new Error('FACTURAR_NO_CONFIGURADO');
      facturarVenta(db, ventaId, lineasDeVenta);
    },

    notaDebito(payload: unknown): void {
      const { userId } = requirePermiso('comprobante.nota_debito');
      const p = (payload ?? {}) as Campos;
      const ventaId = id(p['venta_id'], 'venta_id');
      const importeCentavos = centavos(p['importe_centavos'], 'importe_centavos');
      if (importeCentavos === 0) throw new ValidationError('importe_centavos', 'MIN:1');
      const alicuota = ALICUOTAS_DEBITO.find((a) => a === p['alicuota']);
      if (alicuota === undefined) throw new ValidationError('alicuota', 'ENUM');
      const cred = (p['supervisor_credenciales'] ?? {}) as Campos;
      crearNotaDebito(db, facturaDe(ventaId)?.c, {
        ventaId, importeCentavos, alicuota, motivo: str(p['motivo'], 'motivo', { max: 200 }), medio: oneOf(p['medio_pago'], 'medio_pago', MEDIOS_DEBITO),
        credenciales: { nombre_usuario: str(cred['nombre_usuario'], 'nombre_usuario'), password: str(cred['password'], 'password') },
        cajaId: cajaGetActivaHandler(db)?.id ?? null, userId,
      });
    },

    /**
     * Lo que va impreso en la factura o, con `comprobante_id`, en una de sus notas; salvo las líneas de la venta, que son de
     * cada app. `null` si no tiene CAE.
     */
    facturaImpresa(payload: unknown): FacturaImpresa | null {
      requireSession();
      const p = (payload ?? {}) as Campos;
      const ventaId = id(p['venta_id'], 'venta_id');
      const notaId = optId(p['comprobante_id'], 'comprobante_id');
      const c = (notaId ? [facturaDe(ventaId), ...notasDe(ventaId)].find((x) => x?.c.id === notaId) : facturaDe(ventaId))?.c;
      if (c?.estado !== 'autorizado') return null;
      const dia = (d: Date) => d.toISOString().slice(0, 10); // el emisor las guarda al mediodía argentino
      const ahora = emisor();
      const de = c.emisor_cuit ? {
        cuit: c.emisor_cuit, razon_social: c.emisor_razon_social ?? '', domicilio_comercial: c.emisor_domicilio ?? '',
        ingresos_brutos: c.emisor_ingresos_brutos ?? '', inicio_actividades: c.emisor_inicio_actividades ?? '',
      } : { cuit: ahora.cuit, razon_social: ahora.razon_social, domicilio_comercial: ahora.domicilio_comercial, ingresos_brutos: ahora.ingresos_brutos, inicio_actividades: ahora.inicio_actividades };
      const comprobante = {
        fecha: dia(c.fecha_emision), cae: c.cae!, numero: Number(c.numero),
      };
      const original = c.comprobante_referencia_id ? db.select().from(schema.comprobante).where(eq(schema.comprobante.id, c.comprobante_referencia_id)).get() : undefined;
      // Una nota de débito, y la de crédito que la anula, no llevan las líneas de la venta sino su motivo.
      const debito = [c, original].find((x) => x?.tipo === 'nota_debito');
      const receptor = { doc_tipo: c.doc_tipo!, doc_numero: c.doc_numero! };
      return {
        ...comprobante, formato: formato(), cbte_tipo: c.cbte_tipo!, punto_venta: c.punto_venta!, cae_vencimiento: dia(c.cae_vencimiento!),
        numero_interno: ventaDe(ventaId)!.numero_interno,
        concepto: debito ? debito.motivo ?? '' : null,
        servicio: c.concepto ? { desde: c.servicio_desde!, hasta: c.servicio_hasta!, vencimiento_pago: c.vencimiento_pago! } : null,
        asociado: original ? { cbte_tipo: original.cbte_tipo!, punto_venta: original.punto_venta!, numero: Number(original.numero), fecha: dia(original.fecha_emision) } : null,
        de_prueba: c.ambiente !== 'produccion',
        emisor: { ...de, condicion_iva: c.condicion_fiscal_emisor ?? '' },
        receptor: { ...receptor, nombre: c.receptor_nombre ?? '', domicilio: c.receptor_domicilio, condicion_iva: c.condicion_fiscal_receptor ?? '' },
        importes: {
          netoCentavos: c.importe_neto_centavos, ivaCentavos: c.importe_iva_centavos, exentoCentavos: c.importe_exento_centavos ?? 0,
          noGravadoCentavos: c.importe_no_gravado_centavos ?? 0, totalCentavos: c.importe_total_centavos,
          alicuotas: db.select().from(schema.comprobante_iva).where(eq(schema.comprobante_iva.comprobante_id, c.id)).orderBy(schema.comprobante_iva.alicuota_id).all()
            .map((a) => ({ alicuota: alicuotaDeId(a.alicuota_id), baseCentavos: a.base_centavos, importeCentavos: a.importe_centavos })),
        },
        medios_pago: debito ? cobrosDeNotas(db, ventaId).filter((x) => x.notaId === debito.id).map((x) => x.medio) : db.selectDistinct({ m: schema.venta_pago.medio_pago }).from(schema.venta_pago).where(eq(schema.venta_pago.venta_id, ventaId)).all().map((x) => x.m),
        qr: urlQrArca({
          fecha: comprobante.fecha, cuit: de.cuit, puntoVenta: c.punto_venta!, cbteTipo: c.cbte_tipo!, numero: comprobante.numero,
          totalCentavos: c.importe_total_centavos, docTipo: receptor.doc_tipo, docNumero: receptor.doc_numero, cae: comprobante.cae,
        }),
      };
    },

    /**
     * Para la barra superior, lo de esta caja: comprobantes sin CAE y desde cuándo, rechazados, y días que le quedan al
     * certificado (`null` = no hay uno que sirva).
     */
    aviso(): { dias: number | null; pendientes: number; desde: number | null; rechazados: number } | null {
      const contar = (estado: 'pendiente_cae' | 'rechazado') => db.select({ n: count(), desde: min(schema.comprobante.fecha_emision) }).from(schema.comprobante_envio)
        .innerJoin(schema.comprobante, and(eq(schema.comprobante.estado, estado), eq(schema.comprobante.id, schema.comprobante_envio.comprobante_id))).get()!;
      const { n, desde } = contar('pendiente_cae');
      const encendida = leerFlag(db, 'facturacion_arca_habilitada');
      if (n === 0 && !encendida) return null;
      const par = intentar(() => secretos().par.leer());
      return { dias: par ? Math.ceil((leerCertificado(par.certPem).vence - Date.now()) / DIA_MS) : null, pendientes: n, desde: desde?.getTime() ?? null, rechazados: encendida ? contar('rechazado').n : 0 };
    },
  };
}

/** `GESTION_ARCA_SIMULADOR=http://127.0.0.1:<puerto>` hace que la app en desarrollo hable con el simulador. */
export function simuladorDesdeEntorno(env: Readonly<Record<string, string | undefined>>, empaquetada: boolean): UrlsArca | undefined {
  const base = env['GESTION_ARCA_SIMULADOR']?.trim();
  if (!base || empaquetada) return undefined;
  if (!esLocal(new URL(base))) throw new Error('ARCA_URL_INSEGURA');
  return { wsaa: new URL('/ws/services/LoginCms', base).href, wsfe: new URL('/wsfev1/service.asmx', base).href };
}

const servicios = new WeakMap<Db, ReturnType<typeof crearServicioArca>>();

/**
 * Uno por base: la pantalla y la tarea de fondo comparten la conexión (ARCA da un ticket por ventana) y la cola. Se crea al
 * primer uso, porque safeStorage y userData recién sirven con la app lista.
 */
export function servicioArca(db: Db): ReturnType<typeof crearServicioArca> {
  let servicio = servicios.get(db);
  if (!servicio) {
    const simulador = simuladorDesdeEntorno(process.env, app.isPackaged);
    if (simulador) console.log(`[arca] usando el simulador: ${simulador.wsfe}`);
    servicio = crearServicioArca(db, { safeStorage, carpeta: app.getPath('userData'), ...(simulador ? { simulador } : {}) });
    servicios.set(db, servicio);
  }
  return servicio;
}

/** Pide los CAE pendientes de esta caja al arrancar y cada 30 segundos (las esperas ante una falla las maneja el emisor). */
export function programarFacturacion(db: Db): void {
  programarTareaSegura('arca-pendientes', 30_000, () => servicioArca(db).procesar(), undefined, { tipo: 'local', ejecutarAlInicio: true });
}

export function registerArcaHandlers(ipcMain: IpcMain, db: Db, lineasDeVenta?: LineasDeVenta): void {
  const servicio = () => servicioArca(db);
  ipcMain.handle('arca:estado', async () => servicio().estado());
  ipcMain.handle('arca:guardarEmisor', async (_e, p) => servicio().guardarEmisor(p));
  ipcMain.handle('arca:guardarCaja', async (_e, p) => servicio().guardarCaja(p));
  ipcMain.handle('arca:generarPedido', async (_e, p) => servicio().generarPedido(p));
  ipcMain.handle('arca:cargarCertificado', async (_e, p) => servicio().cargarCertificado(p));
  ipcMain.handle('arca:probar', async () => servicio().probar());
  ipcMain.handle('arca:cambiarAmbiente', async (_e, p) => servicio().cambiarAmbiente(p));
  ipcMain.handle('arca:encender', async (_e, p) => servicio().encender(p));
  ipcMain.handle('arca:factura', async (_e, p) => servicio().factura(p));
  ipcMain.handle('arca:facturaImpresa', async (_e, p) => servicio().facturaImpresa(p));
  ipcMain.handle('arca:comprobantes', async (_e, p) => servicio().comprobantes(p));
  ipcMain.handle('arca:emitir', async (_e, p) => servicio().emitir(p, lineasDeVenta));
  ipcMain.handle('arca:notaDebito', async (_e, p) => servicio().notaDebito(p));
  ipcMain.handle('arca:aviso', async () => servicio().aviso());
}
