import { and, asc, eq, ne } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { generateId } from '@ferreteria/shared';
import { arr, bool, centavos, id as vId, int, num, oneOf, optId, requirePermission, requireSession, str } from '@core/main';
import { MINUTOS_DIA } from '../../common/horarios';
import { duracionTotal, revisarTramos, type Excepcion, type Tramo } from '../../common/servicios';
import * as schema from '../db/schema';
import { alta, cambio, creado, datos, exigirNombreLibre, existe, modificado, type Db } from './comun';

const c = schema.categoria_servicio;
const s = schema.servicio;
const t = schema.servicio_tramo;
const es = schema.empleado_servicio;

// ── Categorías ───────────────────────────────────────────────────────────────

const buscarCategoria = (db: Db, id: string) => existe(db.select().from(c).where(eq(c.id, id)).get());

const exigirCategoriaLibre = (db: Db, nombre: string, id: string) =>
  exigirNombreLibre(db.select().from(c).where(and(eq(c.activo, true), ne(c.id, id))).all(), nombre, 'CATEGORIA_REPETIDA');

export function categoriaListHandler(db: Db) {
  requireSession();
  return db.select({ id: c.id, nombre: c.nombre, orden: c.orden, activo: c.activo }).from(c).orderBy(asc(c.orden), asc(c.nombre)).all();
}

export function categoriaGuardarHandler(db: Db, payload: unknown): { id: string } {
  const { userId } = requireSession();
  const p = datos(payload);
  const valores = { nombre: str(p['nombre'], 'nombre', { max: 60 }), orden: int(p['orden'], 'orden', { min: 0, max: 9999 }) };
  const editada = optId(p['id'], 'id');
  const id = editada ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    const previa = editada ? buscarCategoria(tx, id) : null;
    if (previa?.activo ?? true) exigirCategoriaLibre(tx, valores.nombre, id);
    if (previa) {
      tx.update(c).set({ ...valores, ...modificado(userId, now), ...cambio(previa.version, now) }).where(eq(c.id, id)).run();
    } else {
      tx.insert(c).values({ id, ...valores, activo: true, ...creado(userId, now), ...alta(now) }).run();
    }
  });
  return { id };
}

export function categoriaActivarHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const activo = bool(p['activo'], 'activo');
  const now = new Date();
  db.transaction((tx) => {
    const previa = buscarCategoria(tx, id);
    if (activo) {
      exigirCategoriaLibre(tx, previa.nombre, id);
    } else {
      const usos = tx.select().from(s).where(and(eq(s.categoria_id, id), eq(s.activo, true))).all().length;
      if (usos > 0) throw new Error(`CATEGORIA_CON_SERVICIOS:${usos}`);
    }
    tx.update(c).set({ activo, ...modificado(userId, now), ...cambio(previa.version, now) }).where(eq(c.id, id)).run();
  });
}

// ── Servicios ────────────────────────────────────────────────────────────────

const buscarServicio = (db: Db, id: string) => existe(db.select().from(s).where(eq(s.id, id)).get());

const exigirServicioLibre = (db: Db, nombre: string, id: string) =>
  exigirNombreLibre(db.select().from(s).where(and(eq(s.activo, true), ne(s.id, id))).all(), nombre, 'SERVICIO_REPETIDO');

function agrupar<T, V>(filas: readonly T[], clave: (fila: T) => string, valor: (fila: T) => V): Map<string, V[]> {
  const grupos = new Map<string, V[]>();
  for (const f of filas) {
    const grupo = grupos.get(clave(f));
    if (grupo) grupo.push(valor(f));
    else grupos.set(clave(f), [valor(f)]);
  }
  return grupos;
}

/** Todos los servicios, con sus tramos, ordenados como se muestran: por categoría y nombre. */
function serviciosConTramos(db: Db) {
  const tramos = agrupar(
    db.select().from(t).where(eq(t.activo, true)).orderBy(asc(t.orden)).all(),
    (x) => x.servicio_id,
    ({ minutos, ocupa_empleado, ocupa_recurso }): Tramo => ({ minutos, ocupa_empleado, ocupa_recurso }),
  );
  return db.select({
    id: s.id, nombre: s.nombre, categoria_id: s.categoria_id, categoria_nombre: c.nombre, categoria_orden: c.orden,
    precio_centavos: s.precio_centavos, precio_a_confirmar: s.precio_a_confirmar, impuesto_id: s.impuesto_id,
    tipo_recurso: s.tipo_recurso, activo: s.activo,
  }).from(s).leftJoin(c, eq(c.id, s.categoria_id)).all()
    // Los que no tienen categoría van al final.
    .sort((a, b) => (a.categoria_orden ?? Number.MAX_SAFE_INTEGER) - (b.categoria_orden ?? Number.MAX_SAFE_INTEGER)
      || (a.categoria_nombre ?? '').localeCompare(b.categoria_nombre ?? '', 'es') || a.nombre.localeCompare(b.nombre, 'es'))
    .map(({ categoria_orden: _orden, ...x }) => {
      const propios = tramos.get(x.id) ?? [];
      return { ...x, tramos: propios, duracion_min: duracionTotal(propios) };
    });
}

/** El listado incluye quién hace cada servicio: uno que no hace nadie no se puede reservar. */
export function servicioListHandler(db: Db) {
  requireSession();
  const e = schema.empleado;
  const quienes = agrupar(
    db.select({ servicio_id: es.servicio_id, nombre: e.nombre, apellido: e.apellido }).from(es).innerJoin(e, eq(e.id, es.empleado_id))
      .where(and(eq(es.activo, true), eq(e.activo, true))).orderBy(asc(e.nombre), asc(e.apellido)).all(),
    (x) => x.servicio_id,
    (x) => `${x.nombre} ${x.apellido}`,
  );
  return serviciosConTramos(db).map((x) => ({ ...x, empleados: quienes.get(x.id) ?? [] }));
}

export function impuestosServicioHandler(db: Db) {
  requireSession();
  const i = schema.impuesto;
  return db.select({ id: i.id, nombre: i.nombre, predeterminado: i.predeterminado }).from(i).where(eq(i.activo, true)).orderBy(asc(i.nombre)).all();
}

/** Compara por posición: el tramo que no cambia conserva su fila y el que sobra queda inactivo. */
function guardarTramos(db: Db, servicio_id: string, tramos: readonly Tramo[], now: Date): void {
  const previos = new Map(db.select().from(t).where(and(eq(t.servicio_id, servicio_id), eq(t.activo, true))).all().map((x) => [x.orden, x]));
  tramos.forEach((nuevo, orden) => {
    const previo = previos.get(orden);
    if (!previo) {
      db.insert(t).values({ id: generateId(), servicio_id, orden, ...nuevo, activo: true, ...alta(now) }).run();
    } else if (previo.minutos !== nuevo.minutos || previo.ocupa_empleado !== nuevo.ocupa_empleado || previo.ocupa_recurso !== nuevo.ocupa_recurso) {
      db.update(t).set({ ...nuevo, ...cambio(previo.version, now) }).where(eq(t.id, previo.id)).run();
    }
  });
  for (const sobra of [...previos.values()].filter((x) => x.orden >= tramos.length)) {
    db.update(t).set({ activo: false, ...cambio(sobra.version, now) }).where(eq(t.id, sobra.id)).run();
  }
}

export function servicioGuardarHandler(db: Db, payload: unknown): { id: string } {
  const { userId } = requireSession();
  const p = datos(payload);
  const precio_a_confirmar = bool(p['precio_a_confirmar'], 'precio_a_confirmar');
  const tipo_recurso = p['tipo_recurso'] == null ? null : oneOf(p['tipo_recurso'], 'tipo_recurso', ['cabina', 'equipo', 'box'] as const);
  const valores = {
    nombre: str(p['nombre'], 'nombre', { max: 100 }),
    categoria_id: optId(p['categoria_id'], 'categoria_id') ?? null,
    precio_centavos: precio_a_confirmar ? 0 : centavos(p['precio_centavos'], 'precio_centavos'),
    precio_a_confirmar,
    impuesto_id: vId(p['impuesto_id'], 'impuesto_id'),
    tipo_recurso,
  };
  const tramos = arr(p['tramos'], 'tramos', (x): Tramo => {
    const d = datos(x);
    return {
      minutos: int(d['minutos'], 'minutos', { min: 0, max: MINUTOS_DIA }),
      ocupa_empleado: bool(d['ocupa_empleado'], 'ocupa_empleado'),
      ocupa_recurso: tipo_recurso != null && bool(d['ocupa_recurso'], 'ocupa_recurso'),
    };
  });
  const problema = revisarTramos(tramos, tipo_recurso != null);
  if (problema) throw new Error(problema);

  const editado = optId(p['id'], 'id');
  const id = editado ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    const previo = editado ? buscarServicio(tx, id) : null;
    if (previo?.activo ?? true) exigirServicioLibre(tx, valores.nombre, id);
    if (valores.categoria_id && !buscarCategoria(tx, valores.categoria_id).activo && valores.categoria_id !== previo?.categoria_id) {
      throw new Error('CATEGORIA_INACTIVA');
    }
    existe(tx.select().from(schema.impuesto).where(eq(schema.impuesto.id, valores.impuesto_id)).get());
    if (previo) {
      tx.update(s).set({ ...valores, ...modificado(userId, now), ...cambio(previo.version, now) }).where(eq(s.id, id)).run();
    } else {
      tx.insert(s).values({ id, ...valores, activo: true, ...creado(userId, now), ...alta(now) }).run();
    }
    guardarTramos(tx, id, tramos, now);
  });
  return { id };
}

/** Baja y reactivación. Si la categoría se dio de baja mientras tanto, el servicio vuelve sin categoría. */
export function servicioActivarHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const activo = bool(p['activo'], 'activo');
  const now = new Date();
  db.transaction((tx) => {
    const previo = buscarServicio(tx, id);
    if (activo) exigirServicioLibre(tx, previo.nombre, id);
    const sinCategoria = activo && previo.categoria_id != null && !buscarCategoria(tx, previo.categoria_id).activo;
    tx.update(s).set({ activo, ...(sinCategoria ? { categoria_id: null } : {}), ...modificado(userId, now), ...cambio(previo.version, now) })
      .where(eq(s.id, id)).run();
  });
}

// ── Qué hace cada empleado ───────────────────────────────────────────────────

const GENERAL: Excepcion = { precio_centavos: null, duracion_pct: null, comision_pct: null };

/** Los servicios activos, con lo que el empleado tiene distinto del general. */
export function empleadoServiciosHandler(db: Db, payload: unknown) {
  requireSession();
  const empleado_id = vId(datos(payload)['empleado_id'], 'empleado_id');
  const propios = new Map(db.select().from(es).where(and(eq(es.empleado_id, empleado_id), eq(es.activo, true))).all().map((x) => [x.servicio_id, x]));
  return serviciosConTramos(db).filter((x) => x.activo).map((x) => {
    const propio = propios.get(x.id);
    return {
      id: x.id, nombre: x.nombre, categoria_nombre: x.categoria_nombre,
      precio_centavos: x.precio_centavos, precio_a_confirmar: x.precio_a_confirmar, tramos: x.tramos,
      hace: propio != null,
      excepcion: propio
        ? { precio_centavos: propio.precio_centavos, duracion_pct: propio.duracion_pct, comision_pct: propio.comision_pct }
        : GENERAL,
    };
  });
}

/** Reemplaza la lista completa. No toca los servicios dados de baja: esta pantalla no los muestra. */
export function empleadoGuardarServiciosHandler(db: Db, payload: unknown): void {
  requireSession();
  const p = datos(payload);
  const empleado_id = vId(p['empleado_id'], 'empleado_id');
  const pedidos = new Map(arr(p['servicios'], 'servicios', (x): [string, Excepcion] => {
    const d = datos(x);
    return [vId(d['servicio_id'], 'servicio_id'), {
      precio_centavos: d['precio_centavos'] == null ? null : centavos(d['precio_centavos'], 'precio_centavos'),
      duracion_pct: d['duracion_pct'] == null ? null : int(d['duracion_pct'], 'duracion_pct', { min: 10, max: 500 }),
      comision_pct: d['comision_pct'] == null ? null : num(d['comision_pct'], 'comision_pct', { min: 0, max: 100 }),
    }];
  }));
  const now = new Date();
  db.transaction((tx) => {
    existe(tx.select().from(schema.empleado).where(eq(schema.empleado.id, empleado_id)).get());
    const activos = new Set(tx.select({ id: s.id }).from(s).where(eq(s.activo, true)).all().map((x) => x.id));
    const previos = new Map(tx.select().from(es).where(eq(es.empleado_id, empleado_id)).all().map((x) => [x.servicio_id, x]));
    for (const [servicio_id, propio] of pedidos) {
      if (!activos.has(servicio_id)) throw new Error('NOT_FOUND');
      const previo = previos.get(servicio_id);
      if (!previo) {
        tx.insert(es).values({ id: generateId(), empleado_id, servicio_id, ...propio, activo: true, ...alta(now) }).run();
      } else if (!previo.activo || previo.precio_centavos !== propio.precio_centavos
        || previo.duracion_pct !== propio.duracion_pct || previo.comision_pct !== propio.comision_pct) {
        tx.update(es).set({ ...propio, activo: true, ...cambio(previo.version, now) }).where(eq(es.id, previo.id)).run();
      }
    }
    for (const previo of previos.values()) {
      if (previo.activo && activos.has(previo.servicio_id) && !pedidos.has(previo.servicio_id)) {
        tx.update(es).set({ activo: false, ...cambio(previo.version, now) }).where(eq(es.id, previo.id)).run();
      }
    }
  });
}

export function registerCatalogoHandlers(ipcMain: IpcMain, db: Db): void {
  const porPermiso: Record<string, Record<string, (db: Db, payload: unknown) => unknown>> = {
    'servicio.gestionar': {
      'categoriaServicio:list': categoriaListHandler,
      'categoriaServicio:guardar': categoriaGuardarHandler,
      'categoriaServicio:activar': categoriaActivarHandler,
      'servicio:list': servicioListHandler,
      'servicio:impuestos': impuestosServicioHandler,
      'servicio:guardar': servicioGuardarHandler,
      'servicio:activar': servicioActivarHandler,
    },
    'empleado.gestionar': {
      'empleado:servicios': empleadoServiciosHandler,
      'empleado:guardarServicios': empleadoGuardarServiciosHandler,
    },
  };
  for (const [permiso, canales] of Object.entries(porPermiso)) {
    const guard = requirePermission(permiso);
    for (const [canal, handler] of Object.entries(canales)) ipcMain.handle(canal, guard(async (_e, p) => handler(db, p)));
  }
}
