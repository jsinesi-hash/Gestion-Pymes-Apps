import { useEffect, useRef, useState } from 'react';
import type { CajaDelHub } from '@core/preload';
import { bridge } from '../../bridge';

// F3 PR5 (ADR-155 §4): al cerrar un turno compartido, avisa qué cajas no se comunican con el hub. Sus
// movimientos todavía no llegaron y no entran en este cierre; si llegan después, quedan en el turno como
// posteriores al cierre y la coordinadora avisa (§5). Cerrar igual es decisión de quien cierra.

/** Más que el intervalo del sync (unos segundos): una caja callada este tiempo no está subiendo. */
export const SIN_CONTACTO_MS = 60_000;

export function cajasSinContacto(cajas: readonly CajaDelHub[], esta: string, ahoraMs: number): CajaDelHub[] {
  return cajas.filter((c) => c.origin_id !== esta && !c.revocada_en
    && (c.ultimo_contacto == null || ahoraMs - c.ultimo_contacto * 1000 > SIN_CONTACTO_MS));
}

function hace(c: CajaDelHub, ahoraMs: number): string {
  if (c.ultimo_contacto == null) return 'nunca se conectó';
  const min = Math.round((ahoraMs - c.ultimo_contacto * 1000) / 60_000);
  return min < 60 ? `sin contacto hace ${min} min` : `sin contacto hace ${Math.round(min / 60)} h`;
}

/**
 * Cada cuánto vuelve a consultar al hub con la pantalla abierta (F3 PR7): una caja que se cortó hace menos de
 * `SIN_CONTACTO_MS` no aparece al abrir el cierre, pero tiene que aparecer si cruza ese tiempo antes de cerrar.
 */
export const REVISAR_CADA_MS = 15_000;

export function AvisoCajasSinContacto({ ahora = Date.now }: { ahora?: () => number }) {
  const [calladas, setCalladas] = useState<CajaDelHub[] | null>(null);
  const [sinHub, setSinHub] = useState(false);
  const [ahoraMs, setAhoraMs] = useState(ahora);
  // El reloj va por ref: una función nueva en cada render no tiene que reiniciar la consulta.
  const reloj = useRef(ahora);
  reloj.current = ahora;

  useEffect(() => {
    let vivo = true;
    let timer: ReturnType<typeof setInterval> | undefined;
    (async () => {
      try {
        const { modo } = await bridge().sync.cajaModo();
        if (modo !== 'compartida' || !vivo) return;
        const { origin_id } = await bridge().sync.estado();
        const revisar = async () => {
          try {
            const cajas = await bridge().sync.terminales();
            if (!vivo) return;
            const t = reloj.current();
            setAhoraMs(t);
            setCalladas(cajasSinContacto(cajas, origin_id, t));
            setSinHub(false);
          } catch {
            if (vivo) setSinHub(true);
          }
        };
        await revisar();
        if (vivo) timer = setInterval(() => { void revisar(); }, REVISAR_CADA_MS);
      } catch { /* sin sync en esta versión: nada que avisar */ }
    })();
    return () => { vivo = false; if (timer) clearInterval(timer); };
  }, []);

  if (sinHub) {
    return (
      <div className="alert-warn" role="note">
        No se pudo consultar al hub qué cajas están conectadas. Puede haber movimientos de otras cajas que todavía no llegaron.
      </div>
    );
  }
  if (!calladas || calladas.length === 0) return null;
  return (
    <div className="alert-warn" role="note">
      Estas cajas no se comunican con el hub: sus movimientos todavía no llegaron y no entran en este cierre.
      Si llegan después, quedan en el turno y se avisa al Supervisor.
      <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>
        {calladas.map((c) => <li key={c.origin_id}>{c.nombre} ({c.origin_id}): {hace(c, ahoraMs)}</li>)}
      </ul>
    </div>
  );
}
