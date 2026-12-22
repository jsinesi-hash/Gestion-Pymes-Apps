// Pedido de certificado (PKCS#10) y lectura del certificado que devuelve ARCA (ADR-162; referencia §2). La clave se genera
// en esta PC; a ARCA solo va el pedido.
import { generateKeyPair, sign, X509Certificate } from 'node:crypto';
import { promisify } from 'node:util';
import { der } from '@core/hub';

const { bits, conjunto, entero, hijosDer, leerDer, NULO, oid, pem, secuencia, tlv, utf8 } = der;

const RSA_SHA256 = secuencia(oid('1.2.840.113549.1.1.11'), NULO);
const DN = { nombre: '2.5.4.3', serie: '2.5.4.5', pais: '2.5.4.6', organizacion: '2.5.4.10' } as const;
const imprimible = (s: string) => tlv(0x13, Buffer.from(s, 'ascii'));
const generarPar = promisify(generateKeyPair);

/** `nombre` identifica a la caja en ARCA (solo letras y números); `organizacion` es la razón social. */
export async function generarPedido(d: { cuit: string; organizacion: string; nombre: string }): Promise<{ keyPem: string; csrPem: string }> {
  const { publicKey, privateKey } = await generarPar('rsa', { modulusLength: 2048 });
  const rdn = (tipo: string, valor: Buffer) => conjunto(secuencia(oid(tipo), valor));
  const info = secuencia(
    entero(Buffer.from([0])),
    secuencia(
      rdn(DN.pais, imprimible('AR')),
      rdn(DN.organizacion, utf8([...d.organizacion].slice(0, 64).join(''))), // máximo de X.520
      rdn(DN.nombre, utf8(d.nombre)),
      rdn(DN.serie, imprimible(`CUIT ${d.cuit}`)),
    ),
    publicKey.export({ type: 'spki', format: 'der' }),
    tlv(0xa0, Buffer.alloc(0)), // sin atributos
  );
  return {
    keyPem: privateKey.export({ type: 'pkcs8', format: 'pem' }) as string,
    csrPem: pem('CERTIFICATE REQUEST', secuencia(info, RSA_SHA256, bits(sign('sha256', info, privateKey)))),
  };
}

export interface DatosCertificado {
  /** El CUIT del titular; `null` si el certificado no lo trae como lo escribe ARCA. */
  readonly cuit: string | null;
  readonly nombre: string;
  readonly desde: number;
  readonly vence: number;
  readonly huella: string;
}

export function leerCertificado(certPem: string): DatosCertificado {
  try {
    const x = new X509Certificate(certPem);
    const tbs = hijosDer(hijosDer(leerDer(x.raw).contenido)[0]!.contenido);
    const sujeto = tbs[tbs[0]!.tag === 0xa0 ? 5 : 4]!; // la versión es opcional
    const campo = (tipo: string) => hijosDer(sujeto.contenido).flatMap((rdn) => hijosDer(rdn.contenido))
      .map((a) => hijosDer(a.contenido)).find(([t]) => t!.crudo.equals(oid(tipo)))?.[1]?.contenido.toString('utf8') ?? '';
    return {
      cuit: /^CUIT (\d{11})$/.exec(campo(DN.serie))?.[1] ?? null,
      nombre: campo(DN.nombre),
      desde: Date.parse(x.validFrom),
      vence: Date.parse(x.validTo),
      huella: x.fingerprint256,
    };
  } catch {
    throw new Error('CERTIFICADO_ILEGIBLE');
  }
}
