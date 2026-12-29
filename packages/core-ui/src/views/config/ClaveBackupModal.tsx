import { useState } from 'react';
import { bridge } from '../../bridge';
import { Modal } from '../../components/Modal';
import { traducirError } from '../../lib/errores';

interface Props {
  accion: 'definir' | 'cambiar' | 'quitar';
  onClose: () => void;
  /** La contraseña ya cambió. En `definir` y `cambiar` el modal sigue abierto con el código. */
  onCambio: () => void;
}

const TITULOS = {
  definir: 'Definir la contraseña de los backups',
  cambiar: 'Cambiar la contraseña de los backups',
  quitar: 'Quitar la contraseña de los backups',
};

const hojaDelCodigo = (codigo: string) => `<!doctype html><html lang="es"><head><meta charset="utf-8"><title>Código de rescate</title></head>
<body style="font-family:sans-serif;padding:32px">
<h1 style="font-size:20px">Código de rescate de los backups</h1>
<p style="font-family:monospace;font-size:22px;letter-spacing:1px">${codigo}</p>
<p>Abre los backups hechos desde el ${new Date().toLocaleString('es-AR')} si se pierde la contraseña. Guardalo fuera de la PC.</p>
</body></html>`;

/** ADR-168: definir, cambiar o quitar la contraseña. El código de rescate se muestra solo acá. */
export function ClaveBackupModal({ accion, onClose, onCambio }: Readonly<Props>) {
  const [actual, setActual] = useState('');
  const [nueva, setNueva] = useState('');
  const [repetida, setRepetida] = useState('');
  const [codigo, setCodigo] = useState<string | null>(null);
  const [guardado, setGuardado] = useState(false);
  const [enviando, setEnviando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (accion !== 'quitar' && nueva !== repetida) { setError('Las dos contraseñas no coinciden.'); return; }
    setError(null);
    setEnviando(true);
    try {
      if (accion === 'quitar') {
        await bridge().backup.quitarClave({ actual });
        onCambio();
        onClose();
        return;
      }
      const r: { codigoRescate: string } = await bridge().backup.definirClave({ nueva, ...(accion === 'cambiar' ? { actual } : {}) });
      setCodigo(r.codigoRescate);
      onCambio();
    } catch (err) {
      setError(traducirError(err).mensaje);
    } finally {
      setEnviando(false);
    }
  }

  async function imprimir() {
    setError(null);
    try {
      await bridge().print.html(hojaDelCodigo(codigo!));
    } catch (err) {
      setError(`No se pudo imprimir: anotalo a mano. ${traducirError(err).mensaje}`);
    }
  }

  if (codigo) {
    // Sin `onClose`: se cierra solo después de confirmar que el código quedó guardado.
    return (
      <Modal titulo="Guardá el código de rescate" ancho={520}>
        <div className="modal-body">
          <p className="text-sm">
            Abre estos backups si se pierde la contraseña. <strong>No se vuelve a mostrar.</strong> Guardalo fuera de esta PC:
            si se rompe y no tenés ni la contraseña ni el código, los backups no se pueden recuperar.
          </p>
          <code
            aria-label="Código de rescate"
            style={{ display: 'block', padding: 14, borderRadius: 8, background: 'var(--surface-2)', fontSize: 18, textAlign: 'center', userSelect: 'all' }}
          >
            {codigo}
          </code>
          <label style={{ display: 'flex', alignItems: 'center', gap: 8, cursor: 'pointer' }}>
            <input type="checkbox" checked={guardado} onChange={(e) => setGuardado(e.target.checked)} />
            <span className="text-sm">Ya lo guardé en un lugar seguro</span>
          </label>
          {error && <div className="alert-danger" role="alert">{error}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" onClick={() => { void imprimir(); }}>Imprimir</button>
          <button type="button" className="btn-primary" onClick={onClose} disabled={!guardado}>Listo</button>
        </div>
      </Modal>
    );
  }

  const campo = (id: string, etiqueta: string, valor: string, set: (v: string) => void, nuevo: boolean) => (
    <div className="field">
      <label htmlFor={id}>{etiqueta}</label>
      <input id={id} type="password" className="input" value={valor} onChange={(e) => set(e.target.value)} autoComplete={nuevo ? 'new-password' : 'off'} required />
    </div>
  );

  return (
    <Modal titulo={TITULOS[accion]} ancho={460} as="form" onSubmit={(e) => { void handleSubmit(e); }} onClose={onClose} bloqueado={enviando}>
      <div className="modal-body">
        {accion === 'cambiar' && (
          <p className="text-sm text-muted">
            Vale para los backups que se hagan desde ahora. Los anteriores se siguen abriendo con la contraseña y el código que tenían.
          </p>
        )}
        {accion === 'quitar' && (
          <p className="text-sm text-muted">
            Los backups nuevos los va a poder leer cualquiera que tenga el archivo. Los que ya están hechos siguen pidiendo la contraseña.
          </p>
        )}
        {accion !== 'definir' && campo('cbm-actual', 'Contraseña actual o código de rescate', actual, setActual, false)}
        {accion !== 'quitar' && campo('cbm-nueva', 'Contraseña nueva', nueva, setNueva, true)}
        {accion !== 'quitar' && campo('cbm-repetida', 'Repetir la contraseña nueva', repetida, setRepetida, true)}
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={enviando}>Cancelar</button>
        <button type="submit" className={accion === 'quitar' ? 'btn-danger' : 'btn-primary'} disabled={enviando}>
          {accion === 'quitar' ? 'Quitar contraseña' : 'Guardar contraseña'}
        </button>
      </div>
    </Modal>
  );
}
