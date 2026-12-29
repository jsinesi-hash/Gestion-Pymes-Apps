import { useMemo } from 'react';
import { AppShell, buscadorClientes, useFacturacionHabilitada } from '@core/ui';
import { buildNavServicios } from './nav';
import { CRUMBS_SERVICIOS } from './crumbs';
import { COMANDOS_ACCION, COMANDOS_NAV } from './comandos';

export function ServiciosShell() {
  const comprobantes = useFacturacionHabilitada();
  const nav = useMemo(() => buildNavServicios({ comprobantes }), [comprobantes]);
  return (
    <AppShell
      nombreApp="Gestión de Servicios"
      nav={nav}
      crumbs={CRUMBS_SERVICIOS}
      comandos={{ accion: COMANDOS_ACCION, nav: COMANDOS_NAV }}
      buscadores={[buscadorClientes]}
    />
  );
}
