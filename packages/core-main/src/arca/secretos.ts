// Certificado, clave y ticket de ARCA de esta caja (ADR-162, Seguridad): archivos en userData cifrados con safeStorage, como
// la contraseña SMTP (ADR-048 §6). Nunca en la base ni en un backup.
import fs from 'node:fs';
import path from 'node:path';
import type { ParClave } from './cms';
import type { AmbienteArca, TicketAcceso } from './tipos';

export interface DepsSecretosArca {
  readonly safeStorage: {
    isEncryptionAvailable(): boolean;
    encryptString(texto: string): Buffer;
    decryptString(datos: Buffer): string;
  };
  /** Carpeta de datos del usuario (userData). */
  readonly carpeta: string;
}

/** Clave que espera su certificado. Va aparte de la que está en uso: renovar no interrumpe la facturación. */
export interface PedidoCertificado {
  readonly keyPem: string;
  readonly csrPem: string;
  readonly creado: number;
}

export interface ArchivoCifrado<T> {
  /** `null` si no hay nada guardado; lanza `ARCA_SECRETO_ILEGIBLE` si hay algo y no se puede abrir (otra PC u otro usuario). */
  leer(): T | null;
  guardar(valor: T): void;
  borrar(): void;
}

function archivoCifrado<T>({ safeStorage, carpeta }: DepsSecretosArca, nombre: string): ArchivoCifrado<T> {
  const ruta = path.join(carpeta, nombre);
  return {
    leer() {
      if (!fs.existsSync(ruta)) return null;
      try {
        return JSON.parse(safeStorage.decryptString(fs.readFileSync(ruta))) as T;
      } catch {
        throw new Error('ARCA_SECRETO_ILEGIBLE');
      }
    },
    guardar(valor) {
      if (!safeStorage.isEncryptionAvailable()) throw new Error('SAFE_STORAGE_NO_DISPONIBLE');
      // Se escribe al lado y se renombra: un corte no deja la clave a medio escribir.
      const nuevo = `${ruta}.nuevo`;
      fs.writeFileSync(nuevo, safeStorage.encryptString(JSON.stringify(valor)), { mode: 0o600 });
      fs.renameSync(nuevo, ruta);
    },
    borrar: () => fs.rmSync(ruta, { force: true }),
  };
}

export function crearSecretosArca(deps: DepsSecretosArca, ambiente: AmbienteArca = 'homologacion') {
  return {
    par: archivoCifrado<ParClave>(deps, `arca-${ambiente}-certificado.bin`),
    pedido: archivoCifrado<PedidoCertificado>(deps, `arca-${ambiente}-pedido.bin`),
    ticket: archivoCifrado<TicketAcceso>(deps, `arca-${ambiente}-ticket.bin`),
  };
}
