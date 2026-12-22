// Certificado autofirmado del hub (ADR-150 §1, ADR-158 §3): X.509 v3 con clave ECDSA P-256 y firma
// ECDSA-SHA256, armado en DER con node:crypto, sin dependencias. La terminal no valida la cadena: fija
// la huella SHA-256 que ve al emparejarse (como SSH), así que alcanza con un certificado bien formado.
import { createHash, generateKeyPairSync, randomBytes, sign, X509Certificate } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { bits, conjunto, entero, explicito, hora, octetos, oid, secuencia, tlv, utf8 } from './der';

export interface CertificadoHub {
  readonly certPem: string;
  readonly keyPem: string;
  /** SHA-256 del certificado en DER, en el formato de Node (`AA:BB:…`). */
  readonly huella: string;
}

export interface OpcionesCertificado {
  /** Nombre común (CN) del hub, p. ej. `hub-retail`. */
  readonly nombre: string;
  readonly dias: number;
  /** Nombres DNS extra para el SAN (además de `localhost`). */
  readonly dns?: readonly string[];
  readonly desde?: Date;
}

const ECDSA_SHA256 = secuencia(oid('1.2.840.10045.4.3.2'));
const nombreX500 = (cn: string) => secuencia(conjunto(secuencia(oid('2.5.4.3'), utf8(cn))));

export function generarCertificado(opts: OpcionesCertificado): CertificadoHub {
  const { publicKey, privateKey } = generateKeyPairSync('ec', { namedCurve: 'P-256' });
  const desde = opts.desde ?? new Date();
  const hasta = new Date(desde.getTime() + opts.dias * 86_400_000);
  const serie = randomBytes(16);
  serie[0]! &= 0x7f; // positivo

  const san = secuencia(...['localhost', ...(opts.dns ?? [])].map((n) => tlv(0x82, Buffer.from(n, 'ascii'))));
  const extensiones = explicito(3, secuencia(
    secuencia(oid('2.5.29.19'), octetos(secuencia())),           // basicConstraints: no es CA
    secuencia(oid('2.5.29.17'), octetos(san)),                     // subjectAltName
  ));
  const tbs = secuencia(
    explicito(0, entero(Buffer.from([2]))),                        // versión 3
    entero(serie),
    ECDSA_SHA256,
    nombreX500(opts.nombre),                                       // emisor = sujeto (autofirmado)
    secuencia(hora(desde), hora(hasta)),
    nombreX500(opts.nombre),
    publicKey.export({ type: 'spki', format: 'der' }),
    extensiones,
  );
  const firma = sign('sha256', tbs, privateKey); // ECDSA en DER, como pide X.509
  const der = secuencia(tbs, ECDSA_SHA256, bits(firma));
  const certPem = `-----BEGIN CERTIFICATE-----\n${der.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END CERTIFICATE-----\n`;
  return {
    certPem,
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    huella: huellaDe(certPem),
  };
}

/** Huella SHA-256 de un certificado PEM, en el formato de `X509Certificate.fingerprint256`. */
export function huellaDe(certPem: string): string {
  const der = new X509Certificate(certPem).raw;
  return createHash('sha256').update(der).digest('hex').toUpperCase().match(/.{2}/g)!.join(':');
}

/** Diez años: el certificado se fija en cada caja al emparejar; cambiarlo obliga a volver a emparejarlas. */
export const VIGENCIA_CERTIFICADO_DIAS = 3650;

/**
 * El certificado del hub guardado en su carpeta (`hub-cert.pem` y `hub-key.pem`) o, la primera vez, uno nuevo; la clave
 * queda solo para el dueño. Lo usan el hub de la red local y el de la nube (F4 PR4).
 */
export function certificadoEnCarpeta(carpeta: string, nombre: string): { certPem: string; keyPem: string; huella: string } {
  fs.mkdirSync(carpeta, { recursive: true });
  const rutaCert = path.join(carpeta, 'hub-cert.pem');
  const rutaClave = path.join(carpeta, 'hub-key.pem');
  if (fs.existsSync(rutaCert) && fs.existsSync(rutaClave)) {
    const certPem = fs.readFileSync(rutaCert, 'utf8');
    return { certPem, keyPem: fs.readFileSync(rutaClave, 'utf8'), huella: huellaDe(certPem) };
  }
  const c = generarCertificado({ nombre, dias: VIGENCIA_CERTIFICADO_DIAS, dns: [os.hostname()] });
  fs.writeFileSync(rutaClave, c.keyPem, { mode: 0o600 });
  fs.writeFileSync(rutaCert, c.certPem);
  return c;
}
