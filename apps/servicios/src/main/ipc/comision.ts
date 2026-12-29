import { and, asc, eq, gte, lt, sql, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import type { IpcMain } from 'electron';
import { generateId } from '@ferreteria/shared';
import { ValidationError, id as vId, requirePermission, requireSession } from '@core/main';
import { sumarDias } from '../../common/horarios';
import * as schema from '../db/schema';
import { alta, datos, existe, fecha, type Db } from './comun';
import type { Quien } from './consumo';
import { moverCaja } from './dinero';
import { importe, leerMedio } from './sena';

// Lo que se le debe a cada empleado: comisiones y propinas.

const cm = schema.comision_movimiento;
const pr = schema.propina;
const pe = schema.propina_entrega;

const suma = (columna: SQLiteColumn, cuando?: SQL) =>
  (cuando ? sql<number>`coalesce(sum(case when ${cuando} then ${columna} else 0 end), 0)` : sql<number>`coalesce(sum(${columna}), 0)`);

// ── Libro de comisiones ──────────────────────────────────────────────────────

const saldoDe = (db: Db, empleado_id: string) => db.select({ n: suma(cm.monto_centavos) }).from(cm).where(eq(cm.empleado_id, empleado_id)).get()!.n;

type Movimiento = Pick<typeof cm.$inferInsert, 'empleado_id' | 'tipo' | 'venta_id' | 'venta_linea_id' | 'base_centavos' | 'porcentaje' | 'monto_centavos'>;

function anotar(tx: Db, mov: Movimiento, { userId, now }: Quien): string {
  const id = generateId();
  tx.insert(cm).values({ id, ...mov, saldo_resultante_centavos: saldoDe(tx, mov.empleado_id) + mov.monto_centavos, usuario_id: userId, fecha: now, ...alta(now) }).run();
  return id;
}

export type ServicioVendido = { venta_linea_id: string; servicio_id: string; empleado_id: string; base_centavos: number };

/** El porcentaje que vale hoy: el propio del servicio o, si no tiene, el del empleado. */
export function generarComisiones(tx: Db, venta_id: string, vendidos: readonly ServicioVendido[], quien: Quien): void {
  const es = schema.empleado_servicio;
  for (const { venta_linea_id, servicio_id, empleado_id, base_centavos } of vendidos) {
    const empleado = existe(tx.select().from(schema.empleado).where(eq(schema.empleado.id, empleado_id)).get());
    const propio = tx.select().from(es).where(and(eq(es.empleado_id, empleado_id), eq(es.servicio_id, servicio_id), eq(es.activo, true))).get();
    const porcentaje = propio?.comision_pct ?? empleado.comision_pct;
    const monto_centavos = Math.round((base_centavos * porcentaje) / 100);
    if (monto_centavos > 0) anotar(tx, { empleado_id, tipo: 'devengo', venta_id, venta_linea_id, base_centavos, porcentaje, monto_centavos }, quien);
  }
}

/** Si ya se había pagado, el saldo queda en contra y se descuenta de lo próximo. */
export function revertirComisiones(tx: Db, venta_id: string, quien: Quien): void {
  for (const m of tx.select().from(cm).where(and(eq(cm.venta_id, venta_id), eq(cm.tipo, 'devengo'))).all()) {
    anotar(tx, {
      empleado_id: m.empleado_id, tipo: 'reversa', venta_id, venta_linea_id: m.venta_linea_id, porcentaje: m.porcentaje,
      base_centavos: -m.base_centavos!, monto_centavos: -m.monto_centavos,
    }, quien);
  }
}

// ── Pagos ────────────────────────────────────────────────────────────────────

const propinaPendiente = (db: Db, empleado_id: string) =>
  db.select({ n: suma(pr.monto_centavos) }).from(pr).where(eq(pr.empleado_id, empleado_id)).get()!.n
  - db.select({ n: suma(pe.monto_centavos) }).from(pe).where(eq(pe.empleado_id, empleado_id)).get()!.n;

function leerPago(db: Db, payload: unknown) {
  const p = datos(payload);
  const empleado_id = vId(p['empleado_id'], 'empleado_id');
  const { nombre, apellido } = existe(db.select().from(schema.empleado).where(eq(schema.empleado.id, empleado_id)).get());
  return {
    empleado_id, nombre: `${nombre} ${apellido}`, caja_id: vId(p['caja_id'], 'caja_id'),
    monto_centavos: importe(p['monto_centavos'], 'monto_centavos'), medio: leerMedio(p['medio'], 'medio'),
  };
}

export function comisionPagarHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const { nombre, empleado_id, caja_id, monto_centavos, medio } = leerPago(db, payload);
  const quien = { userId, now: new Date() };
  db.transaction((tx) => {
    if (monto_centavos > saldoDe(tx, empleado_id)) throw new Error('PAGO_SUPERA_SALDO');
    const id = anotar(tx, { empleado_id, tipo: 'pago', monto_centavos: -monto_centavos }, quien);
    moverCaja(tx, {
      caja_id, tipo: 'egreso', motivo: 'comision', monto_centavos, medio, referencia_tipo: 'comision_movimiento', referencia_id: id, observaciones: `Comisión de ${nombre}`,
    }, quien);
  });
}

export function propinaEntregarHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const { nombre, empleado_id, caja_id, monto_centavos, medio } = leerPago(db, payload);
  const now = new Date();
  db.transaction((tx) => {
    if (monto_centavos > propinaPendiente(tx, empleado_id)) throw new Error('PAGO_SUPERA_SALDO');
    const id = generateId();
    tx.insert(pe).values({ id, empleado_id, monto_centavos, medio, usuario_id: userId, fecha: now, ...alta(now) }).run();
    moverCaja(tx, {
      caja_id, tipo: 'egreso', motivo: 'propina', monto_centavos, medio, referencia_tipo: 'propina_entrega', referencia_id: id, observaciones: `Propina entregada a ${nombre}`,
    }, { userId, now });
  });
}

// ── Consulta ─────────────────────────────────────────────────────────────────

/** Días de calendario en la hora de la PC, los dos incluidos. */
export function leerPeriodo(p: Record<string, unknown>) {
  const desde = fecha(p['desde'], 'desde');
  const hasta = fecha(p['hasta'], 'hasta');
  if (hasta < desde) throw new ValidationError('hasta', 'RANGO');
  const [inicio, fin] = [new Date(`${desde}T00:00:00`), new Date(`${sumarDias(hasta, 1)}T00:00:00`)];
  return { desde, hasta, en: (columna: SQLiteColumn) => and(gte(columna, inicio), lt(columna, fin))! };
}

/** Por empleado: lo del período y, aparte, lo que se le debe hoy. */
export function comisionResumenHandler(db: Db, payload: unknown) {
  requireSession();
  const { en } = leerPeriodo(datos(payload));
  const pago = eq(cm.tipo, 'pago');
  const comisiones = new Map(db.select({
    id: cm.empleado_id, saldo: suma(cm.monto_centavos), base: suma(cm.base_centavos, en(cm.fecha)), neto: suma(cm.monto_centavos, en(cm.fecha)),
    pagos: suma(cm.monto_centavos, and(en(cm.fecha), pago)),
  }).from(cm).groupBy(cm.empleado_id).all().map((x) => [x.id, x]));
  const recibidas = new Map(db.select({ id: pr.empleado_id, total: suma(pr.monto_centavos), periodo: suma(pr.monto_centavos, en(pr.fecha)) })
    .from(pr).groupBy(pr.empleado_id).all().map((x) => [x.id, x]));
  const entregadas = new Map(db.select({ id: pe.empleado_id, total: suma(pe.monto_centavos) }).from(pe).groupBy(pe.empleado_id).all().map((x) => [x.id, x.total]));

  return db.select().from(schema.empleado).orderBy(asc(schema.empleado.nombre), asc(schema.empleado.apellido)).all().map((e) => {
    const c = comisiones.get(e.id);
    const pagado_centavos = 0 - (c?.pagos ?? 0);
    return {
      empleado_id: e.id, nombre: `${e.nombre} ${e.apellido}`, activo: e.activo,
      base_centavos: c?.base ?? 0, comision_centavos: (c?.neto ?? 0) + pagado_centavos, pagado_centavos, saldo_centavos: c?.saldo ?? 0,
      propinas_centavos: recibidas.get(e.id)?.periodo ?? 0,
      propinas_pendientes_centavos: (recibidas.get(e.id)?.total ?? 0) - (entregadas.get(e.id) ?? 0),
    };
  }).filter((x) => x.activo || x.base_centavos || x.comision_centavos || x.pagado_centavos || x.saldo_centavos || x.propinas_centavos || x.propinas_pendientes_centavos);
}

type Fila = {
  id: string; fecha: Date; tipo: 'devengo' | 'reversa' | 'pago' | 'propina' | 'propina_devuelta' | 'propina_entregada';
  detalle: string | null; venta: string | null; base_centavos: number | null; porcentaje: number | null; monto_centavos: number;
};

/** Todo lo que movió lo que se le debe a un empleado en el período, de lo último a lo primero. */
export function comisionMovimientosHandler(db: Db, payload: unknown): Fila[] {
  requireSession();
  const p = datos(payload);
  const { en } = leerPeriodo(p);
  const empleado_id = vId(p['empleado_id'], 'empleado_id');
  const v = schema.venta;
  const comisiones = db.select({
    id: cm.id, fecha: cm.fecha, tipo: cm.tipo, detalle: schema.venta_linea.descripcion, venta: v.numero_interno, base_centavos: cm.base_centavos,
    porcentaje: cm.porcentaje, monto_centavos: cm.monto_centavos,
  }).from(cm).leftJoin(schema.venta_linea, eq(schema.venta_linea.id, cm.venta_linea_id)).leftJoin(v, eq(v.id, cm.venta_id))
    .where(and(eq(cm.empleado_id, empleado_id), en(cm.fecha))).all();
  const sin = { detalle: null, base_centavos: null, porcentaje: null };
  const recibidas = db.select({ id: pr.id, fecha: pr.fecha, venta: v.numero_interno, monto_centavos: pr.monto_centavos }).from(pr).innerJoin(v, eq(v.id, pr.venta_id))
    .where(and(eq(pr.empleado_id, empleado_id), en(pr.fecha))).all()
    .map((x): Fila => ({ ...sin, ...x, tipo: x.monto_centavos > 0 ? 'propina' : 'propina_devuelta' }));
  const entregadas = db.select({ id: pe.id, fecha: pe.fecha, monto_centavos: pe.monto_centavos }).from(pe)
    .where(and(eq(pe.empleado_id, empleado_id), en(pe.fecha))).all()
    .map((x): Fila => ({ ...sin, ...x, venta: null, tipo: 'propina_entregada', monto_centavos: -x.monto_centavos }));
  return [...comisiones, ...recibidas, ...entregadas].sort((a, b) => b.fecha.getTime() - a.fecha.getTime());
}

export function registerComisionHandlers(ipcMain: IpcMain, db: Db): void {
  const ver = requirePermission('comision.ver');
  const pagar = requirePermission('comision.pagar');
  ipcMain.handle('comision:resumen', ver(async (_e, p) => comisionResumenHandler(db, p)));
  ipcMain.handle('comision:movimientos', ver(async (_e, p) => comisionMovimientosHandler(db, p)));
  ipcMain.handle('comision:pagar', pagar(async (_e, p) => comisionPagarHandler(db, p)));
  ipcMain.handle('comision:entregarPropina', pagar(async (_e, p) => propinaEntregarHandler(db, p)));
}
