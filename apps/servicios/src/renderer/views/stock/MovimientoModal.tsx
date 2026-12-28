import { useState, type FormEvent } from 'react';
import { aCentavos, bridge, Modal, traducirError, useToast } from '@core/ui';
import { cantidadTexto, type Articulo } from './api';

const MOTIVOS = {
  compra: { nombre: 'Entró mercadería', campo: 'Cuánto entró' },
  conteo: { nombre: 'Conté lo que hay', campo: 'Cuánto hay' },
  merma: { nombre: 'Se rompió, venció o se perdió', campo: 'Cuánto se perdió' },
};
type Motivo = keyof typeof MOTIVOS;

export function MovimientoModal({ articulo, onClose, onGuardado }: Readonly<{
  articulo: Articulo; onClose: () => void; onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const [motivo, setMotivo] = useState<Motivo>('compra');
  const [cantidad, setCantidad] = useState('');
  const [total, setTotal] = useState('');
  const [observaciones, setObservaciones] = useState('');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const n = Number(cantidad);
  const incompleto = cantidad === '' || n < 0 || (motivo !== 'conteo' && n === 0);
  const queda = { compra: articulo.stock + n, conteo: n, merma: articulo.stock - n }[motivo];

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setError(null);
    const costo = motivo === 'compra' && total.trim() ? aCentavos(total) : null;
    if (costo != null && Number.isNaN(costo)) { setError('Escribí lo que pagaste como 25.000 o 25.000,50.'); return; }
    setGuardando(true);
    try {
      await bridge().articulo.mover({ articulo_id: articulo.id, motivo, cantidad: n, costo_total_centavos: costo, observaciones });
      toast.success('Stock actualizado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Mover stock de ${articulo.nombre}`} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="mov-motivo">Qué pasó</label>
          <select id="mov-motivo" className="input" value={motivo} onChange={(e) => setMotivo(e.target.value as Motivo)}>
            {Object.entries(MOTIVOS).map(([k, v]) => <option key={k} value={k}>{v.nombre}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="mov-cantidad">{MOTIVOS[motivo].campo}, en {articulo.unidad} *</label>
          <input id="mov-cantidad" className="input" type="number" min={0} step="any" value={cantidad} autoFocus onChange={(e) => setCantidad(e.target.value)} />
          <small>Ahora hay {cantidadTexto(articulo.stock)} {articulo.unidad}.{!incompleto && ` Van a quedar ${cantidadTexto(queda)}.`}</small>
        </div>
        {motivo === 'compra' && (
          <div className="field">
            <label htmlFor="mov-total">Cuánto pagaste en total</label>
            <input id="mov-total" className="input" inputMode="decimal" value={total} placeholder="25.000" onChange={(e) => setTotal(e.target.value)} />
            <small>Sirve para calcular el costo promedio. Si no lo sabés, dejalo vacío y el costo no cambia.</small>
          </div>
        )}
        <div className="field">
          <label htmlFor="mov-obs">Observaciones</label>
          <input id="mov-obs" className="input" value={observaciones} maxLength={500} onChange={(e) => setObservaciones(e.target.value)} />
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
