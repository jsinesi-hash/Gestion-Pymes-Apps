import { describe, it, expect } from 'vitest';
import { importesFiscales, prestacionFiscal, type LineaFiscal, type ImportesFiscales } from './importes';
import { redondearPeso } from '../precio';

const iva = (subtotalCentavos: number, alicuotaIva: number): LineaFiscal => ({ subtotalCentavos, alicuotaIva, impuestoTipo: 'iva' });
const exento = (subtotalCentavos: number): LineaFiscal => ({ subtotalCentavos, alicuotaIva: 0, impuestoTipo: 'exento' });
const noGravado = (subtotalCentavos: number): LineaFiscal => ({ subtotalCentavos, alicuotaIva: 0, impuestoTipo: 'no_gravado' });

/** [FE] 10048: el total es exactamente la suma de sus partes. */
const suma = (i: ImportesFiscales) => i.netoCentavos + i.ivaCentavos + i.exentoCentavos + i.noGravadoCentavos;

describe('prestacionFiscal', () => {
  const servicio = (fechaServicio?: string): LineaFiscal => ({ ...iva(100, 21), concepto: 'servicio', ...(fechaServicio ? { fechaServicio } : {}) });
  it('solo productos: nada que informar', () => {
    expect(prestacionFiscal([iva(100, 21), { ...iva(100, 21), concepto: 'producto' }], '2026-12-29')).toBeNull();
  });
  it('solo servicios: concepto 2, de la primera fecha a la última; sin fecha vale la de la venta', () => {
    expect(prestacionFiscal([servicio('2026-12-20'), servicio()], '2026-12-29')).toEqual({ concepto: 2, desde: '2026-12-20', hasta: '2026-12-29' });
  });
  it('mezcla: concepto 3', () => {
    expect(prestacionFiscal([servicio('2026-12-20'), iva(100, 21)], '2026-12-29')).toEqual({ concepto: 3, desde: '2026-12-20', hasta: '2026-12-20' });
  });
  it('lo que quedó en $ 0 no cuenta', () => {
    expect(prestacionFiscal([servicio('2026-12-20'), iva(0, 21)], '2026-12-29')).toMatchObject({ concepto: 2 });
    expect(prestacionFiscal([{ ...servicio(), subtotalCentavos: 0 }, iva(100, 21)], '2026-12-29')).toBeNull();
  });
});

describe('importesFiscales — clases A y B', () => {
  it('una alícuota: separa neto e IVA del precio con IVA incluido', () => {
    expect(importesFiscales({ letra: 'B', totalCentavos: 12100, lineas: [iva(12100, 21)] })).toEqual({
      netoCentavos: 10000, ivaCentavos: 2100, exentoCentavos: 0, noGravadoCentavos: 0, totalCentavos: 12100,
      alicuotas: [{ alicuotaId: 5, baseCentavos: 10000, importeCentavos: 2100 }],
    });
  });

  it('tres alícuotas, exento y no gravado: cada uno en su lugar y un registro por alícuota (10022)', () => {
    const r = importesFiscales({
      letra: 'A', totalCentavos: 12100 + 11050 + 12700 + 5000 + 3000 + 12100,
      lineas: [iva(12100, 21), iva(11050, 10.5), iva(12700, 27), exento(5000), noGravado(3000), iva(12100, 21)],
    });
    expect(r.alicuotas).toEqual([
      { alicuotaId: 4, baseCentavos: 10000, importeCentavos: 1050 },
      { alicuotaId: 5, baseCentavos: 20000, importeCentavos: 4200 },
      { alicuotaId: 6, baseCentavos: 10000, importeCentavos: 2700 },
    ]);
    expect(r).toMatchObject({ exentoCentavos: 5000, noGravadoCentavos: 3000, netoCentavos: 40000, ivaCentavos: 7950 });
    expect(suma(r)).toBe(r.totalCentavos);
  });

  it('gravado al 0 % va como alícuota 3, no como exento', () => {
    const r = importesFiscales({ letra: 'B', totalCentavos: 5000, lineas: [iva(5000, 0)] });
    expect(r).toMatchObject({ netoCentavos: 5000, ivaCentavos: 0, exentoCentavos: 0 });
    expect(r.alicuotas).toEqual([{ alicuotaId: 3, baseCentavos: 5000, importeCentavos: 0 }]);
  });

  it('el descuento global y el redondeo se reparten en proporción', () => {
    // 200,00 al 21 % y 100,00 exento, menos 10 % → 270,00: 180,00 y 90,00.
    const r = importesFiscales({ letra: 'B', totalCentavos: 27000, lineas: [iva(20000, 21), exento(10000)] });
    expect(r).toMatchObject({ netoCentavos: 14876, ivaCentavos: 3124, exentoCentavos: 9000 });
  });

  it('el centavo que sobra del reparto va al grupo con mayor resto, sin perderse', () => {
    // Tres partes iguales de 100 centavos: 34 + 33 + 33.
    const r = importesFiscales({ letra: 'B', totalCentavos: 100, lineas: [iva(100, 0), exento(100), noGravado(100)] });
    expect([r.netoCentavos, r.exentoCentavos, r.noGravadoCentavos].sort()).toEqual([33, 33, 34]);
    expect(suma(r)).toBe(100);
  });

  it('un grupo que queda en cero no se informa (10020: la base tiene que ser mayor a 0)', () => {
    const r = importesFiscales({ letra: 'B', totalCentavos: 100000, lineas: [iva(100000, 21), iva(0, 10.5)] });
    expect(r.alicuotas.map((a) => a.alicuotaId)).toEqual([5]);
  });

  it('importes grandes no pierden precisión', () => {
    const r = importesFiscales({
      letra: 'A', totalCentavos: 899_999_999_900, lineas: [iva(500_000_000_033, 21), iva(499_999_999_977, 10.5)],
    });
    expect(suma(r)).toBe(899_999_999_900);
  });

  it('barrido de 5000 carritos: la suma cierra exacta y cada IVA respeta el margen de ARCA (10051)', () => {
    // Generador fijo (mulberry32): si un carrito falla, falla siempre el mismo.
    let s = 20261222;
    const azar = () => {
      s = (s + 0x6d2b79f5) | 0;
      let t = Math.imul(s ^ (s >>> 15), 1 | s);
      t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    };
    const PCT: Record<number, number> = { 3: 0, 4: 10.5, 5: 21, 6: 27, 8: 5, 9: 2.5 };
    const alicuotas = Object.values(PCT);
    for (let n = 0; n < 5000; n++) {
      const lineas = Array.from({ length: 1 + Math.floor(azar() * 12) }, () => {
        const sub = 1 + Math.floor(azar() * 5_000_000);
        const x = azar();
        if (x < 0.1) return exento(sub);
        if (x < 0.2) return noGravado(sub);
        return iva(sub, alicuotas[Math.floor(azar() * alicuotas.length)]!);
      });
      const bruto = lineas.reduce((a, l) => a + l.subtotalCentavos, 0);
      const desc = azar() < 0.5 ? 0 : azar() * 60;
      const { totalCentavos } = redondearPeso(Math.round(bruto * (1 - desc / 100)));
      const r = importesFiscales({ letra: 'A', totalCentavos, lineas });
      expect(suma(r), `carrito ${n}`).toBe(totalCentavos);
      expect(r.alicuotas.reduce((a, x) => a + x.baseCentavos, 0)).toBe(r.netoCentavos);
      expect(r.alicuotas.reduce((a, x) => a + x.importeCentavos, 0)).toBe(r.ivaCentavos);
      for (const a of r.alicuotas) {
        expect(a.baseCentavos).toBeGreaterThan(0);
        expect(Number.isInteger(a.baseCentavos) && Number.isInteger(a.importeCentavos)).toBe(true);
        expect(Math.abs(a.importeCentavos - a.baseCentavos * PCT[a.alicuotaId]! / 100)).toBeLessThanOrEqual(1);
      }
    }
  });
});

describe('importesFiscales — clase C', () => {
  it('no discrimina: el neto es el total y no lleva alícuotas (10043, 10044, 10047, 10071)', () => {
    expect(importesFiscales({ letra: 'C', totalCentavos: 27000, lineas: [iva(20000, 21), exento(10000)] })).toEqual({
      netoCentavos: 27000, ivaCentavos: 0, exentoCentavos: 0, noGravadoCentavos: 0, totalCentavos: 27000, alicuotas: [],
    });
  });

  it('no necesita saber el tipo de impuesto de cada línea', () => {
    const vieja: LineaFiscal = { subtotalCentavos: 1000, alicuotaIva: 0, impuestoTipo: null };
    expect(importesFiscales({ letra: 'C', totalCentavos: 1000, lineas: [vieja] }).netoCentavos).toBe(1000);
  });
});

describe('importesFiscales — datos que no alcanzan', () => {
  const calc = (lineas: LineaFiscal[], totalCentavos: number) => () => importesFiscales({ letra: 'B', totalCentavos, lineas });

  it('venta anterior al snapshot: con alícuota es IVA; con 0 no se adivina', () => {
    expect(calc([{ subtotalCentavos: 12100, alicuotaIva: 21, impuestoTipo: null }], 12100)().ivaCentavos).toBe(2100);
    expect(calc([{ subtotalCentavos: 1000, alicuotaIva: 0, impuestoTipo: null }], 1000)).toThrow('IMPUESTO_TIPO_DESCONOCIDO');
  });

  it('rechaza una alícuota que ARCA no tiene y un exento con alícuota', () => {
    expect(calc([iva(1000, 19)], 1000)).toThrow('ALICUOTA_NO_SOPORTADA: 19');
    expect(calc([{ subtotalCentavos: 1000, alicuotaIva: 21, impuestoTipo: 'exento' }], 1000)).toThrow('IMPUESTO_INCONSISTENTE');
  });

  it('rechaza importes que no son centavos enteros positivos', () => {
    expect(calc([iva(100.5, 21)], 100)).toThrow('IMPORTE_INVALIDO');
    expect(calc([iva(-100, 21)], 100)).toThrow('IMPORTE_INVALIDO');
    expect(calc([iva(100, 21)], 0)).toThrow('IMPORTE_INVALIDO');
    expect(calc([iva(0, 21)], 100)).toThrow('IMPORTE_INVALIDO');
    expect(calc([], 100)).toThrow('IMPORTE_INVALIDO');
  });
});
