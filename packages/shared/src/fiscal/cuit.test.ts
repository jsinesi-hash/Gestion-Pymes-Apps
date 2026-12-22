import { describe, it, expect } from 'vitest';
import { normalizarCuit } from './cuit.js';

describe('normalizarCuit', () => {
  it.each([['20111111112', '20111111112'], ['20-11111111-2', '20111111112'], [' 30 71111111 1 ', '30711111111']])('%s', (v, esperado) => {
    expect(normalizarCuit(v)).toBe(esperado);
  });
  it.each([['dígito verificador mal', '20111111113'], ['corto', '2011111111'], ['ceros', '00000000000'], ['vacío', ''], ['letras', '2011111111a'],
    // El resto da 10: ningún dígito verificador lo hace válido.
    ['sin dígito posible', '20000000000']])('rechaza %s', (_n, v) => {
    expect(normalizarCuit(v)).toBeNull();
  });
});
