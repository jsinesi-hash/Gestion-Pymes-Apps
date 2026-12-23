import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { aCentavos, bridge, formatPesos, Modal, traducirError, useToast } from '@core/ui';
import { condicionesServicio, duracionTexto } from '../../../common/servicios';
import { useCarga } from '../../hooks/useCarga';
import { listarServiciosDe, type ServicioDeEmpleado } from '../servicios/api';
import type { Empleado } from './api';

/** Lo tipeado. Vacío = igual que el general. */
type Fila = { hace: boolean; precio: string; duracion: string; comision: string };
const texto = (v: number | null) => (v == null ? '' : String(v));
const numero = (v: string) => (v === '' ? null : Number(v));

export function ServiciosEmpleadoModal({ empleado, onClose }: Readonly<{ empleado: Empleado; onClose: () => void }>) {
  const toast = useToast();
  const { datos, error: errorCarga } = useCarga(useCallback(() => listarServiciosDe(empleado.id), [empleado.id]));
  const [filas, setFilas] = useState<Record<string, Fila>>({});
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!datos) return;
    setFilas(Object.fromEntries(datos.map(({ id, hace, excepcion: x }) => [id, {
      hace, precio: x.precio_centavos == null ? '' : formatPesos(x.precio_centavos), duracion: texto(x.duracion_pct), comision: texto(x.comision_pct),
    }])));
  }, [datos]);

  // El primer render después de cargar todavía no tiene las filas armadas.
  const servicios = (datos ?? []).filter((s) => filas[s.id]);
  const cambiar = (id: string, cambio: Partial<Fila>) => setFilas((v) => ({ ...v, [id]: { ...v[id]!, ...cambio } }));
  const todos = servicios.length > 0 && servicios.every((s) => filas[s.id]!.hace);
  const marcarTodos = () => setFilas((v) => Object.fromEntries(Object.entries(v).map(([id, f]) => [id, { ...f, hace: !todos }])));

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setError(null);
    const elegidos = servicios.filter((s) => filas[s.id]!.hace);
    const malo = elegidos.find((s) => Number.isNaN(aCentavos(filas[s.id]!.precio)));
    if (malo) { setError(`Revisá el precio de ${malo.nombre}: escribilo como 25.000 o 25.000,50.`); return; }
    setGuardando(true);
    try {
      await bridge().empleado.guardarServicios({
        empleado_id: empleado.id,
        servicios: elegidos.map((s) => {
          const f = filas[s.id]!;
          return { servicio_id: s.id, precio_centavos: aCentavos(f.precio), duracion_pct: numero(f.duracion), comision_pct: numero(f.comision) };
        }),
      });
      toast.success('Servicios guardados');
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`Servicios de ${empleado.nombre} ${empleado.apellido}`} ancho={820} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <p style={{ marginTop: 0 }}>Marcá los que hace. Completá precio, duración o comisión solo si son distintos de lo general.</p>
        {datos?.length === 0 && <p style={{ opacity: 0.6 }}>Todavía no hay servicios. Cargalos en Servicios → Catálogo.</p>}
        {servicios.length > 0 && (
          <table>
            <thead><tr><th>Servicio</th><th>Precio</th><th>Duración (%)</th><th>Comisión (%)</th></tr></thead>
            <tbody>
              {servicios.map((s) => (
                <FilaServicio key={s.id} servicio={s} fila={filas[s.id]!} comisionGeneral={empleado.comision_pct} onCambio={(c) => cambiar(s.id, c)} />
              ))}
            </tbody>
          </table>
        )}
        {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={marcarTodos} disabled={guardando || servicios.length === 0}>{todos ? 'Desmarcar todos' : 'Marcar todos'}</button>
        <div className="ml-auto" />
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={!datos || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}

function FilaServicio({ servicio: s, fila, comisionGeneral, onCambio }: Readonly<{
  servicio: ServicioDeEmpleado; fila: Fila; comisionGeneral: number; onCambio: (c: Partial<Fila>) => void;
}>) {
  const { duracion_min } = condicionesServicio(s, { comision_pct: comisionGeneral }, { precio_centavos: null, duracion_pct: numero(fila.duracion), comision_pct: null });
  return (
    <tr>
      <td>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={fila.hace} onChange={(e) => onCambio({ hace: e.target.checked })} /> {s.nombre}
        </label>
      </td>
      <td>
        <input className="input" inputMode="decimal" aria-label={`Precio de ${s.nombre}`} disabled={!fila.hace} value={fila.precio}
          placeholder={s.precio_a_confirmar ? 'A confirmar' : formatPesos(s.precio_centavos)} onChange={(e) => onCambio({ precio: e.target.value })} style={{ width: 130 }} />
      </td>
      <td style={{ whiteSpace: 'nowrap' }}>
        <input className="input" type="number" min={10} max={500} step={1} aria-label={`Duración de ${s.nombre}`} disabled={!fila.hace} value={fila.duracion}
          placeholder="100" onChange={(e) => onCambio({ duracion: e.target.value })} style={{ width: 80 }} />{' '}
        <small>{duracionTexto(duracion_min)}</small>
      </td>
      <td>
        <input className="input" type="number" min={0} max={100} step="any" aria-label={`Comisión de ${s.nombre}`} disabled={!fila.hace} value={fila.comision}
          placeholder={comisionGeneral.toLocaleString('es-AR')} onChange={(e) => onCambio({ comision: e.target.value })} style={{ width: 80 }} />
      </td>
    </tr>
  );
}
