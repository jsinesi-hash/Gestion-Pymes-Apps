import { describe, it, expect, vi } from 'vitest';
import { cleanup, render, screen, fireEvent, waitFor } from '@testing-library/react';
import type { ComprobantePayload } from '@ferreteria/shared';
import { configurarBridge } from '../../bridge';
import { TicketModal } from './TicketModal';

configurarBridge('appDePrueba');

const comp: ComprobantePayload = {
  tipo: 'ticket_interno', numero: 'V-C1-000001', fechaIso: '2026-10-13T15:30:00.000Z',
  receptor: { nombre: 'Consumidor Final', condicionFiscal: 'Consumidor Final' },
  items: [{ descripcion: 'Tornillo M6', cantidad: 1, precioUnitarioCentavos: 100000, subtotalCentavos: 100000, alicuotaIva: 21 }],
  ivaPorAlicuota: [{ alicuota: 21, netoCentavos: 82645, ivaCentavos: 17355 }],
  descuentoGlobalCentavos: 0, ajusteRedondeoCentavos: 0, totalCentavos: 100000,
  pagos: [{ medio: 'efectivo', montoCentavos: 100000 }],
};

describe('TicketModal (core)', () => {
  it('muestra número, ítems, total y forma de pago', () => {
    render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()} />);
    expect(screen.getByText('V-C1-000001')).toBeInTheDocument();
    expect(screen.getByText(/Tornillo M6 × 1/)).toBeInTheDocument();
    expect(screen.getAllByText(/1\.000,00/).length).toBeGreaterThan(0);
    expect(screen.getByText('Efectivo')).toBeInTheDocument();
  });

  it('Nueva venta dispara onNuevaVenta', () => {
    const onNueva = vi.fn();
    render(<TicketModal comprobante={comp} onNuevaVenta={onNueva} />);
    fireEvent.click(screen.getByRole('button', { name: /nueva venta/i }));
    expect(onNueva).toHaveBeenCalled();
  });

  it('Imprimir llama a onImprimir con el HTML del ticket; sin onImprimir no hay botón', async () => {
    const onImprimir = vi.fn().mockResolvedValue(undefined);
    const { unmount } = render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()} onImprimir={onImprimir} />);
    fireEvent.click(screen.getByRole('button', { name: /imprimir/i }));
    await waitFor(() => expect(onImprimir).toHaveBeenCalledTimes(1));
    expect(onImprimir.mock.calls[0][0]).toContain('TICKET INTERNO');
    unmount();
    render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /imprimir/i })).not.toBeInTheDocument();
  });

  it('el slot de anulación se muestra como botón y, al tener éxito, marca ANULADA', () => {
    render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()}
      anulacion={({ onSuccess }) => <button onClick={onSuccess}>confirmar-anulacion</button>} />);
    fireEvent.click(screen.getByRole('button', { name: /anular venta/i }));
    fireEvent.click(screen.getByText('confirmar-anulacion'));
    expect(screen.getByText('ANULADA')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /anular venta/i })).not.toBeInTheDocument();
  });

  it('sin slot de anulación no hay botón Anular', () => {
    render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()} />);
    expect(screen.queryByRole('button', { name: /anular/i })).not.toBeInTheDocument();
  });

  it('un comprobante ya anulado muestra ANULADA y no ofrece anular', () => {
    render(<TicketModal comprobante={{ ...comp, anulado: true }} onNuevaVenta={vi.fn()}
      anulacion={() => <div />} />);
    expect(screen.getByText('ANULADA')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /anular venta/i })).not.toBeInTheDocument();
  });

  it('Escape avanza a una nueva venta (el ticket no descarta nada)', () => {
    const onNueva = vi.fn();
    render(<TicketModal comprobante={comp} onNuevaVenta={onNueva} />);
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(onNueva).toHaveBeenCalledTimes(1);
  });

  it('si Imprimir falla o el usuario cancela, no rompe y el botón se vuelve a habilitar', async () => {
    const onImprimir = vi.fn().mockRejectedValue(new Error('cancelled'));
    render(<TicketModal comprobante={comp} onNuevaVenta={vi.fn()} onImprimir={onImprimir} />);
    fireEvent.click(screen.getByRole('button', { name: /imprimir/i }));
    await waitFor(() => expect(onImprimir).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByRole('button', { name: /imprimir/i })).toBeEnabled());
  });

  describe('con factura de ARCA', () => {
    const autorizada = { id: 'f', motivo: null, importe_total_centavos: 12100, venta_anulada: false, notas: [], estado: 'autorizado', cbte_tipo: 6, punto_venta: 4, numero: 12, cae: '70000000000001', cae_vencimiento: 1, de_prueba: true, observaciones: null, error: null };
    const impresa = {
      formato: 'rollo', cbte_tipo: 6, punto_venta: 4, numero: 12, fecha: '2026-12-22', cae: '70000000000001', cae_vencimiento: '2027-01-01', concepto: null, servicio: null, asociado: null, numero_interno: 'V-C1-000001', de_prueba: true, qr: 'x',
      emisor: { cuit: '30711111111', razon_social: 'Kiosco', domicilio_comercial: 'Mitre 1', condicion_iva: 'Responsable Inscripto', ingresos_brutos: '1', inicio_actividades: '2020-03-01' },
      receptor: { nombre: 'Consumidor Final', domicilio: null, condicion_iva: 'Consumidor Final', doc_tipo: 99, doc_numero: '0' },
      importes: { netoCentavos: 82645, ivaCentavos: 17355, exentoCentavos: 0, noGravadoCentavos: 0, totalCentavos: 100000, alicuotas: [] }, medios_pago: ['efectivo'],
    };
    const montar = (facturaImpresa: () => Promise<unknown>) => {
      (globalThis as any).appDePrueba = { arca: { factura: async () => autorizada, facturaImpresa } };
      const onImprimir = vi.fn().mockResolvedValue(undefined);
      render(<TicketModal comprobante={comp} ventaId="v1" onNuevaVenta={vi.fn()} onImprimir={onImprimir} />);
      return onImprimir;
    };

    it('imprime la factura en lugar del ticket interno', async () => {
      const onImprimir = montar(async () => impresa);
      fireEvent.click(await screen.findByRole('button', { name: 'Imprimir factura' }));
      await waitFor(() => expect(onImprimir).toHaveBeenCalledTimes(1));
      expect(onImprimir.mock.calls[0]![0]).toContain('FACTURA 00004-00000012');
      expect(onImprimir.mock.calls[0]![0]).not.toContain('TICKET INTERNO');
    });

    it('la nota de débito se ofrece solo si la pantalla la pide', async () => {
      montar(async () => impresa);
      await screen.findByRole('button', { name: 'Imprimir factura' });
      expect(screen.queryByRole('button', { name: 'Nota de débito' })).toBeNull();
      cleanup();
      render(<TicketModal comprobante={comp} ventaId="v1" conNotaDebito onNuevaVenta={vi.fn()} />);
      fireEvent.click(await screen.findByRole('button', { name: 'Nota de débito' }));
      expect(await screen.findByLabelText(/motivo/i)).toBeInTheDocument();
    });

    it('si no se puede armar, lo dice y no imprime nada', async () => {
      const onImprimir = montar(async () => { throw new Error('UNAUTHENTICATED'); });
      fireEvent.click(await screen.findByRole('button', { name: 'Imprimir factura' }));
      expect(await screen.findByRole('alert')).toBeInTheDocument();
      expect(onImprimir).not.toHaveBeenCalled();
      expect(screen.getByRole('button', { name: 'Imprimir factura' })).toBeEnabled();
    });
  });
});
