// Factura impresa (ADR-162) en rollo de 80 mm (modelo Tique-Factura, RG 4291 art. 15) o A4 (RG 1415 Anexo II).
import QRCode from 'qrcode';
import { datosCbteTipo, detalleFactura, type FacturaImpresa, type ItemComprobante } from '@ferreteria/shared';
import { bridge } from '../../bridge';
import { CLASE_CBTE, nombreFactura } from '../../lib/facturaArca';
import { esc, etiquetaMedio, formatPesos } from './ticketHtml';

const LEYENDA_IVA: Record<string, string> = {
  'Responsable Inscripto': 'IVA RESPONSABLE INSCRIPTO', Monotributo: 'RESPONSABLE MONOTRIBUTO', Exento: 'IVA EXENTO', 'Consumidor Final': 'A CONSUMIDOR FINAL',
};
const DOCUMENTO: Record<number, string> = { 80: 'CUIT', 86: 'CUIL', 96: 'DNI' };
const A_MONOTRIBUTISTA = 'El crédito fiscal discriminado en el presente comprobante, sólo podrá ser computado a efectos del Régimen de Sostenimiento e Inclusión Fiscal para Pequeños Contribuyentes de la Ley Nº 27.618.';

const fecha = (iso: string) => iso.split('-').reverse().join('/');
const conGuiones = (cuit: string) => cuit.replace(/^(\d{2})(\d{8})(\d)$/, '$1-$2-$3');
const pesos = (centavos: number) => `${centavos < 0 ? '-' : ''}$ ${formatPesos(Math.abs(centavos))}`;
const numero = (n: number) => n.toLocaleString('es-AR', { maximumFractionDigits: 3 });
const fila = (texto: string, centavos: number, clase = '') => `<tr class="${clase}"><td>${texto}</td><td class="r">${pesos(centavos)}</td></tr>`;

const ESTILO = {
  rollo: `@page{margin:0}body{width:72mm;margin:0 auto;padding:3mm 0;font-size:11px}
    .cab,.pie{display:block}.letra{margin:2mm auto}.cab>div,.pie>div{margin-bottom:2mm}.qr{width:32mm;margin:0 auto}.items thead{display:none}`,
  a4: `@page{size:A4;margin:12mm}body{margin:0;font-size:12px}
    .cab{display:grid;grid-template-columns:1fr 22mm 1fr;border:1px solid #000}.cab>div{padding:3mm}.letra{width:auto;border-width:0 1px}.items{margin:4mm 0}.items th,.items td{border-bottom:1px solid #ccc}
    .totales{width:80mm;margin-left:auto}.pie{display:grid;grid-template-columns:1fr 34mm 62mm;gap:4mm;align-items:end;break-inside:avoid}.qr{width:34mm}`,
};

export async function buildFacturaHtml(f: FacturaImpresa, items: readonly ItemComprobante[]): Promise<string> {
  const { letra, clase } = datosCbteTipo(f.cbte_tipo);
  const { emisor: e, receptor: r, importes: i } = f;
  const rollo = f.formato === 'rollo';
  const { lineas, ajusteCentavos } = detalleFactura(letra, f.concepto === null ? items : [
    { descripcion: f.concepto, cantidad: 1, precioUnitarioCentavos: f.importes.totalCentavos, subtotalCentavos: f.importes.totalCentavos, alicuotaIva: f.importes.alicuotas[0]?.alicuota ?? 0 },
  ], i.totalCentavos, i.netoCentavos + i.exentoCentavos + i.noGravadoCentavos);
  const qr = await QRCode.toString(f.qr, { type: 'svg', margin: 1, errorCorrectionLevel: 'M' });

  const deLinea = (l: (typeof lineas)[number]) => {
    const alicuota = l.alicuotaIva > 0 ? `${numero(l.alicuotaIva)}%` : '—';
    const bonificacion = l.bonificacionCentavos > 0 ? pesos(-l.bonificacionCentavos) : '';
    return rollo
      ? `<tr><td>${esc(l.descripcion)}<br>${numero(l.cantidad)} × ${pesos(l.precioCentavos)}${bonificacion && ` (bonif. ${bonificacion})`}${letra === 'A' ? ` · IVA ${alicuota}` : ''}</td><td class="r">${pesos(l.importeCentavos)}</td></tr>`
      : `<tr><td>${esc(l.descripcion)}</td><td class="r">${numero(l.cantidad)}</td><td class="r">${pesos(l.precioCentavos)}</td><td class="r">${bonificacion}</td>${letra === 'A' ? `<td class="r">${alicuota}</td>` : ''}<td class="r">${pesos(l.importeCentavos)}</td></tr>`;
  };
  const totales = [
    ajusteCentavos === 0 ? '' : fila('Descuentos y redondeo', ajusteCentavos),
    ...(letra === 'A' ? [
      fila('Neto gravado', i.netoCentavos),
      ...i.alicuotas.map((a) => fila(`IVA ${numero(a.alicuota)}%`, a.importeCentavos)),
      i.exentoCentavos > 0 ? fila('Exento', i.exentoCentavos) : '',
      i.noGravadoCentavos > 0 ? fila('No gravado', i.noGravadoCentavos) : '',
    ] : []),
    fila('TOTAL', i.totalCentavos, 'total'),
  ].join('');
  // El sistema solo conoce el IVA: los impuestos internos van en 0 (ADR-162, a validar con un contador).
  const transparencia = letra !== 'B' ? '' : `<strong>${rollo ? 'TRANSPARENCIA FISCAL' : 'Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)'}</strong>
    <table>${fila('IVA Contenido', i.ivaCentavos)}${fila('Otros Impuestos Nacionales Indirectos', 0)}</table>`;
  const documento = DOCUMENTO[r.doc_tipo] ? `<div>${DOCUMENTO[r.doc_tipo]} ${r.doc_tipo === 96 ? esc(r.doc_numero) : conGuiones(r.doc_numero)}</div>` : '';
  const condicionVenta = f.medios_pago.includes('cuenta_corriente') ? 'Cuenta corriente' : `Contado (${f.medios_pago.map(etiquetaMedio).join(', ')})`;
  const prueba = f.de_prueba ? '<div class="prueba">COMPROBANTE DE PRUEBA - SIN VALIDEZ FISCAL</div>' : '';

  return `<!DOCTYPE html><html lang="es"><head><meta charset="utf-8"><title>${CLASE_CBTE[clase]}</title><style>
    body{font-family:Arial,sans-serif;color:#000}table{width:100%;border-collapse:collapse}td,th{padding:1mm;vertical-align:top;text-align:left}
    td{overflow-wrap:anywhere}.r{text-align:right;white-space:nowrap}.c{text-align:center}.total{font-size:15px;font-weight:bold}
    .letra{border:1px solid #000;width:18mm;text-align:center;font-size:9px}.letra b{display:block;font-size:30px;line-height:1.1}
    .numero{font-size:16px;font-weight:bold}.prueba{border:2px solid #000;padding:1mm;margin:2mm 0;text-align:center;font-weight:bold}
    .bloque{border-top:1px solid #000;border-bottom:1px solid #000;padding:2mm 0;margin:2mm 0}.vto{font-size:12pt}.qr svg{display:block;width:100%}
    ${ESTILO[f.formato]}
  </style></head><body>
  <div class="c">ORIGINAL</div>${prueba}
  <div class="cab">
    <div><div class="numero">${esc(e.razon_social)}</div><div>${esc(e.domicilio_comercial)}</div><div>${LEYENDA_IVA[e.condicion_iva] ?? esc(e.condicion_iva)}</div></div>
    <div class="letra"><b>${letra}</b>Código Nº ${String(f.cbte_tipo).padStart(2, '0')}</div>
    <div><div class="numero">${CLASE_CBTE[clase].toUpperCase()} ${String(f.punto_venta).padStart(5, '0')}-${String(f.numero).padStart(8, '0')}</div><div>Fecha de emisión: ${fecha(f.fecha)}</div>
      <div>CUIT ${conGuiones(e.cuit)}</div>${e.ingresos_brutos ? `<div>Ingresos Brutos: ${esc(e.ingresos_brutos)}</div>` : ''}<div>INICIO DE ACTIVIDADES: ${fecha(e.inicio_actividades)}</div></div>
  </div>
  <div class="bloque"><div>${esc(r.nombre)}</div>${documento}${r.domicilio ? `<div>${esc(r.domicilio)}</div>` : ''}<div>${LEYENDA_IVA[r.condicion_iva] ?? esc(r.condicion_iva)}</div>
    <div>Condición de venta: ${esc(condicionVenta)}</div><div>Venta ${esc(f.numero_interno)}</div>${f.servicio ? `<div>Período facturado: ${fecha(f.servicio.desde)} al ${fecha(f.servicio.hasta)}</div><div>Vencimiento del pago: ${fecha(f.servicio.vencimiento_pago)}</div>` : ''}${f.asociado ? `<div>Comprobante asociado: ${nombreFactura(f.asociado)} del ${fecha(f.asociado.fecha)}</div>` : ''}</div>
  <table class="items"><thead><tr><th>Descripción</th><th class="r">Cantidad</th><th class="r">Precio unitario</th><th class="r">Bonif.</th>${letra === 'A' ? '<th class="r">IVA</th>' : ''}<th class="r">Importe</th></tr></thead>
    <tbody>${lineas.map(deLinea).join('')}</tbody></table>
  <table class="totales">${totales}</table>
  ${letra === 'A' && r.condicion_iva === 'Monotributo' ? `<p>${A_MONOTRIBUTISTA}</p>` : ''}
  <div class="pie bloque"><div>${transparencia}</div><div class="qr">${qr}</div>
    <div class="${rollo ? 'c' : 'r'}"><div>C.A.E. N° ${esc(f.cae)}</div><div class="vto">Fecha Vto.: ${fecha(f.cae_vencimiento)}</div></div></div>${prueba}
  </body></html>`;
}

/** HTML de la factura de una venta (o de una de sus notas), en el formato configurado en esta caja. */
export async function facturaDeVentaHtml(ventaId: string, items: readonly ItemComprobante[], comprobanteId?: string): Promise<string> {
  const f = await bridge().arca.facturaImpresa({ venta_id: ventaId, ...(comprobanteId ? { comprobante_id: comprobanteId } : {}) });
  if (!f) throw new Error('FACTURA_SIN_CAE');
  return buildFacturaHtml(f, items);
}
