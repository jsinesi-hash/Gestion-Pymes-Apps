import { and, asc, desc, eq, inArray, isNull, sql } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { generateId, nombreCompletoCliente, type LineaFiscal } from '@ferreteria/shared';
import {
  ValidationError, anularVenta, arr, centavos, confirmarVenta, id as vId, leerPagos, leerSupervisor, num, oneOf, optId, optStr, requirePermission,
  requireSession, type VentaTx,
} from '@core/main';
import { calcularCuenta } from '../../common/venta';
import * as schema from '../db/schema';
import { agrupar, alta, cambio, datos, existe, modificado, type Db } from './comun';
import { generarComisiones, revertirComisiones, type ServicioVendido } from './comision';
import { consumirInsumos, devolverVenta, juntar, sacarVendidos } from './consumo';
import { aplicarSenas, cobrarPropinas, devolverPropinas, reponerSenas, repartirSenas, senasVigentes, sumar } from './dinero';
import { importe, leerMedio } from './sena';
import { anotar, exigirPropios, servicioDe, soloDe, turnoCobrable, turnoOpcionesHandler, type lineasDe } from './turnos';

const t = schema.turno;
const vl = schema.venta_linea;
const a = schema.articulo;
const av = schema.articulo_venta;

// ── Turno por cobrar ─────────────────────────────────────────────────────────

const nombreCliente = (db: Db, id: string) => nombreCompletoCliente(existe(db.select().from(schema.cliente).where(eq(schema.cliente.id, id)).get()));

export function ventaTurnoHandler(db: Db, payload: unknown) {
  requireSession();
  const { turno, lineas } = turnoCobrable(db, vId(datos(payload)['turno_id'], 'turno_id'));
  const empleados = new Map(db.select().from(schema.empleado).all().map((e) => [e.id, `${e.nombre} ${e.apellido}`]));
  return {
    id: turno.id, cliente_id: turno.cliente_id, cliente_nombre: nombreCliente(db, turno.cliente_id), fecha: turno.fecha, inicio_min: turno.inicio_min,
    sena_centavos: sumar(senasVigentes(db, turno.id)),
    servicios: lineas.map((l) => ({
      turno_servicio_id: l.id, descripcion: l.descripcion, empleado_id: l.empleado_id, empleado_nombre: empleados.get(l.empleado_id)!, precio_centavos: l.precio_centavos,
    })),
  };
}

// ── Qué se puede vender ──────────────────────────────────────────────────────

const enVenta = (db: Db) => db.select({
  id: a.id, nombre: a.nombre, unidad: a.unidad, stock: schema.existencia_articulo.stock, precio_centavos: av.precio_centavos, impuesto_id: av.impuesto_id,
}).from(a).innerJoin(av, eq(av.articulo_id, a.id)).innerJoin(schema.existencia_articulo, eq(schema.existencia_articulo.articulo_id, a.id))
  .where(and(eq(a.activo, true), eq(av.activo, true))).all();

const MAX_ULTIMAS = 30;

/** Las ventas de las cajas abiertas, que son las que se pueden anular. Sin `venta.anular`, solo las propias. */
function ultimasVentas(db: Db) {
  const { userId, permisos } = requireSession();
  const v = schema.venta;
  const c = schema.cliente;
  return db.select({ venta: v, nombre: c.nombre, apellido: c.apellido }).from(v)
    .innerJoin(schema.caja, and(eq(schema.caja.id, v.caja_id), eq(schema.caja.estado, 'abierta'))).innerJoin(c, eq(c.id, v.cliente_id))
    .where(and(inArray(v.estado, ['confirmada', 'anulada']), permisos.has('venta.anular') ? undefined : eq(v.usuario_id, userId)))
    .orderBy(desc(v.fecha), desc(v.numero_interno)).limit(MAX_ULTIMAS).all()
    .map(({ venta: x, ...cliente }) => ({
      id: x.id, numero_interno: x.numero_interno, fecha: x.fecha, cliente_nombre: nombreCompletoCliente(cliente), total_centavos: x.total_centavos, anulada: x.estado === 'anulada',
    }));
}

export function ventaOpcionesHandler(db: Db) {
  const { empleados, servicios } = turnoOpcionesHandler(db);
  const propio = soloDe(db);
  const ts = schema.turno_servicio;
  const c = schema.cliente;
  const cc = schema.cuenta_corriente_cliente;
  const s = schema.sena;
  // Los atendidos que siguen sin cobrar, de cualquier día.
  const atendidos = db.select({ turno: t, nombre: c.nombre, apellido: c.apellido }).from(t).innerJoin(c, eq(c.id, t.cliente_id))
    .where(and(isNull(t.venta_id), inArray(t.estado, ['en_atencion', 'finalizado']))).orderBy(desc(t.fecha), desc(t.inicio_min)).all();
  const hacen = agrupar(
    atendidos.length === 0 || propio === null ? [] : db.select().from(ts).where(and(inArray(ts.turno_id, atendidos.map((x) => x.turno.id)), eq(ts.activo, true))).all(),
    (x) => x.turno_id, (x) => x.empleado_id,
  );
  return {
    empleados, servicios, ultimas: ultimasVentas(db),
    articulos: enVenta(db).map(({ impuesto_id: _, ...x }) => x).sort((x, y) => x.nombre.localeCompare(y.nombre, 'es')),
    con_cuenta_corriente: db.select({ id: cc.cliente_id }).from(cc).where(eq(cc.activo, true)).all().map((x) => x.id),
    a_favor: db.select({ cliente_id: s.cliente_id, monto_centavos: sql<number>`sum(${s.monto_centavos})` }).from(s).where(eq(s.estado, 'a_favor')).groupBy(s.cliente_id).all(),
    por_cobrar: atendidos.filter(({ turno }) => (hacen.get(turno.id) ?? []).every((e) => e === propio))
      .map(({ turno, ...cliente }) => ({ id: turno.id, cliente_nombre: nombreCompletoCliente(cliente), fecha: turno.fecha, inicio_min: turno.inicio_min })),
  };
}

/** Lo que necesita la factura (ADR-163). Cada servicio lleva el día de su turno. */
export function lineasFiscalesServicios(db: Db, venta_id: string): LineaFiscal[] {
  const ts = schema.turno_servicio;
  return db.select({ l: vl, fecha: t.fecha }).from(vl).leftJoin(ts, eq(ts.id, vl.turno_servicio_id)).leftJoin(t, eq(t.id, ts.turno_id))
    .where(eq(vl.venta_id, venta_id)).all().map(({ l, fecha }) => ({
      subtotalCentavos: l.subtotal_centavos, alicuotaIva: l.alicuota_iva, impuestoTipo: l.impuesto_tipo,
      ...(l.tipo === 'servicio' ? { concepto: 'servicio' as const, ...(fecha ? { fechaServicio: fecha } : {}) } : {}),
    }));
}

// ── Cobrar ───────────────────────────────────────────────────────────────────

type Linea = Pick<typeof vl.$inferInsert, 'tipo' | 'servicio_id' | 'articulo_id' | 'turno_servicio_id' | 'empleado_id' | 'descripcion' | 'cantidad'>
  & { precio_centavos: number; descuento_pct: number; impuesto_id: string };

const pct = (v: unknown, campo: string) => (v == null ? 0 : num(v, campo, { min: 0, max: 100 }));

/** El precio cargado manda siempre; solo se escribe en caja el de un servicio «a confirmar». */
function precioDe(guardado: number | null, escrito: unknown, nombre: string): number {
  if (guardado != null) return guardado;
  if (escrito == null) throw new Error(`PRECIO_A_CONFIRMAR:${nombre}`);
  const precio = centavos(escrito, 'precio_centavos');
  if (precio <= 0) throw new ValidationError('precio_centavos', 'POSITIVO');
  return precio;
}

function armarLineas(db: Db, pedidas: readonly Record<string, unknown>[], delTurno: ReturnType<typeof lineasDe>): Linea[] {
  const impuestoDe = new Map(db.select({ id: schema.servicio.id, impuesto_id: schema.servicio.impuesto_id }).from(schema.servicio).all().map((s) => [s.id, s.impuesto_id]));
  const articulos = new Map(enVenta(db).map((x) => [x.id, x]));
  const sinCobrar = new Map(delTurno.map((l) => [l.id, l]));

  const lineas = pedidas.map((p): Linea => {
    const descuento_pct = pct(p['descuento_pct'], 'descuento_pct');
    if (oneOf(p['tipo'], 'tipo', ['servicio', 'articulo'] as const) === 'articulo') {
      const x = articulos.get(vId(p['articulo_id'], 'articulo_id'));
      if (!x) throw new Error('ARTICULO_NO_SE_VENDE');
      const cantidad = num(p['cantidad'], 'cantidad', { max: 100_000 });
      if (cantidad <= 0 || (x.unidad === 'u' && !Number.isInteger(cantidad))) throw new Error('CANTIDAD_INVALIDA');
      return { tipo: 'articulo', articulo_id: x.id, descripcion: x.nombre, cantidad, precio_centavos: x.precio_centavos, descuento_pct, impuesto_id: x.impuesto_id };
    }
    const turno_servicio_id = optId(p['turno_servicio_id'], 'turno_servicio_id');
    let s: { servicio_id: string; empleado_id: string; descripcion: string; precio_centavos: number | null };
    if (turno_servicio_id) {
      const l = sinCobrar.get(turno_servicio_id);
      if (!l) throw new Error('TURNO_CAMBIO');
      sinCobrar.delete(turno_servicio_id);
      s = l;
    } else {
      const servicio_id = vId(p['servicio_id'], 'servicio_id');
      const empleado_id = vId(p['empleado_id'], 'empleado_id');
      exigirPropios(soloDe(db), [empleado_id]);
      s = { servicio_id, empleado_id, ...servicioDe(db, servicio_id, empleado_id) };
    }
    return {
      tipo: 'servicio', servicio_id: s.servicio_id, turno_servicio_id: turno_servicio_id ?? null, empleado_id: s.empleado_id, descripcion: s.descripcion, cantidad: 1,
      precio_centavos: precioDe(s.precio_centavos, p['precio_centavos'], s.descripcion), descuento_pct, impuesto_id: impuestoDe.get(s.servicio_id)!,
    };
  });
  // Un turno se cobra entero: si le sumaron un servicio mientras tanto, hay que volver a abrirlo.
  if (sinCobrar.size > 0) throw new Error('TURNO_CAMBIO');
  return lineas;
}

function exigirStock(db: Db, vendidos: ReadonlyMap<string, number>): void {
  for (const x of enVenta(db)) if ((vendidos.get(x.id) ?? 0) > x.stock + 1e-6) throw new Error(`STOCK_INSUFICIENTE:${x.nombre}`);
}

/** Cobra un turno, una venta directa o las dos cosas juntas. */
export function ventaConfirmarHandler(db: Db, payload: unknown): { id: string; sin_stock: string[] } {
  requireSession();
  const p = datos(payload);
  const turno_id = optId(p['turno_id'], 'turno_id');
  const cobrado = turno_id ? turnoCobrable(db, turno_id) : null;
  const cliente_id = cobrado?.turno.cliente_id ?? vId(p['cliente_id'], 'cliente_id');
  if (!cobrado) existe(db.select().from(schema.cliente).where(and(eq(schema.cliente.id, cliente_id), eq(schema.cliente.activo, true))).get());
  const descuento_global = pct(p['descuento_global_pct'], 'descuento_global_pct');
  const lineas = armarLineas(db, arr(p['lineas'], 'lineas', datos), cobrado?.lineas ?? []);
  if (lineas.length === 0) throw new Error('CARRITO_VACIO');

  const cuenta = calcularCuenta(lineas, descuento_global);
  // La pantalla cobró sobre otro total: cambió un precio desde que se abrió.
  if (centavos(p['total_centavos'], 'total_centavos') !== cuenta.total_centavos) throw new Error('TOTAL_CAMBIO');
  const senas = repartirSenas(db, turno_id ?? null, p['usar_a_favor'] === true ? cliente_id : null, cuenta.total_centavos);
  const sena_centavos = senas.reduce((suma, x) => suma + x.usa, 0);
  if (centavos(p['sena_centavos'] ?? 0, 'sena_centavos') !== sena_centavos) throw new Error('SENA_CAMBIO');
  const propinas = arr(p['propinas'] ?? [], 'propinas', (v) => {
    const x = datos(v);
    const empleado_id = vId(x['empleado_id'], 'empleado_id');
    existe(db.select().from(schema.empleado).where(eq(schema.empleado.id, empleado_id)).get());
    return { empleado_id, monto_centavos: importe(x['monto_centavos'], 'monto_centavos'), medio: leerMedio(x['medio'], 'medio') };
  });
  const caja_id = vId(p['caja_id'], 'caja_id');
  const impuestos = new Map(db.select().from(schema.impuesto).all().map((i) => [i.id, i]));
  const iva = lineas.reduce((suma, l, i) => {
    const { alicuota } = impuestos.get(l.impuesto_id)!;
    return suma + cuenta.subtotales[i]! * (1 - descuento_global / 100) * alicuota / (100 + alicuota);
  }, 0);
  const vendidos = juntar(lineas.flatMap((l) => (l.articulo_id ? [{ articulo_id: l.articulo_id, cantidad: l.cantidad }] : [])));
  const supervisor = leerSupervisor(p['supervisor_credenciales']);

  let sin_stock: string[] = [];
  const { venta } = confirmarVenta(db, {
    caja_id, cliente_id, descuento_global, importe_iva_centavos: Math.round(iva),
    subtotal_centavos: cuenta.subtotal_centavos, total_centavos: cuenta.total_centavos, ajuste_redondeo_centavos: cuenta.ajuste_redondeo_centavos,
    pagos: [...leerPagos(p['pagos']), ...(sena_centavos > 0 ? [{ medio_pago: 'anticipo' as const, monto_centavos: sena_centavos }] : [])], ...(supervisor && { supervisor_credenciales: supervisor }),
  }, {
    validarPrevio: () => exigirStock(db, vendidos),
    aplicarLineas: (rawTx: VentaTx, { ventaId, now, userId }) => {
      const tx = rawTx as unknown as Db;
      const vendidosPor: ServicioVendido[] = [];
      lineas.forEach(({ precio_centavos, descuento_pct, impuesto_id, ...l }, i) => {
        const { alicuota, tipo } = impuestos.get(impuesto_id)!;
        const id = generateId();
        if (l.servicio_id && l.empleado_id) {
          vendidosPor.push({ venta_linea_id: id, servicio_id: l.servicio_id, empleado_id: l.empleado_id, base_centavos: Math.round(cuenta.subtotales[i]! * (1 - descuento_global / 100)) });
        }
        tx.insert(vl).values({
          ...l, id, venta_id: ventaId, precio_unitario_centavos: precio_centavos, descuento_linea_pct: descuento_pct,
          alicuota_iva: alicuota, impuesto_tipo: tipo, subtotal_centavos: cuenta.subtotales[i]!, ...alta(now),
        }).run();
      });
      const origen = { tipo: 'venta', id: ventaId } as const;
      sacarVendidos(tx, vendidos, origen, { userId, now });
      // Los del turno se descuentan al finalizarlo. Lo vendido sin turno no pasa por ahí.
      sin_stock = consumirInsumos(tx, lineas.flatMap((l) => (l.servicio_id && !l.turno_servicio_id ? [l.servicio_id] : [])), origen, { userId, now });
      aplicarSenas(tx, senas, ventaId, { userId, now });
      cobrarPropinas(tx, ventaId, caja_id, propinas, { userId, now });
      generarComisiones(tx, ventaId, vendidosPor, { userId, now });
      if (cobrado) {
        tx.update(t).set({ venta_id: ventaId, ...modificado(userId, now), ...cambio(cobrado.turno.version, now) }).where(eq(t.id, cobrado.turno.id)).run();
        anotar(tx, cobrado.turno.id, 'cobro', null, { venta_id: ventaId, total_centavos: cuenta.total_centavos }, userId, now);
      }
      return lineasFiscalesServicios(tx, ventaId);
    },
  });
  return { id: venta.id, sin_stock };
}

/** Devuelve lo que la venta sacó del stock y deja el turno otra vez por cobrar. Los insumos de un turno finalizado ya se gastaron. */
export function ventaAnularHandler(db: Db, payload: unknown): void {
  const p = datos(payload);
  const supervisor = leerSupervisor(p['supervisor_credenciales']);
  if (!supervisor) throw new ValidationError('supervisor_credenciales', 'REQUERIDO');
  anularVenta(db, { venta_id: vId(p['venta_id'], 'venta_id'), motivo: optStr(p['motivo'], 'motivo', 500) ?? '', supervisor_credenciales: supervisor }, {
    revertirLineas: (rawTx, { venta, motivo, userId, now }) => {
      const tx = rawTx as unknown as Db;
      devolverVenta(tx, venta.id, motivo, { userId, now });
      devolverPropinas(tx, venta, motivo, { userId, now });
      revertirComisiones(tx, venta.id, { userId, now });
      const turnos = tx.select().from(t).where(eq(t.venta_id, venta.id)).all();
      reponerSenas(tx, venta.id, turnos[0]?.id ?? null, { userId, now });
      for (const turno of turnos) {
        tx.update(t).set({ venta_id: null, ...modificado(userId, now), ...cambio(turno.version, now) }).where(eq(t.id, turno.id)).run();
        anotar(tx, turno.id, 'cobro_anulado', { venta_id: venta.id }, { motivo }, userId, now);
      }
    },
  });
}

export function ventaGetHandler(db: Db, payload: unknown) {
  requireSession();
  const venta = existe(db.select().from(schema.venta).where(eq(schema.venta.id, vId(datos(payload)['id'], 'id'))).get());
  const vp = schema.venta_pago;
  return {
    id: venta.id, numero_interno: venta.numero_interno, fecha: venta.fecha, estado: venta.estado, cliente_nombre: nombreCliente(db, venta.cliente_id),
    subtotal_centavos: venta.subtotal_centavos, descuento_global_pct: venta.descuento_global, ajuste_redondeo_centavos: venta.ajuste_redondeo_centavos,
    total_centavos: venta.total_centavos,
    lineas: db.select({
      descripcion: vl.descripcion, empleado: schema.empleado.nombre, cantidad: vl.cantidad, precio_unitario_centavos: vl.precio_unitario_centavos,
      alicuota_iva: vl.alicuota_iva, subtotal_centavos: vl.subtotal_centavos,
    }).from(vl).leftJoin(schema.empleado, eq(schema.empleado.id, vl.empleado_id)).where(eq(vl.venta_id, venta.id)).orderBy(desc(vl.tipo), asc(vl.descripcion)).all(),
    pagos: db.select({ medio: vp.medio_pago, monto_centavos: vp.monto_centavos }).from(vp).where(eq(vp.venta_id, venta.id)).all(),
  };
}

export function registerVentaHandlers(ipcMain: IpcMain, db: Db): void {
  const cobrar = requirePermission('venta.crear');
  const canales: Record<string, (db: Db, payload: unknown) => unknown> = {
    'venta:opciones': ventaOpcionesHandler,
    'venta:turno': ventaTurnoHandler,
    'venta:confirmar': ventaConfirmarHandler,
    'venta:get': ventaGetHandler,
  };
  for (const [canal, handler] of Object.entries(canales)) ipcMain.handle(canal, cobrar(async (_e, p) => handler(db, p)));
  ipcMain.handle('venta:anular', requirePermission('venta.anular')(async (_e, p) => ventaAnularHandler(db, p)));
}
