import { useCallback, useState } from 'react';
import { useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { useAuth } from '@core/ui';
import { CONSUMIDOR_FINAL_ID } from '../../../common/clientes';
import { fechaCorta, minutosAHora } from '../../../common/horarios';
import { NOMBRE_ESTADO } from '../../../common/turnos';
import { useCarga } from '../../hooks/useCarga';
import { traerHistorial } from './api';
import { FichaPanel } from './FichaPanel';

type Pestana = 'historial' | 'ficha';

/** Historial y ficha de un cliente. Entra por el historial: la ficha se abre, y queda anotado, recién cuando se pide. */
export function ClientePestanas({ clienteId, inicial = 'historial', turnoId = null }: Readonly<{ clienteId: string; inicial?: Pestana; turnoId?: string | null }>) {
  const { can } = useAuth();
  const [pestana, setPestana] = useState<Pestana>(inicial);
  const pestanas = ([['historial', 'Historial', can('turno.gestionar')], ['ficha', 'Ficha', can('ficha.ver')]] as const).filter(([, , ve]) => ve);
  if (clienteId === CONSUMIDOR_FINAL_ID || pestanas.length === 0) return null;
  const actual = pestanas.some(([p]) => p === pestana) ? pestana : pestanas[0]![0];
  return (
    <div style={{ display: 'grid', gap: 12 }}>
      <div role="tablist" aria-label="Del cliente" style={{ display: 'flex', gap: 8 }}>
        {pestanas.map(([p, nombre]) => (
          <button key={p} type="button" role="tab" aria-selected={actual === p} className={actual === p ? 'btn-primary' : 'btn-secondary'} onClick={() => setPestana(p)}>{nombre}</button>
        ))}
      </div>
      {actual === 'historial' ? <Historial clienteId={clienteId} /> : <FichaPanel clienteId={clienteId} turnoId={turnoId} />}
    </div>
  );
}

function Historial({ clienteId }: Readonly<{ clienteId: string }>) {
  const { datos, error } = useCarga(useCallback(() => traerHistorial(clienteId), [clienteId]));
  return (
    <div className="card">
      {error && <div className="alert-danger" role="alert">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Fecha</th><th>Servicio</th><th>Atiende</th><th>Estado</th></tr></thead>
          <tbody>
            {datos?.length === 0 && <tr><td colSpan={4} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Todavía no tuvo turnos.</td></tr>}
            {datos?.map((v) => (
              <tr key={v.id}>
                <td>{fechaCorta(v.fecha)} {minutosAHora(v.inicio_min)}</td>
                <td>{v.servicio}</td>
                <td>{v.empleado_nombre}</td>
                <td>{NOMBRE_ESTADO[v.estado]}{v.cobrado && ' · Cobrado'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}

/** La ficha abierta desde un turno: el profesional no entra a la pantalla de clientes. */
export function FichaView() {
  const { clienteId = '' } = useParams();
  const [params] = useSearchParams();
  const navigate = useNavigate();
  return (
    <div className="flex-col gap-4">
      <div className="detail-head">
        <button type="button" className="back" onClick={() => navigate('/agenda')}>‹ Volver a la agenda</button>
        <h1>{params.get('nombre') ?? 'Ficha'}</h1>
      </div>
      <ClientePestanas key={clienteId} clienteId={clienteId} inicial="ficha" turnoId={params.get('turno')} />
    </div>
  );
}
