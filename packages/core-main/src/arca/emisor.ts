// Emisor de la caja (ADR-162, «Emisión»): toma las facturas y notas de `comprobante_envio` de a una y les consigue el CAE. La regla
// es no pedir dos veces el mismo comprobante: el número se guarda antes de mandarlo y, ante la duda, primero se consulta.
import { and, asc, eq, isNotNull, sql } from 'drizzle-orm';
import type { SQLiteUpdateSetSource } from 'drizzle-orm/sqlite-core';
import * as schema from '@core/db';
import { leerParametro } from '../configuracion';
import type { VentaDb } from '../venta/types';
import { ErrorArca } from './errores';
import { conciliarAnuladas } from './notas';
import type { AmbienteArca, ClienteArca, ComprobanteArca, ComprobanteAsociado, MensajeArca, PedidoCae } from './tipos';

const { comprobante, comprobante_envio: envio, comprobante_iva } = schema;
const ESPERA_MS = 30_000;
const ESPERA_MAXIMA_MS = 5 * 60_000;
/** «El número no es el próximo»: no es un problema de los datos, alguien usó ese número. */
const NUMERO_NO_CORRESPONDE = 10016;

export interface DepsEmisor {
  readonly db: VentaDb;
  readonly ambiente: () => AmbienteArca;
  /** Conexión y punto de venta actuales. Lanza `ErrorArca` si falta configurar algo. */
  readonly conectar: () => { cliente: ClienteArca; puntoVenta: number };
  readonly ahora?: () => number;
}

export interface Emisor {
  /** Pide todo lo que se pueda. Dos llamadas a la vez comparten la misma pasada. */
  procesar(): Promise<void>;
  /** Olvida las esperas: alguien corrigió la configuración. */
  reintentar(): void;
}

type Pendiente = { c: typeof comprobante.$inferSelect; e: typeof envio.$inferSelect };
type Autorizado = Pick<ComprobanteArca, 'numero' | 'fecha' | 'cae' | 'caeVencimiento'>;

/** `yyyymmdd` en hora argentina (GMT-3, sin horario de verano). */
const diaArca = (d: Date) => new Date(d.getTime() - 3 * 3_600_000).toISOString().slice(0, 10).replaceAll('-', '');
/** Mediodía argentino de ese día: la fecha no cambia con la zona horaria de la PC. */
const deDiaArca = (s: string) => new Date(Date.UTC(Number(s.slice(0, 4)), Number(s.slice(4, 6)) - 1, Number(s.slice(6, 8)), 15));
const conGuiones = (s: string) => `${s.slice(0, 4)}-${s.slice(4, 6)}-${s.slice(6, 8)}`;
const enTexto = (m: readonly MensajeArca[]) => m.map((x) => `${x.codigo}: ${x.mensaje}`).join('\n') || null;

export function crearEmisor({ db, ambiente, conectar, ahora = Date.now }: DepsEmisor): Emisor {
  const arranque = ahora();
  /** Por punto de venta y tipo: hasta qué número ya se buscaron facturas perdidas. */
  const revisado = new Map<string, number>();
  let enCurso: Promise<void> | null = null;

  const pendientes = (): Pendiente[] => db.select({ c: comprobante, e: envio }).from(envio)
    .innerJoin(comprobante, eq(comprobante.id, envio.comprobante_id))
    .where(and(eq(comprobante.estado, 'pendiente_cae'), eq(comprobante.ambiente, ambiente())))
    // Las que quedaron en duda van primero: mientras no se resuelvan, no se sabe qué número sigue.
    .orderBy(sql`${envio.numero_enviado} is null`, asc(comprobante.fecha_emision), sql`${envio}.rowid`).all();

  const actualizar = (campos: SQLiteUpdateSetSource<typeof comprobante>) => ({
    ...campos, version: sql`${comprobante.version} + 1`, sync_state: 'pending' as const, updated_at: new Date(ahora()),
  });

  function cerrar(id: string, campos: SQLiteUpdateSetSource<typeof comprobante>): void {
    db.transaction((tx) => {
      tx.update(comprobante).set(actualizar(campos)).where(eq(comprobante.id, id)).run();
      // La fila queda: dice qué caja lo emitió, que es la que pide su nota de crédito si se anula la venta.
      tx.update(envio).set({ numero_enviado: null, proximo_intento_at: null, ultimo_error: null }).where(eq(envio.comprobante_id, id)).run();
    });
  }
  const autorizar = (id: string, puntoVenta: number, a: Autorizado, observaciones: readonly MensajeArca[] = []) => cerrar(id, {
    estado: 'autorizado', punto_venta: puntoVenta, numero: String(a.numero), cae: a.cae, cae_vencimiento: deDiaArca(a.caeVencimiento),
    fecha_emision: deDiaArca(a.fecha),
    // Se pide con el pago al día del comprobante.
    vencimiento_pago: sql`case when ${comprobante.concepto} is null then null else ${conGuiones(a.fecha)} end`,
    observaciones_arca: enTexto(observaciones),
    emisor_cuit: leerParametro(db, 'arca_cuit'), emisor_razon_social: leerParametro(db, 'arca_razon_social'),
    emisor_domicilio: leerParametro(db, 'arca_domicilio_comercial'), emisor_ingresos_brutos: leerParametro(db, 'arca_ingresos_brutos'),
    emisor_inicio_actividades: leerParametro(db, 'arca_inicio_actividades'),
  });

  /** ¿El comprobante que informa ARCA puede ser este? Los que ya están en la base son de otra venta. */
  const coincide = ({ c }: Pendiente, a: ComprobanteArca) => c.doc_tipo === a.docTipo && Number(c.doc_numero) === Number(a.docNumero)
    && c.importe_total_centavos === a.totalCentavos && !db.select({ id: comprobante.id }).from(comprobante).where(eq(comprobante.cae, a.cae)).get();

  /**
   * Con una base restaurada de un backup, una factura pendiente puede estar autorizada en ARCA sin que lo sepamos. Si ARCA
   * va más adelante que la base, busca ahí las pendientes que ya estaban al arrancar o que se mandaron alguna vez. Una
   * venta recién hecha no entra: tomaría el CAE de otra igual.
   */
  async function recuperar(cliente: ClienteArca, puntoVenta: number, tipo: number, ultimo: number): Promise<void> {
    const candidatas = pendientes().filter((p) => p.c.cbte_tipo === tipo && (p.e.enviado_en !== null || p.c.fecha_emision.getTime() < arranque));
    if (candidatas.length === 0) return;
    const clave = `${ambiente()}|${puntoVenta}|${tipo}`;
    const propio = db.select({ n: sql<number | null>`max(cast(${comprobante.numero} as integer))` }).from(comprobante)
      .where(and(eq(comprobante.punto_venta, puntoVenta), eq(comprobante.cbte_tipo, tipo), eq(comprobante.ambiente, ambiente()), isNotNull(comprobante.cae))).get()?.n ?? 0;
    const desde = Math.max(propio, revisado.get(clave) ?? 0);
    // De atrás para adelante y hasta la venta más vieja: no se factura antes de vender.
    const primerDia = candidatas.map((p) => diaArca(p.c.fecha_emision)).sort()[0]!;
    const perdidos: ComprobanteArca[] = [];
    for (let n = ultimo; n > desde; n--) {
      const a = await cliente.consultar(puntoVenta, tipo, n);
      if (a && a.fecha < primerDia) break;
      if (a) perdidos.unshift(a);
    }
    for (const a of perdidos) {
      const i = candidatas.findIndex((p) => a.fecha >= diaArca(p.c.fecha_emision) && coincide(p, a));
      if (i >= 0) autorizar(candidatas.splice(i, 1)[0]!.c.id, puntoVenta, a);
    }
    revisado.set(clave, ultimo);
  }

  /** Deja asentado el número antes de mandarlo. `false` si la factura ya no está pendiente (se anuló o se recuperó). */
  const reservar = (id: string, puntoVenta: number, numero: number, cuando: Date) => db.transaction((tx) => {
    const c = tx.select().from(comprobante).where(eq(comprobante.id, id)).get();
    if (c?.estado !== 'pendiente_cae') return false;
    if (c.punto_venta !== puntoVenta) tx.update(comprobante).set(actualizar({ punto_venta: puntoVenta })).where(eq(comprobante.id, id)).run();
    tx.update(envio).set({ numero_enviado: numero, enviado_en: cuando }).where(eq(envio.comprobante_id, id)).run();
    return true;
  });

  function asociado(c: Pendiente['c']): readonly ComprobanteAsociado[] | undefined {
    const r = c.comprobante_referencia_id && db.select().from(comprobante).where(eq(comprobante.id, c.comprobante_referencia_id)).get();
    return r ? [{ cbteTipo: r.cbte_tipo!, puntoVenta: r.punto_venta!, numero: Number(r.numero), fecha: diaArca(r.fecha_emision) }] : undefined;
  }

  function armarPedido(c: Pendiente['c'], puntoVenta: number, numero: number, fecha: string): PedidoCae {
    const asociados = asociado(c);
    return {
      ...(asociados ? { asociados } : {}),
      ...(c.concepto === 2 || c.concepto === 3 ? {
        servicio: { concepto: c.concepto, desde: c.servicio_desde!.replaceAll('-', ''), hasta: c.servicio_hasta!.replaceAll('-', ''), vencimientoPago: fecha },
      } : {}),
      puntoVenta, cbteTipo: c.cbte_tipo!, numero, fecha, docTipo: c.doc_tipo!, docNumero: c.doc_numero!, condicionIvaReceptorId: c.condicion_iva_receptor!,
      importes: {
        netoCentavos: c.importe_neto_centavos, ivaCentavos: c.importe_iva_centavos, exentoCentavos: c.importe_exento_centavos ?? 0,
        noGravadoCentavos: c.importe_no_gravado_centavos ?? 0, totalCentavos: c.importe_total_centavos,
        alicuotas: db.select().from(comprobante_iva).where(eq(comprobante_iva.comprobante_id, c.id)).orderBy(asc(comprobante_iva.alicuota_id)).all()
          .map((a) => ({ alicuotaId: a.alicuota_id, baseCentavos: a.base_centavos, importeCentavos: a.importe_centavos })),
      },
    };
  }

  const conciliar = () => db.transaction((tx) => conciliarAnuladas(tx, new Date(ahora())));

  async function emitir(p: Pendiente): Promise<void> {
    const { cliente, puntoVenta } = conectar();
    const { c, e } = p;
    const tipo = c.cbte_tipo!;
    if (e.numero_enviado !== null) {
      const a = await cliente.consultar(c.punto_venta!, tipo, e.numero_enviado);
      if (a && a.fecha === diaArca(e.enviado_en!) && coincide(p, a)) { autorizar(c.id, c.punto_venta!, a); return; }
      // No existe, o ese número lo usó otro: este pedido no llegó a nada.
      db.update(envio).set({ numero_enviado: null }).where(eq(envio.comprobante_id, c.id)).run();
      conciliar(); // si mientras tanto se anuló la venta, ya no hay que pedirlo
      if (db.select().from(comprobante).where(eq(comprobante.id, c.id)).get()!.estado !== 'pendiente_cae') return;
    }
    const ultimo = await cliente.ultimoAutorizado(puntoVenta, tipo);
    await recuperar(cliente, puntoVenta, tipo, ultimo);
    const cuando = new Date(ahora());
    const pedido = armarPedido(c, puntoVenta, ultimo + 1, diaArca(cuando));
    if (!reservar(c.id, puntoVenta, pedido.numero, cuando)) return;
    const r = await cliente.solicitarCae(pedido).catch((error: unknown) => {
      // El cliente lo controla antes de mandarlo: no salió nada, y repetirlo da siempre lo mismo.
      if (error instanceof Error && error.message.startsWith('PEDIDO_CAE_INVALIDO')) return { resultado: 'invalido' as const, motivo: error.message };
      throw error;
    });
    if (r.resultado === 'aprobado') autorizar(c.id, puntoVenta, r, r.observaciones);
    else if (r.resultado === 'invalido') cerrar(c.id, { estado: 'rechazado', observaciones_arca: r.motivo });
    else if (r.motivos.some((m) => m.codigo === NUMERO_NO_CORRESPONDE)) throw new ErrorArca('transitorio', String(NUMERO_NO_CORRESPONDE), enTexto(r.motivos) ?? '');
    else cerrar(c.id, { estado: 'rechazado', observaciones_arca: enTexto(r.motivos) ?? 'ARCA no informó el motivo.' });
  }

  function postergar({ c, e }: Pendiente, error: unknown): void {
    const intentos = e.intentos + 1;
    const [categoria, mensaje] = error instanceof ErrorArca ? [error.categoria, error.message] : ['interno', error instanceof Error ? error.message : String(error)];
    db.update(envio).set({
      intentos, ultimo_error: `${categoria}|${mensaje}`,
      proximo_intento_at: new Date(ahora() + Math.min(ESPERA_MS * 2 ** (intentos - 1), ESPERA_MAXIMA_MS)),
    }).where(eq(envio.comprobante_id, c.id)).run();
  }

  async function correr(): Promise<void> {
    for (;;) {
      conciliar();
      const p = pendientes()[0];
      // La primera marca el paso de todas: lo que la frena (la conexión, ARCA, el certificado) frena a las demás.
      if (!p || (p.e.proximo_intento_at?.getTime() ?? 0) > ahora()) return;
      try {
        await emitir(p);
      } catch (error) {
        postergar(p, error);
        if (!(error instanceof ErrorArca)) throw error;
        return;
      }
    }
  }

  return {
    procesar() {
      enCurso ??= correr().finally(() => { enCurso = null; });
      return enCurso;
    },
    reintentar() {
      db.update(envio).set({ proximo_intento_at: null }).run();
    },
  };
}
