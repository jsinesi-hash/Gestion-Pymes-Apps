import { describe, it, expect } from 'vitest';
import type { FacturaImpresa, ItemComprobante } from '@ferreteria/shared';
import { buildFacturaHtml } from './facturaHtml';

// Contenido: RG 1415 Anexo II, RG 4291 art. 15 y RG 5614 (docs/arca-referencia-wsaa-wsfe.md §9).
const base: FacturaImpresa = {
  formato: 'rollo', cbte_tipo: 6, punto_venta: 4, numero: 12, fecha: '2026-12-22', cae: '70000000000001', cae_vencimiento: '2027-01-01',
  numero_interno: 'V-C1-000019', concepto: null, asociado: null, servicio: null, de_prueba: true, qr: 'https://www.arca.gob.ar/fe/qr/?p=abc',
  emisor: { cuit: '30711111111', razon_social: 'Kiosco <Ñandú> SRL', domicilio_comercial: 'Mitre 100, Rosario', condicion_iva: 'Responsable Inscripto', ingresos_brutos: '901-1', inicio_actividades: '2020-03-01' },
  receptor: { nombre: 'Consumidor Final', domicilio: null, condicion_iva: 'Consumidor Final', doc_tipo: 99, doc_numero: '0' },
  importes: { netoCentavos: 10_000, ivaCentavos: 2_100, exentoCentavos: 0, noGravadoCentavos: 0, totalCentavos: 12_100, alicuotas: [{ alicuota: 21, baseCentavos: 10_000, importeCentavos: 2_100 }] },
  medios_pago: ['efectivo'],
};
const items: ItemComprobante[] = [{ descripcion: 'Tornillo', cantidad: 2, precioUnitarioCentavos: 6_050, subtotalCentavos: 12_100, alicuotaIva: 21 }];
const texto = async (f: FacturaImpresa, i = items) => (await buildFacturaHtml(f, i)).replace(/<style>.*?<\/style>/s, '').replace(/<svg.*?<\/svg>/gs, '[QR]').replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');
const factura = (letra: 'A' | 'C', receptor: string, extra: Partial<FacturaImpresa> = {}): FacturaImpresa => ({
  ...base, cbte_tipo: letra === 'A' ? 1 : 11, receptor: { nombre: 'Obra SA', domicilio: 'San Martín 5', condicion_iva: receptor, doc_tipo: 80, doc_numero: '30500010912' }, ...extra,
});

describe.each(['rollo', 'a4'] as const)('factura en %s', (formato) => {
  it('lleva los datos obligatorios del emisor, el comprobante y el CAE', async () => {
    const t = await texto({ ...base, formato });
    for (const dato of ['Kiosco &lt;Ñandú&gt; SRL', 'Mitre 100, Rosario', '30-71111111-1', 'IVA RESPONSABLE INSCRIPTO', '901-1', '01/03/2020', 'ORIGINAL',
      'Código Nº 06', '00004-00000012', '22/12/2026', 'C.A.E. N° 70000000000001', 'Fecha Vto.: 01/01/2027', '[QR]', 'Contado', 'V-C1-000019']) expect(t, dato).toContain(dato);
  });

  it('un servicio lleva el período y el vencimiento del pago; un producto, no', async () => {
    const t = await texto({ ...base, formato, servicio: { desde: '2026-12-01', hasta: '2026-12-20', vencimiento_pago: '2026-12-22' } });
    expect(t).toContain('Período facturado: 01/12/2026 al 20/12/2026');
    expect(t).toContain('Vencimiento del pago: 22/12/2026');
    expect(await texto({ ...base, formato })).not.toContain('Período facturado');
  });

  it('en homologación dice que no vale; en producción, no', async () => {
    expect(await texto({ ...base, formato })).toContain('SIN VALIDEZ FISCAL');
    expect(await texto({ ...base, formato, de_prueba: false })).not.toContain('SIN VALIDEZ FISCAL');
  });

  it('B: precios con IVA y transparencia fiscal', async () => {
    const t = await texto({ ...base, formato });
    expect(t).toContain('A CONSUMIDOR FINAL');
    expect(t).toContain(formato === 'a4' ? 'Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)' : 'TRANSPARENCIA FISCAL');
    expect(t).toMatch(/IVA Contenido \$ 21,00 Otros Impuestos Nacionales Indirectos \$ 0,00/);
    expect(t).not.toContain('Neto gravado');
  });

  it('A: discrimina el IVA e identifica al comprador; sin transparencia fiscal', async () => {
    const t = await texto(factura('A', 'Responsable Inscripto', { formato }));
    for (const dato of ['Obra SA', 'San Martín 5', 'CUIT 30-50001091-2', 'IVA RESPONSABLE INSCRIPTO']) expect(t, dato).toContain(dato);
    expect(t).toMatch(/Neto gravado \$ 100,00 IVA 21% \$ 21,00/);
    expect(t).toMatch(/50,00/); // unitario sin IVA
    expect(t).not.toMatch(/IVA Contenido|27\.618/);
  });

  it('A a un monotributista: con la leyenda del crédito fiscal', async () => {
    expect(await texto(factura('A', 'Monotributo', { formato }))).toMatch(/RESPONSABLE MONOTRIBUTO.*crédito fiscal discriminado.*Ley Nº 27\.618/);
  });

  it('C: no menciona el IVA contenido', async () => {
    const t = await texto(factura('C', 'Consumidor Final', { formato, emisor: { ...base.emisor, condicion_iva: 'Monotributo' }, importes: { ...base.importes, netoCentavos: 12_100, ivaCentavos: 0, alicuotas: [] } }));
    expect(t).toContain('RESPONSABLE MONOTRIBUTO');
    expect(t).not.toMatch(/IVA Contenido|Neto gravado|IVA 21%/);
  });

  it('descuento global, exento y cuenta corriente', async () => {
    const t = await texto({ ...base, formato, medios_pago: ['cuenta_corriente'], importes: { ...base.importes, totalCentavos: 12_000 } });
    expect(t).toMatch(/Descuentos y redondeo -\$ 1,00/);
    expect(t).toContain('Cuenta corriente');
    expect(await texto(factura('A', 'Responsable Inscripto', { formato, importes: { ...base.importes, exentoCentavos: 500, totalCentavos: 12_600 } }))).toMatch(/Exento \$ 5,00/);
  });
});

it('notas: su nombre, el comprobante que corrigen y, en una de débito, su motivo en lugar de las líneas', async () => {
  const asociado = { cbte_tipo: 6, punto_venta: 4, numero: 12, fecha: '2026-12-20' };
  const nc = await texto({ ...base, cbte_tipo: 8, asociado });
  expect(nc).toContain('NOTA DE CRÉDITO 00004-00000012');
  expect(nc).toContain('Código Nº 08');
  expect(nc).toContain('Comprobante asociado: Factura B 00004-00000012 del 20/12/2026');
  expect(nc).toContain('Tornillo');
  const nd = await texto({ ...base, cbte_tipo: 2, asociado: { ...asociado, cbte_tipo: 1 }, concepto: 'Flete <1>' });
  expect(nd).toMatch(/NOTA DE DÉBITO.*Flete &lt;1&gt; 1 × \$ 100,00/);
  expect(nd).not.toMatch(/Tornillo|Descuentos y redondeo/);
});

it('el A4 fija su tamaño de página', async () => {
  expect(await buildFacturaHtml({ ...base, formato: 'a4' }, items)).toContain('size:A4');
});
