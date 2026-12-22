import { describe, it, expect } from 'vitest';
import { alicuotaDeId, alicuotaIvaId, detalleFactura, urlQrArca } from './index.js';

const leer = (url: string) => JSON.parse(atob(url.split('?p=')[1]!)) as Record<string, unknown>;

describe('urlQrArca', () => {
  const datos = {
    fecha: '2020-10-13', cuit: '30000000007', puntoVenta: 10, cbteTipo: 1, numero: 94, totalCentavos: 1_210_050,
    docTipo: 80, docNumero: '20000000001', cae: '70417054367476',
  };

  it('arma los campos de la especificación de ARCA, con sus tipos', () => {
    const url = urlQrArca(datos);
    expect(url.startsWith('https://www.arca.gob.ar/fe/qr/?p=')).toBe(true);
    // Mismo ejemplo del PDF oficial, en pesos.
    expect(leer(url)).toEqual({
      ver: 1, fecha: '2020-10-13', cuit: 30000000007, ptoVta: 10, tipoCmp: 1, nroCmp: 94, importe: 12100.5, moneda: 'PES', ctz: 1,
      tipoDocRec: 80, nroDocRec: 20000000001, tipoCodAut: 'E', codAut: 70417054367476,
    });
  });

  it('comprador sin identificar: no informa documento', () => {
    expect(leer(urlQrArca({ ...datos, docTipo: 99, docNumero: '0' }))).not.toHaveProperty('tipoDocRec');
  });
});

describe('detalleFactura', () => {
  const linea = (subtotalCentavos: number, alicuotaIva: number, cantidad = 1, precioUnitarioCentavos = subtotalCentavos) =>
    ({ descripcion: 'x', cantidad, precioUnitarioCentavos, subtotalCentavos, alicuotaIva });

  it('B y C: precios con IVA; lo que falta para el total va como descuentos y redondeo', () => {
    const d = detalleFactura('B', [linea(12_100, 21), linea(5_000, 0)], 17_000, 17_000);
    expect(d.lineas.map((l) => [l.precioCentavos, l.importeCentavos])).toEqual([[12_100, 12_100], [5_000, 5_000]]);
    expect(d.ajusteCentavos).toBe(-100);
  });

  it('A: precios sin IVA, y las líneas más el ajuste dan lo gravado, exento y no gravado', () => {
    const d = detalleFactura('A', [linea(12_100, 21), linea(11_050, 10.5)], 23_150, 20_000);
    expect(d.lineas.map((l) => l.importeCentavos)).toEqual([10_000, 10_000]);
    expect(d.ajusteCentavos).toBe(0);
  });

  it('muestra aparte la bonificación de la línea', () => {
    expect(detalleFactura('B', [linea(1_800, 21, 2, 1_000)], 1_800, 1_800).lineas[0]!.bonificacionCentavos).toBe(200);
    // 3 × 0,333 no es una bonificación: es el redondeo del precio.
    expect(detalleFactura('B', [linea(101, 21, 0.333, 302)], 101, 101).lineas[0]!.bonificacionCentavos).toBe(0);
  });
});

it('alicuotaDeId deshace alicuotaIvaId', () => {
  for (const a of [0, 2.5, 5, 10.5, 21, 27]) expect(alicuotaDeId(alicuotaIvaId(a))).toBe(a);
  expect(() => alicuotaDeId(77)).toThrow('ALICUOTA_NO_SOPORTADA');
});
