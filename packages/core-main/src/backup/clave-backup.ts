import fs from 'node:fs';
import path from 'node:path';
import { app, safeStorage as electronSafeStorage } from 'electron';
import type { LlavesBackup } from './cifrado';
import { configurarCifradoBackup, type AlmacenClaveBackup } from './cifrado-config';

// Claves con las que se cifran los backups (ADR-168): un archivo de userData cifrado con safeStorage, como la
// contraseña SMTP (ADR-048). Nunca en la base ni dentro de un backup.

export interface ClaveBackupDeps {
  safeStorage: Pick<typeof electronSafeStorage, 'isEncryptionAvailable' | 'encryptString' | 'decryptString'>;
  filePath: string;
}

export function crearAlmacenClaveBackup(deps: () => ClaveBackupDeps): AlmacenClaveBackup {
  return {
    leer() {
      const { safeStorage, filePath } = deps();
      if (!fs.existsSync(filePath)) return null;
      const llaves = JSON.parse(safeStorage.decryptString(fs.readFileSync(filePath))) as LlavesBackup;
      if (llaves?.v !== 1 || !llaves.password?.clave || !llaves.rescate?.clave) throw new Error('CLAVE_BACKUP_ILEGIBLE');
      return llaves;
    },
    guardar(llaves) {
      const { safeStorage, filePath } = deps();
      if (!safeStorage.isEncryptionAvailable()) throw new Error('SAFE_STORAGE_NO_DISPONIBLE');
      // Se escribe al lado y se renombra: un corte no deja la clave a medio escribir.
      const nuevo = `${filePath}.nuevo`;
      fs.writeFileSync(nuevo, safeStorage.encryptString(JSON.stringify(llaves)), { mode: 0o600 });
      fs.renameSync(nuevo, filePath);
    },
    borrar: () => fs.rmSync(deps().filePath, { force: true }),
  };
}

/** Lo llama cada app una vez al arrancar. Perezoso: safeStorage solo responde con la app lista. */
export function activarCifradoBackup(): void {
  configurarCifradoBackup(crearAlmacenClaveBackup(() => ({
    safeStorage: electronSafeStorage,
    filePath: path.join(app.getPath('userData'), 'backup-clave.bin'),
  })));
}
