import { execFileSync, spawnSync } from 'node:child_process';
import { generateKeyPairSync } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { describe, it, expect } from 'vitest';
import { der } from '@core/hub';
import { firmarCms } from './cms';
import { certificadoDePrueba } from './simulador/certificado';
import { verificarCms } from './simulador/verificar-cms';

const TRA = '<?xml version="1.0" encoding="UTF-8"?>\n<loginTicketRequest version="1.0"><service>wsfe</service></loginTicketRequest>';
const par = certificadoDePrueba();
const hayOpenssl = spawnSync('openssl', ['version']).status === 0;

describe('firma CMS del pedido de ticket (referencia §3.2)', () => {
  it('lleva el contenido adjunto y una firma SHA-256 que valida con la clave pública del certificado', () => {
    const r = verificarCms(firmarCms(TRA, par));
    expect(r.contenido).toBe(TRA);
    expect(r.certificado.checkPrivateKey).toBeTypeOf('function');
    expect(r.certificado.toString().trim()).toBe(par.certPem.trim());
  });

  it('un contenido o una firma alterados no validan', () => {
    const cms = Buffer.from(firmarCms(TRA, par), 'base64');
    const i = cms.indexOf('wsfe');
    const contenido = Buffer.from(cms);
    contenido[i] = 'x'.charCodeAt(0);
    expect(() => verificarCms(contenido.toString('base64'))).toThrow('cms.sign.invalid');
    const firma = Buffer.from(cms);
    firma[firma.length - 1]! ^= 1;
    expect(() => verificarCms(firma.toString('base64'))).toThrow('cms.sign.invalid');
  });

  it('es Base64 sin saltos ni encabezados, como lo pide loginCms', () => {
    expect(firmarCms(TRA, par)).toMatch(/^[A-Za-z0-9+/]+=*$/);
  });

  it('avisa si la clave no es la del certificado, si no es RSA o si no se puede leer', () => {
    expect(() => firmarCms(TRA, { certPem: par.certPem, keyPem: certificadoDePrueba().keyPem })).toThrow('CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE');
    const ec = generateKeyPairSync('ec', { namedCurve: 'P-256' }).privateKey.export({ type: 'pkcs8', format: 'pem' }) as string;
    expect(() => firmarCms(TRA, { certPem: par.certPem, keyPem: ec })).toThrow('CLAVE_NO_RSA');
    expect(() => firmarCms(TRA, { certPem: par.certPem, keyPem: 'basura' })).toThrow(/^CLAVE_ILEGIBLE$/);
    expect(() => firmarCms(TRA, { certPem: 'basura', keyPem: par.keyPem })).toThrow(/^CERTIFICADO_ILEGIBLE$/);
  });

  it.skipIf(!hayOpenssl)('OpenSSL la acepta (verificación independiente de nuestro lector)', () => {
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'arca-cms-'));
    try {
      const [cms, cert] = [path.join(dir, 'tra.cms'), path.join(dir, 'cert.pem')];
      fs.writeFileSync(cms, Buffer.from(firmarCms(TRA, par), 'base64'));
      fs.writeFileSync(cert, par.certPem);
      const salida = execFileSync('openssl', ['cms', '-verify', '-binary', '-inform', 'DER', '-in', cms, '-CAfile', cert, '-purpose', 'any'], { stdio: ['ignore', 'pipe', 'pipe'] });
      expect(salida.toString('utf8')).toBe(TRA);
    } finally {
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it('los atributos firmados van en orden DER', () => {
    const cms = Buffer.from(firmarCms(TRA, par), 'base64');
    const signedData = der.hijosDer(der.hijosDer(der.leerDer(cms).contenido)[1]!.contenido)[0]!;
    const firmante = der.hijosDer(der.hijosDer(signedData.contenido).at(-1)!.contenido)[0]!;
    const atributos = der.hijosDer(der.hijosDer(firmante.contenido).find((e) => e.tag === 0xa0)!.contenido).map((e) => e.crudo);
    expect(atributos).toHaveLength(3);
    expect([...atributos].sort(Buffer.compare)).toEqual(atributos);
  });
});
