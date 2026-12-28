import { and, asc, eq, ne } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { generateId } from '@ferreteria/shared';
import { ValidationError, arr, bool, centavos, id as vId, num, oneOf, optId, optStr, requirePermission, requireSession, str } from '@core/main';
import * as stock from '@core/stock';
import * as schema from '../db/schema';
import { impuestosServicioHandler } from './catalogo';
import { alta, cambio, creado, datos, exigirNombreLibre, existe, modificado, type Db } from './comun';

const a = schema.articulo;
const av = schema.articulo_venta;
const si = schema.servicio_insumo;
const s = schema.servicio;

/** Las cantidades son REAL: por debajo de esto, la diferencia es error de redondeo. */
const EPS = 1e-6;

const positivo = (v: unknown, campo: string): number => {
  const n = num(v, campo);
  if (n <= 0 || !Number.isFinite(n)) throw new ValidationError(campo, 'POSITIVO');
  return n;
};

const buscarArticulo = (db: Db, id: string) => existe(db.select().from(a).where(eq(a.id, id)).get());

const exigirArticuloActivo = (db: Db, id: string) => {
  const articulo = buscarArticulo(db, id);
  if (!articulo.activo) throw new Error('ARTICULO_INACTIVO');
  return articulo;
};

const exigirArticuloLibre = (db: Db, nombre: string, id: string) =>
  exigirNombreLibre(db.select().from(a).where(and(eq(a.activo, true), ne(a.id, id))).all(), nombre, 'ARTICULO_REPETIDO');

// ── Artículos ────────────────────────────────────────────────────────────────

export function articuloListHandler(db: Db) {
  requireSession();
  const ventas = new Map(db.select().from(av).where(eq(av.activo, true)).all()
    .map((x) => [x.articulo_id, { precio_centavos: x.precio_centavos, impuesto_id: x.impuesto_id }]));
  return stock.articuloListHandler(db)
    .map(({ id, nombre, unidad, stock_minimo, costo_promedio_centavos, activo, stock: hay }) => ({
      id, nombre, unidad, stock_minimo, costo_promedio_centavos, activo,
      stock: hay ?? 0,
      falta: stock_minimo != null && (hay ?? 0) < stock_minimo - EPS,
      venta: ventas.get(id) ?? null,
    }))
    .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es'));
}

type Venta = { precio_centavos: number; impuesto_id: string };

function guardarVenta(db: Db, articulo_id: string, venta: Venta | null, userId: string, now: Date): void {
  const previa = db.select().from(av).where(eq(av.articulo_id, articulo_id)).get();
  if (venta) existe(db.select().from(schema.impuesto).where(eq(schema.impuesto.id, venta.impuesto_id)).get());
  if (previa && (venta || previa.activo)) {
    db.update(av).set({ ...venta, activo: venta != null, ...modificado(userId, now), ...cambio(previa.version, now) }).where(eq(av.id, previa.id)).run();
  } else if (venta) {
    db.insert(av).values({ id: generateId(), articulo_id, ...venta, activo: true, ...creado(userId, now), ...alta(now) }).run();
  }
}

export function articuloGuardarHandler(db: Db, payload: unknown): { id: string } {
  const { userId } = requireSession();
  const p = datos(payload);
  const nombre = str(p['nombre'], 'nombre', { max: 120 });
  const stock_minimo = p['stock_minimo'] == null ? null : num(p['stock_minimo'], 'stock_minimo', { min: 0 });
  let venta: Venta | null = null;
  if (p['venta'] != null) {
    const v = datos(p['venta']);
    venta = { precio_centavos: positivo(centavos(v['precio_centavos'], 'precio_centavos'), 'precio_centavos'), impuesto_id: vId(v['impuesto_id'], 'impuesto_id') };
  }
  const editado = optId(p['id'], 'id');
  return db.transaction((tx) => {
    if (!editado || buscarArticulo(tx, editado).activo) exigirArticuloLibre(tx, nombre, editado ?? '');
    // `tipo` y `bloquea_sin_stock` no se usan en Servicios: el mismo artículo se puede consumir y vender, y si falta
    // stock lo decide cada operación (vender se frena, atender avisa).
    const { id } = editado
      ? stock.articuloUpdateHandler(tx, { id: editado, nombre, stock_minimo })
      : stock.articuloCreateHandler(tx, { nombre, unidad: p['unidad'], stock_minimo, tipo: 'insumo', bloquea_sin_stock: false });
    guardarVenta(tx, id, venta, userId, new Date());
    return { id };
  });
}

/** La baja se frena si lo usa un servicio activo; de los que están de baja, lo saca de la lista de insumos. */
export function articuloActivarHandler(db: Db, payload: unknown): void {
  requireSession();
  const p = datos(payload);
  const id = vId(p['id'], 'id');
  const activo = bool(p['activo'], 'activo');
  const now = new Date();
  db.transaction((tx) => {
    const previo = buscarArticulo(tx, id);
    if (activo) {
      exigirArticuloLibre(tx, previo.nombre, id);
    } else {
      const usos = tx.select({ id: si.id, version: si.version, nombre: s.nombre, activo: s.activo }).from(si).innerJoin(s, eq(s.id, si.servicio_id))
        .where(and(eq(si.articulo_id, id), eq(si.activo, true))).orderBy(asc(s.nombre)).all();
      const activos = usos.filter((x) => x.activo);
      if (activos.length > 0) throw new Error(`ARTICULO_EN_USO:${activos.map((x) => x.nombre).join(', ')}`);
      for (const x of usos) tx.update(si).set({ activo: false, ...cambio(x.version, now) }).where(eq(si.id, x.id)).run();
    }
    stock.articuloUpdateHandler(tx, { id, activo });
  });
}

// ── Movimientos ──────────────────────────────────────────────────────────────

/**
 * `cantidad` es lo que la persona escribe: lo que entró, lo que se perdió o, en un conteo, lo que hay. El signo y la
 * diferencia se calculan acá, contra el stock del momento.
 */
export function articuloMoverHandler(db: Db, payload: unknown): void {
  requireSession();
  const p = datos(payload);
  const articulo_id = vId(p['articulo_id'], 'articulo_id');
  const motivo = oneOf(p['motivo'], 'motivo', ['compra', 'merma', 'conteo'] as const);
  const escrita = motivo === 'conteo' ? num(p['cantidad'], 'cantidad', { min: 0 }) : positivo(p['cantidad'], 'cantidad');
  const total = motivo === 'compra' && p['costo_total_centavos'] != null ? centavos(p['costo_total_centavos'], 'costo_total_centavos') : null;
  const observaciones = optStr(p['observaciones'], 'observaciones', 500);
  db.transaction((tx) => {
    const articulo = exigirArticuloActivo(tx, articulo_id);
    const hay = existe(tx.select().from(schema.existencia_articulo).where(eq(schema.existencia_articulo.articulo_id, articulo_id)).get()).stock;
    if (motivo === 'merma' && escrita > hay + EPS) throw new Error(`STOCK_INSUFICIENTE:${articulo.nombre}`);
    const cantidad = { compra: escrita, merma: -escrita, conteo: escrita - hay }[motivo];
    stock.movimientoArticuloCreateHandler(tx, {
      articulo_id, motivo, cantidad, observaciones,
      costo_unitario_centavos: total == null ? null : Math.round(total / escrita),
    });
  });
}

export function articuloMovimientosHandler(db: Db, payload: unknown) {
  return stock.movimientoArticuloListHandler(db, { articulo_id: vId(datos(payload)['articulo_id'], 'articulo_id') })
    .map(({ id, fecha, motivo, cantidad, stock_resultante, costo_unitario_centavos, observaciones }) =>
      ({ id, fecha, motivo, cantidad, stock_resultante, costo_unitario_centavos, observaciones }));
}

// ── Insumos de un servicio ───────────────────────────────────────────────────

export function servicioInsumosHandler(db: Db, payload: unknown) {
  requireSession();
  const servicio_id = vId(datos(payload)['servicio_id'], 'servicio_id');
  return {
    insumos: db.select({ articulo_id: si.articulo_id, cantidad: si.cantidad }).from(si).innerJoin(a, eq(a.id, si.articulo_id))
      .where(and(eq(si.servicio_id, servicio_id), eq(si.activo, true))).orderBy(asc(a.nombre)).all(),
    articulos: db.select({ id: a.id, nombre: a.nombre, unidad: a.unidad }).from(a).where(eq(a.activo, true)).all()
      .sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
  };
}

/** Reemplaza la lista completa. */
export function servicioGuardarInsumosHandler(db: Db, payload: unknown): void {
  requireSession();
  const p = datos(payload);
  const servicio_id = vId(p['servicio_id'], 'servicio_id');
  const lista = arr(p['insumos'], 'insumos', (x) => {
    const d = datos(x);
    return { articulo_id: vId(d['articulo_id'], 'articulo_id'), cantidad: positivo(d['cantidad'], 'cantidad') };
  });
  const pedidos = new Map(lista.map((x) => [x.articulo_id, x.cantidad]));
  if (pedidos.size < lista.length) throw new Error('INSUMO_REPETIDO');
  const now = new Date();
  db.transaction((tx) => {
    existe(tx.select().from(s).where(eq(s.id, servicio_id)).get());
    const previos = new Map(tx.select().from(si).where(eq(si.servicio_id, servicio_id)).all().map((x) => [x.articulo_id, x]));
    for (const [articulo_id, cantidad] of pedidos) {
      exigirArticuloActivo(tx, articulo_id);
      const previo = previos.get(articulo_id);
      if (!previo) {
        tx.insert(si).values({ id: generateId(), servicio_id, articulo_id, cantidad, activo: true, ...alta(now) }).run();
      } else if (!previo.activo || previo.cantidad !== cantidad) {
        tx.update(si).set({ cantidad, activo: true, ...cambio(previo.version, now) }).where(eq(si.id, previo.id)).run();
      }
    }
    for (const previo of previos.values()) {
      if (previo.activo && !pedidos.has(previo.articulo_id)) {
        tx.update(si).set({ activo: false, ...cambio(previo.version, now) }).where(eq(si.id, previo.id)).run();
      }
    }
  });
}

export function registerStockHandlers(ipcMain: IpcMain, db: Db): void {
  const porPermiso: Record<string, Record<string, (db: Db, payload: unknown) => unknown>> = {
    'articulo.gestionar': {
      'articulo:list': articuloListHandler,
      'articulo:impuestos': impuestosServicioHandler,
      'articulo:guardar': articuloGuardarHandler,
      'articulo:activar': articuloActivarHandler,
      'articulo:movimientos': articuloMovimientosHandler,
    },
    'stock.ajustar': { 'articulo:mover': articuloMoverHandler },
    'servicio.gestionar': {
      'servicio:insumos': servicioInsumosHandler,
      'servicio:guardarInsumos': servicioGuardarInsumosHandler,
    },
  };
  for (const [permiso, canales] of Object.entries(porPermiso)) {
    const guard = requirePermission(permiso);
    for (const [canal, handler] of Object.entries(canales)) ipcMain.handle(canal, guard(async (_e, p) => handler(db, p)));
  }
}
