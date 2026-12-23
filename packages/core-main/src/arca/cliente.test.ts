import fs from 'node:fs';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { crearClienteArca, estadoServidorArca } from './index';
import { certificadoDePrueba } from './simulador/certificado';

const par = certificadoDePrueba();
const base = { cuit: '30711111118', par, almacen: { leer: () => null, guardar: () => undefined } };

describe('cliente de ARCA: armado', () => {
  it('en producción va a los hosts de producción', async () => {
    const { cliente } = crearClienteArca({ ...base, ambiente: 'produccion' });
    await expect(cliente.estado()).rejects.toThrow('TEST_SIN_RED: servicios1.afip.gov.ar');
    await expect(cliente.ultimoAutorizado(1, 6)).rejects.toThrow('TEST_SIN_RED: wsaa.afip.gov.ar');
    await expect(estadoServidorArca('produccion')).rejects.toThrow('TEST_SIN_RED: servicios1.afip.gov.ar');
  });

  it('las direcciones solo se cambian por las del simulador, en esta PC', () => {
    expect(() => crearClienteArca({ ...base, ambiente: 'homologacion', simulador: { wsaa: 'https://otro.com/', wsfe: 'http://127.0.0.1/' } })).toThrow('ARCA_URL_INSEGURA');
    expect(() => crearClienteArca({ ...base, ambiente: 'produccion', simulador: { wsaa: 'http://127.0.0.1/', wsfe: 'http://127.0.0.1/' } })).toThrow('ARCA_SIMULADOR_EN_PRODUCCION');
  });

  it('en homologación va al host de ARCA (el corte de red de los tests lo frena)', async () => {
    const { cliente } = crearClienteArca({ ...base, ambiente: 'homologacion' });
    await expect(cliente.estado()).rejects.toThrow('TEST_SIN_RED: wswhomo.afip.gov.ar');
    await expect(cliente.ultimoAutorizado(1, 6)).rejects.toThrow('TEST_SIN_RED: wsaahomo.afip.gov.ar');
  });

  it('el simulador no llega al instalador: nada de producción lo importa', () => {
    const raiz = path.resolve(__dirname, '../../../..');
    const malos: string[] = [];
    const recorrer = (dir: string) => {
      for (const e of fs.readdirSync(dir, { withFileTypes: true })) {
        const p = path.join(dir, e.name);
        if (e.isDirectory()) { if (!['node_modules', 'dist', 'simulador', '__tests__', '__fixtures__'].includes(e.name)) recorrer(p); }
        else if (/\.tsx?$/.test(e.name) && !/\.test\.tsx?$/.test(e.name) && /from ['"][^'"]*\/simulador\//.test(fs.readFileSync(p, 'utf8'))) malos.push(p);
      }
    };
    ['packages/core-main/src', 'apps/retail/src', 'apps/elaborados/src'].forEach((d) => recorrer(path.join(raiz, d)));
    expect(malos).toEqual([]);
  });
});
