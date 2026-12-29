import { useState, type ReactNode } from 'react';
import { datosCbteTipo, type ComprobantePayload } from '@ferreteria/shared';
import { Modal } from '../../components/Modal';
import { traducirError } from '../../lib/errores';
import { leyendaTicket } from '../../lib/facturaArca';
import { FacturaVenta, useFacturaVenta } from './FacturaVenta';
import { facturaDeVentaHtml } from './facturaHtml';
import { NotaDebitoModal } from './NotaDebitoModal';
import { buildTicketHtml, etiquetaMedio, formatPesos } from './ticketHtml';

type Props = {
  comprobante: ComprobantePayload;
  /** Para mostrar su factura, si la caja factura (ADR-162). */
  ventaId?: string;
  onNuevaVenta: () => void;
  /** Texto del botón que cierra, si no sigue otra venta. */
  textoCerrar?: string;
  /** Si se omite, no se muestra el botón Imprimir. Recibe el HTML del ticket. */
  onImprimir?: (html: string) => Promise<void>;
  /** Ofrece una nota de débito si la venta tiene su factura autorizada. */
  conNotaDebito?: boolean;
  /** Slot de anulación: la app dibuja su propio modal. Si se omite, no hay botón Anular. */
  anulacion?: (ctl: { onSuccess: () => void; onCancel: () => void }) => ReactNode;
};

export function TicketModal({ comprobante, ventaId, onNuevaVenta, textoCerrar = 'Nueva venta', onImprimir, conNotaDebito = false, anulacion }: Readonly<Props>) {
  const [showAnulacion, setShowAnulacion] = useState(false);
  const [anulada, setAnulada] = useState(!!comprobante.anulado);
  const [printing, setPrinting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [debitando, setDebitando] = useState(false);
  const [recarga, setRecarga] = useState(0);
  const factura = useFacturaVenta(ventaId, recarga);
  const conFactura = factura.factura?.estado === 'autorizado' && !anulada;

  async function handleImprimir(comprobanteId?: string) {
    setPrinting(true); setError(null);
    try {
      let html: string;
      try {
        html = conFactura || comprobanteId ? await facturaDeVentaHtml(ventaId!, comprobante.items, comprobanteId) : buildTicketHtml({ ...comprobante, anulado: anulada }, leyendaTicket(factura.factura));
      } catch (e) { setError(traducirError(e).mensaje); return; }
      await onImprimir?.(html);
    } catch {
      // print cancelled or failed — no action needed
    } finally {
      setPrinting(false);
    }
  }

  return (
    <>
      {/* Escape avanza a una nueva venta (el ticket no descarta nada). Con la anulación abierta,
          ese modal queda arriba en la pila y toma el Escape primero. */}
      <Modal ariaLabel="Ticket interno" ancho={420} style={{ maxHeight: '90vh', overflow: 'auto' }} onClose={onNuevaVenta}>
        <div className="modal-header">
          <div>
            <div style={{ fontSize: 11, textTransform: 'uppercase', letterSpacing: '.1em', color: 'var(--ink-3)', fontWeight: 700 }}>Ticket interno</div>
            <div className="num" style={{ fontSize: 20, fontWeight: 800, marginTop: 2 }}>{comprobante.numero}</div>
          </div>
          {anulada && (
            <span style={{ padding: '4px 10px', borderRadius: 999, background: 'rgba(192,57,43,.15)', color: 'var(--danger)', fontSize: 12, fontWeight: 700 }}>
              ANULADA
            </span>
          )}
        </div>

        <div className="modal-body" style={{ flex: 1 }}>
          <FacturaVenta {...factura} {...(onImprimir ? { onImprimir: handleImprimir } : {})} />
          {comprobante.items.map((it, idx) => (
            <div key={idx} className="srow">
              <span className="sl">{it.descripcion} × {it.cantidad}</span>
              <span className="sv num">$ {formatPesos(it.subtotalCentavos)}</span>
            </div>
          ))}
          {comprobante.descuentoGlobalCentavos > 0 && (
            <div className="srow">
              <span className="sl text-muted">Descuento global</span>
              <span className="sv num text-muted">-$ {formatPesos(comprobante.descuentoGlobalCentavos)}</span>
            </div>
          )}
          {comprobante.ajusteRedondeoCentavos !== 0 && (
            <div className="srow">
              <span className="sl text-muted">Ajuste redondeo</span>
              <span className="sv num text-muted">$ {formatPesos(comprobante.ajusteRedondeoCentavos)}</span>
            </div>
          )}
          <div className="srow total">
            <span className="sl">TOTAL</span>
            <span className="sv num" style={{ color: 'var(--accent)' }}>$ {formatPesos(comprobante.totalCentavos)}</span>
          </div>
          {comprobante.pagos.map((p, idx) => (
            <div key={idx} className="text-muted text-sm">{etiquetaMedio(p.medio)}</div>
          ))}
        </div>

        <div className="modal-footer" style={{ flexDirection: 'column', alignItems: 'stretch' }}>
          {error && <div className="alert-danger" role="alert">{error}</div>}
          <button type="button" onClick={onNuevaVenta} className="btn-primary" style={{ justifyContent: 'center', fontSize: 15 }}>
            {textoCerrar}
          </button>
          <div style={{ display: 'flex', gap: 8 }}>
            {onImprimir && (
              <button type="button" className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => handleImprimir()} disabled={printing}>
                {printing ? 'Abriendo...' : conFactura ? 'Imprimir factura' : 'Imprimir'}
              </button>
            )}
            {conNotaDebito && conFactura && (
              <button type="button" className="btn-secondary" style={{ flex: 1, justifyContent: 'center' }} onClick={() => setDebitando(true)}>Nota de débito</button>
            )}
            {anulacion && !anulada && (
              <button type="button" onClick={() => setShowAnulacion(true)} className="btn-danger" style={{ flex: 1, justifyContent: 'center' }}>
                Anular venta
              </button>
            )}
          </div>
        </div>
      </Modal>

      {debitando && ventaId && factura.factura && (
        <NotaDebitoModal
          ventaId={ventaId}
          conIva={datosCbteTipo(factura.factura.cbte_tipo).letra !== 'C'}
          onSuccess={() => { setDebitando(false); setRecarga((n) => n + 1); }}
          onCancel={() => setDebitando(false)}
        />
      )}
      {showAnulacion && anulacion?.({
        onSuccess: () => { setAnulada(true); setShowAnulacion(false); setRecarga((n) => n + 1); },
        onCancel: () => setShowAnulacion(false),
      })}
    </>
  );
}
