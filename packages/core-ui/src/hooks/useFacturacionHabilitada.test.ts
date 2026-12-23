import { afterEach, describe, it, expect, vi } from 'vitest';
import { act, renderHook, waitFor } from '@testing-library/react';
import { configurarBridge } from '../bridge';
import { avisarFacturacion, useFacturacionHabilitada } from './useFacturacionHabilitada';

configurarBridge('appDePrueba');
afterEach(() => { delete (globalThis as any).appDePrueba; });

describe('useFacturacionHabilitada', () => {
  it('lee el parámetro de esta caja y cambia en el momento al apagarla', async () => {
    const get = vi.fn(async (p: { clave: string }) => (p.clave === 'facturacion_arca_habilitada' ? 'true' : null));
    (globalThis as any).appDePrueba = { parametros: { get } };
    const { result } = renderHook(() => useFacturacionHabilitada());
    await waitFor(() => expect(result.current).toBe(true));
    act(() => avisarFacturacion(false));
    expect(result.current).toBe(false);
  });

  it('sin poder leerlo, apagada', async () => {
    const { result } = renderHook(() => useFacturacionHabilitada());
    await act(async () => {});
    expect(result.current).toBe(false);
  });
});
