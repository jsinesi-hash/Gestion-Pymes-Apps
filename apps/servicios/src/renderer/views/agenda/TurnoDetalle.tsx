import { useCallback, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CONSUMIDOR_FINAL_ID } from '../../../common/clientes';
import { bridge, Modal, traducirError, useAuth, useCajaActiva, useToast } from '@core/ui';
import { DIAS, diaSemana, fechaCorta, minutosAHora } from '../../../common/horarios';
import { NOMBRE_ESTADO, SIGUIENTES, liberaAgenda, type EstadoTurno } from '../../../common/turnos';
import { seRecuerda } from '../../../common/recordatorios';
import type { DestinoSena, MedioCaja } from '../../../common/senas';
import { useCarga } from '../../hooks/useCarga';
import { avisoSinStock } from '../cobrar/api';
import { fechaHora } from '../ficha/api';
import { DestinoSenaCampos, SenasTurno } from './SenasTurno';
import { precioTexto, sePuedeEditar, traerRecordatorios, type Recordatorio, type Turno } from './api';

const ACCION: Readonly<Record<EstadoTurno, string>> = {
  reservado: '', confirmado: 'Confirmar', en_atencion: 'Empezar la atención', finalizado: 'Finalizar', cancelado: 'Cancelar turno', ausente: 'No vino',
};

const avisado = (r: Recordatorio) => (r.canal === 'whatsapp' ? `WhatsApp abierto el ${fechaHora(r.fecha)}`
  : r.estado === 'enviado' ? `Email enviado el ${fechaHora(r.fecha)}` : r.estado === 'fallido' ? 'El email no salió' : 'El email se vuelve a intentar');

export function TurnoDetalle({ turno, onClose, onEditar, onCambio }: Readonly<{
  turno: Turno;
  onClose: () => void;
  onEditar: () => void;
  onCambio: () => Promise<void>;
}>) {
  const toast = useToast();
  const navigate = useNavigate();
  const { can } = useAuth();
  const { caja } = useCajaActiva();
  /** Cancelado y «No vino» no tienen vuelta: se preguntan, con motivo. */
  const [porLiberar, setPorLiberar] = useState<EstadoTurno | null>(null);
  const [motivo, setMotivo] = useState('');
  const [destino, setDestino] = useState<DestinoSena | null>(null);
  const [medio, setMedio] = useState<MedioCaja>('efectivo');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const vigentes = turno.senas.filter((s) => s.estado === 'vigente');
  /** Quien no cobra no decide sobre la seña: el main le avisa que lo pida en recepción. */
  const decideSena = vigentes.length > 0 && can('venta.crear');
  const faltaDecidir = decideSena && (!destino || (destino === 'devuelta' && !caja));
  const cobrable = can('venta.crear') && !turno.cobrado && !liberaAgenda(turno.estado) && turno.servicios_ajenos === 0;

  const { datos: recordatorios, error: errorRecordatorios, recargar: recargarRecordatorios } = useCarga(useCallback(() => traerRecordatorios(turno.id), [turno.id]));
  const conCliente = turno.cliente_id !== CONSUMIDOR_FINAL_ID;

  async function whatsapp() {
    setOcupado(true); setError(null);
    try {
      await bridge().recordatorio.whatsapp({ turno_id: turno.id });
      await recargarRecordatorios();
    } catch (e) {
      setError(traducirError(e).mensaje);
    } finally {
      setOcupado(false);
    }
  }

  async function pasarA(estado: EstadoTurno) {
    setOcupado(true); setError(null);
    try {
      const { sin_stock } = await bridge().turno.estado({ id: turno.id, estado, ...(motivo.trim() ? { motivo } : {}),
        ...(vigentes.length > 0 && liberaAgenda(estado) && destino ? { sena_destino: destino, ...(destino === 'devuelta' && caja ? { caja_id: caja.id, medio } : {}) } : {}),
      });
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
        {recordatorios && recordatorios.length > 0 && <p style={{ margin: 0 }}>Recordatorio: {recordatorios.map(avisado).join(' · ')}</p>}
        {turno.observaciones && <p style={{ margin: 0 }}>Nota: {turno.observaciones}</p>}
        {turno.motivo_cancelacion && <p style={{ margin: 0 }}>Motivo: {turno.motivo_cancelacion}</p>}
        {!porLiberar && can('venta.crear') && turno.servicios_ajenos === 0 && <SenasTurno turno={turno} puedeTomar={cobrable && turno.cliente_id !== CONSUMIDOR_FINAL_ID} onCambio={onCambio} />}
        {porLiberar && decideSena && <DestinoSenaCampos total_centavos={vigentes.reduce((n, s) => n + s.monto_centavos, 0)} destino={destino} onDestino={setDestino} medio={medio} onMedio={setMedio} hayCaja={caja != null} />}
        {porLiberar && (
          <div className="field">
            <label htmlFor="tur-motivo">Motivo (opcional)</label>
            <input id="tur-motivo" className="input" value={motivo} maxLength={200} autoFocus onChange={(e) => setMotivo(e.target.value)} />
            <p style={{ margin: '4px 0 0', color: 'var(--ink-2)' }}>El lugar queda libre y no se puede deshacer.</p>
          </div>
        )}
        {(error ?? errorRecordatorios) && <div className="alert-danger" role="alert">{error ?? errorRecordatorios}</div>}
      </div>
      <div className="modal-footer" style={{ flexWrap: 'wrap' }}>
        {porLiberar ? (
          <>
            <button type="button" className="btn-secondary" disabled={ocupado} onClick={() => setPorLiberar(null)}>Volver</button>
            <button type="button" className="btn-primary" disabled={ocupado || faltaDecidir} style={faltaDecidir ? { opacity: 0.5 } : undefined} onClick={() => pasarA(porLiberar)}>{porLiberar === 'cancelado' ? 'Sí, cancelar el turno' : 'Sí, no vino'}</button>
          </>
        ) : (
          <>
            {siguientes.filter(liberaAgenda).map((e) => <button key={e} type="button" className="btn-secondary" disabled={ocupado} onClick={() => { setMedio(vigentes[0]?.medio ?? 'efectivo'); setPorLiberar(e); }}>{ACCION[e]}</button>)}
            {conCliente && can('ficha.ver') && <button type="button" className="btn-secondary" disabled={ocupado} onClick={() => navigate(`/ficha/${turno.cliente_id}?${new URLSearchParams({ turno: turno.id, nombre: turno.cliente_nombre })}`)}>Ficha</button>}
            {turno.cliente_telefono && turno.servicios_ajenos === 0 && seRecuerda(turno, new Date()) && <button type="button" className="btn-secondary" disabled={ocupado} onClick={whatsapp}>Recordar por WhatsApp</button>}
            <div className="ml-auto" />
            {sePuedeEditar(turno) && <button type="button" className="btn-secondary" disabled={ocupado} onClick={onEditar}>Editar</button>}
            {cobrable && <button type="button" className={turno.estado === 'finalizado' ? 'btn-primary' : 'btn-secondary'} disabled={ocupado} onClick={() => navigate(`/cobrar?turno=${turno.id}`)}>Cobrar</button>}
            {siguientes.filter((e) => !liberaAgenda(e)).map((e) => <button key={e} type="button" className="btn-primary" disabled={ocupado} onClick={() => pasarA(e)}>{ACCION[e]}</button>)}
          </>
        )}
      </div>
    </Modal>
  );
}
