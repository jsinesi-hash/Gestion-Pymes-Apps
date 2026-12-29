import { and, asc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { generateId, nombreCompletoCliente } from '@ferreteria/shared';
import { CONSUMIDOR_FINAL_ID, ValidationError, arr, clienteUpsertHandler, id as vId, int, oneOf, optId, optStr, requirePermission, requireSession, str } from '@core/main';
import { buscarConflictos, finDe, huecosLibres, ocupacionDe, ubicar, type Intervalo, type Jornada, type Pedido } from '../../common/disponibilidad';
import { MINUTOS_DIA, diaSemana, fechaDe, sumarDias } from '../../common/horarios';
import { condicionesServicio, duracionTotal, type Tramo } from '../../common/servicios';
import { ESTADOS_TURNO, SIGUIENTES, esEditable, liberaAgenda, type EstadoTurno } from '../../common/turnos';
import * as schema from '../db/schema';
import { serviciosConTramos } from './catalogo';
import { agrupar, alta, cambio, creado, datos, existe, fecha, modificado, type Db } from './comun';
import { consumirInsumos } from './consumo';
import { resolverSena, senasDe, senasVigentes } from './dinero';
import { DESTINOS_SENA, MEDIOS_CAJA } from '../../common/senas';

const t = schema.turno;
const ts = schema.turno_servicio;
const oc = schema.turno_ocupacion;
type Linea = typeof ts.$inferSelect;

// ── Agenda propia ────────────────────────────────────────────────────────────

/** `null` = ve la agenda de todos. Si no, el empleado de su usuario; sin empleado, un id que no es de nadie. */
export function soloDe(db: Db): string | null {
  const sesion = requireSession();
  if (sesion.permisos.has('turno.ver_todos')) return null;
  const e = schema.empleado;
  return db.select({ id: e.id }).from(e).where(and(eq(e.usuario_id, sesion.userId), eq(e.activo, true))).get()?.id ?? '';
}

export function exigirPropios(propio: string | null, empleados: readonly string[]): void {
  if (propio !== null && empleados.some((id) => id !== propio)) throw new Error('FORBIDDEN:turno.ver_todos');
}

// ── Lo que se pide ───────────────────────────────────────────────────────────

type LineaPedida = { id: string | null; servicio_id: string; empleado_id: string; recurso_id: string | null };

const leerLineas = (v: unknown): LineaPedida[] => {
  const lineas = arr(v, 'servicios', (x) => {
    const d = datos(x);
    return {
      id: optId(d['id'], 'id') ?? null,
      servicio_id: vId(d['servicio_id'], 'servicio_id'),
      empleado_id: vId(d['empleado_id'], 'empleado_id'),
      recurso_id: optId(d['recurso_id'], 'recurso_id') ?? null,
    };
  });
  if (lineas.length === 0) throw new Error('TURNO_SIN_SERVICIOS');
  return lineas;
};

/** Un servicio hecho por un empleado, a las condiciones de hoy. Exige que esté activo y que el empleado lo haga. */
export function servicioDe(db: Db, servicio_id: string, empleado_id: string): { descripcion: string; precio_centavos: number | null; tramos: Tramo[] } {
  const servicio = existe(serviciosConTramos(db).find((s) => s.id === servicio_id));
  if (!servicio.activo) throw new Error(`SERVICIO_DE_BAJA:${servicio.nombre}`);
  const empleado = existe(db.select().from(schema.empleado).where(and(eq(schema.empleado.id, empleado_id), eq(schema.empleado.activo, true))).get());
  const es = schema.empleado_servicio;
  const excepcion = db.select().from(es).where(and(eq(es.empleado_id, empleado_id), eq(es.servicio_id, servicio_id), eq(es.activo, true))).get();
  if (!excepcion) throw new Error(`EMPLEADO_NO_HACE_SERVICIO:${servicio.nombre}`);
  const { precio_centavos, tramos } = condicionesServicio(servicio, empleado, excepcion);
  return { descripcion: servicio.nombre, precio_centavos, tramos: [...tramos] };
}

type LineaArmada = Pedido & { previa: Linea | null; servicio_id: string; descripcion: string; precio_centavos: number | null };

/**
 * Completa cada línea con precio y tramos. La que ya estaba en el turno, con el mismo servicio y empleado, conserva
 * lo reservado; las demás se calculan ahora y exigen que el servicio esté activo y que el empleado lo haga.
 */
function armarLineas(db: Db, pedidas: readonly LineaPedida[], previas: readonly Linea[]): LineaArmada[] {
  const servicios = new Map(serviciosConTramos(db).map((s) => [s.id, s]));
  const recursos = db.select().from(schema.recurso).where(eq(schema.recurso.activo, true)).orderBy(asc(schema.recurso.nombre)).all();
  const sinUsar = new Map(previas.map((l) => [l.id, l]));

  return pedidas.map((p) => {
    const previa = p.id ? existe(sinUsar.get(p.id)) : null;
    if (previa) sinUsar.delete(previa.id);
    const servicio = existe(servicios.get(p.servicio_id));
    const copia = previa?.servicio_id === p.servicio_id && previa.empleado_id === p.empleado_id ? previa : servicioDe(db, p.servicio_id, p.empleado_id);
    const sirven = recursos.filter((r) => r.tipo === servicio.tipo_recurso).map((r) => r.id);
    if (p.recurso_id && !sirven.includes(p.recurso_id)) throw new Error('RECURSO_NO_SIRVE');
    // Al mover, primero prueba con el recurso que ya tenía.
    const actual = previa?.recurso_id;
    return {
      previa, servicio_id: p.servicio_id, empleado_id: p.empleado_id, recurso_id: p.recurso_id,
      recursos: actual && sirven.includes(actual) ? [actual, ...sirven.filter((r) => r !== actual)] : sirven,
      descripcion: copia.descripcion, precio_centavos: copia.precio_centavos, tramos: copia.tramos,
    };
  });
}

// ── Cómo viene el día ────────────────────────────────────────────────────────

export function jornadaDe(db: Db, dia: string, sinTurno: string | null): Jornada {
  const eh = schema.empleado_horario;
  const ea = schema.empleado_ausencia;
  const f = schema.feriado;
  const intervalo = (x: { desde_min: number | null; hasta_min: number | null }): Intervalo => ({ desde_min: x.desde_min ?? 0, hasta_min: x.hasta_min ?? MINUTOS_DIA });
  return {
    cerrado: db.select().from(f).where(and(eq(f.fecha, dia), eq(f.activo, true), eq(f.atiende, false))).get() != null,
    franjas: agrupar(db.select().from(eh).where(and(eq(eh.dia_semana, diaSemana(dia)), eq(eh.activo, true))).all(), (x) => x.empleado_id, intervalo),
    ausencias: agrupar(
      db.select().from(ea).where(and(lte(ea.fecha_desde, dia), gte(ea.fecha_hasta, dia), eq(ea.activo, true))).all(), (x) => x.empleado_id, intervalo,
    ),
    ocupaciones: db.select().from(oc).where(sinTurno ? and(eq(oc.fecha, dia), ne(oc.turno_id, sinTurno)) : eq(oc.fecha, dia)).all(),
  };
}

// ── Guardar ──────────────────────────────────────────────────────────────────

export const lineasDe = (db: Db, turno_id: string) =>
  db.select().from(ts).where(and(eq(ts.turno_id, turno_id), eq(ts.activo, true))).orderBy(asc(ts.orden)).all();

/** El turno y sus servicios, si se puede cobrar. En cualquier estado, salvo cancelado o ausente. */
export function turnoCobrable(db: Db, id: string) {
  const turno = existe(db.select().from(t).where(eq(t.id, id)).get());
  const lineas = lineasDe(db, id);
  exigirPropios(soloDe(db), lineas.map((l) => l.empleado_id));
  if (turno.venta_id) throw new Error('TURNO_COBRADO');
  if (liberaAgenda(turno.estado)) throw new Error('TURNO_NO_COBRABLE');
  return { turno, lineas };
}

type Resumen = { fecha: string; inicio_min: number; servicios: { descripcion: string; empleado_id: string; recurso_id: string | null }[] };
const resumir = (turno: { fecha: string; inicio_min: number }, lineas: readonly { descripcion: string; empleado_id: string; recurso_id: string | null }[]): Resumen => ({
  fecha: turno.fecha, inicio_min: turno.inicio_min,
  servicios: lineas.map(({ descripcion, empleado_id, recurso_id }) => ({ descripcion, empleado_id, recurso_id })),
});

export function anotar(db: Db, turno_id: string, tipo: (typeof schema.turno_evento.$inferInsert)['tipo'], antes: unknown, despues: unknown, usuario_id: string, now: Date): void {
  db.insert(schema.turno_evento).values({ id: generateId(), turno_id, tipo, antes, despues, usuario_id, fecha: now, ...alta(now) }).run();
}

function exigirEditable(turno: typeof t.$inferSelect): void {
  if (turno.venta_id) throw new Error('TURNO_COBRADO');
  if (!esEditable(turno.estado)) throw new Error('TURNO_CERRADO');
}

/**
 * Alta y edición; mover un turno es editarlo con otra fecha, hora o empleado. Si no entra en la agenda rechaza con
 * `TURNO_SUPERPUESTO:<motivos>`, salvo que venga `confirmar_superposicion`: ahí lo guarda y deja constancia.
 */
export function turnoGuardarHandler(db: Db, payload: unknown): { id: string } {
  const { userId } = requireSession();
  const p = datos(payload);
  const editado = optId(p['id'], 'id');
  const id = editado ?? generateId();
  const valores = {
    cliente_id: vId(p['cliente_id'], 'cliente_id'),
    fecha: fecha(p['fecha'], 'fecha'),
    inicio_min: int(p['inicio_min'], 'inicio_min', { min: 0, max: MINUTOS_DIA - 1 }),
    observaciones: optStr(p['observaciones'], 'observaciones', 500) ?? null,
  };
  const pedidas = leerLineas(p['servicios']);
  const now = new Date();

  db.transaction((tx) => {
    const previo = editado ? existe(tx.select().from(t).where(eq(t.id, id)).get()) : null;
    if (previo) exigirEditable(previo);
    const previas = previo ? lineasDe(tx, id) : [];
    exigirPropios(soloDe(tx), [...previas, ...pedidas].map((l) => l.empleado_id));
    if (valores.cliente_id !== previo?.cliente_id) {
      existe(tx.select().from(schema.cliente).where(and(eq(schema.cliente.id, valores.cliente_id), eq(schema.cliente.activo, true))).get());
    }

    if (previo && valores.cliente_id !== previo.cliente_id) {
      // La seña es de quien viene: acompaña al turno.
      const senas = senasVigentes(tx, id);
      if (senas.length > 0 && valores.cliente_id === CONSUMIDOR_FINAL_ID) throw new Error('SENA_SIN_CLIENTE');
      for (const s of senas) tx.update(schema.sena).set({ cliente_id: valores.cliente_id, ...modificado(userId, now), ...cambio(s.version, now) }).where(eq(schema.sena.id, s.id)).run();
    }

    if (previo) {
      tx.update(t).set({ ...valores, ...modificado(userId, now), ...cambio(previo.version, now) }).where(eq(t.id, id)).run();
      const mismoLugar = previo.fecha === valores.fecha && previo.inicio_min === valores.inicio_min && previas.length === pedidas.length
        && previas.every((l, i) => {
          const q = pedidas[i]!;
          return q.id === l.id && q.servicio_id === l.servicio_id && q.empleado_id === l.empleado_id && (q.recurso_id ?? l.recurso_id) === l.recurso_id;
        });
      // Cambió el cliente o la nota: no hay nada que revisar en la agenda.
      if (mismoLugar) return;
    }

    const armadas = armarLineas(tx, pedidas, previas);
    const jornada = jornadaDe(tx, valores.fecha, editado ?? null);
    const ubicados = ubicar(valores.inicio_min, armadas, jornada);
    if (finDe(ubicados.at(-1)!) > MINUTOS_DIA) throw new Error('TURNO_FUERA_DEL_DIA');
    const conflictos = buscarConflictos(ubicados, jornada);
    if (conflictos.length > 0 && p['confirmar_superposicion'] !== true) {
      throw new Error(`TURNO_SUPERPUESTO:${[...new Set(conflictos.map((c) => c.motivo))].join(',')}`);
    }

    if (!previo) {
      const origen = oneOf(p['origen'], 'origen', ['agenda', 'sin_turno'] as const);
      tx.insert(t).values({
        id, ...valores, origen, estado: origen === 'sin_turno' ? 'en_atencion' : 'reservado', ...creado(userId, now), ...alta(now),
      }).run();
    }
    const quedan = new Set(armadas.map((l) => l.previa?.id));
    for (const l of previas.filter((x) => !quedan.has(x.id))) {
      tx.update(ts).set({ activo: false, ...cambio(l.version, now) }).where(eq(ts.id, l.id)).run();
    }
    armadas.forEach(({ previa, servicio_id, empleado_id, descripcion, precio_centavos, tramos }, orden) => {
      const { inicio_min, recurso_id } = ubicados[orden]!;
      const fila = { orden, servicio_id, empleado_id, recurso_id, inicio_min, descripcion, precio_centavos, tramos: [...tramos] };
      if (previa) tx.update(ts).set({ ...fila, ...cambio(previa.version, now) }).where(eq(ts.id, previa.id)).run();
      else tx.insert(ts).values({ id: generateId(), turno_id: id, ...fila, activo: true, ...alta(now) }).run();
    });
    tx.delete(oc).where(eq(oc.turno_id, id)).run();
    for (const o of ubicados.flatMap(ocupacionDe)) {
      tx.insert(oc).values({ id: generateId(), turno_id: id, fecha: valores.fecha, ...o }).run();
    }

    anotar(tx, id, previo ? 'modificado' : 'creado', previo && resumir(previo, previas), resumir(valores, lineasDe(tx, id)), userId, now);
    if (conflictos.length > 0) anotar(tx, id, 'superposicion', null, conflictos, userId, now);
  });
  return { id };
}

/** Al finalizar descuenta los insumos; `sin_stock` nombra los que no alcanzaban. */
export function turnoEstadoHandler(db: Db, payload: unknown): { sin_stock: string[] } {
  const { userId, permisos } = requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const estado = oneOf(p['estado'], 'estado', ESTADOS_TURNO);
  const motivo = optStr(p['motivo'], 'motivo', 200) ?? null;
  const destino = p['sena_destino'] == null ? null : oneOf(p['sena_destino'], 'sena_destino', DESTINOS_SENA);
  const caja_id = optId(p['caja_id'], 'caja_id');
  const devolucion = caja_id ? { caja_id, medio: p['medio'] == null ? null : oneOf(p['medio'], 'medio', MEDIOS_CAJA) } : null;
  const now = new Date();
  return db.transaction((tx) => {
    const previo = existe(tx.select().from(t).where(eq(t.id, id)).get());
    const propio = soloDe(tx);
    // Alcanza con que participe en el turno: quien atiende tiene que poder marcarlo.
    if (propio !== null && !lineasDe(tx, id).some((l) => l.empleado_id === propio)) throw new Error('FORBIDDEN:turno.ver_todos');
    if (!SIGUIENTES[previo.estado].includes(estado)) throw new Error(`TURNO_ESTADO_INVALIDO:${previo.estado}:${estado}`);
    const libera = liberaAgenda(estado);
    if (libera && previo.venta_id) throw new Error('TURNO_COBRADO');
    tx.update(t).set({ estado, ...(libera ? { motivo_cancelacion: motivo } : {}), ...modificado(userId, now), ...cambio(previo.version, now) })
      .where(eq(t.id, id)).run();
    if (libera) tx.delete(oc).where(eq(oc.turno_id, id)).run();
    const senas = libera ? senasVigentes(tx, id) : [];
    if (senas.length > 0) {
      if (!permisos.has('venta.crear')) throw new Error('SENA_EN_RECEPCION');
      if (!destino) throw new Error('SENA_SIN_DECIDIR');
      for (const s of senas) {
        resolverSena(tx, s, destino, devolucion, { userId, now });
        anotar(tx, id, 'sena_resuelta', { estado: s.estado }, { estado: destino, monto_centavos: s.monto_centavos }, userId, now);
      }
    }
    anotar(tx, id, 'estado', { estado: previo.estado }, { estado }, userId, now);
    return { sin_stock: estado === 'finalizado' ? consumirInsumos(tx, lineasDe(tx, id).map((l) => l.servicio_id), { tipo: 'turno', id }, { userId, now }) : [] };
  });
}

// ── Consultas ────────────────────────────────────────────────────────────────

export function turnoHuecosHandler(db: Db, payload: unknown, ahora = new Date()): number[] {
  requireSession();
  const p = datos(payload);
  const dia = fecha(p['fecha'], 'fecha');
  const turno_id = optId(p['turno_id'], 'turno_id') ?? null;
  const pedidas = leerLineas(p['servicios']);
  exigirPropios(soloDe(db), pedidas.map((l) => l.empleado_id));
  const hoy = fechaDe(ahora);
  if (dia < hoy) return [];
  const desde = dia === hoy ? ahora.getHours() * 60 + ahora.getMinutes() : 0;
  return huecosLibres(armarLineas(db, pedidas, turno_id ? lineasDe(db, turno_id) : []), jornadaDe(db, dia, turno_id), desde);
}

function rango(payload: unknown): { desde: string; hasta: string } {
  const p = datos(payload);
  const desde = fecha(p['desde'], 'desde');
  const hasta = fecha(p['hasta'], 'hasta');
  if (hasta < desde) throw new Error('RANGO_FECHAS_INVERTIDO');
  return { desde, hasta };
}

/** Los turnos de un rango de fechas. Sin `turno.ver_todos`, solo los propios y sin los servicios que hace otro. */
export function turnoListHandler(db: Db, payload: unknown) {
  requireSession();
  const { desde, hasta } = rango(payload);
  const p = datos(payload);
  const propio = soloDe(db);
  const empleado_id = propio ?? optId(p['empleado_id'], 'empleado_id') ?? null;

  const enRango = and(gte(t.fecha, desde), lte(t.fecha, hasta));
  const lineas = agrupar(
    db.select({ linea: ts }).from(ts).innerJoin(t, eq(t.id, ts.turno_id)).where(and(enRango, eq(ts.activo, true))).orderBy(asc(ts.orden)).all(),
    (x) => x.linea.turno_id,
    (x) => x.linea,
  );
  const e = schema.empleado;
  const empleados = new Map(db.select().from(e).all().map((x) => [x.id, x]));
  // Lo que se reservó «a confirmar» tiene precio recién al cobrarlo.
  const vl = schema.venta_linea;
  const cobrados = new Map(
    db.select({ id: vl.turno_servicio_id, precio: vl.precio_unitario_centavos }).from(vl).innerJoin(t, eq(t.venta_id, vl.venta_id)).where(enRango).all().map((x) => [x.id, x.precio]),
  );
  const senas = agrupar(senasDe(db, enRango), (s) => s.turno_id, ({ turno_id: _, ...s }) => s);
  const recursos = new Map(db.select().from(schema.recurso).all().map((x) => [x.id, x.nombre]));
  const c = schema.cliente;
  return db.select({ turno: t, nombre: c.nombre, apellido: c.apellido, telefono: c.telefono }).from(t).innerJoin(c, eq(c.id, t.cliente_id))
    .where(enRango).orderBy(asc(t.fecha), asc(t.inicio_min)).all()
    .map(({ turno, nombre, apellido, telefono }) => {
      const todas = lineas.get(turno.id) ?? [];
      const visibles = propio === null ? todas : todas.filter((l) => l.empleado_id === propio);
      return {
        id: turno.id, cliente_id: turno.cliente_id, cliente_nombre: nombreCompletoCliente({ nombre, apellido }), cliente_telefono: telefono,
        fecha: turno.fecha, inicio_min: turno.inicio_min, fin_min: Math.max(turno.inicio_min, ...todas.map(finDe)),
        estado: turno.estado, origen: turno.origen, cobrado: turno.venta_id != null, senas: senas.get(turno.id) ?? [],
        observaciones: turno.observaciones, motivo_cancelacion: turno.motivo_cancelacion,
        servicios: visibles.map((l) => ({
          empleado_nombre: `${empleados.get(l.empleado_id)!.nombre} ${empleados.get(l.empleado_id)!.apellido}`,
          empleado_color: empleados.get(l.empleado_id)!.color,
          recurso_nombre: l.recurso_id ? recursos.get(l.recurso_id) ?? null : null,
          id: l.id, servicio_id: l.servicio_id, descripcion: l.descripcion, empleado_id: l.empleado_id, recurso_id: l.recurso_id,
          inicio_min: l.inicio_min, duracion_min: duracionTotal(l.tramos), precio_centavos: l.precio_centavos ?? cobrados.get(l.id) ?? null, tramos: l.tramos,
        })),
        /** Si hay, quien mira no puede editar el turno: vería y guardaría solo una parte. */
        servicios_ajenos: todas.length - visibles.length,
      };
    })
    .filter((x) => empleado_id === null || x.servicios.some((s) => s.empleado_id === empleado_id));
}

/** Lo que hace falta para armar un turno. Sin teléfono ni comisión: lo pide quien no administra empleados. */
export function turnoOpcionesHandler(db: Db) {
  const propio = soloDe(db);
  const e = schema.empleado;
  const es = schema.empleado_servicio;
  const r = schema.recurso;
  const activos = db.select().from(e).where(eq(e.activo, true)).orderBy(asc(e.nombre), asc(e.apellido)).all().filter((x) => propio === null || x.id === propio);
  const excepciones = agrupar(db.select().from(es).where(eq(es.activo, true)).all(), (x) => x.servicio_id, (x) => x);
  return {
    empleados: activos.map(({ id, nombre, apellido, color }) => ({ id, nombre, apellido, color })),
    servicios: serviciosConTramos(db).filter((s) => s.activo).map((s) => {
      const quienes = excepciones.get(s.id) ?? [];
      return {
        id: s.id, nombre: s.nombre, categoria_nombre: s.categoria_nombre, tipo_recurso: s.tipo_recurso,
        hacen: activos.flatMap((x) => {
          const excepcion = quienes.find((q) => q.empleado_id === x.id);
          if (!excepcion) return [];
          const { precio_centavos, duracion_min } = condicionesServicio(s, x, excepcion);
          return [{ empleado_id: x.id, precio_centavos, duracion_min }];
        }),
      };
    }),
    recursos: db.select({ id: r.id, nombre: r.nombre, tipo: r.tipo }).from(r).where(eq(r.activo, true)).orderBy(asc(r.nombre)).all(),
  };
}

const MAX_DIAS = 31;

/** Horarios, ausencias y feriados de cada día, para pintar la agenda. No dice por qué falta alguien. */
export function turnoJornadaHandler(db: Db, payload: unknown) {
  requireSession();
  const { desde, hasta } = rango(payload);
  if (hasta > sumarDias(desde, MAX_DIAS - 1)) throw new ValidationError('hasta', `MAX:${MAX_DIAS} días`);
  const propio = soloDe(db);
  const e = schema.empleado;
  const f = schema.feriado;
  const ids = db.select({ id: e.id }).from(e).all().map((x) => x.id).filter((x) => propio === null || x === propio);
  const feriados = new Map(db.select().from(f).where(and(gte(f.fecha, desde), lte(f.fecha, hasta), eq(f.activo, true))).all().map((x) => [x.fecha, x]));
  const dias = [];
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    const { franjas, ausencias } = jornadaDe(db, dia, null);
    const feriado = feriados.get(dia);
    dias.push({
      fecha: dia,
      feriado: feriado ? { descripcion: feriado.descripcion, atiende: feriado.atiende } : null,
      empleados: Object.fromEntries(ids.map((id) => [id, { franjas: franjas.get(id) ?? [], ausencias: ausencias.get(id) ?? [] }])),
    });
  }
  return dias;
}

// ── Clientes para dar un turno ───────────────────────────────────────────────
// Canales propios: el profesional da turnos y no tiene acceso a la pantalla de clientes.

/** Nombre y teléfono. Sin `turno.ver_todos`, del teléfono llega el final: alcanza para distinguir homónimos. */
export function turnoClientesHandler(db: Db) {
  const { permisos } = requireSession();
  const entero = permisos.has('turno.ver_todos');
  const c = schema.cliente;
  return db.select({ id: c.id, nombre: c.nombre, apellido: c.apellido, telefono: c.telefono }).from(c)
    .where(eq(c.activo, true)).orderBy(asc(c.nombre), asc(c.apellido)).all()
    .map((x) => ({ id: x.id, nombre: nombreCompletoCliente(x), telefono: x.telefono && !entero ? `…${x.telefono.replace(/\D/g, '').slice(-4)}` : x.telefono }));
}

export function turnoClienteNuevoHandler(db: Db, payload: unknown): { id: string } {
  requireSession();
  const p = datos(payload);
  return clienteUpsertHandler(db as never, {
    nombre: str(p['nombre'], 'nombre', { max: 120 }), apellido: str(p['apellido'], 'apellido', { max: 120 }),
    telefono: optStr(p['telefono'], 'telefono', 40) ?? '',
    tipo_documento: 'DNI', numero_documento: '', condicion_fiscal: 'Consumidor Final',
  });
}

// ── Turnos por venir ─────────────────────────────────────────────────────────

const PENDIENTES: EstadoTurno[] = ['reservado', 'confirmado'];

/** Cuántos turnos sin atender, de hoy en adelante, tiene un empleado o un recurso. */
export function turnosPendientes(db: Db, de: { empleado_id: string } | { recurso_id: string }, ahora: Date): number {
  const filas = db.select({ id: t.id }).from(ts).innerJoin(t, eq(t.id, ts.turno_id)).where(and(
    eq(ts.activo, true), inArray(t.estado, PENDIENTES), gte(t.fecha, fechaDe(ahora)),
    'empleado_id' in de ? eq(ts.empleado_id, de.empleado_id) : eq(ts.recurso_id, de.recurso_id),
  )).all();
  return new Set(filas.map((x) => x.id)).size;
}

export type TurnoAfuera = { fecha: string; inicio_min: number };

/** Los turnos por venir que caen en un feriado, fuera de horario o en una ausencia. No mira choques entre turnos. */
function turnosAfuera(db: Db, ahora: Date): Map<string, TurnoAfuera> {
  const pendientes = agrupar(
    db.select({ linea: ts, turno: t }).from(ts).innerJoin(t, eq(t.id, ts.turno_id))
      .where(and(eq(ts.activo, true), inArray(t.estado, PENDIENTES), gte(t.fecha, fechaDe(ahora)))).orderBy(asc(t.fecha), asc(t.inicio_min)).all(),
    (x) => x.turno.id, (x) => x,
  );
  const jornadas = new Map<string, Jornada>();
  const afuera = new Map<string, TurnoAfuera>();
  for (const [id, filas] of pendientes) {
    const { fecha: dia, inicio_min } = filas[0]!.turno;
    let jornada = jornadas.get(dia);
    if (!jornada) jornadas.set(dia, (jornada = { ...jornadaDe(db, dia, null), ocupaciones: [] }));
    const motivos = buscarConflictos(filas.map((x) => x.linea), jornada).map((c) => c.motivo);
    if (motivos.some((m) => m === 'feriado' || m === 'fuera_de_horario' || m === 'ausente')) afuera.set(id, { fecha: dia, inicio_min });
  }
  return afuera;
}

/** Hace un cambio de horarios, ausencias o feriados y devuelve los turnos que por eso dejan de entrar. */
export function cambiarJornada(db: Db, ahora: Date, hacer: () => void): TurnoAfuera[] {
  const antes = turnosAfuera(db, ahora);
  hacer();
  return [...turnosAfuera(db, ahora)].filter(([id]) => !antes.has(id)).map(([, x]) => x);
}

export function registerTurnoHandlers(ipcMain: IpcMain, db: Db): void {
  const guard = requirePermission('turno.gestionar');
  const canales: Record<string, (db: Db, payload: unknown) => unknown> = {
    'turno:list': turnoListHandler,
    'turno:opciones': turnoOpcionesHandler,
    'turno:jornada': turnoJornadaHandler,
    'turno:clientes': turnoClientesHandler,
    'turno:clienteNuevo': turnoClienteNuevoHandler,
    'turno:huecos': (d, p) => turnoHuecosHandler(d, p),
    'turno:guardar': turnoGuardarHandler,
    'turno:estado': turnoEstadoHandler,
  };
  for (const [canal, handler] of Object.entries(canales)) ipcMain.handle(canal, guard(async (_e, p) => handler(db, p)));
}
