// Certificado RSA autofirmado para el simulador de ARCA y los tests (ADR-162). No sirve contra ARCA:
// solo acepta certificados emitidos por su propia autoridad.
import { generateKeyPairSync, randomBytes, sign } from 'node:crypto';
import { der } from '@core/hub';

const { bits, conjunto, entero, hora, NULO, oid, secuencia, tlv, utf8 } = der;

const RSA_SHA256 = secuencia(oid('1.2.840.113549.1.1.11'), NULO);

export function certificadoDePrueba(opts: { cuit?: string; dias?: number; desde?: Date } = {}): { certPem: string; keyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const desde = opts.desde ?? new Date(Date.now() - 86_400_000);
  const nombre = secuencia(
    conjunto(secuencia(oid('2.5.4.5'), tlv(0x13, Buffer.from(`CUIT ${opts.cuit ?? '20111111112'}`, 'ascii')))),
    conjunto(secuencia(oid('2.5.4.3'), utf8('simulador'))),
  );
  const serie = randomBytes(12);
  serie[0]! &= 0x7f;
  const tbs = secuencia(
    entero(serie),
    RSA_SHA256,
    nombre,
    secuencia(hora(desde), hora(new Date(desde.getTime() + (opts.dias ?? 730) * 86_400_000))),
    nombre,
    publicKey.export({ type: 'spki', format: 'der' }),
  );
  const cert = secuencia(tbs, RSA_SHA256, bits(sign('sha256', tbs, privateKey)));
  return {
    certPem: `-----BEGIN CERTIFICATE-----\n${cert.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`,
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
  };
}
