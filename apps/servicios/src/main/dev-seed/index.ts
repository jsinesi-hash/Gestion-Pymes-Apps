// Datos de demo de un centro de estética. Se lanza con `pnpm seed:dev` y la app CERRADA. Carga por los mismos
// handlers que usan las pantallas. Si ya hay empleados no hace nada: para empezar de cero, borrar el archivo de la base.
import { and, eq, isNull } from 'drizzle-orm';
import { asegurarConsumidorFinal, cajaAbrirHandler, loginHandler, runSeed, sembrarImpuestosBase } from '@core/main';
import { fechaDe, diaSemana, sumarDias } from '../../common/horarios';
import type { Tramo } from '../../common/servicios';
import { SEED_AUTH_SERVICIOS } from '../auth/seed';
import * as schema from '../db/schema';
import { categoriaGuardarHandler, empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../ipc/catalogo';
import type { Db } from '../ipc/comun';
import { empleadoGuardarHandler, horarioGuardarHandler, recursoGuardarHandler } from '../ipc/equipo';
import { articuloGuardarHandler, articuloMoverHandler, servicioGuardarInsumosHandler } from '../ipc/stock';
import { turnoClienteNuevoHandler, turnoEstadoHandler, turnoGuardarHandler } from '../ipc/turnos';
import { ventaConfirmarHandler } from '../ipc/venta';
import { checkpointDevDb, closeDevDb, openDevDb } from './db';

const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = true): Tramo => ({ minutos, ocupa_empleado, ocupa_recurso });
const SERVICIOS = [
  { nombre: 'Limpieza facial profunda', categoria: 'Facial', pesos: 28_000, tramos: [T(60)], insumos: [['Gasas', 4], ['Crema de limpieza', 15]] },
  { nombre: 'Peeling químico', categoria: 'Facial', pesos: 35_000, tramos: [T(20), T(15, false), T(15)], insumos: [['Ácido glicólico', 5]] },
  { nombre: 'Radiofrecuencia facial', categoria: 'Facial', pesos: 32_000, tramos: [T(45)], insumos: [] },
  { nombre: 'Masaje descontracturante', categoria: 'Corporal', pesos: 30_000, tramos: [T(60)], insumos: [] },
  { nombre: 'Drenaje linfático', categoria: 'Corporal', pesos: 27_000, tramos: [T(45)], insumos: [] },
] as const;
const CLIENTES = [['Lucía', 'Ferreyra'], ['Marta', 'Quiroga'], ['Sofía', 'Bianchi'], ['Carla', 'Ledesma'], ['Paula', 'Vega'], ['Romina', 'Sosa']] as const;

/** `false` si ya había datos. `ahora` decide qué turnos ya pasaron. */
export function sembrarDemo(db: Db, ahora = new Date()): boolean {
  runSeed(db, SEED_AUTH_SERVICIOS);
  asegurarConsumidorFinal(db);
  sembrarImpuestosBase(db);
  if (db.select({ id: schema.empleado.id }).from(schema.empleado).limit(1).get()) return false;

  // En una instalación real el primer ingreso obliga a cargar mail y contraseña; la demo entra directo.
  const u = schema.usuario;
  db.update(u).set({ email: 'admin@demo.local' }).where(and(eq(u.nombre_usuario, 'admin'), isNull(u.email))).run();
  db.update(u).set({ password_changed_at: ahora }).where(and(eq(u.nombre_usuario, 'admin'), isNull(u.password_changed_at))).run();
  loginHandler(db, { nombreUsuario: 'admin', password: 'admin1234' }); // NOSONAR: credenciales del seed de auth

  const impuesto_id = (impuestosServicioHandler(db).find((x) => x.nombre.includes('21')) ?? impuestosServicioHandler(db)[0]!).id;
  for (const [nombre, tipo] of [['Cabina 1', 'cabina'], ['Cabina 2', 'cabina']] as const) recursoGuardarHandler(db, { nombre, tipo });

  const articulos = new Map(([['Gasas', 'u', null], ['Crema de limpieza', 'g', null], ['Ácido glicólico', 'ml', null], ['Sérum vitamina C', 'u', 24_000], ['Protector solar', 'u', 18_500]] as const)
    .map(([nombre, unidad, pesos]) => {
      const { id } = articuloGuardarHandler(db, { nombre, unidad, stock_minimo: unidad === 'u' ? 5 : 100, venta: pesos ? { precio_centavos: pesos * 100, impuesto_id } : null });
      const cantidad = pesos ? 12 : 500;
      articuloMoverHandler(db, { articulo_id: id, motivo: 'compra', cantidad, costo_total_centavos: cantidad * (pesos ? pesos * 50 : 2_000) });
      return [nombre as string, id];
    }));

  const categorias = new Map(['Facial', 'Corporal'].map((nombre, orden) => [nombre, categoriaGuardarHandler(db, { nombre, orden }).id]));
  const servicios = SERVICIOS.map(({ nombre, categoria, pesos, tramos, insumos }) => {
    const { id } = servicioGuardarHandler(db, {
      nombre, categoria_id: categorias.get(categoria), precio_centavos: pesos * 100, precio_a_confirmar: false, impuesto_id, tipo_recurso: 'cabina', tramos,
    });
    servicioGuardarInsumosHandler(db, { servicio_id: id, insumos: insumos.map(([articulo, cantidad]) => ({ articulo_id: articulos.get(articulo), cantidad })) });
    return { id, pesos };
  });

  const corrido = [1, 2, 3, 4, 5].map((dia_semana) => ({ dia_semana, desde_min: 540, hasta_min: 1080 }));
  const empleados = ([['Ana', 'Molina', '#3b82c4', servicios.slice(0, 3)], ['Eva', 'Torres', '#c4703b', servicios.slice(2)]] as const).map(([nombre, apellido, color, hace]) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido, color, usuario_id: null, comision_pct: 30 });
    horarioGuardarHandler(db, { empleado_id: id, franjas: corrido });
    empleadoGuardarServiciosHandler(db, { empleado_id: id, servicios: hace.map((s) => ({ servicio_id: s.id })) });
    return { id, hace };
  });
  const clientes = CLIENTES.map(([nombre, apellido], i) => turnoClienteNuevoHandler(db, { nombre, apellido, telefono: `11 5555-01${10 + i}` }).id);

  // Dos semanas para atrás y una para adelante, tres turnos por empleado y por día.
  const caja_id = (cajaAbrirHandler(db, { monto_inicial_centavos: 2_000_000 }) as { id: string }).id;
  const hoy = fechaDe(ahora);
  let n = 0;
  for (let d = -14; d <= 7; d++) {
    const fecha = sumarDias(hoy, d);
    if (diaSemana(fecha) % 6 === 0) continue;
    for (const [e, { id: empleado_id, hace }] of empleados.entries()) {
      for (const inicio_min of [570, 690, 870]) {
        const servicio = hace[n % hace.length]!;
        const { id } = turnoGuardarHandler(db, {
          cliente_id: clientes[n % clientes.length], fecha, inicio_min: inicio_min + e * 15, origen: 'agenda', confirmar_superposicion: false,
          servicios: [{ servicio_id: servicio.id, empleado_id }],
        });
        n += 1;
        if (d >= 0) continue;
        if (n % 11 === 0) { turnoEstadoHandler(db, { id, estado: 'ausente' }); continue; }
        if (n % 13 === 0) { turnoEstadoHandler(db, { id, estado: 'cancelado', motivo: 'Avisó que no puede' }); continue; }
        turnoEstadoHandler(db, { id, estado: 'en_atencion' });
        turnoEstadoHandler(db, { id, estado: 'finalizado' });
        ventaConfirmarHandler(db, {
          caja_id, turno_id: id, total_centavos: servicio.pesos * 100, lineas: [{ tipo: 'servicio', turno_servicio_id: lineaDe(db, id) }],
          pagos: [{ medio_pago: n % 2 ? 'efectivo' : 'transferencia', monto_centavos: servicio.pesos * 100 }],
        });
      }
    }
  }
  return true;
}

const lineaDe = (db: Db, turno_id: string) => db.select({ id: schema.turno_servicio.id }).from(schema.turno_servicio).where(eq(schema.turno_servicio.turno_id, turno_id)).get()!.id;

// Solo como CLI (DEV_SEED_CLI=1, lo pone scripts/seed-dev.cjs). No usar `require.main === module`: en el paquete
// de Electron da verdadero y sembraría en cada arranque (ADR-113).
if (process.env['DEV_SEED_CLI'] === '1') {
  const db = openDevDb();
  try {
    console.log(sembrarDemo(db) ? '[seed:dev] listo. Entrá con admin / admin1234.' : '[seed:dev] ya había datos: no se tocó nada.');
    checkpointDevDb();
  } catch (e) {
    console.error(e);
    process.exitCode = 1;
  } finally {
    closeDevDb();
  }
}
