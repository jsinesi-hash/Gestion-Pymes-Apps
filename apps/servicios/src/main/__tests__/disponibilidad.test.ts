import { describe, it, expect } from 'vitest';
import type { Tramo } from '../../common/servicios';
import { buscarConflictos, huecosLibres, ocupacionDe, ubicar, type Jornada, type Pedido } from '../../common/disponibilidad';

const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = false): Tramo => ({ minutos, ocupa_empleado, ocupa_recurso });
const h = (hora: number, min = 0) => hora * 60 + min;
const franja = (desde: number, hasta: number) => ({ desde_min: h(desde), hasta_min: h(hasta) });
const dia = (cambio: Partial<Jornada> = {}): Jornada => ({
  cerrado: false, franjas: new Map([['ana', [franja(9, 13), franja(16, 20)]], ['eva', [franja(9, 20)]]]), ausencias: new Map(), ocupaciones: [], ...cambio,
});
const pedido = (tramos: Tramo[], cambio: Partial<Pedido> = {}): Pedido => ({ empleado_id: 'ana', recurso_id: null, recursos: [], tramos, ...cambio });
const ocupa = (quien: { empleado_id?: string; recurso_id?: string }, desde: number, hasta: number) =>
  ({ empleado_id: null, recurso_id: null, desde_min: desde, hasta_min: hasta, ...quien });
const motivos = (inicio: number, pedidos: Pedido[], jornada: Jornada) => buscarConflictos(ubicar(inicio, pedidos, jornada), jornada).map((c) => c.motivo);
const UNA_HORA = [pedido([T(60)])];

describe('ocupación', () => {
  it('en la espera el empleado queda libre y la cabina sigue ocupada', () => {
    const [u] = ubicar(h(10), [pedido([T(30, true, true), T(40, false, true), T(20)], { recurso_id: 'cab1' })], dia());
    expect(ocupacionDe(u!)).toEqual([
      ocupa({ empleado_id: 'ana' }, h(10), h(10, 30)), ocupa({ recurso_id: 'cab1' }, h(10), h(10, 30)),
      ocupa({ recurso_id: 'cab1' }, h(10, 30), h(11, 10)), ocupa({ empleado_id: 'ana' }, h(11, 10), h(11, 30)),
    ]);
  });

  it('otro cliente entra en la espera si no usa la misma cabina', () => {
    const jornada = dia({ ocupaciones: ocupacionDe(ubicar(h(10), [pedido([T(30, true, true), T(40, false, true), T(20)], { recurso_id: 'cab1' })], dia())[0]!) });
    expect(motivos(h(10, 30), [pedido([T(40)])], jornada)).toEqual([]);
    expect(motivos(h(10, 30), [pedido([T(40, true, true)], { recurso_id: 'cab1' })], jornada)).toEqual(['recurso_ocupado']);
    expect(motivos(h(10, 30), [pedido([T(41)])], jornada)).toEqual(['empleado_ocupado']);
  });
});

describe('servicios encadenados', () => {
  it('el segundo empieza cuando termina el primero, con otro empleado', () => {
    const pedidos = [pedido([T(30), T(15, false)]), pedido([T(60)], { empleado_id: 'eva' })];
    expect(ubicar(h(10), pedidos, dia()).map((u) => [u.empleado_id, u.inicio_min])).toEqual([['ana', h(10)], ['eva', h(10, 45)]]);
    expect(motivos(h(12, 30), pedidos, dia())).toEqual([]);
    expect(motivos(h(10), pedidos, dia({ ocupaciones: [ocupa({ empleado_id: 'eva' }, h(11), h(12))] }))).toEqual(['empleado_ocupado']);
  });
});

describe('conflictos', () => {
  it('borde exacto: dos turnos pegados no se pisan', () => {
    const jornada = dia({ ocupaciones: [ocupa({ empleado_id: 'ana' }, h(10), h(11))] });
    expect(motivos(h(9), UNA_HORA, jornada)).toEqual([]);
    expect(motivos(h(11), UNA_HORA, jornada)).toEqual([]);
    expect(motivos(h(9, 1), UNA_HORA, jornada)).toEqual(['empleado_ocupado']);
    expect(motivos(h(10, 59), UNA_HORA, jornada)).toEqual(['empleado_ocupado']);
  });

  it('horario: hasta el minuto de cierre, sin cruzar el corte; dos franjas pegadas son una', () => {
    expect(motivos(h(12), UNA_HORA, dia())).toEqual([]);
    expect(motivos(h(12, 1), UNA_HORA, dia())).toEqual(['fuera_de_horario']);
    expect(motivos(h(12, 30), UNA_HORA, dia({ franjas: new Map([['ana', [franja(13, 20), franja(9, 13)]]]) }))).toEqual([]);
    expect(motivos(h(10), [pedido([T(60)], { empleado_id: 'sin-horario' })], dia())).toEqual(['fuera_de_horario']);
  });

  it('una espera puede caer fuera del horario: el empleado no está atendiendo', () => {
    expect(motivos(h(12, 30), [pedido([T(30), T(180, false), T(30)])], dia())).toEqual([]);
  });

  it('ausencia por horas y feriado', () => {
    const jornada = dia({ ausencias: new Map([['ana', [franja(9, 11)]]]) });
    expect(motivos(h(10, 30), UNA_HORA, jornada)).toEqual(['ausente']);
    expect(motivos(h(11), UNA_HORA, jornada)).toEqual([]);
    expect(motivos(h(3), [...UNA_HORA, ...UNA_HORA], dia({ cerrado: true }))).toEqual(['feriado']);
  });
});

describe('recurso automático', () => {
  const conCabina = [pedido([T(60, true, true)], { recursos: ['cab1', 'cab2'] })];
  const ocupada = (id: string) => ocupa({ recurso_id: id }, h(10), h(11));

  it('toma el primero libre; si no queda ninguno, avisa', () => {
    expect(ubicar(h(10), conCabina, dia())[0]!.recurso_id).toBe('cab1');
    expect(ubicar(h(10), conCabina, dia({ ocupaciones: [ocupada('cab1')] }))[0]!.recurso_id).toBe('cab2');
    expect(motivos(h(10), conCabina, dia({ ocupaciones: [ocupada('cab1'), ocupada('cab2')] }))).toEqual(['recurso_ocupado']);
  });

  it('si el negocio no cargó cabinas, no frena', () => {
    const [u] = ubicar(h(10), [pedido([T(60, true, true)])], dia());
    expect(u!.recurso_id).toBeNull();
    expect(ocupacionDe(u!)).toHaveLength(1);
  });
});

describe('huecosLibres', () => {
  it('cada 15 minutos, donde entra completo', () => {
    const jornada = dia({ ocupaciones: [ocupa({ empleado_id: 'ana' }, h(9, 50), h(12))] });
    expect(huecosLibres([pedido([T(45)])], jornada)).toEqual([h(9), h(12), h(12, 15), ...Array.from({ length: 14 }, (_, i) => h(16) + i * 15)]);
  });

  it('no ofrece horas que ya pasaron, ni feriados, ni lo que termina al otro día', () => {
    expect(huecosLibres([pedido([T(120)])], dia(), h(17, 1))).toEqual([h(17, 15), h(17, 30), h(17, 45), h(18)]);
    expect(huecosLibres(UNA_HORA, dia({ cerrado: true }))).toEqual([]);
    expect(huecosLibres([pedido([T(60), T(60, false)])], dia({ franjas: new Map([['ana', [franja(22, 24)]]]) }))).toEqual([h(22)]);
  });
});
