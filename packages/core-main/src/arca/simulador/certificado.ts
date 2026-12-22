// Certificado RSA autofirmado para el simulador de ARCA y los tests (ADR-162). No sirve contra ARCA:
// solo acepta certificados emitidos por su propia autoridad.
import { generateKeyPairSync, randomBytes, sign, type KeyObject } from 'node:crypto';
import { der } from '@core/hub';

const { bits, conjunto, entero, hijosDer, hora, leerDer, NULO, oid, pem, secuencia, tlv, utf8 } = der;

const RSA_SHA256 = secuencia(oid('1.2.840.113549.1.1.11'), NULO);

type Vigencia = { dias?: number; desde?: Date };
const cn = (nombre: string) => secuencia(conjunto(secuencia(oid('2.5.4.3'), utf8(nombre))));

function certificar(emisor: Buffer, sujeto: Buffer, publica: Buffer, firmante: KeyObject, v: Vigencia): string {
  const desde = v.desde ?? new Date(Date.now() - 86_400_000);
  const serie = randomBytes(12);
  serie[0]! &= 0x7f;
  const tbs = secuencia(
    entero(serie), RSA_SHA256, emisor,
    secuencia(hora(desde), hora(new Date(desde.getTime() + (v.dias ?? 730) * 86_400_000))),
    sujeto, publica,
  );
  return pem('CERTIFICATE', secuencia(tbs, RSA_SHA256, bits(sign('sha256', tbs, firmante))));
}

/** Lo que haría ARCA con un pedido: un certificado con los mismos datos y la misma clave pública. */
export function emitirCertificado(csrPem: string, vigencia: Vigencia = {}): string {
  const csr = Buffer.from(csrPem.replace(/-----[^-]+-----|\s/g, ''), 'base64');
  const [, sujeto, publica] = hijosDer(hijosDer(leerDer(csr).contenido)[0]!.contenido);
  const { privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  return certificar(cn('Autoridad simulada'), sujeto!.crudo, publica!.crudo, privateKey, vigencia);
}

export function certificadoDePrueba(opts: Vigencia & { cuit?: string } = {}): { certPem: string; keyPem: string } {
  const { publicKey, privateKey } = generateKeyPairSync('rsa', { modulusLength: 2048 });
  const nombre = secuencia(
    conjunto(secuencia(oid('2.5.4.5'), tlv(0x13, Buffer.from(`CUIT ${opts.cuit ?? '20111111112'}`, 'ascii')))),
    conjunto(secuencia(oid('2.5.4.3'), utf8('simulador'))),
  );
  return {
    certPem: certificar(nombre, nombre, publicKey.export({ type: 'spki', format: 'der' }), privateKey, opts),
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
  };
}
