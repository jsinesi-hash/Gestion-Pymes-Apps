// DER mínimo (X.690) para armar y leer las pocas estructuras ASN.1 que usamos sin dependencias: el
// certificado del hub (ADR-158 §3) y la firma CMS que pide ARCA (ADR-162).
function largo(n: number): Buffer {
  if (n < 0x80) return Buffer.from([n]);
  const bytes: number[] = [];
  for (let x = n; x > 0; x >>= 8) bytes.unshift(x & 0xff);
  return Buffer.from([0x80 | bytes.length, ...bytes]);
}
export const tlv = (tag: number, contenido: Buffer) => Buffer.concat([Buffer.from([tag]), largo(contenido.length), contenido]);
export const secuencia = (...partes: Buffer[]) => tlv(0x30, Buffer.concat(partes));
export const conjunto = (...partes: Buffer[]) => tlv(0x31, Buffer.concat(partes));
export const explicito = (n: number, contenido: Buffer) => tlv(0xa0 | n, contenido);
export const utf8 = (s: string) => tlv(0x0c, Buffer.from(s, 'utf8'));
export const octetos = (b: Buffer) => tlv(0x04, b);
export const bits = (b: Buffer) => tlv(0x03, Buffer.concat([Buffer.from([0]), b]));

export function entero(b: Buffer): Buffer {
  let i = 0;
  while (i < b.length - 1 && b[i] === 0) i++; // sin ceros de más a la izquierda
  const v = b.subarray(i);
  return tlv(0x02, (v[0]! & 0x80) ? Buffer.concat([Buffer.from([0]), v]) : v);
}

export function oid(punto: string): Buffer {
  const [a, b, ...resto] = punto.split('.').map(Number) as [number, number, ...number[]];
  const out = [40 * a + b];
  for (const n of resto) {
    const grupo: number[] = [n & 0x7f];
    for (let x = n >>> 7; x > 0; x >>>= 7) grupo.unshift(0x80 | (x & 0x7f));
    out.push(...grupo);
  }
  return tlv(0x06, Buffer.from(out));
}

/** UTCTime hasta 2049 y GeneralizedTime desde 2050 (RFC 5280 §4.1.2.5). */
export function hora(d: Date): Buffer {
  const p = (n: number) => String(n).padStart(2, '0');
  const resto = `${p(d.getUTCMonth() + 1)}${p(d.getUTCDate())}${p(d.getUTCHours())}${p(d.getUTCMinutes())}${p(d.getUTCSeconds())}Z`;
  const anio = d.getUTCFullYear();
  return anio < 2050
    ? tlv(0x17, Buffer.from(`${p(anio % 100)}${resto}`, 'ascii'))
    : tlv(0x18, Buffer.from(`${anio}${resto}`, 'ascii'));
}

export const NULO = tlv(0x05, Buffer.alloc(0));

export const pem = (etiqueta: string, contenido: Buffer) =>
  `-----BEGIN ${etiqueta}-----\n${contenido.toString('base64').match(/.{1,64}/g)!.join('\n')}\n-----END ${etiqueta}-----\n`;

/** SET OF en DER: los elementos van ordenados por su codificación (X.690 §11.6). */
export const conjuntoOrdenado = (...partes: Buffer[]) => conjunto(...[...partes].sort(Buffer.compare));

export interface ElementoDer {
  readonly tag: number;
  readonly contenido: Buffer;
  /** El elemento entero, con etiqueta y largo. */
  readonly crudo: Buffer;
}

/** Lee el elemento que empieza en `desde`. Lanza `DER_INVALIDO` si está cortado o usa una forma que no emitimos. */
export function leerDer(b: Buffer, desde = 0): ElementoDer {
  const tag = b[desde];
  const primero = b[desde + 1];
  if (tag === undefined || primero === undefined || (tag & 0x1f) === 0x1f) throw new Error('DER_INVALIDO');
  let inicio = desde + 2;
  let n = primero;
  if (primero >= 0x80) {
    const bytes = primero & 0x7f;
    if (bytes === 0 || bytes > 4 || inicio + bytes > b.length) throw new Error('DER_INVALIDO');
    n = b.readUIntBE(inicio, bytes);
    inicio += bytes;
  }
  if (inicio + n > b.length) throw new Error('DER_INVALIDO');
  return { tag, contenido: b.subarray(inicio, inicio + n), crudo: b.subarray(desde, inicio + n) };
}

/** Los elementos que contiene un SEQUENCE, un SET o una etiqueta explícita. */
export function hijosDer(contenido: Buffer): ElementoDer[] {
  const salida: ElementoDer[] = [];
  for (let i = 0; i < contenido.length;) {
    const e = leerDer(contenido, i);
    salida.push(e);
    i += e.crudo.length;
  }
  return salida;
}
