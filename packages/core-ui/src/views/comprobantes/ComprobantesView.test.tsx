import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthContext } from '../../auth/AuthContext';
import { configurarBridge } from '../../bridge';
import { __resetPersistentListState } from '../../hooks/usePersistentListState';
import { ComprobantesView } from './ComprobantesView';

configurarBridge('appDePrueba');
beforeEach(() => __resetPersistentListState());
afterEach(() => { delete (globalThis as any).appDePrueba; });

const base = {
  id: 'f1', venta_id: 'v1', numero_interno: 'V-C1-000001', fecha: Date.UTC(2026, 11, 22, 15), estado: 'autorizado', cbte_tipo: 6, punto_venta: 4, numero: 12, cae: '7',
  cae_vencimiento: 1, receptor_nombre: 'Ana Paz', importe_total_centavos: 12_100, observaciones: null, error: null, motivo: null, de_prueba: true, propio: true,
};
const rechazada = { ...base, id: 'f2', venta_id: 'v2', numero_interno: 'V-C1-000002', estado: 'rechazado', cbte_tipo: 1, punto_venta: null, numero: null, observaciones: 'RECEPTOR_SIN_CUIT' };

function montar(filas: object[], arca: object = {}, hay_mas = false) {
  const comprobantes = vi.fn().mockResolvedValue({ filas, hay_mas });
  (globalThis as any).appDePrueba = { arca: { comprobantes, ...arca } };
  render(<AuthContext.Provider value={{ can: () => true } as any}>
    <ComprobantesView renderVentaDetalle={(id, cerrar) => <div role="dialog">Detalle {id}<button onClick={cerrar}>Cerrar</button></div>} />
  </AuthContext.Provider>);
  return comprobantes;
}

describe('ComprobantesView', () => {
  it('lista, explica el rechazo y abre la venta para verla o imprimir', async () => {
    const comprobantes = montar([base, rechazada]);
    expect(await screen.findByText(/Factura B 00004-00000012/)).toBeInTheDocument();
    expect(screen.getByText(/necesita un CUIT cargado/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ver la venta V-C1-000001' }));
    expect(screen.getByRole('dialog')).toHaveTextContent('Detalle v1');
    fireEvent.click(screen.getByRole('button', { name: 'Cerrar' }));
    await waitFor(() => expect(comprobantes).toHaveBeenCalledTimes(2)); // pudo anularse desde ahí
  });

  it('volver a pedir una rechazada: espera el CAE y lo dice', async () => {
    const emitir = vi.fn().mockResolvedValue(undefined);
    const factura = vi.fn().mockResolvedValue({ ...base, venta_anulada: false, notas: [] });
    montar([rechazada], { emitir, factura });
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a pedir V-C1-000002' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Listo: Factura B 00004-00000012.');
    expect(emitir).toHaveBeenCalledWith({ venta_id: 'v2' });
    expect(factura).toHaveBeenCalledWith({ venta_id: 'v2', esperar: true });
  });

  it('una nota se pide por su id; si ARCA la vuelve a rechazar, muestra por qué', async () => {
    const nota = { ...rechazada, id: 'n1', cbte_tipo: 8, observaciones: '10040: x' };
    const emitir = vi.fn().mockResolvedValue(undefined);
    montar([nota], { emitir, factura: vi.fn().mockResolvedValue({ ...base, notas: [{ ...nota, observaciones: '10041: fecha' }] }) });
    fireEvent.click(await screen.findByRole('button', { name: /Volver a pedir/ }));
    expect(await screen.findByRole('alert')).toHaveTextContent('ARCA la rechazó: 10041: fecha');
    expect(emitir).toHaveBeenCalledWith({ venta_id: 'v2', comprobante_id: 'n1' });
  });

  it('si no se puede, dice qué falta; la de otra caja no tiene botón', async () => {
    const sinFactura = { ...base, id: null, estado: 'sin_factura', cbte_tipo: null, numero: null, de_prueba: false };
    montar([sinFactura, { ...sinFactura, venta_id: 'v9', numero_interno: 'V-C2-000001', propio: false }], { emitir: vi.fn().mockRejectedValue(new Error('RECEPTOR_SIN_CUIT')) });
    fireEvent.click(await screen.findByRole('button', { name: 'Facturar V-C1-000001' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('necesita un CUIT cargado');
    expect(screen.queryByRole('button', { name: 'Facturar V-C2-000001' })).toBeNull();
    expect(screen.getByText('Es de otra caja')).toBeInTheDocument();
  });

  it('filtra y trae más', async () => {
    const comprobantes = montar(Array.from({ length: 100 }, (_, i) => ({ ...base, id: `f${i}` })), {}, true);
    fireEvent.click(await screen.findByRole('button', { name: 'Ver más' }));
    await waitFor(() => expect(comprobantes).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 1 })));
    fireEvent.change(screen.getByLabelText('Estado'), { target: { value: 'sin_factura' } });
    fireEvent.change(screen.getByLabelText('Desde'), { target: { value: '2026-12-01' } });
    await waitFor(() => expect(comprobantes).toHaveBeenLastCalledWith({ estado: 'sin_factura', clase: '', desde: '2026-12-01', hasta: '', texto: '', pagina: 0 }));
  });
});
