// Firma CMS (PKCS#7 SignedData) del pedido de ticket a WSAA, armada en DER con node:crypto (ADR-162;
// referencia §3.2). Contenido adjunto, certificado incluido y SHA-256 con RSA. La especificación 1.2.2 de WSAA
// todavía nombra SHA1; el ejemplo publicado por ARCA usa SHA-256. Se confirma con la primera llamada real (PR8).
import { createHash, createPrivateKey, sign, X509Certificate, type KeyObject } from 'node:crypto';
import { der } from '@core/hub';

const { conjunto, conjuntoOrdenado, entero, explicito, hijosDer, hora, leerDer, NULO, octetos, oid, secuencia, tlv } = der;

export const OID_CMS = {
  datos: '1.2.840.113549.1.7.1',
  datosFirmados: '1.2.840.113549.1.7.2',
  tipoContenido: '1.2.840.113549.1.9.3',
  resumen: '1.2.840.113549.1.9.4',
  horaFirma: '1.2.840.113549.1.9.5',
} as const;

const SHA256 = secuencia(oid('2.16.840.1.101.3.4.2.1'), NULO);
const RSA = secuencia(oid('1.2.840.113549.1.1.1'), NULO);
const UNO = entero(Buffer.from([1]));

export interface ParClave {
  readonly certPem: string;
  readonly keyPem: string;
}

/** Emisor y número de serie, copiados tal cual del certificado: identifican a quien firma. */
export function emisorYSerie(certDer: Buffer): Buffer {
  const tbs = hijosDer(hijosDer(leerDer(certDer).contenido)[0]!.contenido);
  const i = tbs[0]!.tag === 0xa0 ? 1 : 0; // la versión es opcional
  return secuencia(tbs[i + 2]!.crudo, tbs[i]!.crudo);
}

/** Lee el par y comprueba que se correspondan. Los errores no arrastran el texto de OpenSSL ni la clave. */
export function abrirPar(par: ParClave): { certificado: X509Certificate; clave: KeyObject } {
  let certificado: X509Certificate;
  let clave: KeyObject;
  try {
    certificado = new X509Certificate(par.certPem);
  } catch {
    throw new Error('CERTIFICADO_ILEGIBLE');
  }
  try {
    clave = createPrivateKey(par.keyPem);
  } catch {
    throw new Error('CLAVE_ILEGIBLE');
  }
  if (clave.asymmetricKeyType !== 'rsa') throw new Error('CLAVE_NO_RSA');
  if (!certificado.checkPrivateKey(clave)) throw new Error('CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE');
  return { certificado, clave };
}

/** Devuelve el CMS en Base64, sin encabezados: es lo que recibe `loginCms`. */
export function firmarCms(contenido: string, par: ParClave, ahora: Date = new Date()): string {
  const { certificado, clave } = abrirPar(par);
  const datos = Buffer.from(contenido, 'utf8');
  const atributo = (tipo: string, valor: Buffer) => secuencia(oid(tipo), conjunto(valor));
  const atributos = conjuntoOrdenado(
    atributo(OID_CMS.tipoContenido, oid(OID_CMS.datos)),
    atributo(OID_CMS.horaFirma, hora(ahora)),
    atributo(OID_CMS.resumen, octetos(createHash('sha256').update(datos).digest())),
  );
  // Se firma el SET; adentro del firmante va el mismo contenido con la etiqueta [0] (RFC 5652 §5.4).
  const firma = sign('sha256', atributos, clave);
  const firmante = secuencia(
    UNO, emisorYSerie(certificado.raw), SHA256, tlv(0xa0, leerDer(atributos).contenido), RSA, octetos(firma),
  );
  const datosFirmados = secuencia(
    UNO, conjunto(SHA256), secuencia(oid(OID_CMS.datos), explicito(0, octetos(datos))), tlv(0xa0, certificado.raw), conjunto(firmante),
  );
  return secuencia(oid(OID_CMS.datosFirmados), explicito(0, datosFirmados)).toString('base64');
}
