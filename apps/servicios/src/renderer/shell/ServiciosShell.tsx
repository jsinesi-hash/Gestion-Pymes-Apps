import { AppShell, buscadorClientes } from '@core/ui';
import { NAV_SERVICIOS } from './nav';
import { CRUMBS_SERVICIOS } from './crumbs';
import { COMANDOS_ACCION, COMANDOS_NAV } from './comandos';

export function ServiciosShell() {
  return (
    <AppShell
      nombreApp="Gestión de Servicios"
      nav={NAV_SERVICIOS}
      crumbs={CRUMBS_SERVICIOS}
      comandos={{ accion: COMANDOS_ACCION, nav: COMANDOS_NAV }}
      buscadores={[buscadorClientes]}
    />
  );
}
