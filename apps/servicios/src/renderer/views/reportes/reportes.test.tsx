import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, within } from '@testing-library/react';
import { ReportesView } from './ReportesView';

const permisos = new Set<string>();
vi.mock('@core/ui', async (original) => {
  const ui = await original<typeof import('@core/ui')>();
  return { ...ui, useAuth: () => ({ can: (p: string) => permisos.has(p) }), ExportarButton: ({ definicion }: { definicion: { label: string } }) => <button>Exportar {definicion.label}</button> };
});
const reporte = { ingresos: vi.fn(), agenda: vi.fn() };
vi.stubGlobal('servicios', { reporte });

beforeEach(() => {
  vi.resetAllMocks();
  reporte.ingresos.mockResolvedValue({
    ventas: 2, total_centavos: 4_500_000, servicios: [{ id: 's', nombre: 'Limpieza', cantidad: 2, importe_centavos: 3_000_000 }], empleados: [], productos: [{ id: 'a', nombre: 'Sérum', cantidad: 1, importe_centavos: 1_500_000 }],
  });
  reporte.agenda.mockResolvedValue({
    empleados: [
      { empleado_id: 'e1', nombre: 'Ana Ruiz', atendidos: 3, pendientes: 1, ausentes: 2, cancelados: 0, disponible_min: 480, ocupado_min: 210 },
      { empleado_id: 'e2', nombre: 'Eva Paz', atendidos: 0, pendientes: 0, ausentes: 0, cancelados: 0, disponible_min: 0, ocupado_min: 0 },
    ],
    faltaron: [{ cliente_id: 'c', nombre: 'Luz Paz', turnos: 2 }],
  });
});

describe('reportes', () => {
  it('ingresos del mes, con el total y cada tabla', async () => {
    render(<ReportesView />);
    expect(await screen.findByText('$ 45.000,00')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Por servicio' })).getByText('$ 30.000,00')).toBeInTheDocument();
    expect(within(screen.getByRole('region', { name: 'Por empleado' })).getByText('Nada en esas fechas.')).toBeInTheDocument();
    expect(reporte.agenda).not.toHaveBeenCalled();
  });

  it('ocupación en porcentaje y horas; sin horario lo dice', async () => {
    render(<ReportesView />);
    fireEvent.click(screen.getByRole('tab', { name: 'Ocupación y ausencias' }));
    const tabla = within(await screen.findByRole('region', { name: 'Por empleado' }));
    expect(tabla.getByText(/44 %/)).toHaveTextContent('44 %3,5 de 8 h');
    expect(tabla.getByText(/Sin horario/)).toBeInTheDocument();
    expect(screen.getByText('Luz Paz')).toBeInTheDocument();
  });

  it('al cambiar la fecha vuelve a pedir, y muestra el error', async () => {
    render(<ReportesView />);
    await screen.findByText('$ 45.000,00');
    reporte.ingresos.mockRejectedValue(new Error('PERIODO_LARGO'));
    fireEvent.change(screen.getByLabelText(/Desde/), { target: { value: '2024-01-01' } });
    expect(await screen.findByRole('alert')).toHaveTextContent('un año');
    expect(reporte.ingresos).toHaveBeenLastCalledWith(expect.objectContaining({ desde: '2024-01-01' }));
  });
});
