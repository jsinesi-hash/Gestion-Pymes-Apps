import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, act } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useNavigate } from 'react-router-dom';
import { AuthContext } from '../auth/AuthContext';
import { configurarBridge } from '../bridge';
import { ChipCaja } from './ChipCaja';

// El chip de la barra superior decía «Caja activa» siempre, aunque no hubiera ningún turno abierto.
// Ahora lee la caja del usuario (o la del negocio, en caja compartida) y dice si está abierta o cerrada.
configurarBridge('appDePrueba');

const abierta = { id: 'c1', usuario_id: 'u1', fecha_apertura: new Date(), monto_inicial_centavos: 0, estado: 'abierta', observaciones: null };

function IrA({ to }: { to: string }) {
  const navigate = useNavigate();
  return <button type="button" onClick={() => navigate(to)}>ir a {to}</button>;
}

describe('ChipCaja', () => {
  afterEach(() => { delete (globalThis as any).appDePrueba; vi.useRealTimers(); vi.restoreAllMocks(); });

  function montar(permisos: string[], caja: unknown) {
    const getActiva = vi.fn().mockResolvedValue(caja);
    (globalThis as any).appDePrueba = { caja: { getActiva } };
    const can = (c: string) => permisos.includes(c);
    render(
      <AuthContext.Provider value={{ can } as any}>
        <MemoryRouter initialEntries={['/pos']}>
          <ChipCaja />
          <IrA to="/productos" />
          <Routes>
            <Route path="/pos" element={<div>POS</div>} />
            <Route path="/productos" element={<div>Productos</div>} />
            <Route path="/caja" element={<div>Pantalla de caja</div>} />
          </Routes>
        </MemoryRouter>
      </AuthContext.Provider>,
    );
    return getActiva;
  }

  it('sin turno abierto dice «Caja cerrada», no «Caja activa»', async () => {
    montar(['caja.operar'], null);
    const chip = await screen.findByTestId('chip-caja');
    expect(chip).toHaveTextContent('Caja cerrada');
    expect(chip).toHaveAttribute('data-estado', 'cerrada');
    expect(screen.queryByText('Caja activa')).toBeNull();
  });

  it('con un turno abierto dice «Caja abierta»', async () => {
    montar(['caja.operar'], abierta);
    const chip = await screen.findByTestId('chip-caja');
    expect(chip).toHaveTextContent('Caja abierta');
    expect(chip).toHaveAttribute('data-estado', 'abierta');
  });

  it('quien opera la caja va a la pantalla de caja con un clic', async () => {
    montar(['caja.operar'], null);
    fireEvent.click(await screen.findByRole('button', { name: /Caja cerrada/ }));
    expect(screen.getByText('Pantalla de caja')).toBeInTheDocument();
  });

  it('sin permiso de caja se ve el estado pero no es un botón', async () => {
    montar([], abierta);
    await screen.findByTestId('chip-caja');
    expect(screen.queryByRole('button', { name: /Caja abierta/ })).toBeNull();
  });

  it('mientras no hay respuesta, o si la consulta falla, no muestra nada', async () => {
    (globalThis as any).appDePrueba = { caja: { getActiva: vi.fn().mockRejectedValue(new Error('NO_SESSION')) } };
    render(
      <AuthContext.Provider value={{ can: () => true } as any}>
        <MemoryRouter><ChipCaja /></MemoryRouter>
      </AuthContext.Provider>,
    );
    await act(async () => { await Promise.resolve(); });
    expect(screen.queryByTestId('chip-caja')).toBeNull();
  });

  it('se vuelve a leer al cambiar de pantalla (abrir o cerrar la caja se ve enseguida)', async () => {
    const getActiva = montar(['caja.operar'], null);
    expect(await screen.findByTestId('chip-caja')).toHaveTextContent('Caja cerrada');
    getActiva.mockResolvedValue(abierta);
    fireEvent.click(screen.getByRole('button', { name: 'ir a /productos' }));
    expect(await screen.findByText('Caja abierta')).toBeInTheDocument();
  });

  it('y cada pocos segundos, por si otra caja la abrió (caja compartida)', async () => {
    vi.useFakeTimers();
    const getActiva = montar(['caja.operar'], null);
    await act(async () => { await vi.advanceTimersByTimeAsync(0); });
    expect(getActiva).toHaveBeenCalledTimes(1);
    getActiva.mockResolvedValue(abierta);
    await act(async () => { await vi.advanceTimersByTimeAsync(5000); });
    expect(getActiva).toHaveBeenCalledTimes(2);
    expect(screen.getByTestId('chip-caja')).toHaveTextContent('Caja abierta');
  });
});
