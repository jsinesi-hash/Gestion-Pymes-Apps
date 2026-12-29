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
let clave: { estado: string; creada: number | null };
let definirClave: ReturnType<typeof vi.fn>;
let quitarClave: ReturnType<typeof vi.fn>;
let imprimir: ReturnType<typeof vi.fn>;
let set: ReturnType<typeof vi.fn>;
let seleccionarCarpeta: ReturnType<typeof vi.fn>;

beforeEach(() => {
  guardados = { backup_destino_local: '', backup_auto_habilitado: 'true' };
  set = vi.fn(async ({ clave, valor }: { clave: string; valor: string }) => { guardados[clave] = valor; });
  clave = { estado: 'sin_clave', creada: null };
  definirClave = vi.fn(async () => { clave = { estado: 'activa', creada: Date.now() }; return { codigoRescate: 'AAAAA-BBBBB' }; });
  quitarClave = vi.fn(async () => { clave = { estado: 'sin_clave', creada: null }; });
  imprimir = vi.fn().mockResolvedValue(undefined);
  seleccionarCarpeta = vi.fn().mockResolvedValue('D:\\Copias');
  (globalThis as any).appDePrueba = {
    parametros: { get: vi.fn(async ({ clave }: { clave: string }) => guardados[clave] ?? null), set },
    dialog: { getDefaultBackupPath: vi.fn().mockResolvedValue(PROPUESTA), seleccionarCarpeta },
    print: { html: imprimir },
    backup: {
      estadoClave: vi.fn(async () => clave), definirClave, quitarClave,
      listar: vi.fn().mockResolvedValue([]),
      evaluarDepuracion: vi.fn().mockResolvedValue({ candidatos: [], protegidos: [], bytesALiberar: 0, porCarpeta: {} }),
    },
    sync: { estado: vi.fn().mockResolvedValue({ modo: 'standalone' }) },
    sistema: { erroresListar: vi.fn().mockResolvedValue([]), erroresLimpiar: vi.fn() },
  };
});
afterEach(() => { delete (globalThis as any).appDePrueba; });

async function abrir(carpeta: string, avisoSinClave?: string) {
  render(<ConfigBackupRestore {...(avisoSinClave ? { avisoSinClave } : {})} />);
  await waitFor(() => expect(screen.getByLabelText('Carpeta destino')).toHaveValue(carpeta));
}
const guardar = () => fireEvent.click(screen.getByRole('button', { name: 'Guardar configuración' }));
const examinar = () => fireEvent.click(screen.getByRole('button', { name: 'Examinar…' }));

describe('ConfigBackupRestore: aviso de carpeta sin guardar', () => {
  it('avisa cuando la carpeta que se ve es solo la propuesta', async () => {
    await abrir(PROPUESTA);
    expect(screen.getByText(AVISO)).toBeInTheDocument();
  });

  it('muestra lo que la app quiere dejar dicho mientras no hay contraseña', async () => {
    await abrir(PROPUESTA, 'Llevan datos de salud.');
    expect(await screen.findByText('Llevan datos de salud.')).toBeInTheDocument();
  });

  it('con contraseña ya no lo muestra', async () => {
    clave = { estado: 'activa', creada: 1_700_000_000_000 };
    await abrir(PROPUESTA, 'Llevan datos de salud.');
    await screen.findByText(/Los backups nuevos salen cifrados/);
    expect(screen.queryByText('Llevan datos de salud.')).toBeNull();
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

// ADR-168
describe('ConfigBackupRestore: contraseña de los backups', () => {
  const escribir = (etiqueta: string, valor: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value: valor } });
  const click = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }));

  it('definirla muestra el código una vez y no deja cerrar sin confirmar que se guardó', async () => {
    await abrir(PROPUESTA);
    fireEvent.click(await screen.findByRole('button', { name: 'Definir contraseña' }));
    escribir('Contraseña nueva', 'Clave-2026');
    escribir('Repetir la contraseña nueva', 'Clave-2026');
    click('Guardar contraseña');
    expect(await screen.findByLabelText('Código de rescate')).toHaveTextContent('AAAAA-BBBBB');
    expect(definirClave).toHaveBeenCalledWith({ nueva: 'Clave-2026' });
    expect(screen.getByRole('button', { name: 'Listo' })).toBeDisabled();
    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.getByLabelText('Código de rescate')).toBeInTheDocument();
    click('Imprimir');
    await waitFor(() => expect(imprimir).toHaveBeenCalledWith(expect.stringContaining('AAAAA-BBBBB')));
    fireEvent.click(screen.getByLabelText('Ya lo guardé en un lugar seguro'));
    click('Listo');
    expect(screen.queryByLabelText('Código de rescate')).toBeNull();
    expect(screen.getByRole('button', { name: 'Cambiar contraseña' })).toBeInTheDocument();
  });

  it('si no coinciden no manda nada', async () => {
    await abrir(PROPUESTA);
    fireEvent.click(await screen.findByRole('button', { name: 'Definir contraseña' }));
    escribir('Contraseña nueva', 'Clave-2026');
    escribir('Repetir la contraseña nueva', 'Clave-2027');
    click('Guardar contraseña');
    expect(await screen.findByText('Las dos contraseñas no coinciden.')).toBeInTheDocument();
    expect(definirClave).not.toHaveBeenCalled();
  });

  it('quitarla pide la actual y muestra el error si no es', async () => {
    clave = { estado: 'activa', creada: 1 };
    quitarClave.mockRejectedValueOnce(new Error("Error invoking remote method 'backup:quitarClave': Error: CLAVE_BACKUP_INCORRECTA"));
    await abrir(PROPUESTA);
    fireEvent.click(await screen.findByRole('button', { name: 'Quitar contraseña' }));
    escribir('Contraseña actual o código de rescate', 'mala');
    fireEvent.submit(screen.getByRole('dialog'));
    expect(await screen.findByText('No es la contraseña actual ni el código de rescate.')).toBeInTheDocument();
    escribir('Contraseña actual o código de rescate', 'buena');
    fireEvent.submit(screen.getByRole('dialog'));
    expect(await screen.findByText(/Los backups no llevan contraseña/)).toBeInTheDocument();
    expect(quitarClave).toHaveBeenLastCalledWith({ actual: 'buena' });
  });

  it('si esta PC no la puede leer, dice que no hay backups hasta definirla', async () => {
    clave = { estado: 'ilegible', creada: null };
    await abrir(PROPUESTA);
    expect(await screen.findByText(/no se hacen backups en la carpeta destino/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Definir contraseña' })).toBeInTheDocument();
  });

  it('ya no ofrece incluir certificados', async () => {
    await abrir(PROPUESTA);
    expect(screen.queryByText(/certificados/i)).toBeNull();
  });
});
