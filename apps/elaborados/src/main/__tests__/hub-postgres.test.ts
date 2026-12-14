import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import { is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { PGlite } from '@electric-sql/pglite';
import { columnasQueNoViajan, instalarTriggersSync } from '@core/db';
import { abrirAlmacenHub, abrirAlmacenHubPostgres, clienteSobreConexion, indicesDeMigraciones, type CambioEntrante } from '@core/hub';
import { cajaAbrirHandler } from '@core/main';
import * as schema from '../db/schema';
import { registroSyncElaborados } from '../db/registro-sync';
import { setupDb, loginAsAdmin, clearSession, createTestDb, MIGRATIONS_DIR } from './helpers';
import { CONSUMIDOR_FINAL_ID } from '../catalog/seed';
import { catalogo } from '../ipc/__tests__/ventaFixtures';
import { ventaConfirmarHandler } from '../ipc/venta';

// F4 PR2 (ADR-161): el hub en Postgres con el esquema real de Elaborados. Las mismas filas aplicadas a un hub SQLite y
// a uno Postgres dejan las dos bases iguales tal como las ve una caja; los índices salen de las migraciones.
const registro = registroSyncElaborados();
const tablasSync = Object.entries(registro).filter(([, e]) => e.tipo !== 'local').map(([t]) => t).sort();
const COLUMNAS = new Map(Object.values(schema).filter((v) => is(v, SQLiteTable))
  .map((v) => getTableConfig(v as SQLiteTable)).map((c) => [c.name, c.columns.map((col) => col.name)]));

function semilla(sqlite: Database.Database): CambioEntrante[] {
  return tablasSync.flatMap((t) => {
    const cols = COLUMNAS.get(t)!.filter((c) => !columnasQueNoViajan(registro[t]!).has(c) && c !== 'sync_state');
    const filas = sqlite.prepare(`select ${cols.map((c) => `"${c}"`).join(', ')} from "${t}" order by id`).all() as Record<string, unknown>[];
    return filas.map((fila) => ({ tabla: t, fila }));
  });
}

describe('hub en Postgres con el esquema de Elaborados', () => {
  it('los índices que lee de las migraciones son los de la base migrada', () => {
    const sqlite = createTestDb().$client as Database.Database;
    const hub = new Set(tablasSync);
    const enBase = (sqlite.prepare("select name, tbl_name from sqlite_master where type = 'index' and sql is not null").all() as { name: string; tbl_name: string }[])
      .filter((i) => hub.has(i.tbl_name)).map((i) => i.name).sort();
    expect(indicesDeMigraciones(MIGRATIONS_DIR).filter((i) => hub.has(i.tabla)).map((i) => i.nombre).sort()).toEqual(enBase);
  });

  it('semilla y una venta: el hub en Postgres queda igual que el hub en SQLite', async () => {
    const db = setupDb();
    clearSession();
    loginAsAdmin(db);
    const terminal = db.$client as Database.Database;
    const c = catalogo(db);
    const lote1 = semilla(terminal);
    instalarTriggersSync(terminal, schema, registro);
    const caja = cajaAbrirHandler(db, { monto_inicial_centavos: 0 });
    ventaConfirmarHandler(db, {
      caja_id: caja.id, cliente_id: CONSUMIDOR_FINAL_ID,
      lineas: [{ producto_venta_id: c.palito.id, cantidad: 2 }],
      pagos: [{ medio_pago: 'efectivo', monto_centavos: 200000 }],
    });
    const lote2 = (terminal.prepare('select tabla, fila from sync_outbox order by seq').all() as { tabla: string; fila: string }[])
      .map((o) => ({ tabla: o.tabla, fila: JSON.parse(o.fila) as Record<string, unknown> }));

    const enSqlite = abrirAlmacenHub(new Database(':memory:'), { schema, registro, migracionesApp: MIGRATIONS_DIR });
    const pg = new PGlite();
    try {
      const enPostgres = await abrirAlmacenHubPostgres(clienteSobreConexion(pg), { schema, registro, migracionesApp: MIGRATIONS_DIR });
      for (const lote of [lote1, lote2]) {
        const rS = enSqlite.aplicarLote('C1', lote);
        const rP = await enPostgres.aplicarLote('C1', lote);
        expect(rP.filter((r) => r.estado !== 'aplicado'), JSON.stringify(await enPostgres.conflictos())).toEqual([]);
        expect(rP.map((r) => r.estado)).toEqual(rS.map((r) => r.estado));
      }
      const sS = enSqlite.snapshot();
      const sP = await enPostgres.snapshot();
      expect(sP.cursor).toBe(sS.cursor);
      const porTabla = new Map(sP.tablas.map((t) => [t.tabla, t.filas]));
      for (const t of sS.tablas) expect(porTabla.get(t.tabla), t.tabla).toEqual(t.filas);
      expect((await enPostgres.cambiosDesde(0, 5000)).cambios).toEqual(enSqlite.cambiosDesde(0, 5000).cambios);
    } finally {
      await pg.close();
    }
  });
});
