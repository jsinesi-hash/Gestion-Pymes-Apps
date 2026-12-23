import { useEffect, useState } from 'react';
import { bridge } from '../bridge';

const CAMBIO = 'facturacion-arca-cambio';

/** La pantalla de configuración avisa al encender o apagar, para que el menú cambie en el momento. */
export const avisarFacturacion = (encendida: boolean) => window.dispatchEvent(new CustomEvent(CAMBIO, { detail: encendida }));

/** ¿Esta caja factura con ARCA? Decide si el menú muestra «Comprobantes» (ADR-162). */
export function useFacturacionHabilitada(): boolean {
  const [encendida, setEncendida] = useState(false);
  useEffect(() => {
    let vivo = true;
    Promise.resolve().then(() => bridge().parametros.get({ clave: 'facturacion_arca_habilitada' })).then((v: unknown) => { if (vivo) setEncendida(v === 'true'); }).catch(() => undefined);
    const cambio = (e: Event) => setEncendida((e as CustomEvent<boolean>).detail);
    window.addEventListener(CAMBIO, cambio);
    return () => { vivo = false; window.removeEventListener(CAMBIO, cambio); };
  }, []);
  return encendida;
}
