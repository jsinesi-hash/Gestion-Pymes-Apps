import { and, asc, eq, gte, lte } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { nombreCompletoCliente, type ExportRequest } from '@ferreteria/shared';
import { requirePermission, requireSession, type Exportador } from '@core/main';
import { unirFranjas as unir, type Intervalo } from '../../common/disponibilidad';
import { fechaDe, sumarDias } from '../../common/horarios';
import { EXPORT_AGENDA, EXPORT_COMISIONES, EXPORT_INGRESOS, type FilaAgenda, type FilaIngreso, type Ingresos, type ReporteAgenda } from '../../common/reportes';
import * as schema from '../db/schema';
import { comisionResumenHandler, leerPeriodo } from './comision';
import { agrupar, datos, type Db } from './comun';
import { jornadaDe } from './turnos';

type Periodo = { desde: string; hasta: string };

// ── Ingresos ─────────────────────────────────────────────────────────────────

/** Lo cobrado por ventas no anuladas, con el descuento de la línea y el general. Sin propinas ni señas sin usar. */
export function ingresosQuery(db: Db, periodo: Periodo): Ingresos {
  const { venta: v, venta_linea: l, empleado: e } = schema;
  const { en } = leerPeriodo(periodo);
  const vigentes = and(eq(v.estado, 'confirmada'), en(v.fecha));
  const ventas = db.select({ total: v.total_centavos }).from(v).where(vigentes).all();
  const grupos = { servicios: new Map<string, FilaIngreso>(), empleados: new Map<string, FilaIngreso>(), productos: new Map<string, FilaIngreso>() };
  const sumar = (en_: Map<string, FilaIngreso>, id: string, nombre: string, cantidad: number, importe: number) => {
    const fila = en_.get(id) ?? { id, nombre, cantidad: 0, importe_centavos: 0 };
    en_.set(id, { ...fila, nombre, cantidad: fila.cantidad + cantidad, importe_centavos: fila.importe_centavos + importe });
  };
  // Por fecha: si le cambiaron el nombre, queda el último.
  const filas = db.select({ l, global: v.descuento_global, nombre: e.nombre, apellido: e.apellido }).from(l).innerJoin(v, eq(v.id, l.venta_id)).leftJoin(e, eq(e.id, l.empleado_id))
    .where(vigentes).orderBy(asc(v.fecha)).all();
  for (const { l: x, global, nombre, apellido } of filas) {
    const importe = Math.round(x.subtotal_centavos * (1 - global / 100));
    if (x.servicio_id) sumar(grupos.servicios, x.servicio_id, x.descripcion, x.cantidad, importe);
    if (x.empleado_id) sumar(grupos.empleados, x.empleado_id, `${nombre} ${apellido}`, x.cantidad, importe);
    if (x.articulo_id) sumar(grupos.productos, x.articulo_id, x.descripcion, x.cantidad, importe);
  }
  const ordenar = (m: Map<string, FilaIngreso>) => [...m.values()].sort((a, b) => b.importe_centavos - a.importe_centavos || a.nombre.localeCompare(b.nombre));
  return {
    ventas: ventas.length, total_centavos: ventas.reduce((n, x) => n + x.total, 0),
    servicios: ordenar(grupos.servicios), empleados: ordenar(grupos.empleados), productos: ordenar(grupos.productos),
  };
}

// ── Agenda ───────────────────────────────────────────────────────────────────

const minutos = (xs: readonly Intervalo[]) => xs.reduce((n, x) => n + x.hasta_min - x.desde_min, 0);
const pisado = (a: readonly Intervalo[], b: readonly Intervalo[]) =>
  a.reduce((n, x) => n + b.reduce((m, y) => m + Math.max(0, Math.min(x.hasta_min, y.hasta_min) - Math.max(x.desde_min, y.desde_min)), 0), 0);

/**
 * Turnos y horas de cada empleado. Los horarios no guardan historia: las horas disponibles de una fecha pasada salen
 * del horario de hoy. Los ratos en que el empleado queda libre dentro de un servicio no cuentan como ocupados.
 */
export function agendaQuery(db: Db, periodo: Periodo): ReporteAgenda {
  const { desde, hasta } = leerPeriodo(periodo);
  const { turno: t, turno_servicio: ts, empleado: e, cliente: c } = schema;
  const enRango = and(gte(t.fecha, desde), lte(t.fecha, hasta));
  const filas = new Map<string, FilaAgenda>(db.select().from(e).orderBy(asc(e.nombre), asc(e.apellido)).all().map((x) => [x.id, {
    empleado_id: x.id, nombre: `${x.nombre} ${x.apellido}${x.activo ? '' : ' (de baja)'}`, atendidos: 0, pendientes: 0, ausentes: 0, cancelados: 0, disponible_min: 0, ocupado_min: 0,
  }]));
  const activos = new Set(db.select({ id: e.id }).from(e).where(eq(e.activo, true)).all().map((x) => x.id));

  // Un turno con dos empleados cuenta para los dos; uno con dos servicios del mismo, una vez.
  const participan = db.selectDistinct({ id: t.id, estado: t.estado, empleado_id: ts.empleado_id }).from(ts).innerJoin(t, eq(t.id, ts.turno_id)).where(and(enRango, eq(ts.activo, true))).all();
  for (const { estado, empleado_id } of participan) {
    const fila = filas.get(empleado_id)!;
    const campo = estado === 'finalizado' ? 'atendidos' : estado === 'ausente' ? 'ausentes' : estado === 'cancelado' ? 'cancelados' : 'pendientes';
    fila[campo] += 1;
  }
  for (let dia = desde; dia <= hasta; dia = sumarDias(dia, 1)) {
    const { cerrado, franjas, ausencias, ocupaciones } = jornadaDe(db, dia, null);
    const ocupado = agrupar(ocupaciones.filter((o) => o.empleado_id), (o) => o.empleado_id!, (o) => o);
    for (const [id, fila] of filas) {
      fila.ocupado_min += minutos(unir(ocupado.get(id) ?? []));
      if (cerrado || !activos.has(id)) continue;
      const horario = unir(franjas.get(id) ?? []);
      fila.disponible_min += minutos(horario) - pisado(horario, unir(ausencias.get(id) ?? []));
    }
  }

  const faltaron = new Map<string, { cliente_id: string; nombre: string; turnos: number }>();
  for (const x of db.select({ id: c.id, nombre: c.nombre, apellido: c.apellido }).from(t).innerJoin(c, eq(c.id, t.cliente_id)).where(and(enRango, eq(t.estado, 'ausente'))).all()) {
    faltaron.set(x.id, { cliente_id: x.id, nombre: nombreCompletoCliente(x), turnos: (faltaron.get(x.id)?.turnos ?? 0) + 1 });
  }
  return {
    empleados: [...filas.values()].filter((f) => activos.has(f.empleado_id) || f.atendidos + f.pendientes + f.ausentes + f.cancelados > 0),
    faltaron: [...faltaron.values()].sort((a, b) => b.turnos - a.turnos || a.nombre.localeCompare(b.nombre)).slice(0, 20),
  };
}

// ── Exportación y canales ────────────────────────────────────────────────────

/** El período de la pantalla o, con «todo», desde lo primero que se registró hasta hoy. */
function periodoDe(db: Db, req: ExportRequest): Periodo {
  const f = req.alcance === 'filtrado' ? req.filtros : undefined;
  if (typeof f?.['desde'] === 'string' && typeof f['hasta'] === 'string') return { desde: f['desde'], hasta: f['hasta'] };
  const { turno: t, venta: v } = schema;
  const hoy = fechaDe(new Date());
  const turno = db.select({ fecha: t.fecha }).from(t).orderBy(asc(t.fecha)).limit(1).get()?.fecha;
  const venta = db.select({ fecha: v.fecha }).from(v).orderBy(asc(v.fecha)).limit(1).get()?.fecha;
  return { desde: [hoy, turno, venta && fechaDe(venta)].filter((x): x is string => Boolean(x)).sort()[0]!, hasta: hoy };
}

type Fetch = (db: Db, p: Periodo) => readonly object[];
const exportador = (definicion: Exportador['definicion'], traer: Fetch): Exportador => ({
  definicion, fetch: (raw, req) => { const db = raw as unknown as Db; return traer(db, periodoDe(db, req)) as Record<string, unknown>[]; },
});
export const EXPORTADORES_SERVICIOS: readonly Exportador[] = [
  exportador(EXPORT_INGRESOS.servicios, (db, p) => ingresosQuery(db, p).servicios),
  exportador(EXPORT_INGRESOS.empleados, (db, p) => ingresosQuery(db, p).empleados),
  exportador(EXPORT_INGRESOS.productos, (db, p) => ingresosQuery(db, p).productos),
  exportador(EXPORT_AGENDA, (db, p) => agendaQuery(db, p).empleados),
  exportador(EXPORT_COMISIONES, (db, p) => comisionResumenHandler(db, p)),
];

const MAX_DIAS = 366;
function leer(payload: unknown): Periodo {
  requireSession();
  const { desde, hasta } = leerPeriodo(datos(payload));
  if (hasta > sumarDias(desde, MAX_DIAS)) throw new Error('PERIODO_LARGO');
  return { desde, hasta };
}
export const reporteIngresosHandler = (db: Db, payload: unknown) => ingresosQuery(db, leer(payload));
export const reporteAgendaHandler = (db: Db, payload: unknown) => agendaQuery(db, leer(payload));

export function registerReporteHandlers(ipcMain: IpcMain, db: Db): void {
  const guard = requirePermission('dashboard.ver');
  ipcMain.handle('reporte:ingresos', guard(async (_e, p) => reporteIngresosHandler(db, p)));
  ipcMain.handle('reporte:agenda', guard(async (_e, p) => reporteAgendaHandler(db, p)));
}
