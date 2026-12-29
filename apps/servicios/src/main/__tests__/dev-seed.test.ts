import { afterEach, expect, it } from 'vitest';
import { clearSession, setupDb } from './helpers';
import * as schema from '../db/schema';
import { sembrarDemo } from '../dev-seed/index';
import { ingresosQuery } from '../ipc/reporte';

afterEach(() => clearSession());

it('la demo carga por los handlers reales, deja historia cobrada y no se repite', () => {
  const db = setupDb();
  expect(sembrarDemo(db)).toBe(true);
  const turnos = db.select().from(schema.turno).all();
  expect(new Set(turnos.map((t) => t.estado))).toEqual(new Set(['reservado', 'finalizado', 'ausente', 'cancelado']));
  expect(turnos.filter((t) => t.estado === 'finalizado').every((t) => t.venta_id)).toBe(true);
  const hoy = new Date().toLocaleDateString('sv');
  expect(ingresosQuery(db, { desde: hoy, hasta: hoy }).total_centavos).toBeGreaterThan(0);
  expect(sembrarDemo(db)).toBe(false);
  expect(db.select().from(schema.turno).all()).toHaveLength(turnos.length);
});
