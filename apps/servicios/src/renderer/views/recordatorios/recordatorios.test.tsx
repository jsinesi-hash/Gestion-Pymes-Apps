import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { ConfigRecordatorios } from './ConfigRecordatorios';

const toast = { success: vi.fn() };
vi.mock('@core/ui', async (original) => ({
  ...(await original<typeof import('@core/ui')>()), useAuth: () => ({ can: () => true }), useToast: () => toast,
}));
const parametros = { get: vi.fn(), set: vi.fn() };
const smtp = { getConfig: vi.fn() };
const recordatorio = { ultimos: vi.fn() };
vi.stubGlobal('servicios', { parametros, smtp, recordatorio });
const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar' }));

beforeEach(() => {
  vi.resetAllMocks();
  const valores: Record<string, string> = { recordatorios_email_habilitados: 'false', recordatorio_horas_antes: '24', recordatorio_plantilla: 'Hola {nombre}, a las {hora}.' };
  parametros.get.mockImplementation(async ({ clave }: { clave: string }) => valores[clave]);
  parametros.set.mockImplementation(async ({ clave, valor }: { clave: string; valor: string }) => { valores[clave] = valor; });
  smtp.getConfig.mockResolvedValue({ host: '', from: '', user: '', tiene_password: false });
  recordatorio.ultimos.mockResolvedValue([]);
});

describe('configuración de recordatorios', () => {
  it('muestra el ejemplo, avisa que falta el correo y guarda', async () => {
    render(<ConfigRecordatorios />);
    expect(await screen.findByRole('note')).toHaveTextContent('Hola Laura, a las 10:30.');
    fireEvent.click(screen.getByRole('checkbox'));
    expect(screen.getByRole('alert')).toHaveTextContent('Falta configurar el correo');
    fireEvent.change(screen.getByLabelText('Horas antes del turno'), { target: { value: '48' } });
    guardar();
    await waitFor(() => expect(toast.success).toHaveBeenCalled());
    expect(parametros.set.mock.calls.map(([x]) => x)).toEqual([
      { clave: 'recordatorio_plantilla', valor: 'Hola {nombre}, a las {hora}.' }, { clave: 'recordatorio_horas_antes', valor: '48' }, { clave: 'recordatorios_email_habilitados', valor: 'true' },
    ]);
  });

  it('no guarda horas imposibles y muestra por qué no salió un email', async () => {
    recordatorio.ultimos.mockResolvedValue([{ clave: 'k', estado: 'fallido', fecha: new Date(), intentos: 5, ultimo_error: 'sin red', cliente_nombre: 'Luz Paz', turno_fecha: '2027-01-04', turno_inicio_min: 600 }]);
    render(<ConfigRecordatorios />);
    expect(await screen.findByText('sin red')).toBeInTheDocument();
    fireEvent.change(screen.getByLabelText('Horas antes del turno'), { target: { value: '0' } });
    guardar();
    expect(await screen.findByRole('alert')).toHaveTextContent('de 1 a 168');
    expect(parametros.set).not.toHaveBeenCalled();
  });
});
