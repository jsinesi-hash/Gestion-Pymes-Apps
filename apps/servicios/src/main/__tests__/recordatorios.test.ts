import { describe, it, expect } from 'vitest';
import { PLANTILLA_DE_FABRICA, armarMensaje, faltaPara, numeroWhatsapp } from '../../common/recordatorios';

describe('número para WhatsApp', () => {
  it.each([
    ['341 555-1234', '5493415551234'],
    ['0341 15 555-1234', '5493415551234'],
    ['+54 9 341 555 1234', '5493415551234'],
    ['54 341 5551234', '5493415551234'],
    ['(011) 15-4444-5555', '5491144445555'],
    ['03462 15 55-1234', '5493462551234'],
    // El 15 es parte del número, no el prefijo de celular.
    ['341 155-1234', '5493411551234'],
    ['+598 99 123 456', '59899123456'],
  ])('%s', (escrito, esperado) => expect(numeroWhatsapp(escrito)).toBe(esperado));

  it.each(['555-1234', '15 555-1234', '', 'sin teléfono', '+1 23'])('«%s» no alcanza', (t) => expect(numeroWhatsapp(t)).toBeNull());
});

describe('mensaje', () => {
  const T = { nombre: 'Luz', fecha: '2027-01-04', inicio_min: 630 };
  it('completa nombre, fecha y hora, y deja lo que no conoce', () => {
    expect(armarMensaje(PLANTILLA_DE_FABRICA, T)).toBe('Hola Luz, te recordamos tu turno del lunes 04/01/2027 a las 10:30. Si no podés venir, avisanos.');
    expect(armarMensaje('{hora} {hora} {servicio}', T)).toBe('10:30 10:30 {servicio}');
    expect(armarMensaje('Hola {nombre}', { ...T, nombre: '{hora} $&' })).toBe('Hola {hora} $&');
  });

  it('cuenta lo que falta en la hora de la PC', () => {
    expect(faltaPara(T, new Date(2027, 0, 4, 9, 30))).toBe(3_600_000);
    expect(faltaPara(T, new Date(2027, 0, 4, 11))).toBeLessThan(0);
  });
});
