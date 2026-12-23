import { useCallback, useEffect, useState } from 'react';
import { traducirError } from '@core/ui';

/** Trae una lista del main y la vuelve a traer cuando se pide. `cargar` tiene que ser estable (`useCallback` o de módulo). */
export function useCarga<T>(cargar: () => Promise<T>) {
  const [datos, setDatos] = useState<T | null>(null);
  const [error, setError] = useState<string | null>(null);

  const recargar = useCallback(async () => {
    try {
      setDatos(await cargar());
      setError(null);
    } catch (e) {
      setError(traducirError(e).mensaje);
    }
  }, [cargar]);
  useEffect(() => { void recargar(); }, [recargar]);

  return { datos, error, recargar };
}
