import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { bridge, Modal, traducirError, useToast } from '@core/ui';
import { DIAS, DIAS_SEMANA, horaAMinutos, minutosAHora, revisarFranjas } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { listarHorario, type Empleado } from './api';
import { AvisoTurnos, type TurnoAfuera } from './AvisoTurnos';

/** Lo que se está tipeando: horas como texto, porque el campo pasa por valores incompletos. */
type Fila = { clave: number; dia: number; desde: string; hasta: string };
let proxima = 0;
const fila = (dia: number, desde: string, hasta: string): Fila => ({ clave: proxima++, dia, desde, hasta });

export function HorarioModal({ empleado, onClose }: Readonly<{ empleado: Empleado; onClose: () => void }>) {
  const toast = useToast();
  const { datos, error: errorCarga } = useCarga(useCallback(() => listarHorario(empleado.id), [empleado.id]));
  const [filas, setFilas] = useState<Fila[]>([]);
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [afuera, setAfuera] = useState<TurnoAfuera[]>([]);

  useEffect(() => {
    if (datos) setFilas(datos.map((f) => fila(f.dia_semana, minutosAHora(f.desde_min), minutosAHora(f.hasta_min))));
  }, [datos]);

  const delDia = (dia: number) => filas.filter((f) => f.dia === dia);
  const cambiar = (clave: number, parte: Partial<Fila>) => setFilas((v) => v.map((f) => (f.clave === clave ? { ...f, ...parte } : f)));
  const agregar = (dia: number) => setFilas((v) => [...v, delDia(dia).length ? fila(dia, '16:00', '20:00') : fila(dia, '09:00', '13:00')]);
  const copiarLunes = () => setFilas((v) => {
    const lunes = v.filter((f) => f.dia === 1);
    return [...v.filter((f) => f.dia < 2 || f.dia > 5), ...[2, 3, 4, 5].flatMap((d) => lunes.map((f) => fila(d, f.desde, f.hasta)))];
  });

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null); setAfuera([]);
    const franjas = filas.map((f) => ({ dia_semana: f.dia, desde_min: horaAMinutos(f.desde), hasta_min: horaAMinutos(f.hasta) }));
    const incompleta = franjas.find((f) => f.desde_min == null || f.hasta_min == null);
    if (incompleta) { setError(`Completá las horas del ${DIAS[incompleta.dia_semana]!.toLowerCase()}.`); return; }
    const completas = franjas as { dia_semana: number; desde_min: number; hasta_min: number }[];
    const problema = revisarFranjas(completas);
    if (problema) { setError(traducirError(new Error(`${problema.codigo}:${problema.dia_semana}`)).mensaje); return; }
    setGuardando(true);
    try {
      const { turnos_afuera } = await bridge().empleado.guardarHorario({ empleado_id: empleado.id, franjas: completas });
      toast.success('Horario guardado');
      if (turnos_afuera.length === 0) { onClose(); return; }
      setAfuera(turnos_afuera);
      setGuardando(false);
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Horario de ${empleado.nombre} ${empleado.apellido}`} ancho={560} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        {datos && DIAS_SEMANA.map((dia) => (
          <div key={dia} role="group" aria-label={DIAS[dia]} style={{ display: 'flex', gap: 12, alignItems: 'flex-start', padding: '6px 0' }}>
            <strong style={{ width: 84, paddingTop: 6 }}>{DIAS[dia]}</strong>
            <div style={{ flex: 1, display: 'flex', flexDirection: 'column', gap: 6 }}>
              {delDia(dia).length === 0 && <span style={{ opacity: 0.6, paddingTop: 6 }}>No trabaja</span>}
              {delDia(dia).map((f) => (
                <div key={f.clave} style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                  <input className="input" type="time" aria-label="Desde" value={f.desde} onChange={(e) => cambiar(f.clave, { desde: e.target.value })} />
                  <span>a</span>
                  <input className="input" type="time" aria-label="Hasta" value={f.hasta} onChange={(e) => cambiar(f.clave, { hasta: e.target.value })} />
                  <button type="button" className="btn-secondary btn-sm" aria-label="Quitar franja" onClick={() => setFilas((v) => v.filter((x) => x.clave !== f.clave))}>×</button>
                </div>
              ))}
            </div>
            <button type="button" className="btn-secondary btn-sm" onClick={() => agregar(dia)}>+ Franja</button>
          </div>
        ))}
        <AvisoTurnos turnos={afuera} />
        {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={copiarLunes} disabled={guardando || delDia(1).length === 0}>Copiar el lunes hasta el viernes</button>
        <div className="ml-auto" />
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>{afuera.length > 0 ? 'Cerrar' : 'Cancelar'}</button>
        <button type="submit" className="btn-primary" disabled={!datos || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
