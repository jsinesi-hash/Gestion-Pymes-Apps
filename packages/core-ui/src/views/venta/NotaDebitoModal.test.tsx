import { afterEach, describe, it, expect, vi } from 'vitest';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { configurarBridge } from '../../bridge';
import { NotaDebitoModal } from './NotaDebitoModal';

configurarBridge('appDePrueba');
afterEach(() => { delete (globalThis as any).appDePrueba; });

function montar(notaDebito = vi.fn().mockResolvedValue(undefined), conIva = true) {
  (globalThis as any).appDePrueba = { arca: { notaDebito } };
  const onSuccess = vi.fn();
  render(<NotaDebitoModal ventaId="v1" conIva={conIva} onSuccess={onSuccess} onCancel={vi.fn()} />);
  return { notaDebito, onSuccess };
}
const escribir = (label: string | RegExp, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });
const clic = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
function autorizar() {
  escribir('Usuario Supervisor', 'admin');
  escribir('Contraseña Supervisor', 'x');
  clic('Autorizar');
}

describe('NotaDebitoModal', () => {
  it('manda el importe en centavos con la autorización', async () => {
    const { notaDebito, onSuccess } = montar();
    escribir('Importe con IVA incluido', '1.500,50');
    escribir('IVA', '10.5');
    escribir('Motivo', ' Flete ');
    escribir('Se cobra con', 'cuenta_corriente');
    clic('Continuar');
    autorizar();
    await waitFor(() => expect(onSuccess).toHaveBeenCalled());
    expect(notaDebito).toHaveBeenCalledWith({ venta_id: 'v1', importe_centavos: 150_050, alicuota: 10.5, motivo: 'Flete', medio_pago: 'cuenta_corriente', supervisor_credenciales: { nombre_usuario: 'admin', password: 'x' } });
  });

  it('sin importe o sin motivo no avanza', () => {
    montar();
    clic('Continuar');
    expect(screen.getByRole('alert')).toHaveTextContent('importe mayor a cero');
    escribir('Importe con IVA incluido', '1.5'); // a medio escribir, o con punto decimal
    clic('Continuar');
    expect(screen.getByRole('alert')).toHaveTextContent('importe mayor a cero');
    escribir('Importe con IVA incluido', '100');
    clic('Continuar');
    expect(screen.getByRole('alert')).toHaveTextContent('motivo es obligatorio');
  });

  it('un error al emitir se explica y se puede volver', async () => {
    const { onSuccess } = montar(vi.fn().mockRejectedValue(new Error('CAJA_REQUERIDA')), false);
    expect(screen.queryByLabelText('IVA')).toBeNull();
    escribir('Importe', '100');
    escribir('Motivo', 'Flete');
    clic('Continuar');
    autorizar();
    expect(await screen.findByRole('alert')).toHaveTextContent('Necesitás una caja abierta');
    expect(onSuccess).not.toHaveBeenCalled();
    clic('Cancelar');
    expect(screen.getByLabelText('Motivo')).toHaveValue('Flete');
  });
});
