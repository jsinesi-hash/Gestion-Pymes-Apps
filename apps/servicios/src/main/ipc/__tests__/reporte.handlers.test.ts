import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { CONSUMIDOR_FINAL_ID, cajaAbrirHandler, clienteUpsertHandler, crearExportarEjecutar, sembrarImpuestosBase } from '@core/main';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import * as schema from '../../db/schema';
import { fechaDe, sumarDias } from '../../../common/horarios';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { ausenciaGuardarHandler, empleadoActivarHandler, empleadoGuardarHandler, feriadoGuardarHandler, horarioGuardarHandler } from '../equipo';
import { EXPORTADORES_SERVICIOS, reporteAgendaHandler, reporteIngresosHandler } from '../reporte';
import { turnoEstadoHandler, turnoGuardarHandler } from '../turnos';
import { ventaAnularHandler, ventaConfirmarHandler } from '../venta';

const SUPERVISOR = { nombre_usuario: 'admin', password: 'admin1234' }; // NOSONAR
let db: ReturnType<typeof setupDb>;
let limpieza: string, color: string, ana: string, eva: string, caja_id: string;
const HOY = fechaDe(new Date());
const HOY_MES = { desde: HOY, hasta: HOY };
// Un lunes sin nada más.
const LUNES = '2026-06-01';
const T = (minutos: number, ocupa_empleado = true) => ({ minutos, ocupa_empleado, ocupa_recurso: false });
const vender = (servicio_id: string, empleado_id: string, descuento_global_pct = 0) => {
  const monto_centavos = (servicio_id === limpieza ? 10_000 : 30_000) * (1 - descuento_global_pct / 100);
  return ventaConfirmarHandler(db, {
    caja_id, cliente_id: CONSUMIDOR_FINAL_ID, descuento_global_pct, total_centavos: monto_centavos, lineas: [{ tipo: 'servicio', servicio_id, empleado_id }],
    pagos: [{ medio_pago: 'efectivo', monto_centavos }],
  }).id;
};
const turno = (x: { empleado_id?: string; servicio_id?: string; inicio_min?: number; fecha?: string; cliente_id?: string } = {}, estado?: 'finalizado' | 'ausente' | 'cancelado') => {
  const { id } = turnoGuardarHandler(db, {
    cliente_id: x.cliente_id ?? CONSUMIDOR_FINAL_ID, fecha: x.fecha ?? LUNES, inicio_min: x.inicio_min ?? 540, origen: 'agenda', confirmar_superposicion: true,
    servicios: [{ servicio_id: x.servicio_id ?? limpieza, empleado_id: x.empleado_id ?? ana }],
  });
  if (estado === 'finalizado') turnoEstadoHandler(db, { id, estado: 'en_atencion' });
  if (estado) turnoEstadoHandler(db, { id, estado });
};
const deAna = (p = { desde: LUNES, hasta: LUNES }) => reporteAgendaHandler(db, p).empleados.find((x) => x.empleado_id === ana);

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  const base = { categoria_id: null, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id, tipo_recurso: null };
  limpieza = servicioGuardarHandler(db, { ...base, nombre: 'Limpieza', precio_centavos: 10_000, tramos: [T(60)] }).id;
  color = servicioGuardarHandler(db, { ...base, nombre: 'Color', precio_centavos: 30_000, tramos: [T(30), T(60, false), T(30)] }).id;
  [ana, eva] = ['Ana', 'Eva'].map((nombre) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 0 });
    horarioGuardarHandler(db, { empleado_id: id, franjas: [{ dia_semana: 1, desde_min: 540, hasta_min: 780 }, { dia_semana: 1, desde_min: 840, hasta_min: 1080 }] });
    empleadoGuardarServiciosHandler(db, { empleado_id: id, servicios: [limpieza, color].map((servicio_id) => ({ servicio_id, precio_centavos: null, duracion_pct: 100, comision_pct: null })) });
    return id;
  }) as [string, string];
  caja_id = (cajaAbrirHandler(db as never, { monto_inicial_centavos: 0 }) as { id: string }).id;
});
afterEach(() => clearSession());

describe('ingresos', () => {
  it('suma por servicio y por empleado con los descuentos, sin las ventas anuladas', () => {
    vender(limpieza, ana);
    vender(limpieza, eva, 10);
    vender(color, eva);
    ventaAnularHandler(db, { venta_id: vender(color, ana), motivo: 'Prueba', supervisor_credenciales: SUPERVISOR });
    const r = reporteIngresosHandler(db, HOY_MES);
    expect(r).toMatchObject({
      ventas: 3, total_centavos: 49_000, productos: [],
      servicios: [{ nombre: 'Color', cantidad: 1, importe_centavos: 30_000 }, { nombre: 'Limpieza', cantidad: 2, importe_centavos: 19_000 }],
      empleados: [{ nombre: 'Eva Ruiz', cantidad: 2, importe_centavos: 39_000 }, { nombre: 'Ana Ruiz', cantidad: 1, importe_centavos: 10_000 }],
    });
    expect(reporteIngresosHandler(db, { desde: sumarDias(HOY, -5), hasta: sumarDias(HOY, -1) })).toMatchObject({ ventas: 0, total_centavos: 0, servicios: [] });
  });

  it('no acepta más de un año', () => {
    expect(() => reporteIngresosHandler(db, { desde: '2025-01-01', hasta: '2026-06-01' })).toThrow('PERIODO_LARGO');
  });
});

describe('agenda', () => {
  it('cuenta turnos por estado y horas ocupadas sobre el horario', () => {
    turno({}, 'finalizado');
    turno({ inicio_min: 900 });
    turno({ inicio_min: 600 }, 'cancelado');
    turno({ inicio_min: 660 }, 'ausente');
    expect(deAna()).toMatchObject({ atendidos: 1, pendientes: 1, cancelados: 1, ausentes: 1, disponible_min: 480, ocupado_min: 120 });
  });

  it('no cuenta la espera de un servicio ni dos veces el mismo rato', () => {
    turno({ servicio_id: color });
    turno({ servicio_id: color });
    expect(deAna()!.ocupado_min).toBe(60);
  });

  it('descuenta ausencias y feriados del horario', () => {
    ausenciaGuardarHandler(db, { empleado_id: ana, fecha_desde: LUNES, fecha_hasta: LUNES, desde_min: 720, hasta_min: 900, tipo: 'otro', nota: '' });
    // De 12 a 13 y de 14 a 15: la hora del mediodía ya no era de trabajo.
    expect(deAna()!.disponible_min).toBe(360);
    feriadoGuardarHandler(db, { fecha: LUNES, descripcion: 'Feriado', atiende: false });
    expect(deAna()!.disponible_min).toBe(0);
  });

  it('quien se dio de baja aparece solo si tuvo turnos, sin horas de horario', () => {
    turno({}, 'finalizado');
    empleadoActivarHandler(db, { id: ana, activo: false });
    empleadoActivarHandler(db, { id: eva, activo: false });
    expect(reporteAgendaHandler(db, { desde: LUNES, hasta: LUNES }).empleados).toMatchObject([{ nombre: 'Ana Ruiz (de baja)', atendidos: 1, disponible_min: 0 }]);
  });

  it('dice quiénes faltaron más', () => {
    const [luz, sol] = ['Luz', 'Sol'].map((nombre) => clienteUpsertHandler(db as never, { nombre, apellido: 'Paz', telefono: '', tipo_documento: 'DNI', numero_documento: '', condicion_fiscal: 'Consumidor Final' }).id);
    for (const cliente_id of [sol!, luz!, luz!]) turno({ cliente_id }, 'ausente');
    expect(reporteAgendaHandler(db, { desde: LUNES, hasta: LUNES }).faltaron.map((x) => [x.nombre, x.turnos])).toEqual([['Luz Paz', 2], ['Sol Paz', 1]]);
  });
});

it('todo se puede exportar, con el período de la pantalla o completo', async () => {
  vender(limpieza, ana);
  turno({}, 'finalizado');
  const filas = (entidad: string, req: object) => EXPORTADORES_SERVICIOS.find((e) => e.definicion.entidad === entidad)!.fetch(db as never, { entidad, ...req } as never);
  const filtrado = (desde: string) => ({ alcance: 'filtrado', filtros: { desde, hasta: desde } });
  expect(filas('reporte_servicios', { alcance: 'todo' })).toMatchObject([{ nombre: 'Limpieza', importe_centavos: 10_000 }]);
  expect(filas('reporte_servicios', filtrado(LUNES))).toEqual([]);
  expect(filas('reporte_agenda', { alcance: 'todo' })).toContainEqual(expect.objectContaining({ nombre: 'Ana Ruiz', atendidos: 1 }));
  const exportar = crearExportarEjecutar(EXPORTADORES_SERVICIOS);
  const carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'reportes-'));
  try {
    for (const { definicion: { entidad, perfiles } } of EXPORTADORES_SERVICIOS) {
      const campos = perfiles[0]!.columnas.map((c: { campo: string }) => c.campo);
      for (const fila of filas(entidad, { alcance: 'todo' })) expect(Object.keys(fila)).toEqual(expect.arrayContaining(campos));
      for (const formato of ['csv', 'xlsx'] as const) await exportar(db as never, { entidad, perfilId: 'completo', formato, alcance: 'todo' }, path.join(carpeta, `${entidad}.${formato}`));
    }
    expect(fs.readFileSync(path.join(carpeta, 'reporte_servicios.csv'), 'utf8')).toBe('\uFEFFServicio;Cantidad;Importe\r\nLimpieza;1;100,00');
    expect(fs.readFileSync(path.join(carpeta, 'reporte_agenda.csv'), 'utf8')).toContain('Ana Ruiz;1;0;0;0;');
  } finally {
    fs.rmSync(carpeta, { recursive: true });
  }
});

it('un año de turnos: la agenda y el reporte siguen respondiendo rápido', async () => {
  const { turnoListHandler } = await import('../turnos');
  const base = { version: 1, origin_id: 'C1', sync_state: 'pending' as const, updated_at: new Date() };
  const creador = { usuario_creacion_id: db.select().from(schema.usuario).get()!.id, fecha_creacion: new Date() };
  let n = 0;
  db.transaction((tx) => {
    for (let d = 0; d < 365; d++) {
      const fecha = sumarDias('2026-01-01', d);
      for (let i = 0; i < 40; i++) {
        const id = `p${n++}`;
        const inicio_min = 540 + (i % 20) * 25;
        const empleado_id = i % 2 ? ana : eva;
        tx.insert(schema.turno).values({ id, cliente_id: CONSUMIDOR_FINAL_ID, fecha, inicio_min, estado: 'finalizado', origen: 'agenda', ...creador, ...base }).run();
        tx.insert(schema.turno_servicio).values({ id: `l${id}`, turno_id: id, orden: 0, servicio_id: limpieza, empleado_id, inicio_min, descripcion: 'Limpieza', precio_centavos: 1, tramos: [T(25)], ...base }).run();
        tx.insert(schema.turno_ocupacion).values({ id: `o${id}`, turno_id: id, fecha, empleado_id, desde_min: inicio_min, hasta_min: inicio_min + 25 }).run();
      }
    }
  });
  const medir = (f: () => unknown) => { const t0 = performance.now(); f(); return performance.now() - t0; };
  const tiempos = {
    dia: medir(() => expect(turnoListHandler(db, { desde: LUNES, hasta: LUNES })).toHaveLength(40)),
    semana: medir(() => expect(turnoListHandler(db, { desde: LUNES, hasta: sumarDias(LUNES, 6) })).toHaveLength(280)),
    guardar: medir(() => turno({ fecha: '2026-07-06' })),
    reporte: medir(() => expect(reporteAgendaHandler(db, { desde: '2026-01-01', hasta: '2026-12-31' }).empleados[0]!.atendidos).toBe(7300)),
  };
  console.log('14.600 turnos, en ms:', JSON.stringify(tiempos, (_, v) => (typeof v === 'number' ? Math.round(v) : v)));
  expect(tiempos.dia).toBeLessThan(300);
  expect(tiempos.semana).toBeLessThan(500);
  expect(tiempos.guardar).toBeLessThan(500);
  expect(tiempos.reporte).toBeLessThan(4000);
}, 60_000);
