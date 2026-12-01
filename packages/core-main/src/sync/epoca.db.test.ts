import { describe, it, expect, beforeEach } from 'vitest';
import type Database from 'better-sqlite3';
import { instalarTriggersSync, registroSyncCore } from '@core/db';
import * as schema from '@core/db';
import { RUTAS, type CambioEntrante, type CambioRegistrado } from '@core/hub';
import { setupCoreDb, loginAsAdmin, clearSession } from '../testing/helpers';
import { clienteUpsertHandler } from '../index';
import { crearClienteSync, CLAVE_CURSOR, CLAVE_EPOCA } from './cliente';
import type { RespuestaHub, TransporteHub } from './transporte';

// ADR-160 (época del hub), del lado de la caja, contra un hub de prueba: cuándo detecta una restauración, qué reenvía
// y adónde lleva el cursor. La convergencia con un hub real la prueba `restauracion-hub.test.ts` de Retail.
const registro = registroSyncCore();
type Db = ReturnType<typeof setupCoreDb>;

function hubDePrueba() {
  const h = {
    epoca: 'E1',
    cursor: 0,
    cursorAlRestaurar: null as number | null,
    log: [] as CambioRegistrado[],
    repuestos: [] as CambioEntrante[],
    partesReponer: 0,
    bloques: [] as unknown[],
    fallaReponer: false,
    transporte: {
      async pedir(_m: string, ruta: string, cuerpo?: unknown): Promise<RespuestaHub> {
        const resp = (body: Record<string, unknown>): RespuestaHub =>
          ({ status: 200, body: { ...body, hora_hub_ms: Date.now(), epoca: h.epoca }, enviadoMs: Date.now(), recibidoMs: Date.now() });
        if (ruta === RUTAS.estado) return resp({ origin_id: 'C1', cursor: h.cursor, cursor_al_restaurar: h.cursorAlRestaurar });
        if (ruta === RUTAS.reponer) {
          if (h.fallaReponer) throw new Error('HUB_INALCANZABLE: corte');
          const p = cuerpo as { cambios: CambioEntrante[]; inicio?: boolean; fin?: boolean; bloques?: unknown[] };
          if (p.inicio) h.repuestos = [];
          h.repuestos.push(...p.cambios);
          h.partesReponer++;
          if (p.fin && p.bloques) h.bloques = p.bloques;
          return resp({ recibidos: h.repuestos.length, rechazados: [] });
        }
        if (ruta === RUTAS.push) {
          const cambios = (cuerpo as { cambios: CambioEntrante[] }).cambios;
          return resp({ resultados: cambios.map(() => ({ estado: 'aplicado' })) });
        }
        const desde = Number(new URL(ruta, 'https://hub').searchParams.get('desde'));
        const pagina = h.log.filter((c) => c.seq > desde);
        return resp({ cambios: pagina, hasta: pagina.at(-1)?.seq ?? desde, hayMas: false });
      },
      cerrar() {},
    } satisfies TransporteHub,
  };
  return h;
}

const leer = (db: Db, clave: string) =>
  ((db.$client as Database.Database).prepare('select valor from parametros_sistema where clave = ?').get(clave) as { valor: string } | undefined)?.valor;
const escribir = (db: Db, clave: string, valor: string) => (db.$client as Database.Database).prepare(
  "insert into parametros_sistema (clave, valor, tipo, descripcion, actualizado_en) values (?, ?, 'string', '', 0) " +
  'on conflict (clave) do update set valor = excluded.valor',
).run(clave, valor);

describe('época del hub en la caja', () => {
  let db: Db;
  let hub: ReturnType<typeof hubDePrueba>;
  const cliente = (extra: Partial<Parameters<typeof crearClienteSync>[1]> = {}) =>
    crearClienteSync(db, { schema, registro, transporte: hub.transporte, ...extra });

  beforeEach(() => {
    db = setupCoreDb();
    clearSession();
    loginAsAdmin(db);
    instalarTriggersSync(db.$client as Database.Database, schema, registro);
    clienteUpsertHandler(db, { tipo_documento: 'DNI', numero_documento: '30111222', nombre: 'Ana', apellido: 'Prueba', condicion_fiscal: 'Consumidor Final' });
    hub = hubDePrueba();
  });

  it('la primera época que ve se guarda sin reenviar nada si el hub no está detrás de la caja', async () => {
    escribir(db, CLAVE_CURSOR, '5');
    hub.cursor = 9;
    const c = cliente();
    await c.sincronizar();
    await c.sincronizar();
    expect(leer(db, CLAVE_EPOCA)).toBe('E1');
    expect(hub.partesReponer).toBe(0);
    expect(c.estado().ultimaRecuperacionMs).toBeNull();
  });

  it('la primera época que ve, con el hub detrás de la caja (se restauró antes de actualizarla): reenvía', async () => {
    escribir(db, CLAVE_CURSOR, '40');
    hub.cursor = 12;
    hub.cursorAlRestaurar = 12;
    const c = cliente();
    await c.sincronizar();
    await c.sincronizar(); // la segunda operación ve la época sin guardar y recupera
    expect(hub.repuestos.some((x) => x.tabla === 'cliente')).toBe(true);
    expect(leer(db, CLAVE_CURSOR)).toBe('12');
    expect(leer(db, CLAVE_EPOCA)).toBe('E1');
  });

  it('otra época: corta el pull, reenvía en partes con los bloques, lleva el cursor a la copia y sigue', async () => {
    escribir(db, CLAVE_EPOCA, 'E0');
    escribir(db, CLAVE_CURSOR, '30');
    hub.epoca = 'E1';
    hub.cursorAlRestaurar = 20;
    hub.log = [{ seq: 21, tabla: 'marca_inexistente', fila_id: 'x', version: 1, origin_id: 'C2', updated_at: 1, fila: {} }];
    const bloques = [{ serie: 'sku', desde: 500, hasta: 999 }];
    const c = cliente({ tamParteReponer: 1, bloquesVigentes: () => bloques });
    await c.pull();
    expect(hub.partesReponer).toBe(hub.repuestos.length);
    expect(hub.partesReponer).toBeGreaterThan(1);
    expect(hub.repuestos.every((x) => typeof x.fila['origin_id'] === 'string')).toBe(true);
    expect(hub.bloques).toEqual(bloques);
    // Bajó desde la copia (el 21 es nuevo), no desde su cursor viejo.
    expect(leer(db, CLAVE_CURSOR)).toBe('21');
    expect(leer(db, CLAVE_EPOCA)).toBe('E1');
    expect(c.estado()).toMatchObject({ recuperandoHub: false, ultimoError: null });
    expect(c.estado().ultimaRecuperacionMs).not.toBeNull();
  });

  it('si la recuperación se corta, no guarda la época y la repite entera en la próxima operación', async () => {
    escribir(db, CLAVE_EPOCA, 'E0');
    escribir(db, CLAVE_CURSOR, '30');
    hub.cursorAlRestaurar = 20;
    hub.fallaReponer = true;
    const c = cliente();
    await expect(c.pull()).rejects.toThrow('HUB_INALCANZABLE');
    expect(leer(db, CLAVE_EPOCA)).toBe('E0');
    expect(leer(db, CLAVE_CURSOR)).toBe('30');
    hub.fallaReponer = false;
    await c.pull();
    expect(leer(db, CLAVE_EPOCA)).toBe('E1');
    expect(leer(db, CLAVE_CURSOR)).toBe('20');
  });
});
