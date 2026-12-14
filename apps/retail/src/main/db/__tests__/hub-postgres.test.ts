import { describe, it, expect } from 'vitest';
import Database from 'better-sqlite3';
import path from 'node:path';
import { eq, is } from 'drizzle-orm';
import { getTableConfig, SQLiteTable } from 'drizzle-orm/sqlite-core';
import { PGlite } from '@electric-sql/pglite';
import { columnasQueNoViajan, instalarTriggersSync } from '@core/db';
import { abrirAlmacenHub, abrirAlmacenHubPostgres, clienteSobreConexion, indicesDeMigraciones, type CambioEntrante } from '@core/hub';
import { cajaAbrirHandler } from '@core/main';
import * as schema from '../schema';
import { registroSyncRetail } from '../registro-sync';
import { setupDb, loginAsAdmin, clearSession, createTestDb } from '../../ipc/__tests__/helpers';
import { runCatalogSeed } from '../../catalog/seed';
import { categoriaCreateHandler } from '../../ipc/categoria';
import { productoCreateHandler } from '../../ipc/producto';
import { stockEntradaHandler } from '../../ipc/stock';
import { ventaConfirmarHandler } from '../../ipc/venta';

// F4 PR2 (ADR-161): el hub en Postgres con el esquema real de Retail. Las mismas filas (la semilla de una terminal
// y sus cambios del día) aplicadas a un hub SQLite y a uno Postgres dejan las dos bases iguales, tabla por tabla, tal
// como las ve una caja; y los índices que el hub en Postgres lee de las migraciones son los de la base migrada.
const registro = registroSyncRetail();
const MIGRACIONES = path.resolve(__dirname, '../migrations');
const CF_ID = 'cf000000-0000-0000-0000-000000000001';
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

describe('hub en Postgres con el esquema de Retail', () => {
  it('los índices que lee de las migraciones son los de la base migrada', () => {
    const sqlite = createTestDb().$client as Database.Database;
    const hub = new Set(tablasSync);
    const enBase = (sqlite.prepare("select name, tbl_name from sqlite_master where type = 'index' and sql is not null").all() as { name: string; tbl_name: string }[])
      .filter((i) => hub.has(i.tbl_name)).map((i) => i.name).sort();
    const deMigraciones = indicesDeMigraciones(MIGRACIONES).filter((i) => hub.has(i.tabla)).map((i) => i.nombre).sort();
    expect(deMigraciones.length).toBeGreaterThan(0);
    expect(deMigraciones).toEqual(enBase);
  });

  it('semilla y cambios del día: el hub en Postgres queda igual que el hub en SQLite', async () => {
    const db = setupDb();
    runCatalogSeed(db);
    clearSession();
    loginAsAdmin(db);
    const terminal = db.$client as Database.Database;
    const imp = db.select().from(schema.impuesto).where(eq(schema.impuesto.predeterminado, true)).get()!;
    productoCreateHandler(db, {
      nombre_corto: 'Pinza', categoria_id: categoriaCreateHandler(db, { nombre: 'Herramientas' }).id,
      impuesto_id: imp.id, unidad_venta: 'u', precio_venta_lista_centavos: 90000, stock_inicial: { cantidad: 4, costo_centavos: 45000 },
    });
    const lote1 = semilla(terminal);

    instalarTriggersSync(terminal, schema, registro);
    const prod = productoCreateHandler(db, {
      nombre_corto: 'Tornillo', categoria_id: categoriaCreateHandler(db, { nombre: 'Fijaciones' }).id, impuesto_id: imp.id, unidad_venta: 'u',
      precio_venta_lista_centavos: 100000, stock_inicial: { cantidad: 10, costo_centavos: 10000 },
    });
    stockEntradaHandler(db, { producto_id: prod.id, cantidad: 5, costo_unitario_centavos: 13000 });
    const caja = cajaAbrirHandler(db, { monto_inicial_centavos: 0 });
    ventaConfirmarHandler(db, {
      caja_id: caja.id, cliente_id: CF_ID,
      lineas: [{ producto_id: prod.id, descripcion: 'Tornillo', cantidad: 2, precio_unitario_centavos: 100000, descuento_linea: 0, alicuota_iva: 21, subtotal_centavos: 200000 }],
      descuento_global: 0, subtotal_centavos: 200000, importe_iva_centavos: 34711, total_centavos: 200000, ajuste_redondeo_centavos: 0,
      pagos: [{ medio_pago: 'efectivo', monto_centavos: 200000 }],
    });
    const lote2 = (terminal.prepare('select tabla, fila from sync_outbox order by seq').all() as { tabla: string; fila: string }[])
      .map((o) => ({ tabla: o.tabla, fila: JSON.parse(o.fila) as Record<string, unknown> }));

    const enSqlite = abrirAlmacenHub(new Database(':memory:'), { schema, registro, migracionesApp: MIGRACIONES });
    const pg = new PGlite();
    try {
      const enPostgres = await abrirAlmacenHubPostgres(clienteSobreConexion(pg), { schema, registro, migracionesApp: MIGRACIONES });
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
      // Y el pull da lo mismo: la caja no distingue un hub del otro.
      expect((await enPostgres.cambiosDesde(0, 5000)).cambios).toEqual(enSqlite.cambiosDesde(0, 5000).cambios);
    } finally {
      await pg.close();
    }
  });
});
