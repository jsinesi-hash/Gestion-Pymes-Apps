// Verificación del CMS del lado del simulador de ARCA. Los mensajes son los códigos de WSAA (referencia §3.5).
import { createHash, verify, X509Certificate } from 'node:crypto';
import { der } from '@core/hub';
import { emisorYSerie, OID_CMS } from '../cms';

const { hijosDer, leerDer, oid, tlv } = der;

export function verificarCms(base64: string): { contenido: string; certificado: X509Certificate } {
  if (!/^[A-Za-z0-9+/\s]+=*\s*$/.test(base64)) throw new Error('cms.bad.base64');
  let datos: Buffer;
  let certificado: X509Certificate;
  let firmante: der.ElementoDer[];
  try {
    const [tipo, cuerpo] = hijosDer(leerDer(Buffer.from(base64, 'base64')).contenido);
    if (!tipo!.crudo.equals(oid(OID_CMS.datosFirmados))) throw new Error();
    const partes = hijosDer(leerDer(cuerpo!.contenido).contenido);
    datos = leerDer(hijosDer(partes[2]!.contenido)[1]!.contenido).contenido;
    certificado = new X509Certificate(partes.find((p) => p.tag === 0xa0)!.contenido);
    firmante = hijosDer(hijosDer(partes.at(-1)!.contenido)[0]!.contenido);
  } catch {
    throw new Error('cms.bad');
  }
  const atributos = firmante.find((p) => p.tag === 0xa0);
  const firma = firmante.at(-1)!;
  const resumen = atributos && hijosDer(atributos.contenido).map((a) => hijosDer(a.contenido))
    .find(([tipo]) => tipo!.crudo.equals(oid(OID_CMS.resumen)))?.[1];
  const valida = atributos && resumen
    && firmante[1]!.crudo.equals(emisorYSerie(certificado.raw))
    && leerDer(resumen.contenido).contenido.equals(createHash('sha256').update(datos).digest())
    && verify('sha256', tlv(0x31, atributos.contenido), certificado.publicKey, firma.contenido);
  if (!valida) throw new Error('cms.sign.invalid');
  return { contenido: datos.toString('utf8'), certificado };
}
