import { execFileSync } from 'node:child_process';
import { createPrivateKey, createPublicKey, verify } from 'node:crypto';
import { describe, it, expect } from 'vitest';
import { der } from '@core/hub';
import { generarPedido, leerCertificado } from './certificado';
import { certificadoDePrueba, emitirCertificado } from './simulador/certificado';

const { hijosDer, leerDer } = der;
const datos = { cuit: '30711111111', organizacion: 'Ñandú & Hijos S.R.L.', nombre: 'caja1' };
const openssl = (() => { try { execFileSync('openssl', ['version']); return true; } catch { return false; } })();

describe('pedido de certificado (referencia §2.1)', () => {
  it('RSA de 2048 bits, firmado con su propia clave', async () => {
    const p = await generarPedido(datos);
    const clave = createPrivateKey(p.keyPem);
    expect(clave.asymmetricKeyDetails?.modulusLength).toBe(2048);
    const [info, , firma] = hijosDer(leerDer(Buffer.from(p.csrPem.replace(/-----.*-----|\s/g, ''), 'base64')).contenido);
    expect(verify('sha256', info!.crudo, createPublicKey(clave), firma!.contenido.subarray(1))).toBe(true);
    expect(p.csrPem).toMatch(/^-----BEGIN CERTIFICATE REQUEST-----\n/);
    expect(p.csrPem).not.toContain('PRIVATE');
  });

  it.skipIf(!openssl)('OpenSSL lo lee, valida la firma y ve los datos que pide ARCA', async () => {
    const { csrPem } = await generarPedido(datos);
    const salida = execFileSync('openssl', ['req', '-verify', '-noout', '-subject', '-nameopt', 'sep_multiline,utf8'], { input: csrPem, stdio: ['pipe', 'pipe', 'pipe'] }).toString('utf8');
    for (const linea of ['C=AR', 'O=Ñandú & Hijos S.R.L.', 'CN=caja1', 'serialNumber=CUIT 30711111111']) expect(salida).toContain(linea);
  });

  it('la organización se corta en 64 caracteres, el máximo de X.520', async () => {
    const { csrPem, keyPem } = await generarPedido({ ...datos, organizacion: 'á'.repeat(90) });
    expect(createPrivateKey(keyPem)).toBeTruthy();
    expect(Buffer.from(csrPem.replace(/-----.*-----|\s/g, ''), 'base64').toString('utf8').match(/á+/)![0]).toHaveLength(64);
  });
});

describe('leerCertificado', () => {
  it('CUIT, nombre, vigencia y huella', () => {
    const desde = new Date('2026-12-01T00:00:00Z');
    const c = leerCertificado(certificadoDePrueba({ cuit: '30711111111', desde, dias: 10 }).certPem);
    expect(c).toMatchObject({ cuit: '30711111111', nombre: 'simulador', desde: desde.getTime(), vence: Date.parse('2026-12-11T00:00:00Z') });
    expect(c.huella).toMatch(/^([0-9A-F]{2}:){31}[0-9A-F]{2}$/);
  });

  it('el certificado que se emite para un pedido conserva el CUIT y sirve con su clave', async () => {
    const { csrPem, keyPem } = await generarPedido(datos);
    const certPem = emitirCertificado(csrPem);
    expect(leerCertificado(certPem)).toMatchObject({ cuit: '30711111111', nombre: 'caja1' });
    const { abrirPar } = await import('./cms');
    expect(() => abrirPar({ certPem, keyPem })).not.toThrow();
  });

  it('algo que no es un certificado', () => {
    expect(() => leerCertificado('hola')).toThrow('CERTIFICADO_ILEGIBLE');
  });
});
