import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { VIGENCIA_COORDINADORA_MS } from './coordinacion';
import { MOTORES, type HubDePrueba } from './__fixtures__/motores';

// ADR-152 §2: el hub otorga a una sola terminal el permiso de coordinadora, con vencimiento; la que lo
// tiene lo renueva y, si deja de renovarlo, lo toma otra al vencer. ADR-154 §2: el hub reparte bloques
// de correlativos por serie, sin superponerse.
// F4 PR2 (ADR-161): tests de contrato, contra SQLite y contra Postgres (PGlite).
describe.each(MOTORES)('coordinación del hub ($nombre)', (motor) => {
  let h: HubDePrueba;
  let coord: HubDePrueba['coordinacion'];
  const T0 = 1_800_000_000_000;
  const VIGENCIA = VIGENCIA_COORDINADORA_MS;

  beforeEach(async () => {
    h = await motor.abrir();
    coord = h.coordinacion;
  });
  afterEach(() => h.cerrar());

  it('la primera que pide es coordinadora; otra no la obtiene mientras esté vigente', async () => {
    expect((await coord.pedirCoordinadora('C1', T0))).toEqual({ coordinadora: true, origin_id: 'C1', vigencia_ms: VIGENCIA });
    expect((await coord.pedirCoordinadora('C2', T0 + 1000))).toEqual({ coordinadora: false, origin_id: 'C1', vigencia_ms: VIGENCIA - 1000 });
  });

  it('la coordinadora renueva y la vigencia vuelve a contar desde la renovación', async () => {
    (await coord.pedirCoordinadora('C1', T0));
    expect((await coord.pedirCoordinadora('C1', T0 + 60_000))).toEqual({ coordinadora: true, origin_id: 'C1', vigencia_ms: VIGENCIA });
    expect((await coord.pedirCoordinadora('C2', T0 + 60_000 + VIGENCIA - 1))).toMatchObject({ coordinadora: false, origin_id: 'C1' });
  });

  it('si la coordinadora deja de renovar, al vencer la toma otra', async () => {
    (await coord.pedirCoordinadora('C1', T0));
    expect((await coord.pedirCoordinadora('C2', T0 + VIGENCIA))).toEqual({ coordinadora: true, origin_id: 'C2', vigencia_ms: VIGENCIA });
    expect((await coord.pedirCoordinadora('C1', T0 + VIGENCIA + 1))).toMatchObject({ coordinadora: false, origin_id: 'C2' });
  });

  it('soltar libera el permiso solo si lo tiene esa terminal', async () => {
    (await coord.pedirCoordinadora('C1', T0));
    (await coord.soltarCoordinadora('C2'));
    expect((await coord.pedirCoordinadora('C2', T0 + 1))).toMatchObject({ coordinadora: false });
    (await coord.soltarCoordinadora('C1'));
    expect((await coord.pedirCoordinadora('C2', T0 + 2))).toMatchObject({ coordinadora: true, origin_id: 'C2' });
  });

  it('los bloques de una serie no se superponen y respetan el mínimo que pide la terminal', async () => {
    expect((await coord.asignarBloque('sku', 'C1', { minimo: 1040, tamano: 1000 }, T0))).toEqual({ serie: 'sku', desde: 1040, hasta: 2039 });
    // C2 pide desde un número más bajo (su base sabe menos): el hub sigue después del último bloque.
    expect((await coord.asignarBloque('sku', 'C2', { minimo: 1, tamano: 1000 }, T0))).toEqual({ serie: 'sku', desde: 2040, hasta: 3039 });
    // Un mínimo más alto que todo lo repartido salta hasta él.
    expect((await coord.asignarBloque('sku', 'C1', { minimo: 5000, tamano: 10 }, T0))).toEqual({ serie: 'sku', desde: 5000, hasta: 5009 });
    // Otra serie empieza por su cuenta.
    expect((await coord.asignarBloque('lote', 'C1', { minimo: 1, tamano: 5 }, T0))).toEqual({ serie: 'lote', desde: 1, hasta: 5 });
    expect((await coord.bloques()).filter((b) => b.serie === 'sku').map((b) => b.origin_id)).toEqual(['C1', 'C2', 'C1']);
  });

  it('rechaza una serie, un tamaño o un mínimo inválidos', async () => {
    await expect(coord.asignarBloque('SKU; drop', 'C1', { minimo: 1, tamano: 10 })).rejects.toThrow('BLOQUE_INVALIDO');
    await expect(coord.asignarBloque('sku', 'C1', { minimo: 1, tamano: 0 })).rejects.toThrow('BLOQUE_INVALIDO');
    await expect(coord.asignarBloque('sku', 'C1', { minimo: 1, tamano: 1_000_000 })).rejects.toThrow('BLOQUE_INVALIDO');
    await expect(coord.asignarBloque('sku', 'C1', { minimo: 0, tamano: 10 })).rejects.toThrow('BLOQUE_INVALIDO');
  });

  // F3 PR4 (ADR-155 §3 y §4): un solo turno de caja compartida abierto en el negocio.
  it('caja compartida: abre la primera; otra caja no abre un segundo turno; repetir es idempotente', async () => {
    expect((await coord.abrirCajaCompartida('caja-1', 'C1', T0))).toEqual({ abierta: true, caja_id: 'caja-1', origin_id: 'C1' });
    expect((await coord.abrirCajaCompartida('caja-2', 'C2', T0 + 1))).toEqual({ abierta: false, caja_id: 'caja-1', origin_id: 'C1' });
    expect((await coord.abrirCajaCompartida('caja-1', 'C1', T0 + 2))).toEqual({ abierta: true, caja_id: 'caja-1', origin_id: 'C1' });
    expect((await coord.cajaCompartida())).toEqual({ caja_id: 'caja-1', origin_id: 'C1', abierta_en_ms: T0 });
  });

  it('caja compartida: se cierra solo el turno abierto; después se puede abrir otro', async () => {
    (await coord.abrirCajaCompartida('caja-1', 'C1', T0));
    expect((await coord.cerrarCajaCompartida('caja-2'))).toEqual({ cerrada: false, caja_id: 'caja-1' });
    expect((await coord.cerrarCajaCompartida('caja-1'))).toEqual({ cerrada: true, caja_id: null });
    expect((await coord.cerrarCajaCompartida('caja-1'))).toEqual({ cerrada: true, caja_id: null }); // sin turno: no hay nada que cerrar
    expect((await coord.cajaCompartida())).toBeNull();
    expect((await coord.abrirCajaCompartida('caja-2', 'C2', T0 + 5))).toMatchObject({ abierta: true, caja_id: 'caja-2' });
  });

  it('caja compartida: un id inválido se rechaza', async () => {
    await expect(coord.abrirCajaCompartida('', 'C1', T0)).rejects.toThrow('CAJA_INVALIDA');
  });
});
