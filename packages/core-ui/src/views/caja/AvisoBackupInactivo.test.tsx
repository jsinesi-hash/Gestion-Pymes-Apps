import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { configurarBridge } from '../../bridge';
import { CajaCierreView } from './CajaCierreView';

// La copia automática sale al cerrar la caja, y sin carpeta guardada no sale. Quien cierra tiene que
// enterarse ahí: puede no entrar nunca a Backup/Restore (ADR-164).
configurarBridge('appDePrueba');

const AVISO = /El backup automático no está activo: al cerrar esta caja no se va a hacer la copia/;

let get: ReturnType<typeof vi.fn>;
let cerrar: ReturnType<typeof vi.fn>;

function preparar(parametros: Record<string, string>, estado = 'sin_clave') {
  (globalThis as any).appDePrueba.backup = { estadoClave: vi.fn().mockResolvedValue({ estado, creada: null }) };
  get = vi.fn(async ({ clave }: { clave: string }) => parametros[clave] ?? null);
  (globalThis as any).appDePrueba.parametros = { get };
}

beforeEach(() => {
  cerrar = vi.fn().mockResolvedValue({ id: 'c-1', estado: 'cerrada' });
  (globalThis as any).appDePrueba = {
    caja: {
      getActiva: vi.fn().mockResolvedValue({ id: 'c-1', usuario_id: 'u-1', fecha_apertura: new Date(), monto_inicial_centavos: 0, estado: 'abierta' }),
      calcularCierre: vi.fn().mockResolvedValue({
        caja_id: 'c-1', monto_inicial_centavos: 0, por_forma_pago: [], esperado_efectivo_centavos: 0, ventas_count: 0, total_ventas_centavos: 0,
      }),
      cerrar,
    },
    sync: { cajaModo: vi.fn().mockResolvedValue({ modo: 'por_terminal', disponible: false }) },
  };
});
afterEach(() => { delete (globalThis as any).appDePrueba; });

async function abrirCierre() {
  render(<MemoryRouter><CajaCierreView /></MemoryRouter>);
  await screen.findByRole('button', { name: 'Confirmar cierre' });
  await waitFor(() => expect(get).toHaveBeenCalledWith({ clave: 'backup_destino_local' }));
  await new Promise((r) => setTimeout(r, 0));
}

describe('Cierre de caja: aviso de backup automático sin carpeta', () => {
  it('avisa antes de cerrar, dice dónde se arregla y no impide cerrar', async () => {
    preparar({ backup_auto_habilitado: 'true', backup_destino_local: '' });
    await abrirCierre();
    const aviso = await screen.findByText(AVISO);
    expect(aviso).toHaveTextContent('Sistema → Backup/Restore');
    fireEvent.click(screen.getByRole('button', { name: 'Confirmar cierre' }));
    await waitFor(() => expect(cerrar).toHaveBeenCalledTimes(1));
  });

  it('con la carpeta guardada no avisa', async () => {
    preparar({ backup_auto_habilitado: 'true', backup_destino_local: 'D:\\Copias' });
    await abrirCierre();
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('con el backup automático desmarcado no avisa', async () => {
    preparar({ backup_auto_habilitado: 'false', backup_destino_local: '' });
    await abrirCierre();
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('si no se puede leer la configuración, no avisa ni rompe el cierre', async () => {
    preparar({});
    get.mockRejectedValue(new Error('X'));
    await abrirCierre();
    expect(screen.queryByText(AVISO)).toBeNull();
    expect(screen.getByRole('button', { name: 'Confirmar cierre' })).toBeEnabled();
  });

  // ADR-168
  it('con carpeta pero sin poder leer la contraseña, avisa', async () => {
    preparar({ backup_auto_habilitado: 'true', backup_destino_local: 'D:\\Copias' }, 'ilegible');
    await abrirCierre();
    expect(await screen.findByText(/esta PC no puede leer la contraseña de los backups/)).toBeInTheDocument();
  });
});
