import { describe, it, expect } from 'vitest';
import { enCarriles, rangoVisible, semanaDe } from '../../common/agenda';

const r = (desde_min: number, hasta_min: number) => ({ desde_min, hasta_min });

describe('agenda', () => {
  it('la semana va de lunes a domingo, también al pedirla desde un domingo y a fin de año', () => {
    expect(semanaDe('2027-01-03')).toEqual(['2026-12-28', '2026-12-29', '2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02', '2027-01-03']);
    expect(semanaDe('2026-12-28')[0]).toBe('2026-12-28');
  });

  it('el rango visible se redondea a horas enteras y no pasa de las 24', () => {
    expect(rangoVisible([r(570, 780), r(1000, 1439)])).toEqual(r(540, 1440));
    expect(rangoVisible([])).toEqual(r(540, 1080));
  });

  it('los que se pisan comparten el ancho; los demás no', () => {
    const lugar = enCarriles([r(600, 660), r(630, 700), r(660, 690), r(700, 760)]).map(({ bloque, carril, carriles }) => [bloque.desde_min, carril, carriles]);
    expect(lugar).toEqual([[600, 0, 2], [630, 1, 2], [660, 0, 2], [700, 0, 1]]);
  });
});
