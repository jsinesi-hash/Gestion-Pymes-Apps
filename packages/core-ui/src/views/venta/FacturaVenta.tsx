import { useEffect, useState } from 'react';
import type { ComprobanteFiscal, FacturaArca } from '@core/preload';
import { datosCbteTipo } from '@ferreteria/shared';
import { bridge } from '../../bridge';
import { textoFactura } from '../../lib/facturaArca';
import { formatPesos } from './ticketHtml';

const CADA_MS = 5_000;

const hayPendiente = (f: FacturaArca | null) => !!f && [f, ...f.notas].some((c) => c.estado === 'pendiente_cae');

/**
 * Factura de una venta y sus notas (ADR-162). Si algo está pendiente, lo pide, espera unos segundos el CAE y después sigue
 * mirando si llegó. `factura` es null si la caja no factura o la venta es anterior. Cambiar `recarga` vuelve a leer.
 */
export function useFacturaVenta(ventaId: string | undefined, recarga = 0): { factura: FacturaArca | null; pidiendo: boolean } {
  const [estado, setEstado] = useState<{ factura: FacturaArca | null; pidiendo: boolean }>({ factura: null, pidiendo: false });
  useEffect(() => {
    if (!ventaId) return undefined;
    let vivo = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    const leer = async (esperar: boolean): Promise<FacturaArca | null> => bridge().arca.factura({ venta_id: ventaId, esperar });
    const seguir = (f: FacturaArca | null) => {
      if (!vivo) return;
      setEstado({ factura: f, pidiendo: false });
      if (hayPendiente(f)) t = setTimeout(() => { leer(false).then(seguir, () => seguir(f)); }, CADA_MS);
    };
    void (async () => {
      try {
        const f = await leer(false);
        if (!vivo) return;
        if (!hayPendiente(f)) { seguir(f); return; }
        setEstado({ factura: f, pidiendo: true });
        seguir(await leer(true).catch(() => f));
      } catch {
        // La venta ya está hecha: si no se puede leer la factura, el ticket se muestra igual.
      }
    })();
    return () => { vivo = false; clearTimeout(t); };
  }, [ventaId, recarga]);
  return estado;
}

const CLASE = { ok: 'alert-ok', warn: 'alert-warn', danger: 'alert-danger' };

type Props = {
  factura: FacturaArca | null;
  pidiendo: boolean;
  /** Imprime una nota, o la factura de una venta anulada. Si se omite, no hay botones. */
  onImprimir?: (comprobanteId: string) => void;
};

export function FacturaVenta({ factura, pidiendo, onImprimir }: Readonly<Props>) {
  if (!factura) return null;
  const aviso = (c: ComprobanteFiscal, esFactura: boolean) => {
    const { tono, texto, detalle } = textoFactura(c, pidiendo);
    return (
      <div key={c.id} className={CLASE[tono]} role="status" data-testid={esFactura ? 'factura-venta' : 'nota-venta'} style={{ marginBottom: 12 }}>
        <strong>{texto}</strong>
        {!esFactura && <div style={{ fontSize: 12 }}>$ {formatPesos(c.importe_total_centavos)}{c.motivo && ` · ${c.motivo}`}</div>}
        {detalle && <div style={{ fontSize: 12, marginTop: 2, whiteSpace: 'pre-line' }}>{detalle}</div>}
        {onImprimir && c.estado === 'autorizado' && (!esFactura || factura.venta_anulada) && (
          <button type="button" className="btn-secondary" style={{ marginTop: 6 }} aria-label={`Imprimir ${texto}`} onClick={() => onImprimir(c.id)}>Imprimir</button>
        )}
      </div>
    );
  };
  const faltaNota = factura.venta_anulada && factura.estado === 'autorizado' && !factura.notas.some((n) => datosCbteTipo(n.cbte_tipo).clase === 'nota_credito');
  return (
    <>
      {aviso(factura, true)}
      {factura.notas.map((n) => aviso(n, false))}
      {faltaNota && <div className="alert-warn" role="status" style={{ marginBottom: 12 }}><strong>Falta la nota de crédito</strong><div style={{ fontSize: 12 }}>La pide sola la caja que facturó la venta, cuando esté conectada.</div></div>}
    </>
  );
}
