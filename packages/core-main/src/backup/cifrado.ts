// Cifrado de los `.fbk` con contraseña (ADR-168). Funciones puras: ni Electron ni disco.
//
// Cada copia se cifra con una clave propia al azar, y esa clave va guardada en la copia dos veces: una
// cerrada con la contraseña y otra con el código de rescate. Con cualquiera de los dos se abre. La PC
// guarda las claves derivadas (`LlavesBackup`), nunca la contraseña ni el código.
import crypto from 'node:crypto';

const ALG = 'aes-256-gcm';
const LARGO_IV = 12;
const LARGO_TAG = 16;
/** Costo de scrypt: algo menos de 1 s por intento. Solo se paga al definir la contraseña y al abrir una copia. */
const COSTO = 2 ** 17;

export type TipoLlave = 'password' | 'rescate';

interface LlaveDerivada {
  /** Hex. Con la contraseña y esta sal se vuelve a obtener la clave. */
  readonly sal: string;
  /** Hex, 32 bytes. */
  readonly clave: string;
}

export interface LlavesBackup {
  readonly v: 1;
  readonly password: LlaveDerivada;
  readonly rescate: LlaveDerivada;
  /** Milisegundos Unix. */
  readonly creada: number;
}

/** `cifrado.json` del `.fbk`: lo que hace falta para abrirlo, además de la contraseña o el código. */
export interface CabeceraCifrado {
  readonly v: 2;
  readonly costo: number;
  readonly llaves: readonly { readonly tipo: TipoLlave; readonly sal: string; readonly clave_cerrada: string }[];
}

// Sin I, L, O ni U: no se confunden al anotarlo a mano.
const ALFABETO = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
const LARGO_CODIGO = 25; // 125 bits

export function generarCodigoRescate(): string {
  const letras = Array.from(crypto.randomBytes(LARGO_CODIGO), (b) => ALFABETO[b % 32]).join('');
  return letras.match(/.{5}/g)!.join('-');
}

/** El código como se generó, aunque se tipee en minúsculas, sin guiones o confundiendo O con 0. `null` si no lo es. */
function normalizarCodigo(texto: string): string | null {
  const limpio = texto.toUpperCase().replace(/[\s-]/g, '').replace(/O/g, '0').replace(/[IL]/g, '1');
  return limpio.length === LARGO_CODIGO && [...limpio].every((c) => ALFABETO.includes(c)) ? limpio : null;
}

/** El texto que se deriva para cada llave; `null` si lo ingresado no puede ser de ese tipo. */
function secretoPara(tipo: TipoLlave, ingresado: string): string | null {
  return tipo === 'rescate' ? normalizarCodigo(ingresado) : ingresado.normalize('NFC');
}

function derivar(secreto: string, sal: Buffer, costo: number): Buffer {
  return crypto.scryptSync(secreto, sal, 32, { N: costo, r: 8, p: 1, maxmem: 256 * costo * 8 });
}

function cerrar(clave: Buffer, datos: Buffer, contexto: string): Buffer {
  const iv = crypto.randomBytes(LARGO_IV);
  const c = crypto.createCipheriv(ALG, clave, iv);
  c.setAAD(Buffer.from(contexto, 'utf8'));
  const cuerpo = Buffer.concat([c.update(datos), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), cuerpo]);
}

/** Lanza si la clave no es la correcta o si los datos o el contexto cambiaron. */
function abrir(clave: Buffer, cerrado: Buffer, contexto: string): Buffer {
  const d = crypto.createDecipheriv(ALG, clave, cerrado.subarray(0, LARGO_IV), { authTagLength: LARGO_TAG });
  d.setAAD(Buffer.from(contexto, 'utf8'));
  d.setAuthTag(cerrado.subarray(LARGO_IV, LARGO_IV + LARGO_TAG));
  return Buffer.concat([d.update(cerrado.subarray(LARGO_IV + LARGO_TAG)), d.final()]);
}

export function crearLlaves(password: string, codigoRescate: string, ahora = Date.now()): LlavesBackup {
  const llave = (tipo: TipoLlave, ingresado: string): LlaveDerivada => {
    const secreto = secretoPara(tipo, ingresado);
    if (!secreto) throw new Error('PASSWORD_REQUIRED');
    const sal = crypto.randomBytes(32);
    return { sal: sal.toString('hex'), clave: derivar(secreto, sal, COSTO).toString('hex') };
  };
  return { v: 1, password: llave('password', password), rescate: llave('rescate', codigoRescate), creada: ahora };
}

/** ¿Es la contraseña actual o el código de rescate? */
export function verificarSecreto(llaves: LlavesBackup, ingresado: string): boolean {
  return (['password', 'rescate'] as const).some((tipo) => {
    const secreto = secretoPara(tipo, ingresado);
    if (!secreto) return false;
    const { sal, clave } = llaves[tipo];
    return crypto.timingSafeEqual(derivar(secreto, Buffer.from(sal, 'hex'), COSTO), Buffer.from(clave, 'hex'));
  });
}

/** `contexto` (el manifest) queda autenticado: si alguien lo cambia, la copia no abre. */
export function cifrarBackup(datos: Buffer, llaves: LlavesBackup, contexto: string): { cabecera: CabeceraCifrado; cifrado: Buffer } {
  const claveCopia = crypto.randomBytes(32);
  return {
    cabecera: {
      v: 2,
      costo: COSTO,
      llaves: (['password', 'rescate'] as const).map((tipo) => ({
        tipo,
        sal: llaves[tipo].sal,
        clave_cerrada: cerrar(Buffer.from(llaves[tipo].clave, 'hex'), claveCopia, tipo).toString('base64'),
      })),
    },
    cifrado: cerrar(claveCopia, datos, contexto),
  };
}

/** Lanza si lo ingresado no es la contraseña ni el código de esa copia, o si el archivo cambió. */
export function descifrarBackup(cifrado: Buffer, cabecera: CabeceraCifrado, ingresado: string, contexto: string): Buffer {
  // El costo viene del archivo: con uno absurdo, scrypt agotaría la memoria.
  if (cabecera.v !== 2 || ![2 ** 15, 2 ** 16, 2 ** 17, 2 ** 18, 2 ** 19].includes(cabecera.costo)) throw new Error('CIFRADO_NO_SOPORTADO');
  for (const { tipo, sal, clave_cerrada } of cabecera.llaves) {
    const secreto = secretoPara(tipo, ingresado);
    if (!secreto) continue;
    let claveCopia: Buffer;
    try {
      claveCopia = abrir(derivar(secreto, Buffer.from(sal, 'hex'), cabecera.costo), Buffer.from(clave_cerrada, 'base64'), tipo);
    } catch {
      continue; // no era esta llave
    }
    return abrir(claveCopia, cifrado, contexto);
  }
  throw new Error('CLAVE_BACKUP_INCORRECTA');
}

/** Formato anterior al ADR-168: `[sal(32)][iv(12)][tag(16)][datos]`, solo con contraseña. Ya no se escribe. */
export function descifrarFormatoAnterior(datos: Buffer, password: string): Buffer {
  const clave = crypto.scryptSync(password, datos.subarray(0, 32), 32);
  const d = crypto.createDecipheriv(ALG, clave, datos.subarray(32, 44), { authTagLength: LARGO_TAG });
  d.setAuthTag(datos.subarray(44, 60));
  return Buffer.concat([d.update(datos.subarray(60)), d.final()]);
}
