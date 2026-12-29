import { and, asc, eq, or, type SQL } from 'drizzle-orm';
import { generateId } from '@ferreteria/shared';
import type { DestinoSena, EstadoSena, MedioCaja } from '../../common/senas';
import * as schema from '../db/schema';
import { alta, cambio, creado, modificado, type Db } from './comun';
import type { Quien } from './consumo';

// La plata que entra o sale de la caja por fuera del total de una venta: señas y propinas.

const s = schema.sena;
const pr = schema.propina;
type Sena = typeof s.$inferSelect;
type MovimientoCaja = Pick<typeof schema.movimiento_caja.$inferInsert, 'caja_id' | 'tipo' | 'referencia_tipo' | 'referencia_id' | 'monto_centavos'>
  & { motivo: 'sena' | 'propina' | 'comision'; medio: MedioCaja; observaciones?: string };

export function moverCaja(tx: Db, { medio, observaciones, ...mov }: MovimientoCaja, { userId, now }: Quien): void {
  const c = schema.caja;
  if (!tx.select({ id: c.id }).from(c).where(and(eq(c.id, mov.caja_id), eq(c.estado, 'abierta'))).get()) throw new Error('CAJA_REQUERIDA');
  tx.insert(schema.movimiento_caja).values({ id: generateId(), ...mov, forma_pago: medio, usuario_id: userId, fecha: now, observaciones: observaciones ?? null, ...alta(now) }).run();
}

// ── Señas ────────────────────────────────────────────────────────────────────

const buscar = (db: Db, donde: SQL | undefined) => db.select().from(s).where(donde).orderBy(asc(s.fecha_creacion)).all();

export const senasVigentes = (db: Db, turno_id: string) => buscar(db, and(eq(s.turno_id, turno_id), eq(s.estado, 'vigente')));

/** Las que se pueden usar en una venta: primero las del turno y después lo que el cliente tiene a favor. */
function usables(db: Db, turno_id: string | null, cliente_a_favor: string | null): Sena[] {
  if (!turno_id && !cliente_a_favor) return [];
  return buscar(db, or(
    turno_id ? and(eq(s.turno_id, turno_id), eq(s.estado, 'vigente')) : undefined,
    cliente_a_favor ? and(eq(s.cliente_id, cliente_a_favor), eq(s.estado, 'a_favor')) : undefined,
  )).sort((a, b) => Number(b.estado === 'vigente') - Number(a.estado === 'vigente'));
}

export const sumar = (filas: readonly { monto_centavos: number }[]) => filas.reduce((total, f) => total + f.monto_centavos, 0);

/** Qué señas cubren la venta y cuánto suman, sin pasarse del total. */
export function repartirSenas(db: Db, turno_id: string | null, cliente_a_favor: string | null, total_centavos: number): { sena: Sena; usa: number }[] {
  let falta = total_centavos;
  const partes: { sena: Sena; usa: number }[] = [];
  for (const sena of usables(db, turno_id, cliente_a_favor)) {
    const usa = Math.min(falta, sena.monto_centavos);
    falta -= usa;
    // La del turno con la venta ya cubierta entra igual, con 0: tiene que pasar entera a favor.
    if (usa > 0 || sena.estado === 'vigente') partes.push({ sena, usa });
  }
  return partes;
}

const pasarA = (tx: Db, sena: Sena, valores: Partial<typeof s.$inferInsert>, { userId, now }: Quien) =>
  tx.update(s).set({ ...valores, ...modificado(userId, now), ...cambio(sena.version, now) }).where(eq(s.id, sena.id)).run();

export function crearSena(tx: Db, valores: Pick<Sena, 'turno_id' | 'cliente_id' | 'monto_centavos' | 'medio' | 'estado'>, { userId, now }: Quien): string {
  const id = generateId();
  tx.insert(s).values({ id, ...valores, ...creado(userId, now), ...alta(now) }).run();
  return id;
}

export function cobrarSena(tx: Db, turno: { id: string; cliente_id: string }, pago: { caja_id: string; monto_centavos: number; medio: MedioCaja }, quien: Quien): void {
  const { caja_id, monto_centavos, medio } = pago;
  const id = crearSena(tx, { turno_id: turno.id, cliente_id: turno.cliente_id, monto_centavos, medio, estado: 'vigente' }, quien);
  moverCaja(tx, { caja_id, tipo: 'ingreso', motivo: 'sena', monto_centavos, medio, referencia_tipo: 'sena', referencia_id: id }, quien);
}

export function aplicarSenas(tx: Db, partes: ReturnType<typeof repartirSenas>, venta_id: string, quien: Quien): void {
  for (const { sena, usa } of partes) {
    if (usa === 0) { pasarA(tx, sena, { estado: 'a_favor' }, quien); continue; }
    pasarA(tx, sena, { estado: 'aplicada', venta_id, monto_centavos: usa }, quien);
    if (usa < sena.monto_centavos) {
      crearSena(tx, { turno_id: sena.turno_id, cliente_id: sena.cliente_id, medio: sena.medio, monto_centavos: sena.monto_centavos - usa, estado: 'a_favor' }, quien);
    }
  }
}

/** Al anular la venta: la del turno cobrado vuelve a ser suya; la que venía de otro, a favor. */
export function reponerSenas(tx: Db, venta_id: string, turno_id: string | null, quien: Quien): void {
  for (const sena of buscar(tx, eq(s.venta_id, venta_id))) pasarA(tx, sena, { estado: sena.turno_id === turno_id ? 'vigente' : 'a_favor', venta_id: null }, quien);
}

/** Devolverla saca la plata de la caja, por el medio que se elija. */
export function resolverSena(tx: Db, sena: Sena, estado: DestinoSena, devolucion: { caja_id: string; medio: MedioCaja | null } | null, quien: Quien): void {
  pasarA(tx, sena, { estado }, quien);
  if (estado !== 'devuelta') return;
  if (!devolucion) throw new Error('CAJA_REQUERIDA');
  moverCaja(tx, {
    caja_id: devolucion.caja_id, tipo: 'egreso', motivo: 'sena', monto_centavos: sena.monto_centavos, medio: devolucion.medio ?? sena.medio,
    referencia_tipo: 'sena', referencia_id: sena.id, observaciones: 'Seña devuelta',
  }, quien);
}

export const senasDe = (db: Db, turnos: SQL | undefined): (Pick<Sena, 'id' | 'turno_id' | 'monto_centavos' | 'medio'> & { estado: EstadoSena })[] =>
  db.select({ id: s.id, turno_id: s.turno_id, monto_centavos: s.monto_centavos, medio: s.medio, estado: s.estado })
    .from(s).innerJoin(schema.turno, eq(schema.turno.id, s.turno_id)).where(turnos).orderBy(asc(s.fecha_creacion)).all();

// ── Propinas ─────────────────────────────────────────────────────────────────

export type Propina = { empleado_id: string; monto_centavos: number; medio: MedioCaja };

function anotarPropina(tx: Db, venta_id: string, p: Propina, { userId, now }: Quien): string {
  const id = generateId();
  tx.insert(pr).values({ id, venta_id, empleado_id: p.empleado_id, monto_centavos: p.monto_centavos, medio: p.medio, fecha: now, ...alta(now) }).run();
  return id;
}

export function cobrarPropinas(tx: Db, venta_id: string, caja_id: string, propinas: readonly Propina[], quien: Quien): void {
  for (const p of propinas) {
    const id = anotarPropina(tx, venta_id, p, quien);
    moverCaja(tx, { caja_id, tipo: 'ingreso', motivo: 'propina', monto_centavos: p.monto_centavos, medio: p.medio, referencia_tipo: 'propina', referencia_id: id }, quien);
  }
}

export function devolverPropinas(tx: Db, venta: { id: string; caja_id: string }, observaciones: string, quien: Quien): void {
  for (const p of tx.select().from(pr).where(eq(pr.venta_id, venta.id)).all()) {
    const id = anotarPropina(tx, venta.id, { ...p, monto_centavos: -p.monto_centavos }, quien);
    moverCaja(tx, {
      caja_id: venta.caja_id, tipo: 'egreso', motivo: 'propina', monto_centavos: p.monto_centavos, medio: p.medio, referencia_tipo: 'propina', referencia_id: id, observaciones,
    }, quien);
  }
}
