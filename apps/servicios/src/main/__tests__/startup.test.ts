import { describe, it, expect } from 'vitest';
import path from 'node:path';
import * as schema from '../db/schema';
import { runStartup } from '../startup';
import { createTestDb } from './helpers';

const GEO = path.resolve(__dirname, '../../../../../packages/core-main/geo-cache');

describe('primer arranque', () => {
  it('deja roles, admin, Consumidor Final, impuestos y localidades, y repetirlo no duplica nada', async () => {
    const db = createTestDb();
    const opts = { skipBackup: true, skipMigrations: true, geoCache: GEO };
    const contar = () => ({
      roles: db.select().from(schema.rol).all().map((r) => r.nombre).sort(),
      usuarios: db.select().from(schema.usuario).all().length,
      clientes: db.select().from(schema.cliente).all().length,
      impuestos: db.select().from(schema.impuesto).all().length,
      localidades: db.select().from(schema.localidad).all().length,
    });
    await runStartup(db, opts);
    const primera = contar();
    expect(primera).toMatchObject({ roles: ['OPERADOR', 'PROFESIONAL', 'SUPERVISOR'], usuarios: 1, clientes: 1, impuestos: 3 });
    expect(primera.localidades).toBeGreaterThan(1000);
    await runStartup(db, opts);
    expect(contar()).toEqual(primera);
  });
});
