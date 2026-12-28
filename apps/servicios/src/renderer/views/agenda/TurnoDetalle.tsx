import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { bridge, Modal, traducirError, useAuth, useToast } from '@core/ui';
import { DIAS, diaSemana, fechaCorta, minutosAHora } from '../../../common/horarios';
import { NOMBRE_ESTADO, SIGUIENTES, liberaAgenda, type EstadoTurno } from '../../../common/turnos';
import { avisoSinStock } from '../cobrar/api';
import { precioTexto, sePuedeEditar, type Turno } from './api';

const ACCION: Readonly<Record<EstadoTurno, string>> = {
  reservado: '', confirmado: 'Confirmar', en_atencion: 'Empezar la atención', finalizado: 'Finalizar', cancelado: 'Cancelar turno', ausente: 'No vino',
};

export function TurnoDetalle({ turno, onClose, onEditar, onCambio }: Readonly<{
  turno: Turno;
  onClose: () => void;
  onEditar: () => void;
  onCambio: () => Promise<void>;
}>) {
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = useAuth();
  /** Cancelado y «No vino» no tienen vuelta: se preguntan, con motivo. */
  const [porLiberar, setPorLiberar] = useState<EstadoTurno | null>(null);
  const [motivo, setMotivo] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function pasarA(estado: EstadoTurno) {
    setOcupado(true); setError(null);
    try {
      const { sin_stock } = await bridge().turno.estado({ id: turno.id, estado, ...(motivo.trim() ? { motivo } : {}) });
      toast.success(`${turno.cliente_nombre}: ${NOMBRE_ESTADO[estado].toLowerCase()}`);
      if (sin_stock.length > 0) toast.info(avisoSinStock(sin_stock));
      await onCambio();
      onClose();
    } catch (e) {
      setError(traducirError(e).mensaje);
      setOcupado(false);
    }
  }

  const siguientes = SIGUIENTES[turno.estado].filter((e) => !(turno.cobrado && liberaAgenda(e)));
  return (
    <Modal titulo={turno.cliente_nombre} ancho={560} onClose={onClose} bloqueado={ocupado}>
      <div className="modal-body">
        <p style={{ margin: 0 }}>
          <strong>{DIAS[diaSemana(turno.fecha)]} {fechaCorta(turno.fecha)}, de {minutosAHora(turno.inicio_min)} a {minutosAHora(turno.fin_min)}</strong>
          {' · '}{NOMBRE_ESTADO[turno.estado]}{turno.cobrado && ' · Cobrado'}{turno.origen === 'sin_turno' && ' · Llegó sin turno'}
        </p>
        {turno.cliente_telefono && <p style={{ margin: 0 }}>Teléfono: {turno.cliente_telefono}</p>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Hora</th><th>Servicio</th><th>Atiende</th><th>Precio</th></tr></thead>
            <tbody>
              {turno.servicios.map((s) => (
                <tr key={s.id}>
                  <td>{minutosAHora(s.inicio_min)}</td>
                  <td>{s.descripcion}{s.recurso_nombre && ` (${s.recurso_nombre})`}</td>
                  <td>{s.empleado_nombre}</td>
                  <td>{precioTexto(s.precio_centavos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {turno.servicios_ajenos > 0 && <div className="alert-info">Este turno tiene además {turno.servicios_ajenos === 1 ? 'un servicio' : `${turno.servicios_ajenos} servicios`} con otro empleado. Para cambiarlo, pedilo en recepción.</div>}
        {turno.observaciones && <p style={{ margin: 0 }}>Nota: {turno.observaciones}</p>}
        {turno.motivo_cancelacion && <p style={{ margin: 0 }}>Motivo: {turno.motivo_cancelacion}</p>}
        {porLiberar && (
          <div className="field">
            <label htmlFor="tur-motivo">Motivo (opcional)</label>
            <input id="tur-motivo" className="input" value={motivo} maxLength={200} autoFocus onChange={(e) => setMotivo(e.target.value)} />
            <p style={{ margin: '4px 0 0', color: 'var(--ink-2)' }}>El lugar queda libre y no se puede deshacer.</p>
          </div>
        )}
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
        {porLiberar ? (
          <>
            <button type="button" className="btn-secondary" disabled={ocupado} onClick={() => setPorLiberar(null)}>Volver</button>
            <button type="button" className="btn-primary" disabled={ocupado} onClick={() => pasarA(porLiberar)}>{porLiberar === 'cancelado' ? 'Sí, cancelar el turno' : 'Sí, no vino'}</button>
          </>
        ) : (
          <>
            {siguientes.filter(liberaAgenda).map((e) => <button key={e} type="button" className="btn-secondary" disabled={ocupado} onClick={() => setPorLiberar(e)}>{ACCION[e]}</button>)}
            <div className="ml-auto" />
            {sePuedeEditar(turno) && <button type="button" className="btn-secondary" disabled={ocupado} onClick={onEditar}>Editar</button>}
            {can('venta.crear') && !turno.cobrado && !liberaAgenda(turno.estado) && turno.servicios_ajenos === 0 && <button type="button" className={turno.estado === 'finalizado' ? 'btn-primary' : 'btn-secondary'} disabled={ocupado} onClick={() => navigate(`/cobrar?turno=${turno.id}`)}>Cobrar</button>}
            {siguientes.filter((e) => !liberaAgenda(e)).map((e) => <button key={e} type="button" className="btn-primary" disabled={ocupado} onClick={() => pasarA(e)}>{ACCION[e]}</button>)}
          </>
        )}
      </div>
    </Modal>
  );
}
