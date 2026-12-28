import { arr, centavos, num, oneOf, optStr, str } from '../validation/core';
import type { SupervisorCredenciales, VentaPagoPayload } from './types';

// Lo que llega del renderer al cobrar o anular (SEC-2: forma y tipo en el borde).

const MEDIOS = ['efectivo', 'tarjeta', 'cuenta_corriente', 'transferencia', 'cheque'] as const;

export function leerPagos(raw: unknown): VentaPagoPayload[] {
  return arr(raw, 'pagos', (pg, i) => {
    const pj = (pg ?? {}) as Record<string, unknown>;
    const f = `pagos.${i}`;
    return {
      medio_pago: oneOf(pj['medio_pago'], `${f}.medio_pago`, MEDIOS),
      monto_centavos: centavos(pj['monto_centavos'], `${f}.monto_centavos`),
      ...(pj['recargo_pct'] != null && { recargo_pct: num(pj['recargo_pct'], `${f}.recargo_pct`, { min: 0 }) }),
      ...(pj['recargo_centavos'] != null && { recargo_centavos: centavos(pj['recargo_centavos'], `${f}.recargo_centavos`) }),
      ...(optStr(pj['numero_cheque'], `${f}.numero_cheque`, 60) !== undefined && { numero_cheque: optStr(pj['numero_cheque'], `${f}.numero_cheque`, 60)! }),
      ...(optStr(pj['banco'], `${f}.banco`, 120) !== undefined && { banco: optStr(pj['banco'], `${f}.banco`, 120)! }),
      ...(optStr(pj['fecha_cheque'], `${f}.fecha_cheque`, 40) !== undefined && { fecha_cheque: optStr(pj['fecha_cheque'], `${f}.fecha_cheque`, 40)! }),
      ...(optStr(pj['titular_cheque'], `${f}.titular_cheque`, 120) !== undefined && { titular_cheque: optStr(pj['titular_cheque'], `${f}.titular_cheque`, 120)! }),
    };
  });
}

export function leerSupervisor(raw: unknown): SupervisorCredenciales | undefined {
  if (raw == null) return undefined;
  const o = raw as Record<string, unknown>;
  if (typeof o['password'] !== 'string') throw new Error('supervisor_credenciales.password:TIPO');
  // La contraseña NO se recorta (str() haría trim): se pasa tal cual al core.
  return { nombre_usuario: str(o['nombre_usuario'], 'supervisor_credenciales.nombre_usuario'), password: o['password'] };
}
