// Catálogo de canales propios de Servicios (puro: sin 'electron'). Lo usa el preload y, por `typeof`, el renderer
// para tipar `bridge()`. Cada módulo agrega su namespace acá.
import type { Invoke } from '@core/preload';

export function canalesServicios(_invoke: Invoke) {
  return {};
}
