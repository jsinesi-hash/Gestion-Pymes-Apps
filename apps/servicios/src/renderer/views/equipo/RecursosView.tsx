import { useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarRecursos, TIPOS_RECURSO, type Recurso } from './api';

export function RecursosView() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(listarRecursos);
  const [modal, setModal] = useState<{ recurso: Recurso | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cambiarActivo(r: Recurso) {
    if (r.activo && !globalThis.confirm(`¿Dar de baja ${r.nombre}?`)) return;
    setError(null);
    try {
      await bridge().recurso.activar({ id: r.id, activo: !r.activo });
      toast.success(r.activo ? 'Recurso dado de baja' : 'Recurso reactivado');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <span>Cabinas, equipos y boxes que un turno puede ocupar.</span>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setModal({ recurso: null })}>+ Nuevo recurso</button>
      </div>
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Tipo</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos?.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Sin recursos</td></tr>}
            {datos?.map((r) => (
              <tr key={r.id} style={r.activo ? undefined : { opacity: 0.6 }}>
                <td>{r.nombre}</td><td>{TIPOS_RECURSO[r.tipo]}</td><td>{r.activo ? 'Activo' : 'De baja'}</td>
                <td>
                  <button className="btn-secondary btn-sm" onClick={() => setModal({ recurso: r })}>Editar</button>{' '}
                  <button className="btn-secondary btn-sm" onClick={() => cambiarActivo(r)}>{r.activo ? 'Dar de baja' : 'Reactivar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal && <RecursoModal recurso={modal.recurso} onClose={() => setModal(null)} onGuardado={recargar} />}
    </div>
  );
}

function RecursoModal({ recurso, onClose, onGuardado }: Readonly<{ recurso: Recurso | null; onClose: () => void; onGuardado: () => Promise<void> }>) {
  const toast = useToast();
  const [nombre, setNombre] = useState(recurso?.nombre ?? '');
  const [tipo, setTipo] = useState<Recurso['tipo']>(recurso?.tipo ?? 'cabina');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!nombre.trim()) return;
    setGuardando(true); setError(null);
    try {
      await bridge().recurso.guardar({ ...(recurso ? { id: recurso.id } : {}), nombre, tipo });
      toast.success('Recurso guardado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={recurso ? 'Editar recurso' : 'Nuevo recurso'} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="rec-nombre">Nombre *</label>
          <input id="rec-nombre" className="input" value={nombre} maxLength={60} autoFocus onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="rec-tipo">Tipo</label>
          <select id="rec-tipo" className="input" value={tipo} onChange={(e) => setTipo(e.target.value as Recurso['tipo'])}>
            {Object.entries(TIPOS_RECURSO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={!nombre.trim() || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
