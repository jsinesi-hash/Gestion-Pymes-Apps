import { describe, it, expect, vi, afterEach } from 'vitest';
import { cleanup, render, screen, waitFor, fireEvent } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { AuthContext } from '../auth/AuthContext';
import { configurarBridge } from '../bridge';
import { AvisoCertificado } from './AvisoCertificado';

configurarBridge('appDePrueba');
afterEach(() => { delete (globalThis as any).appDePrueba; });

function montar(aviso: unknown, permisos: string[] = ['config.fiscal']) {
  const fn = vi.fn().mockResolvedValue(aviso);
  (globalThis as any).appDePrueba = { arca: { aviso: fn } };
  render(<AuthContext.Provider value={{ can: (c: string) => permisos.includes(c) } as any}><MemoryRouter initialEntries={['/pos']}>
    <AvisoCertificado /><Routes><Route path="/pos" element={<div>POS</div>} /><Route path="/comprobantes" element={<div>Pantalla de comprobantes</div>} /><Route path="/config/facturacion" element={<div>Pantalla fiscal</div>} /></Routes>
  </MemoryRouter></AuthContext.Provider>);
  return fn;
}

describe('AvisoCertificado', () => {
  it.each([[null], [{ dias: 31, pendientes: 0 }]])('no dibuja nada con %o', async (aviso) => {
    const fn = montar(aviso);
    await waitFor(() => expect(fn).toHaveBeenCalled());
    expect(screen.queryByTestId('aviso-certificado')).toBeNull();
  });

  it.each([[30, 'Certificado: 30 días'], [1, 'Certificado: 1 día'], [0, 'Certificado vencido'], [null, 'Sin certificado']])('con %s días', async (dias, texto) => {
    montar({ dias, pendientes: 0 });
    expect(await screen.findByTestId('aviso-certificado')).toHaveTextContent(texto);
  });

  it('cuenta las facturas pendientes, con o sin aviso del certificado', async () => {
    montar({ dias: 400, pendientes: 1 });
    expect(await screen.findByTestId('aviso-facturas')).toHaveTextContent('1 comprobante pendiente');
    expect(screen.queryByTestId('aviso-certificado')).toBeNull();
    cleanup();
    montar({ dias: null, pendientes: 3 });
    expect(await screen.findByTestId('aviso-facturas')).toHaveTextContent('3 comprobantes pendientes');
    expect(screen.getByTestId('aviso-certificado')).toBeInTheDocument();
  });

  it('dice hace cuánto esperan y cuántos se rechazaron; lleva a Comprobantes a quien puede pedirlos', async () => {
    montar({ dias: 400, pendientes: 2, desde: Date.now() - 3.5 * 86_400_000, rechazados: 1 }, ['comprobante.emitir']);
    expect(await screen.findByTestId('aviso-facturas')).toHaveTextContent('2 comprobantes pendientes hace 3 días');
    fireEvent.click(screen.getByRole('button', { name: /1 comprobante rechazado/ }));
    expect(screen.getByText('Pantalla de comprobantes')).toBeInTheDocument();
  });

  it('lleva a la pantalla a quien puede resolverlo; al resto solo le avisa', async () => {
    montar({ dias: 5 });
    fireEvent.click(await screen.findByRole('button'));
    expect(screen.getByText('Pantalla fiscal')).toBeInTheDocument();
  });

  it('sin permiso no es un botón', async () => {
    montar({ dias: 5 }, []);
    await screen.findByTestId('aviso-certificado');
    expect(screen.queryByRole('button')).toBeNull();
  });
});
