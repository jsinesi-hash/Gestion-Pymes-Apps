import { and, asc, desc, eq, notInArray } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { generateId, nombreCompletoCliente } from '@ferreteria/shared';
import { CONSUMIDOR_FINAL_ID, ValidationError, id as vId, optId, optStr, requirePermission, requireSession, str } from '@core/main';
import { fechaDe } from '../../common/horarios';
import * as schema from '../db/schema';
import { alta, cambio, creado, datos, existe, fecha, modificado, type Db } from './comun';
import { soloDe } from './turnos';

// Ficha del cliente: datos de salud (ADR-163). Cada lectura queda en `ficha_acceso`, y los errores no llevan contenido.

const fc = schema.ficha_cliente;
const fe = schema.ficha_evolucion;
const fa = schema.ficha_acceso;

/** El cliente, si quien pregunta puede ver su ficha. Sin `turno.ver_todos`, solo a quien atiende: con un turno que no se canceló. */
function clienteDeFicha(db: Db, cliente_id: string) {
  if (cliente_id === CONSUMIDOR_FINAL_ID) throw new Error('FICHA_SIN_CLIENTE');
  const c = existe(db.select().from(schema.cliente).where(eq(schema.cliente.id, cliente_id)).get());
  const propio = soloDe(db);
  if (propio !== null) {
    const { turno: t, turno_servicio: ts } = schema;
    const atiende = db.select({ id: t.id }).from(ts).innerJoin(t, eq(t.id, ts.turno_id)).where(and(
      eq(t.cliente_id, cliente_id), notInArray(t.estado, ['cancelado', 'ausente']), eq(ts.activo, true), eq(ts.empleado_id, propio),
    )).get();
    if (!atiende) throw new Error('FICHA_AJENA');
  }
  return { cliente: c, propio };
}

function leer(db: Db, c: typeof schema.cliente.$inferSelect) {
  const { empleado: e, usuario: u } = schema;
  const evoluciones = db.select({ f: fe, nombre: e.nombre, apellido: e.apellido, usuario: u.nombre_completo }).from(fe)
    .leftJoin(e, eq(e.id, fe.empleado_id)).innerJoin(u, eq(u.id, fe.usuario_id))
    .where(eq(fe.cliente_id, c.id)).orderBy(desc(fe.fecha), desc(fe.registrada_en)).all()
    .map(({ f, nombre, apellido, usuario }) => ({
      id: f.id, fecha: f.fecha, turno_id: f.turno_id, empleado_id: f.empleado_id, empleado_nombre: nombre && `${nombre} ${apellido}`,
      zona: f.zona, tratamiento: f.tratamiento, productos: f.productos, observaciones: f.observaciones,
      corrige_id: f.corrige_id, usuario_nombre: usuario, registrada_en: f.registrada_en,
    }));
  const x = db.select().from(fc).where(eq(fc.id, c.id)).get();
  return {
    cliente_nombre: nombreCompletoCliente(c),
    datos: { alergias: x?.alergias ?? '', medicacion: x?.medicacion ?? '', antecedentes: x?.antecedentes ?? '', contraindicaciones: x?.contraindicaciones ?? '', notas: x?.notas ?? '' },
    evoluciones,
  };
}

/** Abre la ficha y lo anota. Si no se puede anotar, no se abre. */
export function fichaGetHandler(db: Db, payload: unknown) {
  const { userId } = requireSession();
  const cliente_id = vId(datos(payload)['cliente_id'], 'cliente_id');
  const now = new Date();
  return db.transaction((tx) => {
    const { cliente } = clienteDeFicha(tx, cliente_id);
    tx.insert(fa).values({ id: generateId(), cliente_id, usuario_id: userId, fecha: now, ...alta(now) }).run();
    return leer(tx, cliente);
  });
}

const LARGO = 2000;

export function fichaGuardarHandler(db: Db, payload: unknown) {
  const { userId } = requireSession();
  const p = datos(payload);
  const id = vId(p['cliente_id'], 'cliente_id');
  const campo = (nombre: string) => optStr(p[nombre], nombre, LARGO) ?? null;
  const valores = {
    alergias: campo('alergias'), medicacion: campo('medicacion'), antecedentes: campo('antecedentes'),
    contraindicaciones: campo('contraindicaciones'), notas: campo('notas'),
  };
  const now = new Date();
  return db.transaction((tx) => {
    const { cliente } = clienteDeFicha(tx, id);
    const previa = tx.select({ version: fc.version }).from(fc).where(eq(fc.id, id)).get();
    if (previa) tx.update(fc).set({ ...valores, ...modificado(userId, now), ...cambio(previa.version, now) }).where(eq(fc.id, id)).run();
    else tx.insert(fc).values({ id, ...valores, ...creado(userId, now), ...alta(now) }).run();
    return leer(tx, cliente);
  });
}

/** Agrega una evolución. Con `corrige_id` reemplaza a otra, que se sigue viendo. */
export function fichaEvolucionHandler(db: Db, payload: unknown) {
  const { userId } = requireSession();
  const p = datos(payload);
  const cliente_id = vId(p['cliente_id'], 'cliente_id');
  const now = new Date();
  const dia = fecha(p['fecha'], 'fecha');
  if (dia > fechaDe(now)) throw new ValidationError('fecha', 'FUTURA');
  const valores = {
    fecha: dia,
    zona: optStr(p['zona'], 'zona', 200) ?? null,
    tratamiento: str(p['tratamiento'], 'tratamiento', { max: LARGO }),
    productos: optStr(p['productos'], 'productos', LARGO) ?? null,
    observaciones: optStr(p['observaciones'], 'observaciones', LARGO) ?? null,
  };
  const corrige_id = optId(p['corrige_id'], 'corrige_id') ?? null;
  return db.transaction((tx) => {
    const { cliente, propio } = clienteDeFicha(tx, cliente_id);
    let turno_id = optId(p['turno_id'], 'turno_id') ?? null;
    if (corrige_id) {
      const previa = existe(tx.select().from(fe).where(and(eq(fe.id, corrige_id), eq(fe.cliente_id, cliente_id))).get());
      if (propio !== null && previa.empleado_id !== propio) throw new Error('EVOLUCION_AJENA');
      if (tx.select({ id: fe.id }).from(fe).where(eq(fe.corrige_id, corrige_id)).get()) throw new Error('EVOLUCION_YA_CORREGIDA');
      turno_id = previa.turno_id;
    } else if (turno_id) {
      existe(tx.select().from(schema.turno).where(and(eq(schema.turno.id, turno_id), eq(schema.turno.cliente_id, cliente_id))).get());
    }
    const empleado_id = propio ?? optId(p['empleado_id'], 'empleado_id') ?? null;
    if (empleado_id) existe(tx.select().from(schema.empleado).where(eq(schema.empleado.id, empleado_id)).get());
    tx.insert(fe).values({ id: generateId(), cliente_id, turno_id, empleado_id, ...valores, corrige_id, usuario_id: userId, registrada_en: now, ...alta(now) }).run();
    return leer(tx, cliente);
  });
}

/** Quién abrió la ficha. No trae nada de su contenido. */
export function fichaAccesosHandler(db: Db, payload: unknown) {
  requireSession();
  const cliente_id = vId(datos(payload)['cliente_id'], 'cliente_id');
  return db.select({ id: fa.id, fecha: fa.fecha, usuario_nombre: schema.usuario.nombre_completo }).from(fa)
    .innerJoin(schema.usuario, eq(schema.usuario.id, fa.usuario_id)).where(eq(fa.cliente_id, cliente_id)).orderBy(desc(fa.fecha)).limit(200).all();
}

/** Los turnos de un cliente, del último al primero. Sin `turno.ver_todos`, solo los servicios propios. */
export function historialHandler(db: Db, payload: unknown) {
  requireSession();
  const cliente_id = vId(datos(payload)['cliente_id'], 'cliente_id');
  const propio = soloDe(db);
  const { turno: t, turno_servicio: ts, empleado: e } = schema;
  const filas = db.select({ t, s: ts, nombre: e.nombre, apellido: e.apellido }).from(ts).innerJoin(t, eq(t.id, ts.turno_id)).innerJoin(e, eq(e.id, ts.empleado_id))
    .where(and(eq(t.cliente_id, cliente_id), eq(ts.activo, true), ...(propio === null ? [] : [eq(ts.empleado_id, propio)])))
    .orderBy(desc(t.fecha), desc(t.inicio_min), asc(ts.orden)).all();
  return filas.map(({ t: x, s, nombre, apellido }) => ({
    id: s.id, fecha: x.fecha, inicio_min: s.inicio_min, estado: x.estado, cobrado: x.venta_id != null, servicio: s.descripcion, empleado_nombre: `${nombre} ${apellido}`,
  }));
}

/** Los empleados que pueden figurar en una evolución. */
export function fichaEmpleadosHandler(db: Db) {
  const propio = soloDe(db);
  const e = schema.empleado;
  return db.select({ id: e.id, nombre: e.nombre, apellido: e.apellido }).from(e).where(eq(e.activo, true)).orderBy(asc(e.nombre), asc(e.apellido)).all()
    .filter((x) => propio === null || x.id === propio).map((x) => ({ id: x.id, nombre: `${x.nombre} ${x.apellido}` }));
}

export function registerFichaHandlers(ipcMain: IpcMain, db: Db): void {
  const canales: Record<string, [permiso: string, (db: Db, payload: unknown) => unknown]> = {
    'ficha:get': ['ficha.ver', fichaGetHandler],
    'ficha:empleados': ['ficha.editar', fichaEmpleadosHandler],
    'ficha:guardar': ['ficha.editar', fichaGuardarHandler],
    'ficha:evolucion': ['ficha.editar', fichaEvolucionHandler],
    'ficha:accesos': ['usuario.administrar', fichaAccesosHandler],
    'turno:historial': ['turno.gestionar', historialHandler],
  };
  for (const [canal, [permiso, handler]] of Object.entries(canales)) {
    ipcMain.handle(canal, requirePermission(permiso as never)(async (_e, p) => handler(db, p)));
  }
}
