import { useState, useEffect } from 'react';
import { useAuth, AnulacionModal, FacturaVenta, NotaDebitoModal, facturaDeVentaHtml, leyendaTicket, traducirError, useFacturaVenta, bridge, Modal } from '@core/ui';
import { GenerarRemitoModal } from '../remitos/GenerarRemitoModal';
import { ticketDesdeVentaRetail } from '../pos/ticketRetail';
import { useRemitosHabilitado } from '../../hooks/useRemitos';

type VentaData = {
  venta: any;
  detalles: any[];
  comprobante: any;
  cliente: { nombre_completo: string } | null;
};

type Props = {
  ventaId: string;
  onClose: () => void;
  onAnulada: () => void;
};

function fmt(n: number) {
  return n.toLocaleString('es-AR', { minimumFractionDigits: 2, maximumFractionDigits: 2 });
}

function fmtFecha(v: any) {
  try {
    return (v instanceof Date ? v : new Date(v)).toLocaleString('es-AR', {
      day: '2-digit', month: '2-digit', year: '2-digit',
      hour: '2-digit', minute: '2-digit',
    });
  } catch { return '—'; }
}

function buildTicketHtml(venta: any, detalles: any[], leyenda?: string): string {
  const fecha = new Date(venta.fecha).toLocaleString('es-AR', {
    day: '2-digit', month: '2-digit', year: '2-digit',
    hour: '2-digit', minute: '2-digit',
  });
  const formaPago = venta.forma_pago.charAt(0).toUpperCase() + venta.forma_pago.slice(1);
  const rows = detalles.map((d: any) =>
    `<tr><td>${d.descripcion} × ${d.cantidad}</td><td align="right">$ ${fmt(d.subtotal_centavos / 100)}</td></tr>`
  ).join('');
  const descRow = venta.descuento_global > 0
    ? `<tr><td>Descuento global</td><td align="right">-${venta.descuento_global}%</td></tr>` : '';
  const ajusteRow = venta.ajuste_redondeo_centavos === 0
    ? '' : `<tr><td>Ajuste redondeo</td><td align="right">$ ${fmt(venta.ajuste_redondeo_centavos / 100)}</td></tr>`;
  return `<!DOCTYPE html><html><head><meta charset="utf-8"><style>
    body{font-family:monospace;font-size:12px;width:80mm;margin:0 auto;padding:8px}
    table{width:100%;border-collapse:collapse}td{padding:2px 4px}
    .hdr{text-align:center;margin-bottom:8px}
    .tot{border-top:1px solid #000;font-weight:bold;font-size:14px}
    hr{border:none;border-top:1px dashed #999}
  </style></head><body>
  <div class="hdr"><div style="font-size:18px;font-weight:bold">TICKET INTERNO</div>
  <div>${venta.numero_interno}</div><div>${fecha}</div>${leyenda ? `<div>${leyenda}</div>` : ''}</div>
  <hr/><table>${rows}${descRow}${ajusteRow}
  <tr class="tot"><td>TOTAL</td><td align="right">$ ${fmt(venta.total_centavos / 100)}</td></tr>
  <tr><td>Forma de pago</td><td align="right">${formaPago}</td></tr>
  </table><hr/>
  </body></html>`;
}

export function VentaDetalleModal({ ventaId, onClose, onAnulada }: Readonly<Props>) {
  const { can } = useAuth();
  const remitosHabilitado = useRemitosHabilitado();
  const [showRemito, setShowRemito] = useState(false);
  const [avisoRemito, setAvisoRemito] = useState<string | null>(null);
  const [data, setData] = useState<VentaData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [showAnulacion, setShowAnulacion] = useState(false);
  const [anulada, setAnulada] = useState(false);
  const [printing, setPrinting] = useState(false);
  const [errorImpresion, setErrorImpresion] = useState<string | null>(null);
  const [debitando, setDebitando] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const factura = useFacturaVenta(ventaId, recarga);
  const conFactura = factura.factura?.estado === 'autorizado' && !anulada;


  useEffect(() => {
    bridge().venta.get({ id: ventaId })
      .then((result: VentaData | null) => {
        if (!result) { setError('Venta no encontrada'); return; }
        setData(result);
        if (result.venta.estado === 'anulada') setAnulada(true);
      })
      .catch(() => setError('Error al cargar la venta'))
      .finally(() => setLoading(false));
  }, [ventaId]);

  async function handleImprimir(comprobanteId?: string) {
    if (!data) return;
    setPrinting(true); setErrorImpresion(null);
    try {
      let html: string;
      try {
        html = conFactura || comprobanteId
          ? await facturaDeVentaHtml(ventaId, ticketDesdeVentaRetail(data, '').items, comprobanteId)
          : buildTicketHtml(data.venta, data.detalles, leyendaTicket(factura.factura));
      } catch (e) { setErrorImpresion(traducirError(e).mensaje); return; }
      await bridge().catalogo.print.html(html);
    } catch {
      // print cancelled or failed — no action needed
    } finally {
      setPrinting(false);
    }
  }

  if (loading) {
    return (
      <Modal ariaLabel="Cargando venta" ancho={640} onClose={onClose} bloqueado={showRemito || showAnulacion || debitando}>
        <div className="modal-body" style={{ textAlign: 'center', padding: '2rem' }}>Cargando…</div>
      </Modal>
    );
  }

  if (error || !data) {
    return (
      <Modal ariaLabel="Detalle de venta" ancho={640} onClose={onClose} bloqueado={showRemito || showAnulacion || debitando}>
        <div className="modal-header"><span className="modal-title">Detalle de venta</span></div>
        <div className="modal-body"><div className="alert-danger">{error ?? 'Error desconocido'}</div></div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={onClose}>Cerrar</button>
        </div>
      </Modal>
    );
  }

  const { venta, detalles, comprobante, cliente } = data;
  const puedeAnular = can('venta.anular') && venta.estado === 'confirmada' && !anulada;
  // ADR-045: el remito es opt-in sobre una venta confirmada, nunca automatico.
  const puedeRemitir = remitosHabilitado && can('remito.crear') && venta.estado === 'confirmada' && !anulada;
  const formaPagoLabel = venta.forma_pago.charAt(0).toUpperCase() + venta.forma_pago.slice(1);

  return (
    <>
      {/* `bloqueado` mientras un hijo (remito/anulación) está abierto encima: un solo Escape
          cierra solo el modal de arriba. */}
      <Modal ariaLabel="Detalle de venta" ancho={640} onClose={onClose} bloqueado={showRemito || showAnulacion || debitando} style={{ maxHeight: '90vh', overflow: 'auto' }}>
        <div className="modal-header">
          <div>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.1em', color: 'var(--ink-3)', fontWeight: 700 }}>
              Detalle de venta
            </div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{venta.numero_interno}</div>
            <div className="text-muted text-sm">{fmtFecha(venta.fecha)}</div>
          </div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
            {anulada && (
              <span style={{ padding: '4px 10px', borderRadius: 999, background: 'rgba(192,57,43,.15)', color: 'var(--danger)', fontSize: 12, fontWeight: 700 }}>
                ANULADA
              </span>
            )}
            <button type="button" className="ia" onClick={onClose} aria-label="Cerrar">
              <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2">
                <line x1="18" y1="6" x2="6" y2="18"/><line x1="6" y1="6" x2="18" y2="18"/>
              </svg>
            </button>
          </div>
        </div>

        <div className="modal-body">
          <FacturaVenta {...factura} onImprimir={handleImprimir} />
          <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8, marginBottom: 16 }}>
            <div className="card" style={{ padding: 'var(--pad)' }}>
              <div className="shift-label">Comprobante</div>
              <div className="num" style={{ fontWeight: 700 }}>{venta.numero_interno}</div>
              <div className="text-muted text-xs">
                {comprobante?.tipo === 'ticket_interno' ? 'Ticket interno' : (comprobante?.tipo ?? '—')}
              </div>
            </div>
            <div className="card" style={{ padding: 'var(--pad)' }}>
              <div className="shift-label">Cliente</div>
              <div style={{ fontWeight: 600 }}>{cliente?.nombre_completo ?? '—'}</div>
            </div>
            <div className="card" style={{ padding: 'var(--pad)' }}>
              <div className="shift-label">Forma de pago</div>
              <div style={{ fontWeight: 600 }}>{formaPagoLabel}</div>
              <div className="text-muted text-xs">{anulada ? 'Anulada' : 'Confirmada'}</div>
            </div>
          </div>

          <div className="table-wrap">
            <table>
              <thead>
                <tr>
                  <th>Descripción</th>
                  <th className="r">Cant.</th>
                  <th className="r">Precio u.</th>
                  <th className="r">Subtotal</th>
                </tr>
              </thead>
              <tbody>
                {detalles.map((d: any) => (
                  <tr key={d.id}>
                    <td>{d.descripcion}</td>
                    <td className="r num">{d.cantidad}</td>
                    <td className="r num">$ {fmt(d.precio_unitario_centavos / 100)}</td>
                    <td className="r num">$ {fmt(d.subtotal_centavos / 100)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div style={{ marginTop: 8 }}>
            {venta.descuento_global > 0 && (
              <div className="srow">
                <span className="sl text-muted">Descuento global</span>
                <span className="sv num text-muted">-{venta.descuento_global}%</span>
              </div>
            )}
            {venta.ajuste_redondeo_centavos !== 0 && (
              <div className="srow">
                <span className="sl text-muted">Ajuste redondeo</span>
                <span className="sv num text-muted">$ {fmt(venta.ajuste_redondeo_centavos / 100)}</span>
              </div>
            )}
            <div className="srow total">
              <span className="sl">TOTAL</span>
              <span className="sv num" style={{ color: 'var(--accent)' }}>$ {fmt(venta.total_centavos / 100)}</span>
            </div>
          </div>
        </div>

        <div className="modal-footer">
          {errorImpresion && <span className="field-error" role="alert" style={{ marginRight: 'auto' }}>{errorImpresion}</span>}
          {avisoRemito && (
            <span className="text-muted text-sm" style={{ marginRight: 'auto' }}>{avisoRemito}</span>
          )}
          <button type="button" className="btn-secondary" onClick={() => handleImprimir()} disabled={printing}>
            {printing ? 'Abriendo...' : conFactura ? 'Imprimir factura' : 'Reimprimir'}
          </button>
          {puedeRemitir && (
            <button type="button" className="btn-secondary" onClick={() => setShowRemito(true)}>
              Generar remito
            </button>
          )}
          {can('comprobante.nota_debito') && factura.factura?.estado === 'autorizado' && !factura.factura.venta_anulada && (
            <button type="button" className="btn-secondary" onClick={() => setDebitando(true)}>Nota de débito</button>
          )}
          {puedeAnular && (
            <button type="button" className="btn-danger" onClick={() => setShowAnulacion(true)}>
              Cancelar venta
            </button>
          )}
        </div>
      </Modal>

      {showRemito && (
        <GenerarRemitoModal
          ventaId={venta.id}
          onClose={() => setShowRemito(false)}
          onCreado={(r) => { setShowRemito(false); setAvisoRemito(`Remito ${r.numero} emitido.`); }}
        />
      )}

      {debitando && (
        <NotaDebitoModal
          ventaId={ventaId}
          conIva={![11, 12, 13].includes(factura.factura?.cbte_tipo ?? 0)}
          onSuccess={() => { setDebitando(false); setRecarga((n) => n + 1); }}
          onCancel={() => setDebitando(false)}
        />
      )}

      {showAnulacion && (
        <AnulacionModal
          ventaId={venta.id}
          onSuccess={() => { setAnulada(true); setRecarga((n) => n + 1); setShowAnulacion(false); onAnulada(); }}
          onCancel={() => setShowAnulacion(false)}
        />
      )}
    </>
  );
}
