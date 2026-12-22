import { useEffect, useState } from 'react';
import type { FacturaArca } from '@core/preload';
import { bridge } from '../../bridge';
import { textoFactura } from '../../lib/facturaArca';

const CADA_MS = 5_000;

/**
 * Factura de una venta (ADR-162). Si está pendiente, la pide, espera unos segundos el CAE y después sigue mirando si llegó.
 * `factura` es null si la caja no factura o la venta es anterior.
 */
export function useFacturaVenta(ventaId: string | undefined): { factura: FacturaArca | null; pidiendo: boolean } {
  const [estado, setEstado] = useState<{ factura: FacturaArca | null; pidiendo: boolean }>({ factura: null, pidiendo: false });
  useEffect(() => {
    if (!ventaId) return undefined;
    let vivo = true;
    let t: ReturnType<typeof setTimeout> | undefined;
    const leer = async (esperar: boolean): Promise<FacturaArca | null> => bridge().arca.factura({ venta_id: ventaId, esperar });
    const seguir = (f: FacturaArca | null) => {
      if (!vivo) return;
      setEstado({ factura: f, pidiendo: false });
      if (f?.estado === 'pendiente_cae') t = setTimeout(() => { leer(false).then(seguir, () => seguir(f)); }, CADA_MS);
    };
    void (async () => {
      try {
        const f = await leer(false);
        if (!vivo) return;
        if (f?.estado !== 'pendiente_cae') { seguir(f); return; }
        setEstado({ factura: f, pidiendo: true });
        seguir(await leer(true).catch(() => f));
      } catch {
        // La venta ya está hecha: si no se puede leer la factura, el ticket se muestra igual.
      }
    })();
    return () => { vivo = false; clearTimeout(t); };
  }, [ventaId]);
  return estado;
}

const CLASE = { ok: 'alert-ok', warn: 'alert-warn', danger: 'alert-danger' };

export function FacturaVenta({ factura, pidiendo }: Readonly<{ factura: FacturaArca | null; pidiendo: boolean }>) {
  if (!factura) return null;
  const { tono, texto, detalle } = textoFactura(factura, pidiendo);
  return (
    <div className={CLASE[tono]} role="status" data-testid="factura-venta" style={{ marginBottom: 12 }}>
      <strong>{texto}</strong>
      {detalle && <div style={{ fontSize: 12, marginTop: 2, whiteSpace: 'pre-line' }}>{detalle}</div>}
    </div>
  );
}
