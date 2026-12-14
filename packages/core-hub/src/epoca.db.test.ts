import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MOTORES, type HubDePrueba } from './__fixtures__/motores';

// ADR-160 (época del hub): la base del hub tiene una época que cambia al restaurar una copia. Las cajas la
// comparan con la que guardaron y, si cambió, reenvían lo que tienen por `reponerLote`, que aplica cada fila
// con su propia caja de origen y su versión, y sin anotar conflictos por versiones viejas.

function marca(id: string, nombre: string, version: number, updated_at: number, origin_id = 'C1') {
  return { tabla: 'marca', fila: { id, nombre, activo: 1, version, origin_id, sync_state: 'pending', updated_at } };
}
function articulo(id: string, marca_id: string, origin_id = 'C1') {
  return { tabla: 'articulo', fila: { id, marca_id, nombre: `Art ${id}`, version: 1, origin_id, sync_state: 'pending', updated_at: 100 } };
}
function movimiento(id: string, articulo_id: string, cantidad: number, origin_id = 'C1') {
  return { tabla: 'movimiento', fila: { id, articulo_id, cantidad, version: 1, origin_id, sync_state: 'pending', updated_at: 100 } };
}

describe.each(MOTORES)('época del hub ($nombre)', (motor) => {
  let h: HubDePrueba;
  beforeEach(async () => { h = await motor.abrir(); });
  afterEach(() => h.cerrar());

  it('la base nueva tiene una época sin restauración, y reabrirla la conserva', async () => {
    const e = await h.hub.epoca();
    expect(e.epoca).toMatch(/^[0-9a-f-]{36}$/);
    expect(e.cursor_al_restaurar).toBeNull();
    expect(await (await h.reabrir()).hub.epoca()).toEqual(e);
  });

  it('nuevaEpoca cambia la época y guarda hasta dónde llegaba la copia', async () => {
    const antes = await h.hub.epoca();
    await h.hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), marca('m2', 'Bahco', 1, 100)]);
    const despues = await h.hub.nuevaEpoca(1_800_000_000_000);
    expect(despues.epoca).not.toBe(antes.epoca);
    expect(despues).toMatchObject({ desde_ms: 1_800_000_000_000, cursor_al_restaurar: 2 });
    expect(await (await h.reabrir()).hub.epoca()).toEqual(despues);
  });
});

describe.each(MOTORES)('reponerLote ($nombre)', (motor) => {
  let h: HubDePrueba;
  let hub: HubDePrueba['hub'];
  beforeEach(async () => { h = await motor.abrir(); hub = h.hub; });
  afterEach(() => h.cerrar());
  const fila = (tabla: string, id: string) => h.fila(tabla, id);
  const origenDelUltimoCambio = async (id: string) =>
    (await h.una<{ origin_id: string }>('select origin_id from hub_cambio where fila_id = $1 order by seq desc limit 1', [id]))!.origin_id;

  it('una fila que el hub no tiene entra con la caja de origen de la fila, no con la que la reenvía', async () => {
    const [r] = (await hub.reponerLote([marca('m1', 'Stanley', 3, 100, 'C2')]));
    expect(r).toMatchObject({ estado: 'aplicado', seq: 1 });
    expect((await fila('marca', 'm1'))).toMatchObject({ nombre: 'Stanley', version: 3, origin_id: 'C2' });
    expect((await origenDelUltimoCambio('m1'))).toBe('C2');
  });

  it('una fila igual a la del hub no es un cambio', async () => {
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]));
    (await hub.reponerLote([marca('m1', 'Stanley', 1, 100)]));
    expect((await hub.ultimoCursor())).toBe(1);
    expect((await hub.conflictos())).toEqual([]);
  });

  it('una versión más vieja que la del hub pierde sin anotar conflicto ni reemitir', async () => {
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]));
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley Tools', 2, 200)]));
    const [r] = (await hub.reponerLote([marca('m1', 'Stanley', 1, 100, 'C2')]));
    expect(r).toEqual({ estado: 'perdio' });
    expect((await fila('marca', 'm1'))).toMatchObject({ nombre: 'Stanley Tools' });
    expect((await hub.conflictos())).toEqual([]);
    expect((await hub.ultimoCursor())).toBe(2);
  });

  it('una versión más nueva gana aunque venga de otra caja, sin anotar conflicto', async () => {
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100)]));
    const [r] = (await hub.reponerLote([marca('m1', 'Stanley Tools', 2, 50, 'C2')]));
    expect(r).toMatchObject({ estado: 'aplicado' });
    expect((await fila('marca', 'm1'))).toMatchObject({ nombre: 'Stanley Tools', version: 2 });
    expect((await hub.conflictos())).toEqual([]);
  });

  it('con la misma versión decide el updated_at (ediciones concurrentes)', async () => {
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), marca('m1', 'De A', 2, 200)]));
    expect((await hub.reponerLote([marca('m1', 'De B', 2, 150, 'C2')]))[0]).toEqual({ estado: 'perdio' });
    expect((await hub.reponerLote([marca('m1', 'De B', 2, 300, 'C2')]))[0]).toMatchObject({ estado: 'aplicado' });
    expect((await fila('marca', 'm1'))).toMatchObject({ nombre: 'De B' });
  });

  it('un movimiento con otro contenido sigue siendo un conflicto de integridad', async () => {
    (await hub.aplicarLote('C1', [marca('m1', 'Stanley', 1, 100), articulo('a1', 'm1'), movimiento('mv1', 'a1', 5)]));
    const [r] = (await hub.reponerLote([movimiento('mv1', 'a1', 7, 'C2')]));
    expect(r).toMatchObject({ estado: 'integridad' });
    expect((await hub.conflictos())).toMatchObject([{ tipo: 'integridad', fila_id: 'mv1' }]);
  });

  it('el hijo puede venir antes que el padre, y repetir el lote no suma nada', async () => {
    const lote = [movimiento('mv1', 'a1', 5, 'C2'), articulo('a1', 'm1', 'C2'), marca('m1', 'Stanley', 1, 100, 'C2')];
    expect((await hub.reponerLote(lote)).map((r) => r.estado)).toEqual(['aplicado', 'aplicado', 'aplicado']);
    const cursor = (await hub.ultimoCursor());
    (await hub.reponerLote(lote));
    expect((await hub.ultimoCursor())).toBe(cursor);
    expect((await fila('movimiento', 'mv1'))).toMatchObject({ cantidad: 5, origin_id: 'C2' });
  });

  it('una fila sin caja de origen no entra', async () => {
    await expect(hub.reponerLote([{ tabla: 'marca', fila: { id: 'm1', nombre: 'X', activo: 1, version: 1, updated_at: 1 } }]))
      .rejects.toThrow('CAMBIO_INVALIDO');
  });
});
