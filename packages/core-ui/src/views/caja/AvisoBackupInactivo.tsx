import { useEffect, useState } from 'react';
import { bridge } from '../../bridge';

// ADR-164: la copia automática sale al cerrar la caja (`caja:cerrar`) y sin carpeta guardada no sale. Usa la
// misma condición que el main. Solo informa: cerrar igual es decisión de quien cierra.
export function AvisoBackupInactivo() {
  const [sinCarpeta, setSinCarpeta] = useState(false);

  useEffect(() => {
    let vivo = true;
    Promise.all([
      bridge().parametros.get({ clave: 'backup_auto_habilitado' }),
      bridge().parametros.get({ clave: 'backup_destino_local' }),
    ])
      .then(([auto, destino]) => { if (vivo) setSinCarpeta(auto === 'true' && !destino); })
      .catch(() => { /* sin poder leerla no se afirma nada, y el cierre sigue */ });
    return () => { vivo = false; };
  }, []);

  if (!sinCarpeta) return null;
  return (
    <div className="alert-warn" role="note" aria-label="Backup automático">
      El backup automático no está activo: al cerrar esta caja no se va a hacer la copia.
      Para activarlo, el Supervisor tiene que guardar la carpeta destino en Sistema → Backup/Restore.
    </div>
  );
}
