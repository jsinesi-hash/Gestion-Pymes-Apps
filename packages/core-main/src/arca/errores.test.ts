import { describe, it, expect } from 'vitest';
import { ErrorArca, categoriaFault, categoriaWsfe } from './errores';

describe('clasificación de errores de ARCA (referencia §3.5 y §4.9)', () => {
  it.each([
    ['ns1:cms.bad', 'configuracion'], ['cms.bad.base64', 'configuracion'], ['cms.cert.notFound', 'configuracion'],
    ['cms.sign.invalid', 'configuracion'], ['cms.cert.expired', 'configuracion'], ['cms.cert.invalid', 'configuracion'],
    ['cms.cert.untrusted', 'configuracion'], ['coe.notAuthorized', 'configuracion'], ['wsn.notFound', 'configuracion'],
    ['xml.bad', 'configuracion'], ['xml.source.invalid', 'configuracion'], ['xml.destination.invalid', 'configuracion'],
    ['xml.version.notSupported', 'configuracion'], ['xml.generationTime.invalid', 'reloj'], ['xml.expirationTime.expired', 'reloj'],
    ['xml.expirationTime.invalid', 'reloj'], ['coe.alreadyAuthenticated', 'ticket_vigente'],
    ['wsn.unavailable', 'transitorio'], ['wsaa.unavailable', 'transitorio'], ['wsaa.internalError', 'transitorio'],
    ['algo.nuevo', 'configuracion'],
  ])('WSAA %s → %s', (codigo, categoria) => {
    expect(categoriaFault(codigo)).toBe(categoria);
  });

  it.each([[500, 'transitorio'], [501, 'transitorio'], [502, 'transitorio'], [600, 'autenticacion'], [601, 'autenticacion'],
    [602, 'no_existe'], [10016, 'rechazo'], [11002, 'rechazo']])('WSFE %i → %s', (codigo, categoria) => {
    expect(categoriaWsfe(codigo)).toBe(categoria);
  });

  it('el mensaje lleva el código, la descripción de ARCA y nunca los secretos', () => {
    const e = new ErrorArca('autenticacion', '600', 'Token PD94bWwg y firma tYft0== inválidos', ['PD94bWwg', 'tYft0==', '']);
    expect(e.message).toBe('ARCA_600: Token [oculto] y firma [oculto] inválidos');
    expect(e.categoria).toBe('autenticacion');
    expect(JSON.stringify(e) + e.stack).not.toMatch(/PD94bWwg|tYft0/);
  });
});
