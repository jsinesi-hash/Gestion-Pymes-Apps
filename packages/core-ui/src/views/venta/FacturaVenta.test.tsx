import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ComprobantePayload } from '@ferreteria/shared';
import type { FacturaArca } from '@core/preload';
import { configurarBridge } from '../../bridge';
import { leyendaTicket, textoFactura } from '../../lib/facturaArca';
import { FacturaVenta } from './FacturaVenta';
import { TicketModal } from './TicketModal';

configurarBridge('appDePrueba');
afterEach(() => { delete (globalThis as any).appDePrueba; vi.useRealTimers(); });

const pendiente: FacturaArca = { id: 'f', motivo: null, importe_total_centavos: 12100, venta_anulada: false, notas: [], estado: 'pendiente_cae', cbte_tipo: 6, punto_venta: null, numero: null, cae: null, cae_vencimiento: null, de_prueba: true, observaciones: null, error: null };
const autorizada: FacturaArca = { ...pendiente, estado: 'autorizado', punto_venta: 4, numero: 12, cae: '70000000000001', cae_vencimiento: Date.UTC(2027, 0, 1, 15) };
const comp: ComprobantePayload = {
  tipo: 'ticket_interno', numero: 'V-C1-000001', fechaIso: '2026-10-13T15:30:00.000Z', receptor: { nombre: 'CF', condicionFiscal: 'Consumidor Final' },
  items: [], ivaPorAlicuota: [], descuentoGlobalCentavos: 0, ajusteRedondeoCentavos: 0, totalCentavos: 100, pagos: [],
};
function montar(factura: ReturnType<typeof vi.fn>) {
  (globalThis as any).appDePrueba = { arca: { factura } };
  const onImprimir = vi.fn().mockResolvedValue(undefined);
  render(<TicketModal comprobante={comp} ventaId="v1" onNuevaVenta={vi.fn()} onImprimir={onImprimir} />);
  return onImprimir;
}

describe('factura en el ticket', () => {
  it('pide el CAE y muestra la factura, lista para imprimir', async () => {
    let llegar!: (f: FacturaArca) => void;
    const factura = vi.fn().mockResolvedValueOnce(pendiente).mockReturnValueOnce(new Promise((r) => { llegar = r; }));
    montar(factura);
    expect(await screen.findByText('Pidiendo la factura a ARCA…')).toBeInTheDocument();
    expect(factura).toHaveBeenLastCalledWith({ venta_id: 'v1', esperar: true });
    await act(async () => llegar(autorizada));
    expect(screen.getByTestId('factura-venta')).toHaveTextContent('Factura B 00004-00000012 (prueba, sin validez fiscal)CAE 70000000000001');
    expect(screen.getByRole('button', { name: 'Imprimir factura' })).toBeEnabled();
  });

  it('si no llega a tiempo queda pendiente, lo dice el ticket, y aparece cuando llega', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const factura = vi.fn().mockResolvedValueOnce(pendiente).mockResolvedValueOnce(pendiente).mockResolvedValue(autorizada);
    const onImprimir = montar(factura);
    expect(await screen.findByText('Factura pendiente')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }));
    await waitFor(() => expect(onImprimir.mock.calls[0]![0]).toContain('<div>Factura pendiente</div>'));
    await act(async () => { await vi.advanceTimersByTimeAsync(5_000); });
    expect(await screen.findByText(/00004-00000012/)).toBeInTheDocument();
  });

  it('la caja no factura: el ticket queda como siempre', async () => {
    const factura = vi.fn().mockResolvedValue(null);
    const onImprimir = montar(factura);
    await waitFor(() => expect(factura).toHaveBeenCalledTimes(1));
    expect(screen.queryByTestId('factura-venta')).toBeNull();
    fireEvent.click(screen.getByRole('button', { name: 'Imprimir' }));
    await waitFor(() => expect(onImprimir.mock.calls[0]![0]).not.toMatch(/factura/i));
  });
});

describe('notas', () => {
  const nota = { ...autorizada, id: 'nc', cbte_tipo: 8, numero: 3, motivo: 'Se arrepintió' };
  const montarFactura = (f: FacturaArca) => {
    const onImprimir = vi.fn();
    render(<FacturaVenta factura={f} pidiendo={false} onImprimir={onImprimir} />);
    return onImprimir;
  };

  it('venta anulada: muestra la nota con su motivo y deja imprimir las dos', () => {
    const onImprimir = montarFactura({ ...autorizada, venta_anulada: true, notas: [nota] });
    expect(screen.getByTestId('nota-venta')).toHaveTextContent('Nota de crédito B 00004-00000003 (prueba, sin validez fiscal)$ 121,00 · Se arrepintió');
    fireEvent.click(screen.getByRole('button', { name: /Imprimir Nota de crédito B/ }));
    fireEvent.click(screen.getByRole('button', { name: /Imprimir Factura B/ }));
    expect(onImprimir.mock.calls).toEqual([['nc'], ['f']]);
    expect(screen.queryByText('Falta la nota de crédito')).toBeNull();
  });

  it('la facturó otra caja y todavía no salió: lo dice; una nota de débito no cuenta como de crédito', () => {
    montarFactura({ ...autorizada, venta_anulada: true, notas: [{ ...nota, cbte_tipo: 7 }] });
    expect(screen.getByText('Falta la nota de crédito')).toBeInTheDocument();
  });

  it('una nota pendiente también se espera', async () => {
    const f = { ...autorizada, notas: [{ ...nota, estado: 'pendiente_cae' as const }] };
    const factura = vi.fn().mockResolvedValueOnce(f).mockResolvedValue({ ...f, notas: [nota] });
    montar(factura);
    expect(await screen.findByText(/00004-00000003/)).toBeInTheDocument();
    expect(factura).toHaveBeenLastCalledWith({ venta_id: 'v1', esperar: true });
  });
});

describe('textos', () => {
  it('un error que no se arregla solo dice qué revisar; uno pasajero, que sale sola', () => {
    expect(textoFactura({ ...pendiente, error: { categoria: 'reloj', mensaje: 'x' } }, false)).toMatchObject({ tono: 'danger', detalle: expect.stringContaining('hora de esta PC') });
    expect(textoFactura({ ...pendiente, error: { categoria: 'sin_conexion', mensaje: 'x' } }, false)).toMatchObject({ tono: 'warn', detalle: expect.stringContaining('se pide sola') });
  });

  it('rechazada: motivo propio explicado, el de ARCA tal cual, y sin leyenda en el ticket', () => {
    const r: FacturaArca = { ...pendiente, estado: 'rechazado', observaciones: 'RECEPTOR_SIN_CUIT' };
    expect(textoFactura(r, false).detalle).toMatch(/CUIT cargado para recibir una Factura A/);
    expect(textoFactura({ ...r, observaciones: '10015: DocNro invalido' }, false).detalle).toBe('ARCA la rechazó: 10015: DocNro invalido');
    expect(leyendaTicket(r)).toBeUndefined();
  });
});
