import { describe, it, expect } from 'vitest';
import { navegacionServicios } from '../../common/navegacion';

describe('pantalla de inicio por rol', () => {
  it('toda pantalla elegible tiene nombre', () => {
    expect(navegacionServicios.rutas.filter((r) => !r.label)).toEqual([]);
  });

  it('quien opera la caja entra a la caja', () => {
    expect(navegacionServicios.resolverPantallaInicio('OPERADOR', null, () => true)).toBe('/caja');
  });

  it('PROFESIONAL no entra a una pantalla que no puede abrir', () => {
    expect(navegacionServicios.resolverPantallaInicio('PROFESIONAL', null, () => false)).toBe('/config/mi-cuenta');
  });
});
