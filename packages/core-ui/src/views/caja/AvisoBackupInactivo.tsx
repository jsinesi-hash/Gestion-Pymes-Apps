import { useEffect, useState } from 'react';
import { bridge } from '../../bridge';

// ADR-164: la copia automática sale al cerrar la caja (`caja:cerrar`) y sin carpeta guardada no sale. Usa la
// misma condición que el main. Tampoco sale si los backups llevan contraseña y esta PC no la puede leer (ADR-168). Solo informa: cerrar igual es decisión de quien cierra.
export function AvisoBackupInactivo() {
  const [motivo, setMotivo] = useState<'sin_carpeta' | 'clave_ilegible' | null>(null);

  useEffect(() => {
    let vivo = true;
    Promise.all([
      bridge().parametros.get({ clave: 'backup_auto_habilitado' }),
      bridge().parametros.get({ clave: 'backup_destino_local' }),
      Promise.resolve().then(() => bridge().backup.estadoClave()).catch(() => null),
    ])
      .then(([auto, destino, clave]) => {
        if (!vivo || auto !== 'true') return;
        if (!destino) setMotivo('sin_carpeta');
        else if (clave?.estado === 'ilegible') setMotivo('clave_ilegible');
      })
      .catch(() => { /* sin poder leerla no se afirma nada, y el cierre sigue */ });
    return () => { vivo = false; };
  }, []);

  if (!motivo) return null;
  if (motivo === 'clave_ilegible') {
    return (
      <div className="alert-warn" role="note" aria-label="Backup automático">
        Al cerrar esta caja no se va a hacer el backup: esta PC no puede leer la contraseña de los backups.
        El Supervisor tiene que definirla de nuevo en Sistema → Backup/Restore.
      </div>
    );
  }
  return (
    <div className="alert-warn" role="note" aria-label="Backup automático">
      El backup automático no está activo: al cerrar esta caja no se va a hacer la copia.
      Para activarlo, el Supervisor tiene que guardar la carpeta destino en Sistema → Backup/Restore.
    </div>
  );
}
