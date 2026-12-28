import { useCallback, useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { fechaCorta, horaAMinutos, minutosAHora } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { listarAusencias, TIPOS_AUSENCIA, type Ausencia, type Empleado } from './api';
import { AvisoTurnos, type TurnoAfuera } from './AvisoTurnos';

const VACIA = { id: null as string | null, desde: '', hasta: '', porHoras: false, horaDesde: '', horaHasta: '', tipo: 'franco' as Ausencia['tipo'], nota: '' };

function cuando(a: Ausencia): string {
  if (a.desde_min != null && a.hasta_min != null) return `${fechaCorta(a.fecha_desde)}, de ${minutosAHora(a.desde_min)} a ${minutosAHora(a.hasta_min)}`;
  return a.fecha_desde === a.fecha_hasta ? fechaCorta(a.fecha_desde) : `${fechaCorta(a.fecha_desde)} al ${fechaCorta(a.fecha_hasta)}`;
}

export function AusenciasModal({ empleado, onClose }: Readonly<{ empleado: Empleado; onClose: () => void }>) {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(useCallback(() => listarAusencias(empleado.id), [empleado.id]));
  const [f, setF] = useState(VACIA);
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [afuera, setAfuera] = useState<TurnoAfuera[]>([]);
  const poner = (parte: Partial<typeof VACIA>) => setF((v) => ({ ...v, ...parte }));
  const incompleta = !f.desde || (f.porHoras ? !f.horaDesde || !f.horaHasta : !f.hasta);

  async function ejecutar(accion: () => Promise<{ turnos_afuera: TurnoAfuera[] } | void>, aviso: string) {
    setOcupado(true); setError(null); setAfuera([]);
    try {
      setAfuera((await accion())?.turnos_afuera ?? []);
      toast.success(aviso);
      setF(VACIA);
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    } finally { setOcupado(false); }
  }

  function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleta) return;
    void ejecutar(() => bridge().empleado.guardarAusencia({
      ...(f.id ? { id: f.id } : {}),
      empleado_id: empleado.id, fecha_desde: f.desde, fecha_hasta: f.porHoras ? f.desde : f.hasta,
      desde_min: f.porHoras ? horaAMinutos(f.horaDesde) : null, hasta_min: f.porHoras ? horaAMinutos(f.horaHasta) : null,
      tipo: f.tipo, nota: f.nota,
    }), f.id ? 'Ausencia actualizada' : 'Ausencia cargada');
  }

  function editar(a: Ausencia) {
    setError(null);
    setF({
      id: a.id, desde: a.fecha_desde, hasta: a.fecha_hasta, porHoras: a.desde_min != null, tipo: a.tipo, nota: a.nota ?? '',
      horaDesde: a.desde_min == null ? '' : minutosAHora(a.desde_min), horaHasta: a.hasta_min == null ? '' : minutosAHora(a.hasta_min),
    });
  }

  function quitar(a: Ausencia) {
    if (!globalThis.confirm(`¿Quitar la ausencia del ${cuando(a)}?`)) return;
    void ejecutar(() => bridge().empleado.eliminarAusencia({ id: a.id }), 'Ausencia quitada');
  }

  return (
    <Modal titulo={`Ausencias de ${empleado.nombre} ${empleado.apellido}`} ancho={620} onClose={onClose} bloqueado={ocupado} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 12 }}>
          <div className="field">
            <label htmlFor="aus-tipo">Tipo</label>
            <select id="aus-tipo" className="input" value={f.tipo} onChange={(e) => poner({ tipo: e.target.value as Ausencia['tipo'] })}>
              {Object.entries(TIPOS_AUSENCIA).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
            </select>
          </div>
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', alignSelf: 'end', paddingBottom: 8 }}>
            <input type="checkbox" checked={f.porHoras} onChange={(e) => poner({ porHoras: e.target.checked })} /> Falta solo unas horas
          </label>
          <div className="field">
            <label htmlFor="aus-desde">{f.porHoras ? 'Día' : 'Desde el día'}</label>
            <input id="aus-desde" className="input" type="date" value={f.desde}
              onChange={(e) => poner({ desde: e.target.value, ...(!f.hasta || f.hasta < e.target.value ? { hasta: e.target.value } : {}) })} />
          </div>
          {f.porHoras ? (
            <div style={{ display: 'flex', gap: 8 }}>
              <div className="field">
                <label htmlFor="aus-hdesde">Desde las</label>
                <input id="aus-hdesde" className="input" type="time" value={f.horaDesde} onChange={(e) => poner({ horaDesde: e.target.value })} />
              </div>
              <div className="field">
                <label htmlFor="aus-hhasta">Hasta las</label>
                <input id="aus-hhasta" className="input" type="time" value={f.horaHasta} onChange={(e) => poner({ horaHasta: e.target.value })} />
              </div>
            </div>
          ) : (
            <div className="field">
              <label htmlFor="aus-hasta">Hasta el día (incluido)</label>
              <input id="aus-hasta" className="input" type="date" value={f.hasta} min={f.desde} onChange={(e) => poner({ hasta: e.target.value })} />
            </div>
          )}
        </div>
        <div className="field">
          <label htmlFor="aus-nota">Nota</label>
          <input id="aus-nota" className="input" value={f.nota} maxLength={200} onChange={(e) => poner({ nota: e.target.value })} />
        </div>
        <div style={{ display: 'flex', gap: 8, margin: '12px 0' }}>
          <button type="submit" className="btn-primary" disabled={incompleta || ocupado}>{f.id ? 'Guardar cambios' : 'Agregar ausencia'}</button>
          {f.id && <button type="button" className="btn-secondary" onClick={() => setF(VACIA)}>No editar</button>}
        </div>
        <AvisoTurnos turnos={afuera} />
        {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Cuándo</th><th>Tipo</th><th>Nota</th><th>Acciones</th></tr></thead>
            <tbody>
              {datos?.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1rem', opacity: 0.6 }}>Sin ausencias</td></tr>}
              {datos?.map((a) => (
                <tr key={a.id}>
                  <td>{cuando(a)}</td><td>{TIPOS_AUSENCIA[a.tipo]}</td><td>{a.nota ?? '—'}</td>
                  <td>
                    <button type="button" className="btn-secondary btn-sm" onClick={() => editar(a)}>Editar</button>{' '}
                    <button type="button" className="btn-secondary btn-sm" onClick={() => quitar(a)}>Quitar</button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={ocupado}>Cerrar</button>
      </div>
    </Modal>
  );
}
