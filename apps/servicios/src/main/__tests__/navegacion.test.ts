import { describe, it, expect } from 'vitest';
import { navegacionServicios } from '../../common/navegacion';

describe('pantalla de inicio por rol', () => {
  it('toda pantalla elegible tiene nombre', () => {
    expect(navegacionServicios.rutas.filter((r) => !r.label)).toEqual([]);
  });

  it('se entra a la agenda', () => {
    expect(navegacionServicios.resolverPantallaInicio('OPERADOR', null, () => true)).toBe('/agenda');
  });

  it('sin permisos cae en la agenda, que redirige a «Mi cuenta»', () => {
    expect(navegacionServicios.resolverPantallaInicio('PROFESIONAL', null, () => false)).toBe('/agenda');
  });
});
