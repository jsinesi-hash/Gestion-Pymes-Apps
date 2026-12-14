import { describe, it, expect } from 'vitest';
import { normalizarUrlHub } from './arranque';

// La dirección del hub que escribe quien empareja la caja: en la red local, la IP o el nombre de la PC (ADR-158); en la
// nube (F4 PR3, ADR-161), la dirección completa con la ruta del negocio, que se conserva para cada pedido.
describe('normalizarUrlHub', () => {
  it('red local: IP, nombre o URL sin ruta, con el puerto 7443 si falta', () => {
    expect(normalizarUrlHub('192.168.0.10')).toBe('https://192.168.0.10:7443');
    expect(normalizarUrlHub(' caja-servidor:8443 ')).toBe('https://caja-servidor:8443');
    expect(normalizarUrlHub('https://192.168.0.10/')).toBe('https://192.168.0.10:7443');
  });

  it('nube: conserva la ruta del negocio', () => {
    expect(normalizarUrlHub('https://nube.example:7443/n/ferreteria-lopez')).toBe('https://nube.example:7443/n/ferreteria-lopez');
    expect(normalizarUrlHub('nube.example/n/kiosco-ana/')).toBe('https://nube.example:7443/n/kiosco-ana');
  });

  it('rechaza otras rutas, http, parámetros y negocios con un formato inválido', () => {
    for (const mala of ['', 'http://192.168.0.10', 'https://h/otra/cosa', 'https://h/n/', 'https://h/n/Con Espacios', 'https://h/n/x?y=1', 'https://h/n/a/b']) {
      expect(() => normalizarUrlHub(mala), mala).toThrow('URL_HUB_INVALIDA');
    }
  });
});
