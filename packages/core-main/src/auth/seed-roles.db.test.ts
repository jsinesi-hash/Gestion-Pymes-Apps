import { describe, it, expect } from 'vitest';
import { and, eq, isNull } from 'drizzle-orm';
import * as schema from '@core/db';
import { setupCoreDb } from '../testing/helpers';
import { runSeed } from './seed';

const OPTS = {
  permisos: [{ codigo: 'agenda.ver_propia', modulo: 'agenda' }],
  operador: [],
  roles: [{ nombre: 'PROFESIONAL', permisos: ['agenda.ver_propia'] }],
} as const;

const permisosDe = (db: ReturnType<typeof setupCoreDb>, rol: string) =>
  db.select({ codigo: schema.permiso.codigo }).from(schema.rol_permiso)
    .innerJoin(schema.rol, eq(schema.rol.id, schema.rol_permiso.rol_id))
    .innerJoin(schema.permiso, eq(schema.permiso.id, schema.rol_permiso.permiso_id))
    .where(and(eq(schema.rol.nombre, rol), isNull(schema.rol_permiso.deleted_at))).all().map((f) => f.codigo);

describe('runSeed: roles de fábrica de la app (ADR-163)', () => {
  it('crea el rol con sus permisos y nada más, también si la base ya tenía roles', () => {
    const db = setupCoreDb(); // ya sembrada con OPERADOR y SUPERVISOR
    runSeed(db, OPTS);
    expect(permisosDe(db, 'PROFESIONAL')).toEqual(['agenda.ver_propia']);
    expect(permisosDe(db, 'SUPERVISOR')).toContain('agenda.ver_propia');
    expect(permisosDe(db, 'OPERADOR')).not.toContain('agenda.ver_propia');
  });

  it('no lo duplica en cada arranque', () => {
    const db = setupCoreDb();
    runSeed(db, OPTS);
    runSeed(db, OPTS);
    expect(db.select().from(schema.rol).where(eq(schema.rol.nombre, 'PROFESIONAL')).all()).toHaveLength(1);
    expect(permisosDe(db, 'PROFESIONAL')).toHaveLength(1);
  });

  it('un permiso que el administrador le quitó no vuelve al reiniciar', () => {
    const db = setupCoreDb();
    runSeed(db, OPTS);
    const rol = db.select().from(schema.rol).where(eq(schema.rol.nombre, 'PROFESIONAL')).get()!;
    const permiso = db.select().from(schema.permiso).where(eq(schema.permiso.codigo, 'agenda.ver_propia')).get()!;
    const now = new Date();
    db.update(schema.rol_permiso).set({ deleted_at: now }).where(eq(schema.rol_permiso.rol_id, rol.id)).run();
    db.insert(schema.rol_permiso_override).values({
      id: 'ov', rol_id: rol.id, permiso_id: permiso.id, otorgado: false,
      fecha_actualizacion: now, version: 1, origin_id: 'test', sync_state: 'pending', updated_at: now,
    }).run();
    runSeed(db, OPTS);
    expect(permisosDe(db, 'PROFESIONAL')).toEqual([]);
  });

  it('sin roles extra, todo sigue como antes', () => {
    const db = setupCoreDb();
    runSeed(db, { permisos: [], operador: [] });
    expect(db.select().from(schema.rol).all().map((r) => r.nombre).sort()).toEqual(['OPERADOR', 'SUPERVISOR']);
  });
});
