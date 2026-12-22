import { describe, it, expect } from 'vitest';
import { conjuntoOrdenado, entero, hijosDer, leerDer, octetos, oid, secuencia } from './der';

describe('DER: lectura', () => {
  it('lee lo que escribe, con largos de una y de varias cifras', () => {
    for (const n of [0, 1, 127, 128, 255, 256, 70_000]) {
      const datos = Buffer.alloc(n, 7);
      const e = leerDer(octetos(datos));
      expect(e.tag).toBe(0x04);
      expect(e.contenido.equals(datos)).toBe(true);
    }
  });

  it('separa los elementos de una secuencia y conserva cada uno entero', () => {
    const a = oid('1.2.840.113549.1.7.2');
    const b = entero(Buffer.from([0x80]));
    const partes = hijosDer(leerDer(secuencia(a, b)).contenido);
    expect(partes.map((p) => p.crudo.toString('hex'))).toEqual([a.toString('hex'), b.toString('hex')]);
  });

  it('rechaza datos cortados y largos indefinidos', () => {
    expect(() => leerDer(Buffer.from([0x30, 0x05, 0x01]))).toThrow('DER_INVALIDO');
    expect(() => leerDer(Buffer.from([0x30, 0x80, 0x00, 0x00]))).toThrow('DER_INVALIDO');
    expect(() => leerDer(Buffer.from([0x30, 0x84, 0x01]))).toThrow('DER_INVALIDO');
    expect(() => leerDer(Buffer.alloc(0))).toThrow('DER_INVALIDO');
  });

  it('ordena los elementos de un SET OF por su codificación', () => {
    const [x, y] = [octetos(Buffer.from([2])), octetos(Buffer.from([1]))];
    expect(conjuntoOrdenado(x, y).equals(conjuntoOrdenado(y, x))).toBe(true);
    expect(hijosDer(leerDer(conjuntoOrdenado(x, y)).contenido)[0]!.contenido[0]).toBe(1);
  });
});
