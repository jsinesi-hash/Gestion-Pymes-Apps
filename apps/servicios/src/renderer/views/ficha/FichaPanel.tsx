import { useEffect, useState } from 'react';
import { Modal, traducirError, useAuth, useToast } from '@core/ui';
import { fechaCorta } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { CAMPOS_FICHA, abrirFicha, conVersiones, fechaHora, guardarDatos, traerAccesos, type DatosFicha, type Evolucion, type Ficha } from './api';
import { EvolucionModal } from './EvolucionModal';

/** La ficha de un cliente. Montarla es abrirla: el main lo anota. */
export function FichaPanel({ clienteId, turnoId = null }: Readonly<{ clienteId: string; turnoId?: string | null }>) {
  const { can } = useAuth();
  const toast = useToast();
  const [ficha, setFicha] = useState<Ficha | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [borrador, setBorrador] = useState<DatosFicha | null>(null);
  const [ocupado, setOcupado] = useState(false);
  const [evolucion, setEvolucion] = useState<{ corrige: Evolucion | null } | null>(null);
  const [verAccesos, setVerAccesos] = useState(false);

  useEffect(() => {
    let vigente = true;
    abrirFicha(clienteId).then((f) => { if (vigente) setFicha(f); }, (e) => { if (vigente) setError(traducirError(e).mensaje); });
    return () => { vigente = false; };
  }, [clienteId]);

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    if (!borrador) return;
    setOcupado(true); setError(null);
    try {
      setFicha(await guardarDatos({ cliente_id: clienteId, ...borrador }));
      setBorrador(null);
      toast.success('Ficha guardada');
    } catch (err) {
      setError(traducirError(err).mensaje);
    } finally {
      setOcupado(false);
    }
  }

  const aviso = error && <div className="alert-danger" role="alert">{error}</div>;
  if (!ficha) return aviso || <p style={{ padding: '1rem', opacity: 0.6 }}>Cargando…</p>;
  const editar = can('ficha.editar');
  return (
    <div style={{ display: 'grid', gap: 16 }}>
      {aviso}
      <form className="card" onSubmit={guardar}>
        <div className="card-title">Antes de atender</div>
        {borrador ? CAMPOS_FICHA.map(([campo, nombre]) => (
          <div key={campo} className="field" style={{ padding: '0 var(--pad)' }}>
            <label htmlFor={`ficha-${campo}`}>{nombre}</label>
            <textarea id={`ficha-${campo}`} className="input" rows={2} maxLength={2000} value={borrador[campo]} onChange={(e) => setBorrador({ ...borrador, [campo]: e.target.value })} />
          </div>
        )) : CAMPOS_FICHA.map(([campo, nombre]) => (
          <div key={campo} className="kv"><span className="k">{nombre}</span><span className="v" style={{ whiteSpace: 'pre-wrap' }}>{ficha.datos[campo] || '—'}</span></div>
        ))}
        {editar && (
          <div style={{ display: 'flex', gap: 8, padding: '12px var(--pad)' }}>
            {borrador ? (
              <>
                <button type="submit" className="btn-primary" disabled={ocupado}>Guardar ficha</button>
                <button type="button" className="btn-secondary" disabled={ocupado} onClick={() => setBorrador(null)}>Cancelar</button>
              </>
            ) : <button type="button" className="btn-secondary" onClick={() => setBorrador(ficha.datos)}>Editar ficha</button>}
          </div>
        )}
      </form>

      <section className="card" aria-label="Evolución">
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, padding: '8px var(--pad) 8px 0' }}>
          <div className="card-title">Evolución</div>
          <div className="ml-auto" />
          {can('usuario.administrar') && <button type="button" className="btn-secondary btn-sm" onClick={() => setVerAccesos(true)}>Quién la abrió</button>}
          {editar && <button type="button" className="btn-primary btn-sm" onClick={() => setEvolucion({ corrige: null })}>+ Evolución</button>}
        </div>
        {ficha.evoluciones.length === 0 && <p style={{ margin: 0, padding: '0 var(--pad) var(--pad)', color: 'var(--ink-2)' }}>Todavía no hay nada anotado.</p>}
        {conVersiones(ficha.evoluciones).map(({ vigente, anteriores }) => (
          <article key={vigente.id} style={{ borderTop: '1px solid var(--line)', padding: '12px var(--pad)' }}>
            <Detalle e={vigente} />
            <div style={{ display: 'flex', gap: 12, alignItems: 'start', marginTop: 6 }}>
              {anteriores.length > 0 && (
                <details>
                  <summary>Corregida: ver {anteriores.length === 1 ? 'la versión anterior' : `las ${anteriores.length} versiones anteriores`}</summary>
                  {anteriores.map((x) => <div key={x.id} style={{ padding: '8px 0 0 12px', color: 'var(--ink-2)' }}><Detalle e={x} /></div>)}
                </details>
              )}
              {editar && <button type="button" className="btn-secondary btn-sm ml-auto" aria-label={`Corregir la del ${fechaCorta(vigente.fecha)}`} onClick={() => setEvolucion({ corrige: vigente })}>Corregir</button>}
            </div>
          </article>
        ))}
      </section>
      {evolucion && (
        <EvolucionModal clienteId={clienteId} turnoId={turnoId} corrige={evolucion.corrige} onClose={() => setEvolucion(null)}
          onGuardada={(f) => { setFicha(f); setEvolucion(null); toast.success('Evolución guardada'); }} />
      )}
      {verAccesos && <Accesos clienteId={clienteId} onClose={() => setVerAccesos(false)} />}
    </div>
  );
}

function Detalle({ e }: Readonly<{ e: Evolucion }>) {
  return (
    <div style={{ display: 'grid', gap: 4 }}>
      <div><strong>{fechaCorta(e.fecha)}</strong>{e.zona && ` · ${e.zona}`}{e.empleado_nombre && ` · ${e.empleado_nombre}`}</div>
      <div style={{ whiteSpace: 'pre-wrap' }}>{e.tratamiento}</div>
      {e.productos && <div style={{ whiteSpace: 'pre-wrap' }}>Productos: {e.productos}</div>}
      {e.observaciones && <div style={{ whiteSpace: 'pre-wrap' }}>Observaciones: {e.observaciones}</div>}
      <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>Lo anotó {e.usuario_nombre}, {fechaHora(e.registrada_en)}</div>
    </div>
  );
}

function Accesos({ clienteId, onClose }: Readonly<{ clienteId: string; onClose: () => void }>) {
  const [traer] = useState(() => () => traerAccesos(clienteId));
  const { datos, error } = useCarga(traer);
  return (
    <Modal titulo="Quién abrió esta ficha" ancho={460} onClose={onClose}>
      <div className="modal-body">
        {error && <div className="alert-danger" role="alert">{error}</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Usuario</th><th>Cuándo</th></tr></thead>
            <tbody>{datos?.map((a) => <tr key={a.id}><td>{a.usuario_nombre}</td><td>{fechaHora(a.fecha)}</td></tr>)}</tbody>
          </table>
        </div>
      </div>
      <div className="modal-footer"><button type="button" className="btn-secondary" onClick={onClose}>Cerrar</button></div>
    </Modal>
  );
}
