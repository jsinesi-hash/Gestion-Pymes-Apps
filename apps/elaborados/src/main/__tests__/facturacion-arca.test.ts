import { describe, it, expect } from 'vitest';
import fs from 'node:fs';
import path from 'node:path';
import Database from 'better-sqlite3';
import { instalarTriggersSync } from '@core/db';
import { abrirAlmacenHub, type CambioEntrante } from '@core/hub';
import { CLAVES_NEGOCIO_CORE, escribirParametro, leerFlag, leerParametro } from '@core/main';
import { createTestDb } from './helpers';
import * as schema from '../db/schema';
import { registroSyncElaborados } from '../db/registro-sync';

// R2 PR1 (ADR-162): datos de la facturación con ARCA. Aditivo y sin efecto visible: el flag nace apagado.
const MIGRACIONES = path.resolve(__dirname, '../db/migrations');
const TAG = '0023_adr162_facturacion_arca';
const registro = registroSyncElaborados();
const CLAVES_ARCA = CLAVES_NEGOCIO_CORE.filter((c) => c.startsWith('arca_'));

const sentencias = () => fs.readFileSync(path.join(MIGRACIONES, `${TAG}.sql`), 'utf8').split('--> statement-breakpoint');
/** Las sentencias que siembran configuración: lo que vuelve a correr en una caja que se actualiza. */
const siembra = () => sentencias().filter((s) => /INTO `(configuracion_negocio|sync_aplicando)`|FROM `sync_aplicando`/.test(s));

describe('facturación con ARCA: datos (elaborados)', () => {
  it('el flag, el punto de venta y el ambiente son de la terminal; el flag nace apagado', () => {
    const db = createTestDb();
    expect(leerFlag(db, 'facturacion_arca_habilitada')).toBe(false);
    const local = db.$client.prepare("select clave, valor from parametros_sistema where clave like 'arca_%' or clave = 'facturacion_arca_habilitada' order by clave").all();
    expect(local).toEqual([
      { clave: 'arca_ambiente', valor: 'homologacion' },
      { clave: 'arca_formato_impresion', valor: 'rollo' },
      { clave: 'arca_punto_venta', valor: '' },
      { clave: 'facturacion_arca_habilitada', valor: 'false' },
    ]);
  });

  it('los datos del emisor son del negocio y nacen vacíos', () => {
    const db = createTestDb();
    expect(CLAVES_ARCA).toHaveLength(7);
    for (const c of CLAVES_ARCA) expect(leerParametro(db, c), c).toBe('');
  });

  it('un ticket interno se guarda igual que antes: las columnas fiscales quedan en null', () => {
    const { $client: sqlite } = createTestDb();
    sqlite.prepare("insert into comprobante (id, tipo, fecha_emision, origin_id, updated_at) values ('c1', 'ticket_interno', 1, 'C1', 1)").run();
    expect(sqlite.prepare("select cbte_tipo, ambiente, doc_tipo, doc_numero, receptor_nombre, receptor_domicilio, condicion_iva_receptor, importe_no_gravado_centavos, importe_exento_centavos, observaciones_arca, motivo from comprobante where id = 'c1'").get())
      .toEqual({
        cbte_tipo: null, ambiente: null, doc_tipo: null, doc_numero: null, receptor_nombre: null, receptor_domicilio: null,
        condicion_iva_receptor: null, importe_no_gravado_centavos: null, importe_exento_centavos: null, observaciones_arca: null, motivo: null,
      });
  });

  it('un comprobante no puede tener dos veces la misma alícuota (10022)', () => {
    const { $client: sqlite } = createTestDb();
    sqlite.prepare("insert into comprobante (id, tipo, fecha_emision, origin_id, updated_at) values ('c1', 'factura_b', 1, 'C1', 1)").run();
    const alta = sqlite.prepare("insert into comprobante_iva (id, comprobante_id, alicuota_id, base_centavos, importe_centavos, origin_id, updated_at) values (?, 'c1', 5, 10000, 2100, 'C1', 1)");
    alta.run('i1');
    expect(() => alta.run('i2')).toThrow(/UNIQUE/);
  });

  it('una caja que se actualiza después no pisa los datos del emisor ya cargados', () => {
    const sqliteHub = new Database(':memory:');
    const hub = abrirAlmacenHub(sqliteHub, { schema, registro, migracionesApp: MIGRACIONES });
    const cambios = (s: Database.Database): CambioEntrante[] =>
      (s.prepare('select tabla, fila from sync_outbox order by seq').all() as { tabla: string; fila: string }[])
        .map((o) => ({ tabla: o.tabla, fila: JSON.parse(o.fila) as Record<string, unknown> }));

    // C1 ya se actualizó y cargó el CUIT.
    const c1 = createTestDb();
    instalarTriggersSync(c1.$client as Database.Database, schema, registro);
    escribirParametro(c1, 'arca_cuit', '30123456789', 'u1');
    const deC1 = cambios(c1.$client as Database.Database);
    expect(deC1).toHaveLength(1);
    hub.aplicarLote('C1', deC1);

    // C2 se actualiza más tarde, con los triggers de captura ya instalados desde antes.
    const c2 = createTestDb().$client as Database.Database;
    c2.exec('DROP TRIGGER IF EXISTS "sync_del_configuracion_negocio"');
    c2.exec("DELETE FROM configuracion_negocio WHERE id LIKE 'arca_%'");
    instalarTriggersSync(c2, schema, registro);
    expect(siembra().length).toBeGreaterThanOrEqual(3);
    for (const s of siembra()) c2.exec(s);

    expect(c2.prepare("select count(*) n from configuracion_negocio where id like 'arca_%'").get()).toEqual({ n: CLAVES_ARCA.length });
    expect(cambios(c2)).toEqual([]);
    expect(c2.prepare('select count(*) n from sync_aplicando').get()).toEqual({ n: 0 }); // la captura queda encendida
    expect(sqliteHub.prepare("select valor from configuracion_negocio where id = 'arca_cuit'").get()).toEqual({ valor: '30123456789' });
  });
});
