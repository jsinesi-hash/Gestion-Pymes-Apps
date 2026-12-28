import { and, eq, inArray } from 'drizzle-orm';
import { generateId } from '@ferreteria/shared';
import * as schema from '../db/schema';
import { alta, cambio, existe, type Db } from './comun';

// Salidas de stock que hace el sistema al vender y al atender. Corren dentro de la transacción de quien las llama.

const m = schema.movimiento_articulo;
const ex = schema.existencia_articulo;

export type Origen = { tipo: 'venta' | 'turno' | 'anulacion_venta'; id: string };
export type Quien = { userId: string; now: Date };
type Movimiento = Pick<typeof m.$inferInsert, 'articulo_id' | 'tipo' | 'motivo' | 'cantidad'> & { observaciones?: string };

/** Las cantidades son REAL: 0,3 − 0,1 − 0,2 no da 0. `+ 0` saca el −0. */
const redondear6 = (n: number) => Math.round(n * 1e6) / 1e6 + 0;

/** Devuelve cuánto queda. */
function mover(tx: Db, { articulo_id, tipo, motivo, cantidad, observaciones }: Movimiento, origen: Origen, { userId, now }: Quien): number {
  const articulo = existe(tx.select().from(schema.articulo).where(eq(schema.articulo.id, articulo_id)).get());
  const previa = existe(tx.select().from(ex).where(eq(ex.articulo_id, articulo_id)).get());
  const stock = redondear6(previa.stock + cantidad);
  tx.insert(m).values({
    id: generateId(), articulo_id, tipo, motivo, cantidad, stock_resultante: stock, costo_unitario_centavos: articulo.costo_promedio_centavos,
    referencia_tipo: origen.tipo, referencia_id: origen.id, usuario_id: userId, fecha: now, observaciones: observaciones ?? null, ...alta(now),
  }).run();
  tx.update(ex).set({ stock, ultima_fecha_movimiento: now, ...cambio(previa.version, now) }).where(eq(ex.id, previa.id)).run();
  return stock;
}

/** Sumado por artículo. */
export function juntar(consumos: readonly { articulo_id: string; cantidad: number }[]): Map<string, number> {
  const total = new Map<string, number>();
  for (const c of consumos) total.set(c.articulo_id, redondear6((total.get(c.articulo_id) ?? 0) + c.cantidad));
  return total;
}

export function sacarVendidos(tx: Db, vendidos: ReadonlyMap<string, number>, origen: Origen, quien: Quien): void {
  for (const [articulo_id, cantidad] of vendidos) mover(tx, { articulo_id, tipo: 'salida', motivo: 'venta', cantidad: -cantidad }, origen, quien);
}

/**
 * Descuenta los insumos de los servicios hechos (uno por vez que aparece). No frena si falta: la atención ya se hizo.
 * Devuelve los artículos que quedaron en negativo, para avisar.
 */
export function consumirInsumos(tx: Db, servicios: readonly string[], origen: Origen, quien: Quien): string[] {
  if (servicios.length === 0) return [];
  const si = schema.servicio_insumo;
  const a = schema.articulo;
  const insumos = tx.select({ servicio_id: si.servicio_id, articulo_id: si.articulo_id, cantidad: si.cantidad, nombre: a.nombre })
    .from(si).innerJoin(a, eq(a.id, si.articulo_id)).where(and(inArray(si.servicio_id, [...servicios]), eq(si.activo, true))).all();
  const nombres = new Map(insumos.map((i) => [i.articulo_id, i.nombre]));
  const faltan: string[] = [];
  for (const [articulo_id, cantidad] of juntar(servicios.flatMap((s) => insumos.filter((i) => i.servicio_id === s)))) {
    if (mover(tx, { articulo_id, tipo: 'salida', motivo: 'servicio', cantidad: -cantidad }, origen, quien) < 0) faltan.push(nombres.get(articulo_id)!);
  }
  return faltan;
}

/** Devuelve todo lo que sacó una venta. */
export function devolverVenta(tx: Db, venta_id: string, observaciones: string, quien: Quien): void {
  for (const s of tx.select().from(m).where(and(eq(m.referencia_tipo, 'venta'), eq(m.referencia_id, venta_id))).all()) {
    mover(tx, { articulo_id: s.articulo_id, tipo: 'entrada', motivo: 'anulacion_venta', cantidad: -s.cantidad, observaciones }, { tipo: 'anulacion_venta', id: venta_id }, quien);
  }
}
