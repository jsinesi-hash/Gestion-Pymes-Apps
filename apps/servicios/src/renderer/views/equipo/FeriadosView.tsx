import { useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { DIAS, fechaCorta } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { listarFeriados, type Feriado } from './api';
import { AvisoTurnos, type TurnoAfuera } from './AvisoTurnos';

const diaDe = (fecha: string) => DIAS[new Date(`${fecha}T00:00:00`).getDay()]!;

export function FeriadosView() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(listarFeriados);
  const [afuera, setAfuera] = useState<TurnoAfuera[]>([]);
  const [modal, setModal] = useState<{ feriado: Feriado | null } | null>(null);
  const [error, setError] = useState<string | null>(null);

  async function quitar(f: Feriado) {
    setAfuera([]);
    if (!globalThis.confirm(`¿Quitar el feriado del ${fechaCorta(f.fecha)}?`)) return;
    setError(null);
    try {
      await bridge().feriado.eliminar({ id: f.id });
      toast.success('Feriado quitado');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <span>Esos días la agenda queda cerrada, salvo los marcados «Se atiende».</span>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setModal({ feriado: null })}>+ Nuevo feriado</button>
      </div>
      <AvisoTurnos turnos={afuera} />
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Motivo</th><th>Atención</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos?.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Sin feriados cargados</td></tr>}
            {datos?.map((f) => (
              <tr key={f.id}>
                <td>{diaDe(f.fecha)} {fechaCorta(f.fecha)}</td><td>{f.descripcion}</td><td>{f.atiende ? 'Se atiende' : 'Cerrado'}</td>
                <td>
                  <button className="btn-secondary btn-sm" onClick={() => setModal({ feriado: f })}>Editar</button>{' '}
                  <button className="btn-secondary btn-sm" onClick={() => quitar(f)}>Quitar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {modal && <FeriadoModal feriado={modal.feriado} onClose={() => setModal(null)} onGuardado={async (turnos) => { setAfuera(turnos); await recargar(); }} />}
    </div>
  );
}

function FeriadoModal({ feriado, onClose, onGuardado }: Readonly<{ feriado: Feriado | null; onClose: () => void; onGuardado: (afuera: TurnoAfuera[]) => Promise<void> }>) {
  const toast = useToast();
  const [fecha, setFecha] = useState(feriado?.fecha ?? '');
  const [descripcion, setDescripcion] = useState(feriado?.descripcion ?? '');
  const [atiende, setAtiende] = useState(feriado?.atiende ?? false);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const incompleto = !fecha || !descripcion.trim();

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setGuardando(true); setError(null);
    try {
      const { turnos_afuera } = await bridge().feriado.guardar({ ...(feriado ? { id: feriado.id } : {}), fecha, descripcion, atiende });
      toast.success('Feriado guardado');
      await onGuardado(turnos_afuera);
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={feriado ? 'Editar feriado' : 'Nuevo feriado'} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="fer-fecha">Fecha *</label>
          <input id="fer-fecha" className="input" type="date" value={fecha} autoFocus onChange={(e) => setFecha(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="fer-desc">Motivo *</label>
          <input id="fer-desc" className="input" value={descripcion} maxLength={80} onChange={(e) => setDescripcion(e.target.value)} />
        </div>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={atiende} onChange={(e) => setAtiende(e.target.checked)} /> Se atiende igual
        </label>
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
