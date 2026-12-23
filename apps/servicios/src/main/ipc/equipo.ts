import { and, asc, desc, eq, ne } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import type { BetterSQLite3Database } from 'drizzle-orm/better-sqlite3';
import { generateId } from '@ferreteria/shared';
import {
  ValidationError, arr, bool, getOriginId, id as vId, int, num, oneOf, optId, optStr, requirePermission, requireSession, str,
} from '@core/main';
import { MINUTOS_DIA, esFecha, revisarFranjas } from '../../common/horarios';
import * as schema from '../db/schema';

type Db = BetterSQLite3Database<typeof schema>;
type Datos = Record<string, unknown>;

const datos = (payload: unknown) => (payload ?? {}) as Datos;
const alta = (now: Date) => ({ version: 1, origin_id: getOriginId(), sync_state: 'pending' as const, updated_at: now });
const cambio = (version: number, now: Date) => ({ version: version + 1, sync_state: 'pending' as const, updated_at: now });
const creado = (usuarioId: string, now: Date) => ({ usuario_creacion_id: usuarioId, fecha_creacion: now });
const modificado = (usuarioId: string, now: Date) => ({ usuario_modificacion_id: usuarioId, fecha_actualizacion: now });

function fecha(v: unknown, campo: string): string {
  const s = str(v, campo);
  if (!esFecha(s)) throw new ValidationError(campo, 'FECHA');
  return s;
}
const minutos = (v: unknown, campo: string) => int(v, campo, { min: 0, max: MINUTOS_DIA });
const existe = <T>(fila: T | undefined): T => {
  if (!fila) throw new Error('NOT_FOUND');
  return fila;
};

// ── Empleados ────────────────────────────────────────────────────────────────

const buscarEmpleado = (db: Db, id: string) =>
  existe(db.select().from(schema.empleado).where(eq(schema.empleado.id, id)).get());

export function empleadoListHandler(db: Db) {
  requireSession();
  const e = schema.empleado;
  return db.select({
    id: e.id, nombre: e.nombre, apellido: e.apellido, telefono: e.telefono, color: e.color, usuario_id: e.usuario_id,
    usuario_nombre: schema.usuario.nombre_usuario, comision_pct: e.comision_pct, activo: e.activo,
  }).from(e).leftJoin(schema.usuario, eq(schema.usuario.id, e.usuario_id)).orderBy(asc(e.nombre), asc(e.apellido)).all();
}

/** Usuarios para asignar. Canal propio: quien gestiona empleados puede no administrar usuarios. */
export function empleadoUsuariosHandler(db: Db) {
  requireSession();
  const u = schema.usuario;
  return db.select({ id: u.id, nombre_completo: u.nombre_completo, nombre_usuario: u.nombre_usuario })
    .from(u).where(eq(u.activo, true)).orderBy(asc(u.nombre_completo)).all();
}

function exigirUsuarioLibre(db: Db, usuarioId: string, empleadoId: string): void {
  existe(db.select().from(schema.usuario).where(eq(schema.usuario.id, usuarioId)).get());
  const e = schema.empleado;
  const otro = db.select().from(e).where(and(eq(e.usuario_id, usuarioId), eq(e.activo, true), ne(e.id, empleadoId))).get();
  if (otro) throw new Error(`USUARIO_DE_OTRO_EMPLEADO:${otro.nombre} ${otro.apellido}`);
}

export function empleadoGuardarHandler(db: Db, payload: unknown): { id: string } {
  const s = requireSession();
  const p = datos(payload);
  const color = str(p['color'], 'color');
  if (!/^#[0-9a-f]{6}$/i.test(color)) throw new ValidationError('color', 'COLOR');
  const valores = {
    nombre: str(p['nombre'], 'nombre', { max: 60 }),
    apellido: str(p['apellido'], 'apellido', { max: 60 }),
    telefono: optStr(p['telefono'], 'telefono', 40) ?? null,
    color,
    usuario_id: optId(p['usuario_id'], 'usuario_id') ?? null,
    comision_pct: num(p['comision_pct'], 'comision_pct', { min: 0, max: 100 }),
  };
  const editado = optId(p['id'], 'id');
  const id = editado ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    const previo = editado ? buscarEmpleado(tx, id) : null;
    if (valores.usuario_id && (previo?.activo ?? true)) exigirUsuarioLibre(tx, valores.usuario_id, id);
    if (previo) {
      tx.update(schema.empleado).set({ ...valores, ...modificado(s.userId, now), ...cambio(previo.version, now) })
        .where(eq(schema.empleado.id, id)).run();
    } else {
      tx.insert(schema.empleado).values({ id, ...valores, activo: true, ...creado(s.userId, now), ...alta(now) }).run();
    }
  });
  return { id };
}

/** Baja y reactivación. Al dar de baja, su usuario queda libre para otro empleado. */
export function empleadoActivarHandler(db: Db, payload: unknown): void {
  const s = requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const activo = bool(p['activo'], 'activo');
  const now = new Date();
  db.transaction((tx) => {
    const previo = buscarEmpleado(tx, id);
    if (activo && previo.usuario_id) exigirUsuarioLibre(tx, previo.usuario_id, id);
    tx.update(schema.empleado).set({ activo, ...modificado(s.userId, now), ...cambio(previo.version, now) })
      .where(eq(schema.empleado.id, id)).run();
  });
}

// ── Horario semanal ──────────────────────────────────────────────────────────

export function horarioListHandler(db: Db, payload: unknown) {
  requireSession();
  const h = schema.empleado_horario;
  return db.select({ id: h.id, dia_semana: h.dia_semana, desde_min: h.desde_min, hasta_min: h.hasta_min }).from(h)
    .where(and(eq(h.empleado_id, vId(datos(payload)['empleado_id'], 'empleado_id')), eq(h.activo, true)))
    .orderBy(asc(h.dia_semana), asc(h.desde_min)).all();
}

/** Reemplaza el horario completo. Las franjas que no cambian conservan su fila. */
export function horarioGuardarHandler(db: Db, payload: unknown): void {
  requireSession();
  const p = datos(payload);
  const empleado_id = vId(p['empleado_id'], 'empleado_id');
  const franjas = arr(p['franjas'], 'franjas', (x) => {
    const f = datos(x);
    return {
      dia_semana: int(f['dia_semana'], 'dia_semana', { min: 0, max: 6 }),
      desde_min: minutos(f['desde_min'], 'desde_min'),
      hasta_min: minutos(f['hasta_min'], 'hasta_min'),
    };
  });
  const problema = revisarFranjas(franjas);
  if (problema) throw new Error(`${problema.codigo}:${problema.dia_semana}`);

  const h = schema.empleado_horario;
  const clave = (f: { dia_semana: number; desde_min: number; hasta_min: number }) => `${f.dia_semana}-${f.desde_min}-${f.hasta_min}`;
  const now = new Date();
  db.transaction((tx) => {
    buscarEmpleado(tx, empleado_id);
    const vigentes = tx.select().from(h).where(and(eq(h.empleado_id, empleado_id), eq(h.activo, true))).all();
    const pedidas = new Set(franjas.map(clave));
    const actuales = new Set(vigentes.map(clave));
    for (const v of vigentes.filter((x) => !pedidas.has(clave(x)))) {
      tx.update(h).set({ activo: false, ...cambio(v.version, now) }).where(eq(h.id, v.id)).run();
    }
    for (const f of franjas.filter((x) => !actuales.has(clave(x)))) {
      tx.insert(h).values({ id: generateId(), empleado_id, ...f, activo: true, ...alta(now) }).run();
    }
  });
}

// ── Ausencias ────────────────────────────────────────────────────────────────

export function ausenciaListHandler(db: Db, payload: unknown) {
  requireSession();
  const a = schema.empleado_ausencia;
  return db.select({
    id: a.id, fecha_desde: a.fecha_desde, fecha_hasta: a.fecha_hasta, desde_min: a.desde_min, hasta_min: a.hasta_min,
    tipo: a.tipo, nota: a.nota,
  }).from(a)
    .where(and(eq(a.empleado_id, vId(datos(payload)['empleado_id'], 'empleado_id')), eq(a.activo, true)))
    .orderBy(desc(a.fecha_desde), asc(a.desde_min)).all();
}

export function ausenciaGuardarHandler(db: Db, payload: unknown): { id: string } {
  const s = requireSession();
  const p = datos(payload);
  const empleado_id = vId(p['empleado_id'], 'empleado_id');
  const valores = {
    fecha_desde: fecha(p['fecha_desde'], 'fecha_desde'),
    fecha_hasta: fecha(p['fecha_hasta'], 'fecha_hasta'),
    desde_min: p['desde_min'] == null ? null : minutos(p['desde_min'], 'desde_min'),
    hasta_min: p['hasta_min'] == null ? null : minutos(p['hasta_min'], 'hasta_min'),
    tipo: oneOf(p['tipo'], 'tipo', ['franco', 'vacaciones', 'licencia', 'otro'] as const),
    nota: optStr(p['nota'], 'nota', 200) ?? null,
  };
  if (valores.fecha_hasta < valores.fecha_desde) throw new Error('RANGO_FECHAS_INVERTIDO');
  if (valores.desde_min != null || valores.hasta_min != null) {
    if (valores.desde_min == null || valores.hasta_min == null || valores.hasta_min <= valores.desde_min) {
      throw new Error('RANGO_HORAS_INVERTIDO');
    }
    if (valores.fecha_desde !== valores.fecha_hasta) throw new Error('AUSENCIA_HORAS_UN_DIA');
  }

  const a = schema.empleado_ausencia;
  const editada = optId(p['id'], 'id');
  const id = editada ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    buscarEmpleado(tx, empleado_id);
    if (editada) {
      const previa = existe(tx.select().from(a).where(and(eq(a.id, id), eq(a.empleado_id, empleado_id), eq(a.activo, true))).get());
      tx.update(a).set({ ...valores, ...modificado(s.userId, now), ...cambio(previa.version, now) }).where(eq(a.id, id)).run();
    } else {
      tx.insert(a).values({ id, empleado_id, ...valores, activo: true, ...creado(s.userId, now), ...alta(now) }).run();
    }
  });
  return { id };
}

export function ausenciaEliminarHandler(db: Db, payload: unknown): void {
  const s = requireSession();
  const id = vId(datos(payload)['id'], 'id');
  const a = schema.empleado_ausencia;
  const now = new Date();
  const previa = existe(db.select().from(a).where(and(eq(a.id, id), eq(a.activo, true))).get());
  db.update(a).set({ activo: false, ...modificado(s.userId, now), ...cambio(previa.version, now) }).where(eq(a.id, id)).run();
}

// ── Feriados ─────────────────────────────────────────────────────────────────

export function feriadoListHandler(db: Db) {
  requireSession();
  const f = schema.feriado;
  return db.select({ id: f.id, fecha: f.fecha, descripcion: f.descripcion, atiende: f.atiende }).from(f)
    .where(eq(f.activo, true)).orderBy(asc(f.fecha)).all();
}

export function feriadoGuardarHandler(db: Db, payload: unknown): { id: string } {
  const s = requireSession();
  const p = datos(payload);
  const valores = {
    fecha: fecha(p['fecha'], 'fecha'),
    descripcion: str(p['descripcion'], 'descripcion', { max: 80 }),
    atiende: bool(p['atiende'], 'atiende'),
  };
  const f = schema.feriado;
  const editado = optId(p['id'], 'id');
  const id = editado ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    if (tx.select().from(f).where(and(eq(f.fecha, valores.fecha), eq(f.activo, true), ne(f.id, id))).get()) {
      throw new Error('FERIADO_REPETIDO');
    }
    if (editado) {
      const previo = existe(tx.select().from(f).where(and(eq(f.id, id), eq(f.activo, true))).get());
      tx.update(f).set({ ...valores, ...modificado(s.userId, now), ...cambio(previo.version, now) }).where(eq(f.id, id)).run();
    } else {
      tx.insert(f).values({ id, ...valores, activo: true, ...creado(s.userId, now), ...alta(now) }).run();
    }
  });
  return { id };
}

export function feriadoEliminarHandler(db: Db, payload: unknown): void {
  const s = requireSession();
  const id = vId(datos(payload)['id'], 'id');
  const f = schema.feriado;
  const now = new Date();
  const previo = existe(db.select().from(f).where(and(eq(f.id, id), eq(f.activo, true))).get());
  db.update(f).set({ activo: false, ...modificado(s.userId, now), ...cambio(previo.version, now) }).where(eq(f.id, id)).run();
}

// ── Recursos ─────────────────────────────────────────────────────────────────

export function recursoListHandler(db: Db) {
  requireSession();
  const r = schema.recurso;
  return db.select({ id: r.id, nombre: r.nombre, tipo: r.tipo, activo: r.activo }).from(r).orderBy(asc(r.nombre)).all();
}

function exigirNombreLibre(db: Db, nombre: string, recursoId: string): void {
  const r = schema.recurso;
  // En JS y no con lower(): el de SQLite no pasa a minúscula las letras con acento.
  const repetido = db.select().from(r).where(and(eq(r.activo, true), ne(r.id, recursoId))).all()
    .some((x) => x.nombre.toLowerCase() === nombre.toLowerCase());
  if (repetido) throw new Error('RECURSO_REPETIDO');
}

export function recursoGuardarHandler(db: Db, payload: unknown): { id: string } {
  const s = requireSession();
  const p = datos(payload);
  const valores = {
    nombre: str(p['nombre'], 'nombre', { max: 60 }),
    tipo: oneOf(p['tipo'], 'tipo', ['cabina', 'equipo', 'box'] as const),
  };
  const r = schema.recurso;
  const editado = optId(p['id'], 'id');
  const id = editado ?? generateId();
  const now = new Date();
  db.transaction((tx) => {
    const previo = editado ? existe(tx.select().from(r).where(eq(r.id, id)).get()) : null;
    if (previo?.activo ?? true) exigirNombreLibre(tx, valores.nombre, id);
    if (previo) {
      tx.update(r).set({ ...valores, ...modificado(s.userId, now), ...cambio(previo.version, now) }).where(eq(r.id, id)).run();
    } else {
      tx.insert(r).values({ id, ...valores, activo: true, ...creado(s.userId, now), ...alta(now) }).run();
    }
  });
  return { id };
}

export function recursoActivarHandler(db: Db, payload: unknown): void {
  const s = requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const activo = bool(p['activo'], 'activo');
  const r = schema.recurso;
  const now = new Date();
  db.transaction((tx) => {
    const previo = existe(tx.select().from(r).where(eq(r.id, id)).get());
    if (activo) exigirNombreLibre(tx, previo.nombre, id);
    tx.update(r).set({ activo, ...modificado(s.userId, now), ...cambio(previo.version, now) }).where(eq(r.id, id)).run();
  });
}

export function registerEquipoHandlers(ipcMain: IpcMain, db: Db): void {
  const guard = requirePermission('empleado.gestionar');
  const canales: Record<string, (db: Db, payload: unknown) => unknown> = {
    'empleado:list': empleadoListHandler,
    'empleado:usuarios': empleadoUsuariosHandler,
    'empleado:guardar': empleadoGuardarHandler,
    'empleado:activar': empleadoActivarHandler,
    'empleado:horario': horarioListHandler,
    'empleado:guardarHorario': horarioGuardarHandler,
    'empleado:ausencias': ausenciaListHandler,
    'empleado:guardarAusencia': ausenciaGuardarHandler,
    'empleado:eliminarAusencia': ausenciaEliminarHandler,
    'feriado:list': feriadoListHandler,
    'feriado:guardar': feriadoGuardarHandler,
    'feriado:eliminar': feriadoEliminarHandler,
    'recurso:list': recursoListHandler,
    'recurso:guardar': recursoGuardarHandler,
    'recurso:activar': recursoActivarHandler,
  };
  for (const [canal, handler] of Object.entries(canales)) {
    ipcMain.handle(canal, guard(async (_e, p) => handler(db, p)));
  }
}
