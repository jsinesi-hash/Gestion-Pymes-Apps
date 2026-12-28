import { useEffect, useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { fechaDe, horaAMinutos, minutosAHora } from '../../../common/horarios';
import { duracionTexto } from '../../../common/servicios';
import { guardarTurno, precioTexto, type LineaPedida, type Opciones, type Turno } from './api';
import { ClientePicker } from './ClientePicker';

export type Inicial = { fecha: string; inicio_min: number | null; empleado_id: string | null };
type Linea = { clave: number; id?: string; servicio_id: string; empleado_id: string; recurso_id: string };
let proxima = 0;
const linea = (l: Partial<Linea> = {}): Linea => ({ clave: proxima++, servicio_id: '', empleado_id: '', recurso_id: '', ...l });

/** Alta y edición de un turno. */
export function TurnoModal({ turno, inicial, opciones, onClose, onGuardado }: Readonly<{
  turno: Turno | null;
  inicial: Inicial;
  opciones: Opciones;
  onClose: () => void;
  onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const [cliente, setCliente] = useState(turno ? { id: turno.cliente_id, nombre: turno.cliente_nombre } : null);
  const [lineas, setLineas] = useState<Linea[]>(() => turno?.servicios.map((s) => linea({ id: s.id, servicio_id: s.servicio_id, empleado_id: s.empleado_id })) ?? [linea()]);
  const [fecha, setFecha] = useState(inicial.fecha);
  const [hora, setHora] = useState(inicial.inicio_min == null ? '' : minutosAHora(inicial.inicio_min));
  const [sinTurno, setSinTurno] = useState(false);
  const [nota, setNota] = useState(turno?.observaciones ?? '');
  const [huecos, setHuecos] = useState<number[] | null>(null);
  const [errorHuecos, setErrorHuecos] = useState<string | null>(null);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const reservada = (l: Linea) => turno?.servicios.find((s) => s.id === l.id);
  const servicio = (id: string) => opciones.servicios.find((s) => s.id === id);
  /** Quien ya estaba en el turno conserva el precio y la duración que se reservaron. */
  const condiciones = (l: Linea) => {
    const r = reservada(l);
    return r?.servicio_id === l.servicio_id && r.empleado_id === l.empleado_id ? r : servicio(l.servicio_id)?.hacen.find((h) => h.empleado_id === l.empleado_id);
  };
  const cambiar = (clave: number, cambio: Partial<Linea>) => setLineas((v) => v.map((l) => (l.clave === clave ? { ...l, ...cambio } : l)));

  function elegirServicio(l: Linea, servicio_id: string) {
    const hacen = servicio(servicio_id)?.hacen ?? [];
    const candidatos = [l.empleado_id, inicial.empleado_id, hacen.length === 1 ? hacen[0]!.empleado_id : null];
    cambiar(l.clave, { servicio_id, recurso_id: '', empleado_id: candidatos.find((id) => hacen.some((h) => h.empleado_id === id)) ?? '' });
  }

  const completas = lineas.every((l) => l.servicio_id && l.empleado_id);
  const pedidas: LineaPedida[] = lineas.map((l) => ({ ...(l.id ? { id: l.id } : {}), servicio_id: l.servicio_id, empleado_id: l.empleado_id, recurso_id: l.recurso_id || null }));
  const inicio = horaAMinutos(hora);
  const incompleto = !cliente || !completas || (!sinTurno && (!fecha || inicio == null));
  const duracion = lineas.reduce((suma, l) => suma + (condiciones(l)?.duracion_min ?? 0), 0);
  const precios = lineas.map((l) => condiciones(l)?.precio_centavos ?? null);
  const total = precios.reduce<number>((suma, p) => suma + (p ?? 0), 0);

  // Horas libres para lo elegido. Se vuelve a pedir cuando cambia algo que las afecta.
  const consulta = completas && fecha && !sinTurno ? JSON.stringify({ fecha, servicios: pedidas, ...(turno ? { turno_id: turno.id } : {}) }) : null;
  useEffect(() => {
    setHuecos(null); setErrorHuecos(null);
    if (!consulta) return undefined;
    let vigente = true;
    bridge().turno.huecos(JSON.parse(consulta)).then(
      (h: number[]) => { if (vigente) setHuecos(h); },
      (e: unknown) => { if (vigente) setErrorHuecos(traducirError(e).mensaje); },
    );
    return () => { vigente = false; };
  }, [consulta]);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto || !cliente) return;
    const ahora = new Date();
    setGuardando(true); setError(null);
    try {
      const guardado = await guardarTurno({
        ...(turno ? { id: turno.id } : { origen: sinTurno ? 'sin_turno' : 'agenda' }),
        cliente_id: cliente.id, observaciones: nota, servicios: pedidas,
        ...(sinTurno ? { fecha: fechaDe(ahora), inicio_min: ahora.getHours() * 60 + ahora.getMinutes() } : { fecha, inicio_min: inicio! }),
      });
      if (!guardado) { setGuardando(false); return; }
      toast.success(turno ? 'Turno actualizado' : 'Turno guardado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={turno ? 'Editar turno' : 'Nuevo turno'} ancho={720} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <ClientePicker elegido={cliente} onElegir={setCliente} />
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>Servicios *</legend>
          {lineas.map((l, i) => {
            const s = servicio(l.servicio_id);
            const r = reservada(l);
            const hacen = opciones.empleados.filter((e) => s?.hacen.some((h) => h.empleado_id === e.id));
            const lugares = opciones.recursos.filter((x) => x.tipo === s?.tipo_recurso);
            return (
              <div key={l.clave} className="turno-linea" role="group" aria-label={`Servicio ${i + 1}`}>
                <select className="input" aria-label="Servicio" value={l.servicio_id} onChange={(e) => elegirServicio(l, e.target.value)}>
                  <option value="">Elegí un servicio</option>
                  {/* Lo reservado sigue a la vista aunque ya no se ofrezca. */}
                  {r && !servicio(r.servicio_id) && <option value={r.servicio_id}>{r.descripcion}</option>}
                  {opciones.servicios.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                </select>
                <select className="input" aria-label="Atiende" value={l.empleado_id} disabled={!l.servicio_id} onChange={(e) => cambiar(l.clave, { empleado_id: e.target.value })}>
                  <option value="">Quién atiende</option>
                  {r?.servicio_id === l.servicio_id && !hacen.some((e) => e.id === r.empleado_id) && <option value={r.empleado_id}>{r.empleado_nombre}</option>}
                  {hacen.map((e) => <option key={e.id} value={e.id}>{e.nombre} {e.apellido}</option>)}
                </select>
                {lugares.length > 0 ? (
                  <select className="input" aria-label="Lugar" value={l.recurso_id} onChange={(e) => cambiar(l.clave, { recurso_id: e.target.value })}>
                    <option value="">Lugar automático</option>
                    {lugares.map((x) => <option key={x.id} value={x.id}>{x.nombre}</option>)}
                  </select>
                ) : <span />}
                <button type="button" className="btn-secondary btn-sm" aria-label="Quitar servicio" disabled={lineas.length === 1} onClick={() => setLineas((v) => v.filter((x) => x.clave !== l.clave))}>×</button>
                {s && hacen.length === 0 && <small style={{ gridColumn: '1 / -1' }}>Nadie hace este servicio. Se marca en Equipo → Empleados → Servicios.</small>}
              </div>
            );
          })}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setLineas((v) => [...v, linea()])}>+ Agregar servicio</button>
        </fieldset>
        {!turno && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={sinTurno} onChange={(e) => setSinTurno(e.target.checked)} /> Llegó sin turno: empieza ahora
          </label>
        )}
        {!sinTurno && (
          <>
            <div style={{ display: 'flex', gap: 12 }}>
              <div className="field">
                <label htmlFor="tur-fecha">Fecha *</label>
                <input id="tur-fecha" className="input" type="date" value={fecha} onChange={(e) => setFecha(e.target.value)} />
              </div>
              <div className="field">
                <label htmlFor="tur-hora">Hora *</label>
                <input id="tur-hora" className="input" type="time" value={hora} onChange={(e) => setHora(e.target.value)} />
              </div>
            </div>
            {huecos && (huecos.length === 0 ? <p style={{ margin: 0 }}>Ese día no queda lugar para estos servicios.</p> : (
              <div className="turno-huecos" role="group" aria-label="Horas libres">
                {huecos.map((h) => <button key={h} type="button" className="btn-secondary btn-sm" aria-pressed={h === inicio} onClick={() => setHora(minutosAHora(h))}>{minutosAHora(h)}</button>)}
              </div>
            ))}
            {errorHuecos && <div className="alert-danger" role="alert">{errorHuecos}</div>}
          </>
        )}
        <div className="field">
          <label htmlFor="tur-nota">Nota</label>
          <input id="tur-nota" className="input" value={nota} maxLength={500} onChange={(e) => setNota(e.target.value)} />
        </div>
        {completas && (
          <p style={{ margin: 0 }}>
            Dura {duracionTexto(duracion)}{!sinTurno && inicio != null && `, termina a las ${minutosAHora(inicio + duracion)}`}.
            {' '}Precio: {precios.every((p) => p == null) ? 'a confirmar' : `${precioTexto(total)}${precios.includes(null) ? ' más lo que está a confirmar' : ''}`}.
          </p>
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
