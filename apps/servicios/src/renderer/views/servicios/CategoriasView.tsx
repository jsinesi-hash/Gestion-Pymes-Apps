import { useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarCategorias, type Categoria } from './api';

export function CategoriasView() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(listarCategorias);
  const [modal, setModal] = useState<{ categoria: Categoria | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function cambiarActivo(c: Categoria) {
    if (c.activo && !globalThis.confirm(`¿Dar de baja la categoría ${c.nombre}?`)) return;
    setError(null);
    try {
      await bridge().categoriaServicio.activar({ id: c.id, activo: !c.activo });
      toast.success(c.activo ? 'Categoría dada de baja' : 'Categoría reactivada');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <span>Agrupan los servicios. Por ejemplo: Facial, Corporal, Depilación.</span>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setModal({ categoria: null })}>+ Nueva categoría</button>
      </div>
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Orden</th><th>Nombre</th><th>Estado</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos?.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Sin categorías</td></tr>}
            {datos?.map((c) => (
              <tr key={c.id} style={c.activo ? undefined : { opacity: 0.6 }}>
                <td>{c.orden}</td><td>{c.nombre}</td><td>{c.activo ? 'Activa' : 'De baja'}</td>
                <td>
                  <button className="btn-secondary btn-sm" onClick={() => setModal({ categoria: c })}>Editar</button>{' '}
                  <button className="btn-secondary btn-sm" onClick={() => cambiarActivo(c)}>{c.activo ? 'Dar de baja' : 'Reactivar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal && (
        <CategoriaModal categoria={modal.categoria} siguiente={Math.max(0, ...(datos ?? []).map((c) => c.orden)) + 1} onClose={() => setModal(null)} onGuardado={recargar} />
      )}
    </div>
  );
}

function CategoriaModal({ categoria, siguiente, onClose, onGuardado }: Readonly<{
  categoria: Categoria | null; siguiente: number; onClose: () => void; onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const [nombre, setNombre] = useState(categoria?.nombre ?? '');
  const [orden, setOrden] = useState(String(categoria?.orden ?? siguiente));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const incompleto = !nombre.trim() || orden === '';

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setGuardando(true); setError(null);
    try {
      await bridge().categoriaServicio.guardar({ ...(categoria ? { id: categoria.id } : {}), nombre, orden: Number(orden) });
      toast.success('Categoría guardada');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={categoria ? 'Editar categoría' : 'Nueva categoría'} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="cat-nombre">Nombre *</label>
          <input id="cat-nombre" className="input" value={nombre} maxLength={60} autoFocus onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="cat-orden">Orden</label>
          <input id="cat-orden" className="input" type="number" min={0} max={9999} step={1} value={orden} onChange={(e) => setOrden(e.target.value)} />
          <small>Las de número más bajo aparecen primero.</small>
        </div>
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
