import { POLITICAS_CANALES_CORE, type PoliticasCanales } from '@core/main';

// ADR-145: qué exige cada canal IPC. Un canal que no figure acá no arranca.
export const POLITICAS_CANALES_SERVICIOS: PoliticasCanales = {
  ...POLITICAS_CANALES_CORE,
};
