import { useState } from 'react';
import { Modal, traducirError } from '@core/ui';
import { esFecha, fechaDe } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { guardarEvolucion, traerEmpleados, type Evolucion, type EvolucionPedida, type Ficha } from './api';

const TEXTOS = [['tratamiento', 'Tratamiento'], ['productos', 'Productos usados'], ['observaciones', 'Observaciones']] as const;

export function EvolucionModal({ clienteId, turnoId, corrige, onClose, onGuardada }: Readonly<{
  clienteId: string;
  turnoId: string | null;
  /** La que se corrige, si no es nueva. */
  corrige: Evolucion | null;
  onClose: () => void;
  onGuardada: (f: Ficha) => void;
}>) {
  const [v, setV] = useState<EvolucionPedida>({
    cliente_id: clienteId, turno_id: corrige ? corrige.turno_id : turnoId, corrige_id: corrige?.id ?? null, empleado_id: corrige?.empleado_id ?? null,
    fecha: corrige?.fecha ?? fechaDe(new Date()), zona: corrige?.zona ?? '', tratamiento: corrige?.tratamiento ?? '', productos: corrige?.productos ?? '', observaciones: corrige?.observaciones ?? '',
  });
  const { datos: empleados, error: errorCarga } = useCarga(traerEmpleados);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const poner = (x: Partial<EvolucionPedida>) => setV((a) => ({ ...a, ...x }));

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!v.tratamiento.trim()) { setError('Contá qué se hizo en «Tratamiento».'); return; }
    setOcupado(true); setError(null);
    try {
      onGuardada(await guardarEvolucion(v));
    } catch (err) {
      setError(traducirError(err).mensaje);
      setOcupado(false);
    }
  }

  // Con un solo nombre no hay qué elegir: el profesional firma lo suyo.
  const elegibles = empleados ?? [];
  const deBaja = corrige?.empleado_id && !elegibles.some((x) => x.id === corrige.empleado_id) ? [{ id: corrige.empleado_id, nombre: corrige.empleado_nombre ?? '' }] : [];
  return (
    <Modal titulo={corrige ? 'Corregir la evolución' : 'Nueva evolución'} ancho={620} onClose={onClose} bloqueado={ocupado}>
      <form onSubmit={guardar} noValidate>
        <div className="modal-body">
          {corrige && <p style={{ margin: 0, color: 'var(--ink-2)' }}>La versión anterior queda guardada y se puede consultar.</p>}
          <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap' }}>
            <div className="field">
              <label htmlFor="evo-fecha">Fecha</label>
              <input id="evo-fecha" className="input" type="date" value={v.fecha} max={fechaDe(new Date())} onChange={(e) => { if (esFecha(e.target.value)) poner({ fecha: e.target.value }); }} />
            </div>
            <div className="field">
              <label htmlFor="evo-empleado">Atendió</label>
              <select id="evo-empleado" className="input" value={v.empleado_id ?? ''} onChange={(e) => poner({ empleado_id: e.target.value || null })}>
                <option value="">Sin indicar</option>
                {[...elegibles, ...deBaja].map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
              </select>
            </div>
            <div className="field" style={{ flex: 1 }}>
              <label htmlFor="evo-zona">Zona</label>
              <input id="evo-zona" className="input" value={v.zona} maxLength={200} placeholder="Rostro, piernas…" onChange={(e) => poner({ zona: e.target.value })} />
            </div>
          </div>
          {TEXTOS.map(([campo, nombre]) => (
            <div key={campo} className="field">
              <label htmlFor={`evo-${campo}`}>{nombre}</label>
              <textarea id={`evo-${campo}`} className="input" rows={campo === 'tratamiento' ? 3 : 2} maxLength={2000} value={v[campo]} onChange={(e) => poner({ [campo]: e.target.value })} />
            </div>
          ))}
          {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
        </div>
        <div className="modal-footer">
          <button type="button" className="btn-secondary" disabled={ocupado} onClick={onClose}>Cancelar</button>
          <button type="submit" className="btn-primary" disabled={ocupado}>Guardar</button>
        </div>
      </form>
    </Modal>
  );
}
