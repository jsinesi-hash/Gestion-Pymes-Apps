import { useMemo } from 'react';
import { AppShell, buscadorClientes, useFacturacionHabilitada } from '@core/ui';
import { buildNavElaborados } from './nav';
import { CRUMBS_ELABORADOS } from './crumbs';
import { COMANDOS_ACCION, COMANDOS_NAV } from './comandos';

export function ElaboradosShell() {
  const comprobantes = useFacturacionHabilitada();
  const nav = useMemo(() => buildNavElaborados({ comprobantes }), [comprobantes]);
  return (
    <AppShell
      nombreApp="Heladería"
      nav={nav}
      crumbs={CRUMBS_ELABORADOS}
      comandos={{ accion: COMANDOS_ACCION, nav: COMANDOS_NAV }}
      buscadores={[buscadorClientes]}
    />
  );
}
