import { describe, it, expect } from 'vitest';
import { documentoReceptor } from './documento';

const base = { letra: 'B' as const, totalCentavos: 100_00, montoIdentificarCentavos: 1000_00 };
const CUIT = { tipoDocumento: 'CUIT' as const, numeroDocumento: '30-12345678-9' };

describe('documentoReceptor', () => {
  it('CUIT, CUIL y DNI con su código y solo los dígitos', () => {
    expect(documentoReceptor({ ...base, ...CUIT })).toEqual({ docTipo: 80, docNumero: '30123456789' });
    expect(documentoReceptor({ ...base, tipoDocumento: 'CUIL', numeroDocumento: '20-12345678-3' })).toEqual({ docTipo: 86, docNumero: '20123456783' });
    expect(documentoReceptor({ ...base, tipoDocumento: 'DNI', numeroDocumento: '12.345.678' })).toEqual({ docTipo: 96, docNumero: '12345678' });
  });

  it('el Consumidor Final sembrado (CUIT en ceros) va sin identificar por debajo del monto', () => {
    expect(documentoReceptor({ ...base, tipoDocumento: 'CUIT', numeroDocumento: '00000000000' })).toEqual({ docTipo: 99, docNumero: '0' });
    expect(documentoReceptor(base)).toEqual({ docTipo: 99, docNumero: '0' });
  });

  it('desde el monto hay que identificarlo (10015)', () => {
    expect(() => documentoReceptor({ ...base, totalCentavos: 1000_00 })).toThrow('RECEPTOR_SIN_IDENTIFICAR');
    expect(documentoReceptor({ ...base, totalCentavos: 999_99 }).docTipo).toBe(99);
    expect(documentoReceptor({ ...base, ...CUIT, totalCentavos: 5000_00 }).docTipo).toBe(80);
  });

  it('sin el monto configurado no se supone ninguno', () => {
    expect(() => documentoReceptor({ ...base, montoIdentificarCentavos: null })).toThrow('MONTO_IDENTIFICAR_SIN_CONFIGURAR');
    expect(documentoReceptor({ ...base, ...CUIT, montoIdentificarCentavos: null }).docTipo).toBe(80);
  });

  it('clase A exige CUIT (10013)', () => {
    expect(documentoReceptor({ ...base, ...CUIT, letra: 'A' }).docTipo).toBe(80);
    expect(() => documentoReceptor({ ...base, letra: 'A', tipoDocumento: 'DNI', numeroDocumento: '12345678' })).toThrow('RECEPTOR_SIN_CUIT');
    expect(() => documentoReceptor({ ...base, letra: 'A' })).toThrow('RECEPTOR_SIN_CUIT');
  });

  it('un número con otra cantidad de dígitos se rechaza, no se manda como sin identificar', () => {
    expect(() => documentoReceptor({ ...base, tipoDocumento: 'CUIT', numeroDocumento: '3012' })).toThrow('DOCUMENTO_INVALIDO');
    expect(() => documentoReceptor({ ...base, tipoDocumento: 'DNI', numeroDocumento: '123' })).toThrow('DOCUMENTO_INVALIDO');
  });
});
