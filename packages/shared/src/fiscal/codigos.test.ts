import { describe, it, expect } from 'vitest';
import type { CondicionFiscalComprobante } from '../comprobante';
import { cbteTipo, condicionIvaReceptorId, letraComprobante, tipoComprobante, datosCbteTipo, type Letra } from './codigos';

const RI = 'Responsable Inscripto';
const MONO = 'Monotributo';
const CF = 'Consumidor Final';
const EX = 'Exento';

describe('letraComprobante', () => {
  const matriz: [CondicionFiscalComprobante, CondicionFiscalComprobante, Letra][] = [
    [RI, RI, 'A'], [RI, MONO, 'A'], [RI, CF, 'B'], [RI, EX, 'B'],
    [MONO, RI, 'C'], [MONO, MONO, 'C'], [MONO, CF, 'C'], [MONO, EX, 'C'],
    [EX, RI, 'C'], [EX, MONO, 'C'], [EX, CF, 'C'], [EX, EX, 'C'],
  ];
  it.each(matriz)('emisor %s, receptor %s → %s', (emisor, receptor, letra) => {
    expect(letraComprobante(emisor, receptor)).toBe(letra);
  });

  it('un consumidor final no emite', () => {
    expect(() => letraComprobante(CF, CF)).toThrow('EMISOR_NO_FACTURA');
  });
});

describe('códigos de ARCA', () => {
  it('los nueve comprobantes van y vuelven', () => {
    const esperado = { A: [1, 2, 3], B: [6, 7, 8], C: [11, 12, 13] } as const;
    for (const letra of ['A', 'B', 'C'] as const) {
      const codigos = (['factura', 'nota_debito', 'nota_credito'] as const).map((clase) => {
        const c = cbteTipo(letra, clase);
        expect(datosCbteTipo(c)).toEqual({ letra, clase });
        return c;
      });
      expect(codigos).toEqual(esperado[letra]);
    }
    expect(() => datosCbteTipo(99)).toThrow('CBTE_TIPO_NO_SOPORTADO: 99');
  });

  it('comprobante.tipo guarda la letra en las facturas y solo la clase en las notas', () => {
    expect(tipoComprobante(1)).toBe('factura_a');
    expect(tipoComprobante(6)).toBe('factura_b');
    expect(tipoComprobante(11)).toBe('factura_c');
    expect(tipoComprobante(8)).toBe('nota_credito');
    expect(tipoComprobante(2)).toBe('nota_debito');
  });

  it('condición frente al IVA del receptor (RG 5616)', () => {
    expect([RI, EX, CF, MONO].map((c) => condicionIvaReceptorId(c as CondicionFiscalComprobante))).toEqual([1, 4, 5, 6]);
  });
});
