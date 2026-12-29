import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { CajaDashboard, AuthContext } from '@core/ui';
import { VentaDetalleModal } from '../VentaDetalleModal';

const mockCan = vi.fn().mockReturnValue(true);
const authValue = {
  session: null,
  can: (codigo: string) => mockCan(codigo),
  login: async () => {},
  logout: async () => {},
  actualizarPreferencias: () => {},
} as any;

const mockCaja = {
  id: 'caja-1',
  usuario_id: 'u-1',
  fecha_apertura: new Date('2026-07-14T08:00:00'),
  monto_inicial_centavos: 0,
  estado: 'abierta' as const, observaciones: null,
};

const ventaMock = {
  id: 'v-1',
  numero_interno: 'V-C1-000001',
  fecha: new Date('2026-07-14T09:42:00'),
  total_centavos: 485000,
  estado: 'confirmada',
  forma_pago: 'efectivo',
  cliente_nombre: 'Consumidor Final',
};

const mockVentaGet = vi.fn().mockResolvedValue({
  venta: { ...ventaMock, descuento_global: 0, ajuste_redondeo_centavos: 0 },
  detalles: [{ id: 'd-1', descripcion: 'Tornillo', cantidad: 1, precio_unitario_centavos: 485000, subtotal_centavos: 485000 }],
  comprobante: { tipo: 'ticket_interno' },
  cliente: { nombre_completo: 'Consumidor Final' },
});

beforeEach(() => {
  vi.clearAllMocks();
  mockCan.mockReturnValue(true);
  vi.stubGlobal('ferreteria', {
    venta: { listByCaja: vi.fn().mockResolvedValue([ventaMock]), get: mockVentaGet },
    caja: { listMovimientos: vi.fn().mockResolvedValue([]) },
    catalogo: { print: { html: vi.fn() } },
  });
});

function renderDashboard() {
  return render(
    <AuthContext.Provider value={authValue}>
      <MemoryRouter>
        <CajaDashboard
          caja={mockCaja}
          onRefetch={vi.fn()}
          renderVentaDetalle={(id, onClose) => (
            <VentaDetalleModal ventaId={id} onClose={onClose} onAnulada={onClose} />
          )}
        />
      </MemoryRouter>
    </AuthContext.Provider>
  );
}

describe('CajaDashboard — número de venta como link', () => {
  it('el numero_interno es un botón clickeable', async () => {
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
  });

  it('click en numero_interno abre VentaDetalleModal', async () => {
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    fireEvent.click(screen.getByRole('button', { name: 'V-C1-000001' }));
    await waitFor(() => expect(mockVentaGet).toHaveBeenCalledWith({ id: 'v-1' }));
    await waitFor(() => expect(screen.getByText('Detalle de venta')).toBeInTheDocument());
  });

  it('ADR-069: clic en la fila de la venta abre el detalle', async () => {
    renderDashboard();
    const numero = await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    fireEvent.click(numero.closest('tr')!);
    await waitFor(() => expect(mockVentaGet).toHaveBeenCalledWith({ id: 'v-1' }));
    await waitFor(() => expect(screen.getByText('Detalle de venta')).toBeInTheDocument());
  });

  it('no muestra botón Anular en la fila de venta', async () => {
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    expect(screen.queryByTitle('Anular')).not.toBeInTheDocument();
  });
});

describe('CajaDashboard — columnas Cliente y Forma de pago', () => {
  it('muestra las columnas Cliente y Forma de pago en el encabezado', async () => {
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    expect(screen.getByRole('columnheader', { name: 'Cliente' })).toBeInTheDocument();
    expect(screen.getByRole('columnheader', { name: 'Forma de pago' })).toBeInTheDocument();
  });

  it('muestra el nombre del cliente y la forma de pago de la venta', async () => {
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    expect(screen.getByText('Consumidor Final')).toBeInTheDocument();
    expect(screen.getByText('Efectivo')).toBeInTheDocument();
  });

  it('muestra la forma de pago "Cuenta corriente" con etiqueta legible', async () => {
    vi.stubGlobal('ferreteria', {
      venta: {
        listByCaja: vi.fn().mockResolvedValue([{ ...ventaMock, forma_pago: 'cuenta_corriente' }]),
        get: mockVentaGet,
      },
      caja: { listMovimientos: vi.fn().mockResolvedValue([]) },
      catalogo: { print: { html: vi.fn() } },
    });
    renderDashboard();
    await waitFor(() => screen.getByRole('button', { name: 'V-C1-000001' }));
    expect(screen.getByText('Cuenta corriente')).toBeInTheDocument();
  });
});

describe('CajaDashboard — anulaciones (ADR-167)', () => {
  const mov = (id: string, mas: object) => ({
    id, tipo: 'egreso', motivo: 'ajuste', monto_centavos: 0, forma_pago: 'efectivo', referencia_tipo: 'manual', fecha: new Date('2026-07-14T10:00:00'), observaciones: null, ...mas,
  });

  async function conAnulada(mas: object[] = []) {
    vi.stubGlobal('ferreteria', {
      venta: { listByCaja: vi.fn().mockResolvedValue([ventaMock, { ...ventaMock, id: 'v-2', numero_interno: 'V-C1-000002', total_centavos: 900000, estado: 'anulada' }]), get: mockVentaGet },
      caja: {
        listMovimientos: vi.fn().mockResolvedValue([
          mov('m-1', { tipo: 'ingreso', motivo: 'venta', monto_centavos: 485000, referencia_tipo: 'venta' }),
          mov('m-2', { tipo: 'ingreso', motivo: 'venta', monto_centavos: 900000, referencia_tipo: 'venta' }),
          mov('m-3', { monto_centavos: 900000, referencia_tipo: 'anulacion_venta' }),
          mov('m-4', { motivo: 'gasto', monto_centavos: 35000 }),
          mov('m-5', { tipo: 'ingreso', motivo: 'cobro_cta_cte', monto_centavos: 20000, referencia_tipo: 'movimiento_cc' }),
          ...mas,
        ]),
      },
      catalogo: { print: { html: vi.fn() } },
    });
    renderDashboard();
    await screen.findByRole('button', { name: 'V-C1-000001' });
  }

  it('«Total neto» resta el gasto y no la venta anulada', async () => {
    await conAnulada();
    expect(screen.getByText('Total Neto').parentElement).toHaveTextContent('$ 4.500,00');
  });

  it('devolver una seña o una propina no baja «Total neto», que nunca las sumó, pero se lista', async () => {
    await conAnulada([
      mov('m-6', { tipo: 'ingreso', motivo: 'sena', monto_centavos: 50000, referencia_tipo: 'sena' }),
      mov('m-7', { motivo: 'sena', monto_centavos: 50000, referencia_tipo: 'sena' }),
      mov('m-8', { motivo: 'propina', monto_centavos: 10000, referencia_tipo: 'propina' }),
    ]);
    expect(screen.getByText('Total Neto').parentElement).toHaveTextContent('$ 4.500,00');
    expect(screen.getByText('Otros movimientos (5)')).toBeInTheDocument();
  });

  it('«Otros movimientos» no lista la anulación', async () => {
    await conAnulada();
    const panel = screen.getByText('Otros movimientos (2)').closest<HTMLElement>('.panel')!;
    expect(panel).toHaveTextContent('Gasto');
    expect(panel).toHaveTextContent('Cobro Cta.Cte');
    expect(panel).not.toHaveTextContent('Ajuste');
  });
});
