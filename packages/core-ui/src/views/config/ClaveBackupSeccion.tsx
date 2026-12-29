import { useState } from 'react';
import type { EstadoClaveBackup } from '@ferreteria/shared';
import { ClaveBackupModal } from './ClaveBackupModal';

interface Props {
  clave: EstadoClaveBackup;
  onCambio: () => void;
}

/** Contraseña de los backups de esta PC (ADR-168). */
export function ClaveBackupSeccion({ clave, onCambio }: Readonly<Props>) {
  const [accion, setAccion] = useState<'definir' | 'cambiar' | 'quitar' | null>(null);
  const { estado, creada } = clave;

  return (
    <section aria-label="Contraseña de los backups" style={{ marginBottom: 32, padding: '16px 20px', border: '1px solid var(--line)', borderRadius: 10, background: 'var(--surface)' }}>
      <h3 style={{ fontSize: 11, fontWeight: 700, marginBottom: 14, textTransform: 'uppercase', letterSpacing: '.1em', color: 'var(--ink-3)' }}>Contraseña</h3>
      {estado === 'sin_clave' && (
        <p className="text-sm">Los backups no llevan contraseña: los puede leer cualquiera que tenga el archivo.</p>
      )}
      {estado === 'activa' && (
        <p className="text-sm">
          Los backups nuevos salen cifrados{creada ? `, con la contraseña definida el ${new Date(creada).toLocaleDateString('es-AR')}` : ''}.
          Para restaurarlos hace falta la contraseña o el código de rescate.
        </p>
      )}
      {estado === 'ilegible' && (
        <div className="alert-danger" role="alert">
          Los backups llevan contraseña, pero esta PC no la puede leer. Pasa al restaurar en otra PC o con otro usuario de Windows.
          Hasta que la definas de nuevo no se hacen backups en la carpeta destino.
        </div>
      )}
      <div style={{ display: 'flex', gap: 8, marginTop: 14 }}>
        {estado === 'activa'
          ? <button type="button" className="btn-secondary" onClick={() => setAccion('cambiar')}>Cambiar contraseña</button>
          : <button type="button" className="btn-secondary" onClick={() => setAccion('definir')}>Definir contraseña</button>}
        {estado === 'activa' && <button type="button" className="btn-secondary" onClick={() => setAccion('quitar')}>Quitar contraseña</button>}
      </div>
      {accion && <ClaveBackupModal accion={accion} onClose={() => setAccion(null)} onCambio={onCambio} />}
    </section>
  );
}
