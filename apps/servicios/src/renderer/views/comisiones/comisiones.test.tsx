import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ComisionesView } from './ComisionesView';
import { esteMes } from './PeriodoCampos';

let permisos: string[];
let caja: { id: string } | null;
vi.mock('@core/ui', async (original) => ({
  ...(await original<object>()), useAuth: () => ({ can: (p: string) => permisos.includes(p) }), useCajaActiva: () => ({ caja }),
}));

const ANA = {
  empleado_id: 'e1', nombre: 'Ana Ruiz', activo: true, base_centavos: 2_500_000, comision_centavos: 1_000_000, pagado_centavos: 200_000, saldo_centavos: 800_000,
  propinas_centavos: 100_000, propinas_pendientes_centavos: 100_000,
};
const EVA = { ...ANA, empleado_id: 'e2', nombre: 'Eva Paz', activo: false, saldo_centavos: -50_000, propinas_pendientes_centavos: 0 };
const comision = { resumen: vi.fn(), movimientos: vi.fn(), pagar: vi.fn(), entregarPropina: vi.fn() };
vi.stubGlobal('servicios', { comision });

const fila = (nombre: RegExp) => within(screen.getByText(nombre).closest('tr')!);
const clic = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }));
const abrir = async () => { render(<MemoryRouter><ComisionesView /></MemoryRouter>); await screen.findByText('Ana Ruiz'); };

beforeEach(() => {
  vi.resetAllMocks();
  permisos = ['comision.ver', 'comision.pagar'];
  caja = { id: 'c1' };
  comision.resumen.mockResolvedValue([ANA, EVA]);
});

describe('ComisionesView', () => {
  it('muestra lo que se debe y solo ofrece pagar cuando hay algo', async () => {
    await abrir();
    expect(comision.resumen).toHaveBeenCalledWith(esteMes());
    expect(fila(/Ana Ruiz/).getByText('$ 8.000,00')).toBeInTheDocument();
    expect(fila(/Eva Paz/).getByText('$ 500,00 en contra')).toBeInTheDocument();
    expect(fila(/Eva Paz/).queryByRole('button', { name: 'Pagar comisión' })).not.toBeInTheDocument();
  });

  it('propone pagar todo, deja pagar una parte y no más de lo que se debe', async () => {
    await abrir();
    clic('Pagar comisión');
    const monto = screen.getByLabelText('Importe *');
    expect(monto).toHaveValue('8.000,00');
    fireEvent.change(monto, { target: { value: '9.000' } });
    clic('Pagar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Es más de lo que se le debe');
    fireEvent.change(monto, { target: { value: '5.000' } });
    clic('Pagar');
    await waitFor(() => expect(comision.pagar).toHaveBeenCalledWith({ empleado_id: 'e1', caja_id: 'c1', monto_centavos: 500_000, medio: 'efectivo' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(comision.resumen).toHaveBeenCalledTimes(2);
  });

  it('entrega la propina y, si falla, lo dice sin cerrar', async () => {
    comision.entregarPropina.mockRejectedValue(new Error('PAGO_SUPERA_SALDO'));
    await abrir();
    clic('Entregar propina');
    clic('Entregar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Es más de lo que se le debe');
    expect(comision.entregarPropina).toHaveBeenCalledWith({ empleado_id: 'e1', caja_id: 'c1', monto_centavos: 100_000, medio: 'efectivo' });
  });

  it('sin caja abierta no deja pagar; sin permiso no lo ofrece', async () => {
    caja = null;
    await abrir();
    clic('Pagar comisión');
    expect(screen.getByRole('link', { name: 'Abrir caja' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Pagar' })).toBeDisabled();
  });

  it('quien solo mira ve el detalle, pero no los pagos', async () => {
    permisos = ['comision.ver'];
    comision.movimientos.mockResolvedValue([{ id: 'm1', fecha: new Date(), tipo: 'devengo', detalle: 'Limpieza', venta: 'V-C1-000001', base_centavos: 2_500_000, porcentaje: 40, monto_centavos: 1_000_000 }]);
    await abrir();
    expect(screen.queryByRole('button', { name: 'Pagar comisión' })).not.toBeInTheDocument();
    fireEvent.click(fila(/Ana Ruiz/).getByRole('button', { name: 'Detalle' }));
    expect(await screen.findByText('V-C1-000001')).toBeInTheDocument();
    expect(comision.movimientos).toHaveBeenCalledWith({ empleado_id: 'e1', ...esteMes() });
  });

  it('el período nunca queda al revés', async () => {
    await abrir();
    fireEvent.change(screen.getByLabelText('Hasta'), { target: { value: '2020-01-15' } });
    await waitFor(() => expect(comision.resumen).toHaveBeenLastCalledWith({ desde: '2020-01-15', hasta: '2020-01-15' }));
  });
});
