import { useEffect, useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import type { Servicio } from './api';

type Opcion = { id: string; nombre: string; unidad: string };
/** La cantidad se guarda como texto mientras se tipea, porque el campo pasa por vacío. */
type Fila = { articulo_id: string; cantidad: string };

export function InsumosModal({ servicio, onClose }: Readonly<{ servicio: Servicio; onClose: () => void }>) {
  const toast = useToast();
  const [articulos, setArticulos] = useState<Opcion[] | null>(null);
  const [filas, setFilas] = useState<Fila[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    bridge().servicio.insumos({ servicio_id: servicio.id })
      .then((r: { insumos: { articulo_id: string; cantidad: number }[]; articulos: Opcion[] }) => {
        setFilas(r.insumos.map((x) => ({ ...x, cantidad: String(x.cantidad) })));
        setArticulos(r.articulos);
      })
      .catch((err: unknown) => setError(traducirError(err).mensaje));
  }, [servicio.id]);

  const libres = (articulos ?? []).filter((a) => !filas.some((f) => f.articulo_id === a.id));
  const incompleto = articulos == null || filas.some((f) => !(Number(f.cantidad) > 0));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setGuardando(true); setError(null);
    try {
      await bridge().servicio.guardarInsumos({ servicio_id: servicio.id, insumos: filas.map((f) => ({ ...f, cantidad: Number(f.cantidad) })) });
      toast.success('Insumos guardados');
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Insumos de ${servicio.nombre}`} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <p style={{ margin: 0, opacity: 0.7 }}>Lo que se gasta cada vez que se hace el servicio.</p>
        {articulos?.length === 0 && <p style={{ margin: 0 }}>Todavía no hay artículos. Se cargan en Stock.</p>}
        {filas.map((f) => {
          const a = articulos?.find((x) => x.id === f.articulo_id);
          return (
            <div key={f.articulo_id} style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
              <span style={{ flex: 1 }}>{a?.nombre}</span>
              <input className="input" type="number" min={0} step="any" aria-label={`Cantidad de ${a?.nombre ?? ''}`} value={f.cantidad} style={{ width: 100 }}
                onChange={(e) => setFilas((v) => v.map((x) => (x.articulo_id === f.articulo_id ? { ...x, cantidad: e.target.value } : x)))} />
              <span style={{ width: 24 }}>{a?.unidad}</span>
              <button type="button" className="btn-secondary btn-sm" aria-label={`Quitar ${a?.nombre ?? ''}`} onClick={() => setFilas((v) => v.filter((x) => x.articulo_id !== f.articulo_id))}>×</button>
            </div>
          );
        })}
        {libres.length > 0 && (
          <select className="input" aria-label="Agregar insumo" value="" onChange={(e) => setFilas((v) => [...v, { articulo_id: e.target.value, cantidad: '' }])}>
            <option value="">+ Agregar un insumo</option>
            {libres.map((a) => <option key={a.id} value={a.id}>{a.nombre}</option>)}
          </select>
        )}
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
