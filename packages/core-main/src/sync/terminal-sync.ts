// Modo distribuido de la terminal (ADR-150 §2 y §10, ADR-156; F2 PR4): emparejar con el hub, arrancar
// (semilla o snapshot), encender el cliente de sync al iniciar la app, desemparejar y volver a bajar el
// snapshot (la restauración en este modo). Genérico: cada app pasa su esquema, su registro de sync, sus
// proyecciones y su control de integridad de saldos.
import os from 'node:os';
import { desinstalarTriggersSync, instalarTriggersSync, type RegistroSync } from '@core/db';
import { PROTOCOLO_VERSION, RUTAS, versionEsquema, type Versiones } from '@core/hub';
import { clearSession } from '../auth/session';
import { aplicarConfigTerminal, esTerminalCoordinadora, getModoTerminal, getOriginId, setCoordinadoraHasta } from '../context';
import { diferenciasDeCuentaCorriente } from '../ctacte-proyeccion';
import { guardarConfigTerminal } from '../terminal';
import { bajarSnapshot, cargarSnapshot, escribirCursor, filasDeSemilla, sondearHub, subirSemilla } from './arranque';
import { crearClienteSync, cuerpo, guardarEpocaHub, tablasDelCliente, type CambioAplicado, type ClienteSync, type DbSync, type EstadoSync } from './cliente';
import { crearConflictosTerminal, type ConflictosTerminal } from './conflictos';
import { crearCajaCompartidaTerminal, type CajaCompartidaTerminal } from './caja-compartida';
import {
  bloquesVigentes, crearCoordinacionTerminal, disponiblesDeSerie, liberarSeries, prepararSeriesDistribuido,
  type CoordinacionTerminal, type SerieBloques,
} from './coordinacion';
import { borrarHub, guardarHub, leerHub, type DatosHub, type DepsHubGuardado } from './hub-guardado';
import { programarSync, type ExtrasProgramarSync } from './programar';
import { crearTransporteHttps, type OpcionesTransporte, type TransporteHub } from './transporte';

export interface OpcionesSyncTerminal {
  readonly schema: Record<string, unknown>;
  readonly registro: RegistroSync;
  /** Carpeta de migraciones de la app: su cantidad es la versión de esquema (ADR-150 §8). */
  readonly migrationsFolder: string;
  /** userData: `config.json`, los datos del hub y la credencial cifrada. */
  readonly carpetaDatos: string;
  /** Proyecciones de la app (stock y costo) sobre lo que bajó del hub (ADR-151). */
  readonly alAplicar?: (aplicados: readonly CambioAplicado[]) => void;
  /** Diferencias de saldos propias de la app (stock, costo): la semilla no sube con diferencias. */
  readonly integridad?: () => string[];
  /** Series de correlativos que en modo distribuido van por bloques del hub (ADR-154 §2; Retail: el SKU). */
  readonly series?: readonly SerieBloques[];
  /** Tarea coordinada después de cada pull (ADR-153 §4): las alertas de la app. */
  readonly despuesDelPull?: () => unknown;
}

/** Dependencias con efectos afuera de la base; los tests las reemplazan. */
export interface DepsSyncTerminal {
  readonly safeStorage: DepsHubGuardado['safeStorage'];
  /** Backup local antes de reemplazar la base por el snapshot del hub. */
  readonly respaldar: () => Promise<unknown>;
  readonly crearTransporte?: (o: OpcionesTransporte) => TransporteHub;
  readonly sondear?: typeof sondearHub;
  readonly programar?: (cliente: ClienteSync, extras: ExtrasProgramarSync) => { detener(): void };
  readonly log?: (mensaje: string) => void;
}

export interface EstadoTerminalSync {
  readonly modo: 'standalone' | 'distribuido';
  readonly origin_id: string;
  readonly hub: Omit<DatosHub, 'certPem' | 'origin_id'> | null;
  /** null = sin cliente (standalone, o distribuido sin datos del hub legibles). */
  readonly sync: EstadoSync | null;
  /** ¿Corre las tareas coordinadas? (standalone: siempre; distribuido: con el permiso del hub, ADR-152 §2). */
  readonly coordinadora: boolean;
  /** Números disponibles por serie; null = sin tope (standalone). */
  readonly series: readonly { serie: string; disponibles: number | null }[];
}

export interface ResultadoEmparejar {
  readonly origin_id: string;
  /** `semilla`: esta terminal subió su base (hub vacío). `snapshot`: bajó la del hub y hay que volver a entrar. */
  readonly arranque: 'semilla' | 'snapshot';
  readonly filas: number;
}

export interface SyncTerminal {
  /** Al arrancar la app: en modo distribuido instala los triggers y enciende el cliente. */
  iniciar(): boolean;
  detener(): void;
  sondear(url: string): Promise<{ url: string; huella: string }>;
  emparejar(p: { url: string; codigo: string; huella: string; nombre?: string }): Promise<ResultadoEmparejar>;
  sincronizarAhora(): Promise<EstadoTerminalSync>;
  desemparejar(p?: { forzar?: boolean }): Promise<void>;
  rebajarSnapshot(p?: { forzar?: boolean }): Promise<{ filas: number }>;
  estado(): EstadoTerminalSync;
  /** F3 PR1 (ADR-159): conflictos del hub y cajas emparejadas. Exigen la terminal emparejada y en marcha. */
  conflictos(): ConflictosTerminal;
  /** F3 PR4 (ADR-155 §4): el turno de caja compartida del hub. Exige la terminal emparejada y en marcha. */
  cajaCompartida(): CajaCompartidaTerminal;
}

export function crearSyncTerminal(db: DbSync, o: OpcionesSyncTerminal, deps: DepsSyncTerminal): SyncTerminal {
  const sqlite = db.$client;
  const guardado: DepsHubGuardado = { safeStorage: deps.safeStorage, carpeta: o.carpetaDatos };
  const crearTransporte = deps.crearTransporte ?? crearTransporteHttps;
  const sondear = deps.sondear ?? sondearHub;
  const programar = deps.programar ?? ((c: ClienteSync, extras: ExtrasProgramarSync) => programarSync(c, extras));
  const series = o.series ?? [];
  let versiones: Versiones | null = null;
  const versionesApp = () => (versiones ??= { protocolo: PROTOCOLO_VERSION, esquema: versionEsquema(o.migrationsFolder) });

  let activo: {
    cliente: ClienteSync; coordinacion: CoordinacionTerminal; conflictos: ConflictosTerminal; caja: CajaCompartidaTerminal;
    transporte: TransporteHub; tareas: { detener(): void };
  } | null = null;

  const pendientes = () => (sqlite.prepare('SELECT count(*) AS n FROM "sync_outbox" WHERE "enviado_en" IS NULL').get() as { n: number }).n;

  function transporteDe(datos: DatosHub, credencial?: string): TransporteHub {
    return crearTransporte({ url: datos.url, certPem: datos.certPem, huella: datos.huella, versiones: versionesApp(), ...(credencial ? { credencial } : {}) });
  }

  function detener(): void {
    activo?.tareas.detener();
    activo?.transporte.cerrar();
    activo = null;
    setCoordinadoraHasta(0);
  }

  function iniciar(): boolean {
    if (activo) return true;
    if (getModoTerminal() !== 'distribuido') {
      // En standalone nadie consume la cola: si quedaron triggers de un emparejamiento cortado, se quitan.
      desinstalarTriggersSync(sqlite, o.schema, o.registro);
      return false;
    }
    const hub = leerHub(guardado);
    if (!hub) {
      deps.log?.('[sync] modo distribuido sin datos del hub legibles: la terminal opera sin sincronizar');
      return false;
    }
    // Idempotente: los triggers se instalan al emparejar; reinstalarlos cubre una base restaurada a mano.
    instalarTriggersSync(sqlite, o.schema, o.registro);
    // Una serie sin tope en modo distribuido (terminal emparejada antes de usar bloques) espera su primer
    // bloque: numerar por su cuenta podría repetir números de otra terminal.
    prepararSeriesDistribuido(sqlite, series.filter((s) => disponiblesDeSerie(sqlite, s.serie) === null));
    const transporte = transporteDe(hub.datos, hub.credencial);
    const cliente = crearClienteSync(db, {
      schema: o.schema, registro: o.registro, transporte,
      ...(o.alAplicar ? { alAplicar: o.alAplicar } : {}),
      avisarDesfasaje: (ms) => deps.log?.(`[sync] el reloj de la terminal difiere ${Math.round(ms / 1000)} s del hub`),
      bloquesVigentes: () => bloquesVigentes(sqlite, series),
    });
    const coordinacion = crearCoordinacionTerminal(sqlite, transporte, series);
    const conflictos = crearConflictosTerminal(sqlite, transporte, tablasDelCliente(o.schema, o.registro));
    activo = {
      cliente, coordinacion, conflictos, caja: crearCajaCompartidaTerminal(sqlite, transporte), transporte,
      tareas: programar(cliente, { coordinacion, ...(o.despuesDelPull ? { despuesDelPull: o.despuesDelPull } : {}) }),
    };
    return true;
  }

  function problemasDeSaldos(): string[] {
    return [
      ...diferenciasDeCuentaCorriente(db).map((d) => `cuenta_corriente:${d.cuenta_id}`),
      ...(o.integridad?.() ?? []),
    ];
  }

  async function emparejar(p: { url: string; codigo: string; huella: string; nombre?: string }): Promise<ResultadoEmparejar> {
    if (getModoTerminal() === 'distribuido') throw new Error('TERMINAL_YA_EMPAREJADA');
    // La credencial se guarda cifrada: sin safeStorage no se empareja (antes de tocar el hub o la base).
    if (!deps.safeStorage.isEncryptionAvailable()) throw new Error('SAFE_STORAGE_NO_DISPONIBLE');
    const codigo = p.codigo.trim().toUpperCase();
    if (!codigo) throw new Error('CODIGO_INVALIDO');
    // El certificado se vuelve a leer y tiene que ser el que el usuario confirmó (ADR-158 §3).
    const cert = await sondear(p.url);
    if (cert.huella !== p.huella) throw new Error('HUELLA_DISTINTA');
    const nombre = (p.nombre ?? '').trim() || os.hostname();
    const base: DatosHub = { url: cert.url, certPem: cert.certPem, huella: cert.huella, origin_id: '', nombre, emparejado_en: Date.now() };

    const sinCredencial = transporteDe(base);
    let origin_id: string;
    let credencial: string;
    try {
      const r = cuerpo(await sinCredencial.pedir('POST', RUTAS.emparejar, { codigo, nombre, origin_id_propuesto: getOriginId() }));
      origin_id = String(r['origin_id'] ?? '');
      credencial = String(r['credencial'] ?? '');
      if (!origin_id || !credencial) throw new Error('HUB_RESPUESTA_INVALIDA: emparejar');
    } finally {
      sinCredencial.cerrar();
    }

    const datos: DatosHub = { ...base, origin_id };
    const transporte = transporteDe(datos, credencial);
    let arranque: ResultadoEmparejar['arranque'];
    let filas: number;
    let epoca: unknown;
    try {
      const estado = cuerpo(await transporte.pedir('GET', RUTAS.estado));
      epoca = estado['epoca'];
      if (estado['cursor'] === 0) {
        // Primera terminal: su base es la semilla del hub (ADR-150 §10), siempre que los saldos
        // guardados coincidan con sus libros (ADR-151): el hub no guarda saldos.
        const problemas = problemasDeSaldos();
        if (problemas.length) throw new Error(`INTEGRIDAD_SALDOS: ${problemas.length} diferencias (${problemas.slice(0, 5).join(', ')})`);
        // Los triggers van antes de leer la base: lo que se escriba mientras sube la semilla queda en la cola.
        instalarTriggersSync(sqlite, o.schema, o.registro);
        try {
          const semilla = filasDeSemilla(db, o.schema, o.registro);
          escribirCursor(db, await subirSemilla(transporte, semilla));
          filas = semilla.length;
        } catch (e) {
          desinstalarTriggersSync(sqlite, o.schema, o.registro);
          sqlite.prepare('DELETE FROM "sync_outbox"').run();
          throw e;
        }
        arranque = 'semilla';
      } else {
        // Las siguientes bajan la base del hub y reemplazan la suya (con un backup antes).
        await deps.respaldar();
        filas = cargarSnapshot(db, await bajarSnapshot(transporte), o).filas;
        instalarTriggersSync(sqlite, o.schema, o.registro);
        arranque = 'snapshot';
      }
    } finally {
      transporte.cerrar();
    }

    guardarHub(guardado, datos, credencial);
    // ADR-160: lo que tiene ahora es de esta época del hub.
    guardarEpocaHub(sqlite, epoca);
    // Desde ahora los correlativos por bloques salen del hub: hasta recibir el primero, no hay números.
    prepararSeriesDistribuido(sqlite, series);
    const config = { origin_id, modo: 'distribuido' as const };
    guardarConfigTerminal(o.carpetaDatos, config);
    aplicarConfigTerminal(config);
    // Con el snapshot cambiaron los usuarios: la sesión abierta ya no corresponde a ninguna fila.
    if (arranque === 'snapshot') clearSession();
    iniciar();
    deps.log?.(`[sync] terminal emparejada como ${origin_id} (${arranque}, ${filas} filas)`);
    return { origin_id, arranque, filas };
  }

  async function desemparejar(p: { forzar?: boolean } = {}): Promise<void> {
    if (getModoTerminal() !== 'distribuido') throw new Error('TERMINAL_NO_EMPAREJADA');
    const n = pendientes();
    if (n > 0 && p.forzar !== true) throw new Error(`CAMBIOS_SIN_SUBIR: ${n}`);
    detener();
    desinstalarTriggersSync(sqlite, o.schema, o.registro);
    sqlite.prepare('DELETE FROM "sync_outbox"').run();
    borrarHub(guardado);
    liberarSeries(sqlite, series);
    const config = { origin_id: getOriginId(), modo: 'standalone' as const };
    guardarConfigTerminal(o.carpetaDatos, config);
    aplicarConfigTerminal(config);
    deps.log?.('[sync] terminal desemparejada: vuelve a standalone');
  }

  async function rebajarSnapshot(p: { forzar?: boolean } = {}): Promise<{ filas: number }> {
    if (getModoTerminal() !== 'distribuido') throw new Error('TERMINAL_NO_EMPAREJADA');
    const hub = leerHub(guardado);
    if (!hub) throw new Error('HUB_SIN_DATOS');
    // Lo que no subió se perdería al reemplazar la base: primero se intenta subirlo.
    if (pendientes() > 0 && activo) await activo.cliente.push().catch(() => undefined);
    const n = pendientes();
    if (n > 0 && p.forzar !== true) throw new Error(`CAMBIOS_SIN_SUBIR: ${n}`);
    detener();
    const transporte = transporteDe(hub.datos, hub.credencial);
    try {
      await deps.respaldar();
      const snapshot = await bajarSnapshot(transporte);
      const r = cargarSnapshot(db, snapshot, o);
      // ADR-160: la base que bajó es la de esta época (después de una restauración no hace falta reenviar nada).
      guardarEpocaHub(sqlite, snapshot.epoca);
      clearSession();
      return r;
    } finally {
      transporte.cerrar();
      instalarTriggersSync(sqlite, o.schema, o.registro);
      iniciar();
    }
  }

  function estado(): EstadoTerminalSync {
    const hub = getModoTerminal() === 'distribuido' ? leerHub(guardado) : null;
    return {
      modo: getModoTerminal(),
      origin_id: getOriginId(),
      hub: hub ? { url: hub.datos.url, huella: hub.datos.huella, nombre: hub.datos.nombre, emparejado_en: hub.datos.emparejado_en } : null,
      sync: activo?.cliente.estado() ?? null,
      coordinadora: esTerminalCoordinadora(),
      series: series.map((s) => ({ serie: s.serie, disponibles: disponiblesDeSerie(sqlite, s.serie) })),
    };
  }

  return {
    iniciar,
    detener,
    async sondear(url) {
      const r = await sondear(url);
      return { url: r.url, huella: r.huella };
    },
    emparejar,
    async sincronizarAhora() {
      if (!activo) throw new Error('TERMINAL_NO_EMPAREJADA');
      await activo.cliente.sincronizar();
      await activo.coordinacion.renovar();
      await activo.coordinacion.revisarBloques();
      if (o.despuesDelPull && esTerminalCoordinadora()) await o.despuesDelPull();
      return estado();
    },
    desemparejar,
    rebajarSnapshot,
    estado,
    conflictos() {
      if (!activo) throw new Error('TERMINAL_NO_EMPAREJADA');
      return activo.conflictos;
    },
    cajaCompartida() {
      if (!activo) throw new Error('TERMINAL_NO_EMPAREJADA');
      return activo.caja;
    },
  };
}
