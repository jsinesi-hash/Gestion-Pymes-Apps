import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { sembrarImpuestosBase } from '@core/main';
import { diferenciasDeCostoPromedio, diferenciasDeStock } from '@core/stock';
import * as schema from '../../db/schema';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import { impuestosServicioHandler, servicioActivarHandler, servicioGuardarHandler } from '../catalogo';
import {
  articuloActivarHandler, articuloGuardarHandler, articuloListHandler, articuloMoverHandler, articuloMovimientosHandler,
  servicioGuardarInsumosHandler, servicioInsumosHandler,
} from '../stock';

let db: ReturnType<typeof setupDb>;
let impuesto_id: string;
const CREMA = { nombre: 'Crema hidratante', unidad: 'ml', stock_minimo: 100, venta: null };
const crear = (cambios: Record<string, unknown> = {}) => articuloGuardarHandler(db, { ...CREMA, ...cambios }).id;
const ver = (id: string) => articuloListHandler(db).find((x) => x.id === id)!;
const mover = (articulo_id: string, motivo: string, cantidad: number, mas: Record<string, unknown> = {}) =>
  articuloMoverHandler(db, { articulo_id, motivo, cantidad, ...mas });
const servicio = (nombre: string) => servicioGuardarHandler(db, {
  nombre, categoria_id: null, precio_centavos: 100_00, precio_a_confirmar: false, impuesto_id, tipo_recurso: null,
  tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
}).id;

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  impuesto_id = impuestosServicioHandler(db)[0]!.id;
});
afterEach(() => clearSession());

describe('artículos', () => {
  it('un insumo nace sin stock ni precio; al ponerlo a la venta guarda precio e impuesto', () => {
    const id = crear();
    expect(ver(id)).toMatchObject({ nombre: 'Crema hidratante', unidad: 'ml', stock: 0, stock_minimo: 100, falta: true, venta: null, activo: true });
    articuloGuardarHandler(db, { ...CREMA, id, venta: { precio_centavos: 1_500_000, impuesto_id } });
    expect(ver(id).venta).toEqual({ precio_centavos: 1_500_000, impuesto_id });
  });

  it('sacarlo de la venta y volver a ponerlo usa la misma fila de precio', () => {
    const venta = { precio_centavos: 1_500_000, impuesto_id };
    const id = crear({ venta });
    articuloGuardarHandler(db, { ...CREMA, id, venta: null });
    expect(ver(id).venta).toBeNull();
    articuloGuardarHandler(db, { ...CREMA, id, venta: { ...venta, precio_centavos: 1_800_000 } });
    expect(ver(id).venta).toEqual({ ...venta, precio_centavos: 1_800_000 });
    expect(db.select().from(schema.articulo_venta).all()).toHaveLength(1);
  });

  it('no repite nombre entre los activos y un error no deja nada a medias', () => {
    crear();
    expect(() => crear({ nombre: 'CREMA hidratante' })).toThrow('ARTICULO_REPETIDO');
    expect(() => crear({ nombre: 'Sérum', venta: { precio_centavos: 0, impuesto_id } })).toThrow('VALIDATION:precio_centavos');
    expect(() => crear({ nombre: 'Sérum', venta: { precio_centavos: 100, impuesto_id: 'no-existe' } })).toThrow('NOT_FOUND');
    expect(articuloListHandler(db)).toHaveLength(1);
  });

  it('baja y reactivación, sin pisar un nombre que se volvió a usar', () => {
    const id = crear();
    articuloActivarHandler(db, { id, activo: false });
    expect(ver(id).activo).toBe(false);
    expect(() => mover(id, 'compra', 10)).toThrow('ARTICULO_INACTIVO');
    crear();
    expect(() => articuloActivarHandler(db, { id, activo: true })).toThrow('ARTICULO_REPETIDO');
  });
});

describe('movimientos', () => {
  it('la entrada reparte el total pagado y promedia el costo; sin costo no lo cambia', () => {
    const id = crear();
    mover(id, 'compra', 250, { costo_total_centavos: 2_000_000 });
    expect(ver(id)).toMatchObject({ stock: 250, costo_promedio_centavos: 8000, falta: false });
    mover(id, 'compra', 250, { costo_total_centavos: 3_000_000 });
    expect(ver(id)).toMatchObject({ stock: 500, costo_promedio_centavos: 10_000 });
    mover(id, 'compra', 100);
    expect(ver(id)).toMatchObject({ stock: 600, costo_promedio_centavos: 10_000 });
  });

  it('el conteo recibe lo contado y la rotura, lo perdido; todo cuadra con el libro', () => {
    const id = crear();
    mover(id, 'compra', 0.3);
    mover(id, 'conteo', 0.7, { observaciones: 'Había otro pote' });
    mover(id, 'merma', 0.2);
    expect(ver(id).stock).toBeCloseTo(0.5, 6);
    expect(articuloMovimientosHandler(db, { articulo_id: id }).map((m) => m.motivo)).toEqual(['merma', 'conteo', 'compra', 'inicial']);
    expect(diferenciasDeStock(db)).toEqual([]);
    expect(diferenciasDeCostoPromedio(db)).toEqual([]);
  });

  it('no se rompe más de lo que hay, y las cantidades tienen que ser positivas', () => {
    const id = crear();
    mover(id, 'compra', 5);
    expect(() => mover(id, 'merma', 6)).toThrow('STOCK_INSUFICIENTE:Crema hidratante');
    expect(() => mover(id, 'compra', -1)).toThrow('VALIDATION:cantidad');
    expect(() => mover(id, 'merma', 0)).toThrow('VALIDATION:cantidad');
    mover(id, 'conteo', 0);
    expect(ver(id).stock).toBe(0);
  });

  it('se puede cargar una entrada con el stock en negativo (lo deja así un insumo usado sin stock)', () => {
    const id = crear();
    db.update(schema.existencia_articulo).set({ stock: -10 }).where(eq(schema.existencia_articulo.articulo_id, id)).run();
    mover(id, 'compra', 4);
    expect(ver(id).stock).toBe(-6);
  });
});

describe('insumos de un servicio', () => {
  it('reemplaza la lista y reutiliza la fila del que vuelve', () => {
    const s = servicio('Limpieza facial');
    const [crema, gasa] = [crear(), crear({ nombre: 'Gasa', unidad: 'u' })];
    servicioGuardarInsumosHandler(db, { servicio_id: s, insumos: [{ articulo_id: crema, cantidad: 5 }, { articulo_id: gasa, cantidad: 2 }] });
    servicioGuardarInsumosHandler(db, { servicio_id: s, insumos: [{ articulo_id: gasa, cantidad: 3 }] });
    expect(servicioInsumosHandler(db, { servicio_id: s }).insumos).toEqual([{ articulo_id: gasa, cantidad: 3 }]);
    servicioGuardarInsumosHandler(db, { servicio_id: s, insumos: [{ articulo_id: crema, cantidad: 7 }] });
    expect(servicioInsumosHandler(db, { servicio_id: s }).insumos).toEqual([{ articulo_id: crema, cantidad: 7 }]);
    expect(db.select().from(schema.servicio_insumo).all()).toHaveLength(2);
  });

  it('rechaza repetidos, cantidades en cero y artículos dados de baja', () => {
    const s = servicio('Limpieza facial');
    const crema = crear();
    const guardar = (...insumos: unknown[]) => () => servicioGuardarInsumosHandler(db, { servicio_id: s, insumos });
    expect(guardar({ articulo_id: crema, cantidad: 1 }, { articulo_id: crema, cantidad: 2 })).toThrow('INSUMO_REPETIDO');
    expect(guardar({ articulo_id: crema, cantidad: 0 })).toThrow('VALIDATION:cantidad');
    articuloActivarHandler(db, { id: crema, activo: false });
    expect(guardar({ articulo_id: crema, cantidad: 1 })).toThrow('ARTICULO_INACTIVO');
    expect(servicioInsumosHandler(db, { servicio_id: s })).toEqual({ insumos: [], articulos: [] });
  });

  it('un artículo que usa un servicio activo no se da de baja; si el servicio está de baja, sale de su lista', () => {
    const s = servicio('Limpieza facial');
    const crema = crear();
    servicioGuardarInsumosHandler(db, { servicio_id: s, insumos: [{ articulo_id: crema, cantidad: 5 }] });
    expect(() => articuloActivarHandler(db, { id: crema, activo: false })).toThrow('ARTICULO_EN_USO:Limpieza facial');
    servicioActivarHandler(db, { id: s, activo: false });
    articuloActivarHandler(db, { id: crema, activo: false });
    expect(servicioInsumosHandler(db, { servicio_id: s }).insumos).toEqual([]);
  });
});
