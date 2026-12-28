import { useState, type FormEvent } from 'react';
import { aCentavos, bridge, formatPesos, Modal, traducirError, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarImpuestosArticulo, UNIDADES, type Articulo } from './api';

export function ArticuloModal({ articulo, onClose, onGuardado }: Readonly<{
  articulo: Articulo | null; onClose: () => void; onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const impuestos = useCarga(listarImpuestosArticulo);
  const [nombre, setNombre] = useState(articulo?.nombre ?? '');
  const [unidad, setUnidad] = useState<string>(articulo?.unidad ?? 'u');
  const [minimo, setMinimo] = useState(articulo?.stock_minimo?.toString() ?? '');
  const [seVende, setSeVende] = useState(articulo?.venta != null);
  const [precio, setPrecio] = useState(articulo?.venta ? formatPesos(articulo.venta.precio_centavos) : '');
  const [impuestoElegido, setImpuestoElegido] = useState(articulo?.venta?.impuesto_id ?? '');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const impuestoId = impuestoElegido || (impuestos.datos?.find((i) => i.predeterminado) ?? impuestos.datos?.[0])?.id || '';
  const incompleto = !nombre.trim() || (seVende && (!precio.trim() || !impuestoId));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setError(null);
    const centavos = seVende ? aCentavos(precio) : 0;
    if (centavos == null || Number.isNaN(centavos)) { setError('Escribí el precio como 25.000 o 25.000,50.'); return; }
    setGuardando(true);
    try {
      await bridge().articulo.guardar({
        ...(articulo ? { id: articulo.id } : { unidad }),
        nombre, stock_minimo: minimo === '' ? null : Number(minimo),
        venta: seVende ? { precio_centavos: centavos, impuesto_id: impuestoId } : null,
      });
      toast.success(articulo ? 'Artículo actualizado' : 'Artículo creado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  const visible = error ?? impuestos.error;
  return (
    <Modal titulo={articulo ? 'Editar artículo' : 'Nuevo artículo'} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="art-nombre">Nombre *</label>
          <input id="art-nombre" className="input" value={nombre} maxLength={120} autoFocus onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="art-unidad">Se mide en</label>
          <select id="art-unidad" className="input" value={unidad} disabled={articulo != null} onChange={(e) => setUnidad(e.target.value)}>
            {Object.entries(UNIDADES).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
          <small>{articulo ? 'La unidad no se puede cambiar: el stock ya está contado así.' : 'Si se usa de a poco, elegí mililitros o gramos.'}</small>
        </div>
        <div className="field">
          <label htmlFor="art-minimo">Avisar cuando queden menos de</label>
          <input id="art-minimo" className="input" type="number" min={0} step="any" value={minimo} placeholder="Sin aviso" onChange={(e) => setMinimo(e.target.value)} />
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={seVende} onChange={(e) => setSeVende(e.target.checked)} /> También se vende
        </label>
        {seVende && (
          <>
            <div className="field">
              <label htmlFor="art-precio">Precio por {unidad}, IVA incluido *</label>
              <input id="art-precio" className="input" inputMode="decimal" value={precio} placeholder="25.000" onChange={(e) => setPrecio(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="art-impuesto">Impuesto</label>
              <select id="art-impuesto" className="input" value={impuestoId} onChange={(e) => setImpuestoElegido(e.target.value)}>
                {impuestos.datos?.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
              </select>
            </div>
          </>
        )}
        {visible && <div className="alert-danger" role="alert">{visible}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
