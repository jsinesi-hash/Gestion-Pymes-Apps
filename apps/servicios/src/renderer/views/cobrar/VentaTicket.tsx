import { useCallback } from 'react';
import { ivaPorAlicuota, type ComprobantePayload, type ItemComprobante, type PagoComprobante } from '@ferreteria/shared';
import { AnulacionModal, Modal, TicketModal, bridge, useAuth } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { traerVenta, type Venta } from './api';

export function ticketDe(v: Venta): ComprobantePayload {
  const items: ItemComprobante[] = v.lineas.map((l) => ({
    descripcion: l.empleado ? `${l.descripcion} (${l.empleado})` : l.descripcion,
    cantidad: l.cantidad, precioUnitarioCentavos: l.precio_unitario_centavos, subtotalCentavos: l.subtotal_centavos, alicuotaIva: l.alicuota_iva,
  }));
  const descuentoGlobalCentavos = v.subtotal_centavos + v.ajuste_redondeo_centavos - v.total_centavos;
  return {
    tipo: 'ticket_interno', numero: v.numero_interno, fechaIso: new Date(v.fecha).toISOString(),
    receptor: { nombre: v.cliente_nombre, condicionFiscal: 'Consumidor Final' },
    items, ivaPorAlicuota: ivaPorAlicuota(items, descuentoGlobalCentavos), descuentoGlobalCentavos,
    ajusteRedondeoCentavos: v.ajuste_redondeo_centavos, totalCentavos: v.total_centavos,
    pagos: v.pagos.map((p) => ({ medio: p.medio, montoCentavos: p.monto_centavos }) as PagoComprobante),
    anulado: v.estado === 'anulada',
  };
}

/** El ticket de una venta, recién cobrada o abierta desde la caja: imprimir (el ticket o su factura), anular y nota de débito. */
export function VentaTicket({ ventaId, textoCerrar, onClose }: Readonly<{ ventaId: string; textoCerrar: string; onClose: () => void }>) {
  const { can } = useAuth();
  const { datos, error } = useCarga(useCallback(() => traerVenta(ventaId), [ventaId]));
  if (!datos) {
    return (
      <Modal titulo="Venta" onClose={onClose}>
        <div className="modal-body">{error ? <div className="alert-danger" role="alert">{error}</div> : <p>Cargando…</p>}</div>
      </Modal>
    );
  }
  return (
    <TicketModal
      comprobante={ticketDe(datos)}
      ventaId={ventaId}
      conNotaDebito={can('comprobante.nota_debito')}
      textoCerrar={textoCerrar}
      onNuevaVenta={onClose}
      onImprimir={(html) => bridge().print.html(html)}
      {...(can('venta.anular') ? { anulacion: (ctl: { onSuccess: () => void; onCancel: () => void }) => <AnulacionModal ventaId={ventaId} {...ctl} /> } : {})}
    />
  );
}
