// Servidor HTTPS del hub (ADR-150 §1, §2, §8, §9 y §10; ADR-158 §3; ADR-152 §2 y ADR-154 §2). Sin
// framework: ocho rutas con JSON.
// Toda ruta salvo emparejar exige la credencial de la terminal, y el origin_id de un push sale de esa
// credencial, nunca del cuerpo: una terminal no puede hacerse pasar por otra.
import https from 'node:https';
import type { IncomingMessage, ServerResponse } from 'node:http';
import type { AlmacenHub } from './almacen';
import type { RegistroTerminales } from './terminales';
import type { CoordinacionHub } from './coordinacion';
import {
  CABECERA_ESQUEMA, CABECERA_PROTOCOLO, RUTAS, versionesCompatibles,
  type PedidoBloque, type PedidoEmparejar, type PedidoPush, type PedidoReponer, type PedidoResolverConflicto, type PedidoSemilla, type Versiones,
} from './protocolo';
import type { CambioEntrante } from './almacen';

/** Lo que atiende el hub para un negocio: sus filas, sus cajas y su coordinación. */
export interface ServiciosHub {
  readonly almacen: AlmacenHub;
  readonly terminales: RegistroTerminales;
  /** Permiso de coordinadora y bloques de correlativos (ADR-152 §2, ADR-154 §2). */
  readonly coordinacion: CoordinacionHub;
}

export interface OpcionesServidor extends Partial<ServiciosHub> {
  /**
   * F4 PR3 (ADR-161 §2): el hub en la nube atiende varios negocios; sus cajas usan `/n/<negocio>/v1/...`. Devuelve
   * los servicios de ese negocio, o null si no existe o está dado de baja (responde 401, como una credencial mala, para
   * no revelar qué negocios hay). Sin esta opción, el hub de la red local atiende `/v1/...` con sus propios servicios.
   */
  readonly negocio?: (id: string) => Promise<ServiciosHub | null>;
  /**
   * F4 PR4: `GET /v1/salud`, sin credencial ni versión, para un monitor externo. Devuelve lo que informa (versión, si la
   * base responde) con 200, o 503 si falla.
   */
  readonly salud?: () => Promise<Record<string, unknown>>;
  /** Pedidos por segundo por dirección antes de responder 429 (F4 PR3). */
  readonly maxPedidosPorSegundo?: number;
  readonly tls: { readonly certPem: string; readonly keyPem: string };
  readonly versiones: Versiones;
  /** Tope del cuerpo de un pedido (la semilla de una base entera es el pedido más grande). */
  readonly limiteCuerpoBytes?: number;
  /** Intentos fallidos de emparejar por dirección antes de cortar (fuerza bruta del código). */
  readonly maxIntentosEmparejar?: number;
  readonly registrar?: (mensaje: string) => void;
}

const LIMITE_CUERPO = 64 * 1024 * 1024;
const PAGINA_POR_DEFECTO = 500;
const PAGINA_MAXIMA = 2000;
const VENTANA_INTENTOS_MS = 10 * 60 * 1000;
const PEDIDOS_POR_SEGUNDO = 200;
const RE_NEGOCIO = /^\/n\/([^/]+)(\/.*)$/;

class ErrorHttp extends Error {
  constructor(readonly status: number, codigo: string, readonly extra: Record<string, unknown> = {}) { super(codigo); }
}

/** Errores de dominio del almacén y del emparejamiento que son culpa del pedido, no del hub. */
const ERRORES_DEL_PEDIDO = /^(HUB_NO_VACIO|TABLA_NO_SINCRONIZA|COLUMNA_DESCONOCIDA|CAMBIO_INVALIDO|LOTE_FK_ROTA|BLOQUE_INVALIDO|CODIGO_INVALIDO|CODIGO_USADO|CODIGO_VENCIDO|CONFLICTO_INEXISTENTE|CONFLICTO_YA_RESUELTO|RESOLUCION_NO_VALIDA|RESOLUCION_SIN_AUTOR|CAJA_INVALIDA)/;
const TIPOS_CONFLICTO = new Set(['lww', 'unicidad', 'integridad']);

export function crearServidorHub(opts: OpcionesServidor): https.Server {
  const limite = opts.limiteCuerpoBytes ?? LIMITE_CUERPO;
  const maxIntentos = opts.maxIntentosEmparejar ?? 10;
  const fallidos = new Map<string, number[]>(); // dirección → instantes de intentos fallidos
  const registrar = opts.registrar ?? (() => {});
  const maxPorSegundo = opts.maxPedidosPorSegundo ?? PEDIDOS_POR_SEGUNDO;
  const pedidos = new Map<string, { segundo: number; n: number }>(); // dirección → pedidos en el segundo actual
  // Partes de la semilla recibidas, por terminal, hasta que llega la última (ADR-150 §10).
  const semillas = new Map<string, CambioEntrante[]>();
  // ADR-160: lo que reenvía cada caja después de una restauración, hasta la última parte.
  const reposiciones = new Map<string, CambioEntrante[]>();

  async function responderCon(res: ServerResponse, status: number, cuerpo: Record<string, unknown>, s?: ServiciosHub): Promise<void> {
    // La época (ADR-160) va en toda respuesta de un negocio; si el almacén no la puede leer, sale sin ella.
    const epoca = s ? await Promise.resolve(s.almacen.epoca()).then((e) => e.epoca, () => undefined) : undefined;
    const datos = JSON.stringify({ ...cuerpo, hora_hub_ms: Date.now(), ...(epoca ? { epoca } : {}) });
    res.writeHead(status, { 'content-type': 'application/json; charset=utf-8', 'content-length': Buffer.byteLength(datos) });
    res.end(datos);
  }

  function leerCuerpo(req: IncomingMessage): Promise<unknown> {
    return new Promise((resolve, reject) => {
      const partes: Buffer[] = [];
      let total = 0;
      req.on('data', (b: Buffer) => {
        total += b.length;
        if (total > limite) { reject(new ErrorHttp(413, 'CUERPO_DEMASIADO_GRANDE')); req.resume(); return; }
        partes.push(b);
      });
      req.on('end', () => {
        if (total > limite) return;
        const texto = Buffer.concat(partes).toString('utf8');
        try { resolve(texto ? JSON.parse(texto) : {}); } catch { reject(new ErrorHttp(400, 'JSON_INVALIDO')); }
      });
      req.on('error', reject);
    });
  }

  function versionesDe(req: IncomingMessage): Versiones {
    const v = { protocolo: Number(req.headers[CABECERA_PROTOCOLO]), esquema: Number(req.headers[CABECERA_ESQUEMA]) };
    if (!versionesCompatibles(opts.versiones, v)) throw new ErrorHttp(409, 'VERSION_INCOMPATIBLE', { versiones: opts.versiones });
    return v;
  }

  async function autenticar(s: ServiciosHub, req: IncomingMessage, versiones: Versiones): Promise<string> {
    const m = /^Bearer (.+)$/.exec(String(req.headers.authorization ?? ''));
    const t = m ? await s.terminales.autenticar(m[1]!, undefined, versiones) : null;
    if (!t) throw new ErrorHttp(401, 'NO_AUTORIZADO');
    return t.origin_id;
  }

  function limitarIntentos(direccion: string): void {
    const ahora = Date.now();
    const recientes = (fallidos.get(direccion) ?? []).filter((t) => ahora - t < VENTANA_INTENTOS_MS);
    fallidos.set(direccion, recientes);
    if (recientes.length >= maxIntentos) throw new ErrorHttp(429, 'DEMASIADOS_INTENTOS');
  }

  function limitarPedidos(direccion: string): void {
    const segundo = Math.floor(Date.now() / 1000);
    const p = pedidos.get(direccion);
    if (!p || p.segundo !== segundo) { pedidos.set(direccion, { segundo, n: 1 }); return; }
    if (++p.n > maxPorSegundo) throw new ErrorHttp(429, 'DEMASIADOS_PEDIDOS');
  }

  /** Los servicios del pedido: los del negocio de `/n/<id>` (nube) o los propios (red local), y la ruta sin el prefijo. */
  async function resolver(pathname: string): Promise<{ s: ServiciosHub; camino: string; negocio: string }> {
    const m = RE_NEGOCIO.exec(pathname);
    if (m) {
      if (!opts.negocio) throw new ErrorHttp(404, 'RUTA_INEXISTENTE');
      const s = await opts.negocio(decodeURIComponent(m[1]!));
      if (!s) throw new ErrorHttp(401, 'NO_AUTORIZADO');
      return { s, camino: m[2]!, negocio: m[1]! };
    }
    if (!opts.almacen || !opts.terminales || !opts.coordinacion) throw new ErrorHttp(404, 'RUTA_INEXISTENTE');
    return { s: { almacen: opts.almacen, terminales: opts.terminales, coordinacion: opts.coordinacion }, camino: pathname, negocio: '' };
  }

  async function atender(req: IncomingMessage, res: ServerResponse): Promise<void> {
    limitarPedidos(req.socket.remoteAddress ?? '?');
    const url = new URL(req.url ?? '/', 'https://hub');
    if (req.method === 'GET' && url.pathname === '/v1/salud' && opts.salud) {
      try {
        return await responderCon(res, 200, { estado: 'ok', ...(await opts.salud()) });
      } catch (e) {
        registrar(`salud: ${e instanceof Error ? e.message : String(e)}`);
        return await responderCon(res, 503, { estado: 'error' });
      }
    }
    const versiones = versionesDe(req);
    const { s, camino, negocio } = await resolver(url.pathname);
    const ruta = `${req.method} ${camino}`;
    const responder = (r: ServerResponse, status: number, cuerpo: Record<string, unknown>) => responderCon(r, status, cuerpo, s);

    if (ruta === `POST ${RUTAS.emparejar}`) {
      const direccion = req.socket.remoteAddress ?? '?';
      limitarIntentos(direccion);
      const p = (await leerCuerpo(req)) as Partial<PedidoEmparejar>;
      try {
        const r = await s.terminales.emparejar(String(p.codigo ?? ''), {
          nombre: String(p.nombre ?? ''),
          ...(typeof p.origin_id_propuesto === 'string' ? { origin_id_propuesto: p.origin_id_propuesto } : {}),
        });
        await s.terminales.autenticar(r.credencial, undefined, versiones);
        registrar(`terminal emparejada: ${r.origin_id}`);
        return responder(res, 200, { ...r, versiones: opts.versiones });
      } catch (e) {
        fallidos.get(direccion)!.push(Date.now());
        throw e;
      }
    }

    const origen = await autenticar(s, req, versiones);
    // Las partes de una semilla o de un reenvío se juntan por negocio y caja: dos negocios pueden tener una caja C1.
    const clave = `${negocio}\0${origen}`;
    if (ruta === `POST ${RUTAS.push}`) {
      const p = (await leerCuerpo(req)) as Partial<PedidoPush>;
      if (!Array.isArray(p.cambios)) throw new ErrorHttp(400, 'CAMBIOS_FALTANTES');
      return responder(res, 200, { resultados: await s.almacen.aplicarLote(origen, p.cambios) });
    }
    if (ruta === `GET ${RUTAS.pull}`) {
      const desde = Math.max(0, Math.trunc(Number(url.searchParams.get('desde') ?? 0)) || 0);
      const pedido = Math.trunc(Number(url.searchParams.get('limite') ?? PAGINA_POR_DEFECTO)) || PAGINA_POR_DEFECTO;
      return responder(res, 200, { ...await s.almacen.cambiosDesde(desde, Math.min(Math.max(pedido, 1), PAGINA_MAXIMA)) });
    }
    if (ruta === `POST ${RUTAS.semilla}`) {
      const p = (await leerCuerpo(req)) as Partial<PedidoSemilla>;
      if (!Array.isArray(p.cambios)) throw new ErrorHttp(400, 'CAMBIOS_FALTANTES');
      if (await s.almacen.ultimoCursor() !== 0) { semillas.delete(clave); throw new ErrorHttp(422, 'HUB_NO_VACIO'); }
      const partes = p.inicio === true ? [] : (semillas.get(clave) ?? []);
      for (const c of p.cambios) partes.push(c);
      if (p.fin !== true) {
        semillas.set(clave, partes);
        return responder(res, 200, { recibidos: partes.length, cursor: 0 });
      }
      semillas.delete(clave);
      const rechazados = (await s.almacen.aplicarLote(origen, partes)).filter((r) => r.estado !== 'aplicado');
      registrar(`semilla de ${origen}: ${partes.length} filas, ${rechazados.length} rechazadas`);
      return responder(res, 200, { recibidos: partes.length, cursor: await s.almacen.ultimoCursor(), rechazados });
    }
    if (ruta === `POST ${RUTAS.reponer}`) {
      const p = (await leerCuerpo(req)) as Partial<PedidoReponer>;
      if (!Array.isArray(p.cambios)) throw new ErrorHttp(400, 'CAMBIOS_FALTANTES');
      const partes = p.inicio === true ? [] : (reposiciones.get(clave) ?? []);
      for (const c of p.cambios) partes.push(c);
      const { desde_ms, cursor_al_restaurar } = await s.almacen.epoca();
      const epoca = { desde_ms, cursor_al_restaurar };
      if (p.fin !== true) {
        reposiciones.set(clave, partes);
        return responder(res, 200, { recibidos: partes.length, ...epoca });
      }
      reposiciones.delete(clave);
      // Los bloques primero: si el lote falla, la caja reintenta y declararlos otra vez no cambia nada.
      if (Array.isArray(p.bloques)) await s.coordinacion.declararBloques(origen, p.bloques);
      const rechazados = (await s.almacen.reponerLote(partes)).filter((r) => r.estado !== 'aplicado' && r.estado !== 'perdio');
      registrar(`${origen} reenvió ${partes.length} filas tras la restauración (${rechazados.length} con conflicto)`);
      return responder(res, 200, { recibidos: partes.length, rechazados, ...epoca });
    }
    if (ruta === `POST ${RUTAS.coordinadora}`) return responder(res, 200, { ...await s.coordinacion.pedirCoordinadora(origen) });
    if (ruta === `POST ${RUTAS.bloque}`) {
      const p = (await leerCuerpo(req)) as Partial<PedidoBloque>;
      const b = await s.coordinacion.asignarBloque(String(p.serie ?? ''), origen, { minimo: Number(p.minimo), tamano: Number(p.tamano) });
      registrar(`bloque ${b.serie} ${b.desde}-${b.hasta} para ${origen}`);
      return responder(res, 200, { ...b });
    }
    if (ruta === `GET ${RUTAS.snapshot}`) return responder(res, 200, { ...await s.almacen.snapshot() });
    // F3 PR1 (ADR-159): el Supervisor revisa los conflictos desde cualquier caja. El permiso lo verifica la
    // caja (canal con `permiso:sync.conflictos`); el hub solo exige una credencial de terminal válida.
    if (ruta === `GET ${RUTAS.conflictos}`) {
      const tipo = url.searchParams.get('tipo');
      const antes = Number(url.searchParams.get('antes'));
      const limite = Number(url.searchParams.get('limite'));
      const id = Number(url.searchParams.get('id'));
      return responder(res, 200, {
        ...await s.almacen.listarConflictos({
          ...(Number.isInteger(id) && id > 0 ? { id } : {}),
          pendientes: url.searchParams.get('pendientes') === '1',
          ...(tipo && TIPOS_CONFLICTO.has(tipo) ? { tipo: tipo as 'lww' } : {}),
          ...(Number.isInteger(antes) && antes > 0 ? { antesDeId: antes } : {}),
          ...(Number.isInteger(limite) && limite > 0 ? { limite } : {}),
        }),
      });
    }
    if (ruta === `POST ${RUTAS.resolverConflicto}`) {
      const p = (await leerCuerpo(req)) as Partial<PedidoResolverConflicto>;
      const por = String(p.por ?? '').trim().slice(0, 80);
      const conflicto = await s.almacen.resolverConflicto(Number(p.id), {
        resolucion: String(p.resolucion ?? '') as PedidoResolverConflicto['resolucion'],
        por: por ? `${por} (${origen})` : '',
      });
      registrar(`conflicto ${conflicto.id} resuelto (${conflicto.resolucion}) desde ${origen}`);
      return responder(res, 200, { conflicto });
    }
    // F3 PR4 (ADR-155 §4): el único turno de caja compartida del negocio.
    if (ruta === `POST ${RUTAS.cajaAbrir}`) {
      const p = (await leerCuerpo(req)) as { caja_id?: unknown };
      const r = await s.coordinacion.abrirCajaCompartida(String(p.caja_id ?? ''), origen);
      if (r.abierta) registrar(`caja compartida ${r.caja_id} abierta por ${origen}`);
      return responder(res, 200, { ...r });
    }
    if (ruta === `POST ${RUTAS.cajaCerrar}`) {
      const p = (await leerCuerpo(req)) as { caja_id?: unknown };
      const r = await s.coordinacion.cerrarCajaCompartida(String(p.caja_id ?? ''));
      if (r.cerrada) registrar(`caja compartida ${String(p.caja_id)} cerrada por ${origen}`);
      return responder(res, 200, { ...r });
    }
    if (ruta === `GET ${RUTAS.caja}`) return responder(res, 200, { caja: await s.coordinacion.cajaCompartida() });
    if (ruta === `GET ${RUTAS.terminales}`) {
      return responder(res, 200, { terminales: await s.terminales.listar() });
    }
    if (ruta === `GET ${RUTAS.estado}`) {
      const { cursor_al_restaurar } = await s.almacen.epoca();
      return responder(res, 200, { origin_id: origen, cursor: await s.almacen.ultimoCursor(), versiones: opts.versiones, cursor_al_restaurar });
    }
    throw new ErrorHttp(404, 'RUTA_INEXISTENTE');
  }

  return https.createServer({ cert: opts.tls.certPem, key: opts.tls.keyPem }, (req, res) => {
    atender(req, res).catch(async (e: unknown) => {
      if (e instanceof ErrorHttp) return responderCon(res, e.status, { error: e.message, ...e.extra });
      const mensaje = e instanceof Error ? e.message : String(e);
      if (ERRORES_DEL_PEDIDO.test(mensaje)) return responderCon(res, 422, { error: mensaje });
      registrar(`error en ${req.method} ${req.url}: ${mensaje}`);
      return responderCon(res, 500, { error: 'ERROR_INTERNO' });
    }).catch(() => { if (!res.headersSent) res.destroy(); });
  });
}
