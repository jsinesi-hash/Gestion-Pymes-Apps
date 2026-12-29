import { useState } from 'react';
import { Link } from 'react-router-dom';
import { aCentavos, bridge, formatPesos, traducirError, useCajaActiva, useToast } from '@core/ui';
import { MEDIOS_CAJA, NOMBRE_MEDIO, NOMBRE_SENA, senaDisponible, type DestinoSena, type MedioCaja } from '../../../common/senas';
import type { Turno } from './api';

export function MedioSelect({ id, value, onChange, ...resto }: Readonly<{ id?: string; 'aria-label'?: string; value: MedioCaja; onChange: (m: MedioCaja) => void }>) {
  return (
    <select id={id} className="input" value={value} onChange={(e) => onChange(e.target.value as MedioCaja)} {...resto}>
      {MEDIOS_CAJA.map((m) => <option key={m} value={m}>{NOMBRE_MEDIO[m]}</option>)}
    </select>
  );
}

export const FaltaCaja = () => <p style={{ margin: 0 }}>Para mover plata necesitás una caja abierta. <Link to="/caja">Abrir caja</Link></p>;

/** Las señas de un turno: las que hay, devolver una y tomar otra. */
export function SenasTurno({ turno, puedeTomar, onCambio }: Readonly<{ turno: Turno; puedeTomar: boolean; onCambio: () => Promise<void> }>) {
  const toast = useToast();
  const { caja } = useCajaActiva();
  const [tomando, setTomando] = useState(false);
  const [devolviendo, setDevolviendo] = useState<string | null>(null);
  const [monto, setMonto] = useState('');
  const [medio, setMedio] = useState<MedioCaja>('efectivo');
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const cerrar = () => { setTomando(false); setDevolviendo(null); setMonto(''); setMedio('efectivo'); setError(null); };

  async function guardar(accion: () => Promise<unknown>, aviso: string) {
    setOcupado(true); setError(null);
    try {
      await accion();
      cerrar();
      toast.success(aviso);
      await onCambio();
    } catch (e) {
      setError(traducirError(e).mensaje);
    } finally {
      setOcupado(false);
    }
  }
  function tomar() {
    const monto_centavos = aCentavos(monto) ?? 0;
    if (!(monto_centavos > 0)) { setError('Poné el importe de la seña.'); return; }
    void guardar(() => bridge().sena.cobrar({ turno_id: turno.id, caja_id: caja!.id, monto_centavos, medio }), 'Seña registrada');
  }

  const abierto = tomando || devolviendo != null;
  if (turno.senas.length === 0 && !puedeTomar) return null;
  return (
    <div role="group" aria-label="Señas" style={{ display: 'grid', gap: 8 }}>
      {turno.senas.map((s) => (
        <div key={s.id} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
          <span>Seña de $ {formatPesos(s.monto_centavos)} en {NOMBRE_MEDIO[s.medio].toLowerCase()}, {NOMBRE_SENA[s.estado]}</span>
          {senaDisponible(s.estado) && !abierto && <button type="button" className="btn-secondary btn-sm" onClick={() => { cerrar(); setMedio(s.medio); setDevolviendo(s.id); }}>Devolver</button>}
        </div>
      ))}
      {puedeTomar && !abierto && <div><button type="button" className="btn-secondary btn-sm" onClick={() => setTomando(true)}>Tomar seña</button></div>}
      {abierto && !caja && <FaltaCaja />}
      {abierto && caja && (
        <div style={{ display: 'flex', gap: 8, alignItems: 'end', flexWrap: 'wrap' }}>
          {tomando && (
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="sen-monto">Importe de la seña</label>
              <input id="sen-monto" className="input" style={{ width: 130 }} inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
          )}
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="sen-medio">{tomando ? 'Medio de pago' : 'Se devuelve en'}</label>
            <MedioSelect id="sen-medio" value={medio} onChange={setMedio} />
          </div>
          {tomando
            ? <button type="button" className="btn-primary" disabled={ocupado} onClick={tomar}>Guardar seña</button>
            : <button type="button" className="btn-primary" disabled={ocupado} onClick={() => guardar(() => bridge().sena.devolver({ id: devolviendo!, caja_id: caja.id, medio }), 'Seña devuelta')}>Devolver la plata</button>}
        </div>
      )}
      {abierto && <div><button type="button" className="btn-secondary btn-sm" disabled={ocupado} onClick={cerrar}>Dejar como estaba</button></div>}
      {error && <div className="alert-danger" role="alert">{error}</div>}
    </div>
  );
}

const DESTINO: Readonly<Record<DestinoSena, string>> = {
  a_favor: 'Le queda a favor, para otro turno', perdida: 'La pierde: queda para el negocio', devuelta: 'Se la devolvemos ahora',
};

/** Qué hacer con la seña al cancelar o marcar «No vino». */
export function DestinoSenaCampos({ total_centavos, destino, onDestino, medio, onMedio, hayCaja }: Readonly<{
  total_centavos: number; destino: DestinoSena | null; onDestino: (d: DestinoSena) => void; medio: MedioCaja; onMedio: (m: MedioCaja) => void; hayCaja: boolean;
}>) {
  return (
    <fieldset style={{ border: 0, padding: 0, margin: 0, display: 'grid', gap: 6 }}>
      <legend style={{ padding: 0 }}>Dejó una seña de $ {formatPesos(total_centavos)}. ¿Qué hacemos?</legend>
      {(Object.keys(DESTINO) as DestinoSena[]).map((d) => (
        <label key={d} style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="radio" name="sena-destino" checked={destino === d} onChange={() => onDestino(d)} /> {DESTINO[d]}
        </label>
      ))}
      {destino === 'devuelta' && (hayCaja
        ? <div className="field" style={{ margin: 0 }}><label htmlFor="sen-devolver">Se devuelve en</label><MedioSelect id="sen-devolver" value={medio} onChange={onMedio} /></div>
        : <FaltaCaja />)}
    </fieldset>
  );
}
