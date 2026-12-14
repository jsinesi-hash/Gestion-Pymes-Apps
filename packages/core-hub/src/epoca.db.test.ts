import { describe, it, expect, beforeEach } from 'vitest';
import Database from 'better-sqlite3';
import path from 'node:path';
import { abrirAlmacenHub, type AlmacenHubSqlite } from './almacen';
import { esquemaPrueba, registroPrueba } from './__fixtures__/esquema';

// ADR-160 (época del hub): la base del hub tiene una época que cambia al restaurar una copia. Las cajas la
// comparan con la que guardaron y, si cambió, reenvían lo que tienen por `reponerLote`, que aplica cada fila
// con su propia caja de origen y su versión, y sin anotar conflictos por versiones viejas.
const MIGRACIONES = path.resolve(__dirname, '__fixtures__/migraciones');
const abrir = (sqlite: Database.Database) => abrirAlmacenHub(sqlite, { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES });

function marca(id: string, nombre: string, version: number, updated_at: number, origin_id = 'C1') {
  return { tabla: 'marca', fila: { id, nombre, activo: 1, version, origin_id, sync_state: 'pending', updated_at } };
}
function articulo(id: string, marca_id: string, origin_id = 'C1') {
  return { tabla: 'articulo', fila: { id, marca_id, nombre: `Art ${id}`, version: 1, origin_id, sync_state: 'pending', updated_at: 100 } };
}
function movimiento(id: string, articulo_id: string, cantidad: number, origin_id = 'C1') {
  return { tabla: 'movimiento', fila: { id, articulo_id, cantidad, version: 1, origin_id, sync_state: 'pending', updated_at: 100 } };
}

describe('época del hub', () => {
  it('la base nueva tiene una época sin restauración, y reabrirla la conserva', () => {
    const sqlite = new Database(':memory:');
    const e = abrir(sqlite).epoca();
    expect(e.epoca).toMatch(/^[0-9a-f-]{36}$/);
    expect(e.cursor_al_restaurar).toBeNull();
    expect(abrir(sqlite).epoca()).toEqual(e);
  });

  it('nuevaEpoca cambia la época y guarda hasta dónde llegaba la copia', () => {
    const sqlite = new Database(':memory:');
    const hub = abrir(sqlite);
    const antes = hub.epoca();
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), marca('m2', 'Bahco', 1, 100)]);
    const despues = hub.nuevaEpoca(1_800_000_000_000);
    expect(despues.epoca).not.toBe(antes.epoca);
    expect(despues).toMatchObject({ desde_ms: 1_800_000_000_000, cursor_al_restaurar: 2 });
    expect(abrir(sqlite).epoca()).toEqual(despues);
  });
});

describe('reponerLote', () => {
  let sqlite: Database.Database;
  let hub: AlmacenHubSqlite;
  beforeEach(() => {
    sqlite = new Database(':memory:');
    hub = abrir(sqlite);
  });
  const fila = (tabla: string, id: string) => sqlite.prepare(`select * from "${tabla}" where id = ?`).get(id) as Record<string, unknown> | undefined;
  const origenDelUltimoCambio = (id: string) =>
    (sqlite.prepare('select origin_id from hub_cambio where fila_id = ? order by seq desc limit 1').get(id) as { origin_id: string }).origin_id;

  it('una fila que el hub no tiene entra con la caja de origen de la fila, no con la que la reenvía', () => {
    const [r] = hub.reponerLote([marca('m1', 'Stanley', 3, 100, 'C2')]);
    expect(r).toMatchObject({ estado: 'aplicado', seq: 1 });
    expect(fila('marca', 'm1')).toMatchObject({ nombre: 'Stanley', version: 3, origin_id: 'C2' });
    expect(origenDelUltimoCambio('m1')).toBe('C2');
  });

  it('una fila igual a la del hub no es un cambio', () => {
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]);
    hub.reponerLote([marca('m1', 'Stanley', 1, 100)]);
    expect(hub.ultimoCursor()).toBe(1);
    expect(hub.conflictos()).toEqual([]);
  });

  it('una versión más vieja que la del hub pierde sin anotar conflicto ni reemitir', () => {
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]);
    hub.aplicarLote('C1', [marca('m1', 'Stanley Tools', 2, 200)]);
    const [r] = hub.reponerLote([marca('m1', 'Stanley', 1, 100, 'C2')]);
    expect(r).toEqual({ estado: 'perdio' });
    expect(fila('marca', 'm1')).toMatchObject({ nombre: 'Stanley Tools' });
    expect(hub.conflictos()).toEqual([]);
    expect(hub.ultimoCursor()).toBe(2);
  });

  it('una versión más nueva gana aunque venga de otra caja, sin anotar conflicto', () => {
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]);
    const [r] = hub.reponerLote([marca('m1', 'Stanley Tools', 2, 50, 'C2')]);
    expect(r).toMatchObject({ estado: 'aplicado' });
    expect(fila('marca', 'm1')).toMatchObject({ nombre: 'Stanley Tools', version: 2 });
    expect(hub.conflictos()).toEqual([]);
  });

  it('con la misma versión decide el updated_at (ediciones concurrentes)', () => {
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), marca('m1', 'De A', 2, 200)]);
    expect(hub.reponerLote([marca('m1', 'De B', 2, 150, 'C2')])[0]).toEqual({ estado: 'perdio' });
    expect(hub.reponerLote([marca('m1', 'De B', 2, 300, 'C2')])[0]).toMatchObject({ estado: 'aplicado' });
    expect(fila('marca', 'm1')).toMatchObject({ nombre: 'De B' });
  });

  it('un movimiento con otro contenido sigue siendo un conflicto de integridad', () => {
    hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), articulo('a1', 'm1'), movimiento('mv1', 'a1', 5)]);
    const [r] = hub.reponerLote([movimiento('mv1', 'a1', 7, 'C2')]);
    expect(r).toMatchObject({ estado: 'integridad' });
    expect(hub.conflictos()).toMatchObject([{ tipo: 'integridad', fila_id: 'mv1' }]);
  });

  it('el hijo puede venir antes que el padre, y repetir el lote no suma nada', () => {
    const lote = [movimiento('mv1', 'a1', 5, 'C2'), articulo('a1', 'm1', 'C2'), marca('m1', 'Stanley', 1, 100, 'C2')];
    expect(hub.reponerLote(lote).map((r) => r.estado)).toEqual(['aplicado', 'aplicado', 'aplicado']);
    const cursor = hub.ultimoCursor();
    hub.reponerLote(lote);
    expect(hub.ultimoCursor()).toBe(cursor);
    expect(fila('movimiento', 'mv1')).toMatchObject({ cantidad: 5, origin_id: 'C2' });
  });

  it('una fila sin caja de origen no entra', () => {
    expect(() => hub.reponerLote([{ tabla: 'marca', fila: { id: 'm1', nombre: 'X', activo: 1, version: 1, updated_at: 1 } }]))
      .toThrow('CAMBIO_INVALIDO');
  });
});
