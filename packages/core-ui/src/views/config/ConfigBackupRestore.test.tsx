import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { configurarBridge } from '../../bridge';
import { ConfigBackupRestore } from './ConfigBackupRestore';

// Con la carpeta sin guardar, la pantalla propone una por defecto y la casilla del backup automático sale
// marcada, pero al cerrar la caja no hay copia. El aviso lo dice hasta que se guarda (ADR-164).
configurarBridge('appDePrueba');

const AVISO = /El backup automático no está activo: guardá la carpeta destino/;
const PROPUESTA = 'C:\\Datos\\Backups';

let guardados: Record<string, string>;
let set: ReturnType<typeof vi.fn>;
let seleccionarCarpeta: ReturnType<typeof vi.fn>;

beforeEach(() => {
  guardados = { backup_destino_local: '', backup_auto_habilitado: 'true' };
  set = vi.fn(async ({ clave, valor }: { clave: string; valor: string }) => { guardados[clave] = valor; });
  seleccionarCarpeta = vi.fn().mockResolvedValue('D:\\Copias');
  (globalThis as any).appDePrueba = {
    parametros: { get: vi.fn(async ({ clave }: { clave: string }) => guardados[clave] ?? null), set },
    dialog: { getDefaultBackupPath: vi.fn().mockResolvedValue(PROPUESTA), seleccionarCarpeta },
    backup: {
      listar: vi.fn().mockResolvedValue([]),
      evaluarDepuracion: vi.fn().mockResolvedValue({ candidatos: [], protegidos: [], bytesALiberar: 0, porCarpeta: {} }),
    },
    sync: { estado: vi.fn().mockResolvedValue({ modo: 'standalone' }) },
    sistema: { erroresListar: vi.fn().mockResolvedValue([]), erroresLimpiar: vi.fn() },
  };
});
afterEach(() => { delete (globalThis as any).appDePrueba; });

async function abrir(carpeta: string, aviso?: string) {
  render(<ConfigBackupRestore {...(aviso ? { aviso } : {})} />);
  await waitFor(() => expect(screen.getByLabelText('Carpeta destino')).toHaveValue(carpeta));
}
const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar configuración' }));
const examinar = () => fireEvent.click(screen.getByRole('button', { name: 'Examinar…' }));

describe('ConfigBackupRestore: aviso de carpeta sin guardar', () => {
  it('avisa cuando la carpeta que se ve es solo la propuesta', async () => {
    await abrir(PROPUESTA);
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it('muestra lo que la app quiere dejar dicho', async () => {
    await abrir(PROPUESTA, 'Llevan datos de salud.');
    expect(screen.getByText('Llevan datos de salud.')).toBeInTheDocument();
  });

  it('no avisa cuando la carpeta ya está guardada', async () => {
    guardados.backup_destino_local = 'D:\\Copias';
    await abrir('D:\\Copias');
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('no avisa antes de terminar de leer la configuración', () => {
    (globalThis as any).appDePrueba.parametros.get = vi.fn(() => new Promise(() => {}));
    render(<ConfigBackupRestore />);
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('no avisa si el backup automático está desmarcado', async () => {
    guardados.backup_auto_habilitado = 'false';
    await abrir(PROPUESTA);
    expect(screen.queryByText(AVISO)).toBeNull();
    fireEvent.click(screen.getByLabelText('Backup automático al cerrar caja'));
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it('desaparece al guardar la configuración', async () => {
    await abrir(PROPUESTA);
    guardar();
    await screen.findByText('Parámetros guardados.');
    expect(guardados.backup_destino_local).toBe(PROPUESTA);
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('desaparece al elegir una carpeta con Examinar', async () => {
    await abrir(PROPUESTA);
    examinar();
    await screen.findByText('Carpeta guardada.');
    expect(screen.queryByText(AVISO)).toBeNull();
  });

  it('sigue si se guarda con la carpeta en blanco', async () => {
    await abrir(PROPUESTA);
    fireEvent.change(screen.getByLabelText('Carpeta destino'), { target: { value: '' } });
    guardar();
    await screen.findByText('Parámetros guardados.');
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });
});

describe('ConfigBackupRestore: errores al guardar', () => {
  it('Examinar muestra el error y el aviso sigue', async () => {
    set.mockRejectedValue(new Error('SQLITE_BUSY'));
    await abrir(PROPUESTA);
    examinar();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se guardó la carpeta. No se pudo completar la operación');
    expect(screen.queryByText('Carpeta guardada.')).toBeNull();
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it('Guardar configuración muestra el error y no dice que guardó', async () => {
    await abrir(PROPUESTA);
    guardar();
    await screen.findByText('Parámetros guardados.');
    set.mockRejectedValue(new Error('SQLITE_BUSY'));
    guardar();
    expect(await screen.findByRole('alert')).toHaveTextContent('No se guardó toda la configuración. No se pudo completar la operación');
    expect(screen.queryByText('Parámetros guardados.')).toBeNull();
  });

  it('un guardado correcto limpia el error anterior', async () => {
    set.mockRejectedValueOnce(new Error('SQLITE_BUSY'));
    await abrir(PROPUESTA);
    guardar();
    await screen.findByRole('alert');
    guardar();
    await screen.findByText('Parámetros guardados.');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
