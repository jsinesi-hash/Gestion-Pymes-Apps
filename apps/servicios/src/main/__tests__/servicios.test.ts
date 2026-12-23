import { describe, it, expect } from 'vitest';
import { condicionesServicio, duracionTexto, revisarTramos, type Tramo } from '../../common/servicios';

const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = false): Tramo => ({ minutos, ocupa_empleado, ocupa_recurso });
const TINTURA = { precio_centavos: 3_000_000, precio_a_confirmar: false, tramos: [T(30), T(40, false), T(20)] };
const ANA = { comision_pct: 40 };
const SIN = { precio_centavos: null, duracion_pct: null, comision_pct: null };

describe('condicionesServicio', () => {
  it('sin excepción usa el precio y la duración del servicio y la comisión del empleado', () => {
    const general = { precio_centavos: 3_000_000, tramos: TINTURA.tramos, duracion_min: 90, comision_pct: 40 };
    expect(condicionesServicio(TINTURA, ANA)).toEqual(general);
    expect(condicionesServicio(TINTURA, ANA, SIN)).toEqual(general);
  });

  it('cada dato propio pisa solo al suyo', () => {
    expect(condicionesServicio(TINTURA, ANA, { ...SIN, precio_centavos: 3_500_000 })).toMatchObject({ precio_centavos: 3_500_000, duracion_min: 90, comision_pct: 40 });
    expect(condicionesServicio(TINTURA, ANA, { ...SIN, comision_pct: 25 })).toMatchObject({ precio_centavos: 3_000_000, comision_pct: 25 });
  });

  it('cero propio es cero, no «usa el general»', () => {
    expect(condicionesServicio(TINTURA, ANA, { ...SIN, precio_centavos: 0, comision_pct: 0 })).toMatchObject({ precio_centavos: 0, comision_pct: 0 });
  });

  it('la duración propia se aplica tramo por tramo, en minutos enteros, y ninguno queda en cero', () => {
    const c = condicionesServicio({ ...TINTURA, tramos: [T(25), T(1, false), T(20)] }, ANA, { ...SIN, duracion_pct: 30 });
    expect(c.tramos.map((t) => t.minutos)).toEqual([8, 1, 6]);
    expect(c.tramos[1]!.ocupa_empleado).toBe(false);
    expect(c.duracion_min).toBe(15);
  });

  it('«precio a confirmar» no tiene precio, salvo que el empleado tenga uno propio', () => {
    const s = { ...TINTURA, precio_centavos: 0, precio_a_confirmar: true };
    expect(condicionesServicio(s, ANA).precio_centavos).toBeNull();
    expect(condicionesServicio(s, ANA, { ...SIN, precio_centavos: 900_000 }).precio_centavos).toBe(900_000);
  });
});

describe('revisarTramos', () => {
  it.each([
    [[], false, 'SERVICIO_SIN_DURACION'],
    [[T(0)], false, 'SERVICIO_SIN_DURACION'],
    [[T(1000), T(441)], false, 'SERVICIO_MUY_LARGO'],
    [[T(30, false)], false, 'SERVICIO_SIN_ATENCION'],
    [[T(30)], true, 'SERVICIO_RECURSO_SIN_USO'],
    [[T(30, true, true), T(20, false)], true, null],
    [[T(30)], false, null],
  ])('%j con recurso %s → %s', (tramos, usaRecurso, esperado) => {
    expect(revisarTramos(tramos, usaRecurso)).toBe(esperado);
  });
});

it('duracionTexto', () => {
  expect([45, 60, 90, 0].map(duracionTexto)).toEqual(['45 min', '1 h', '1 h 30 min', '0 min']);
});
