import { useState } from 'react';
import { normalizar } from '@ferreteria/shared';
import { bridge, formatPesos, traducirError, useToast } from '@core/ui';
import { duracionTexto } from '../../../common/servicios';
import { useCarga } from '../../hooks/useCarga';
import { listarServicios, type Servicio } from './api';
import { InsumosModal } from './InsumosModal';
import { ServicioModal } from './ServicioModal';

export function ServiciosView() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(listarServicios);
  const [buscar, setBuscar] = useState('');
  const [verBajas, setVerBajas] = useState(false);
  const [modal, setModal] = useState<{ servicio: Servicio | null } | null>(null);
  const [insumosDe, setInsumosDe] = useState<Servicio | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buscado = normalizar(buscar);
  const visibles = (datos ?? []).filter((s) => (verBajas || s.activo) && normalizar(`${s.nombre} ${s.categoria_nombre ?? ''}`).includes(buscado));

  async function cambiarActivo(s: Servicio) {
    if (s.activo && !globalThis.confirm(`¿Dar de baja ${s.nombre}? No se va a poder reservar.`)) return;
    setError(null);
    try {
      await bridge().servicio.activar({ id: s.id, activo: !s.activo });
      toast.success(s.activo ? 'Servicio dado de baja' : 'Servicio reactivado');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <input className="input" type="search" aria-label="Buscar servicio" placeholder="Buscar" value={buscar} onChange={(e) => setBuscar(e.target.value)} style={{ maxWidth: 260 }} />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} /> Ver dados de baja
        </label>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setModal({ servicio: null })}>+ Nuevo servicio</button>
      </div>
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Servicio</th><th>Categoría</th><th>Duración</th><th>Precio</th><th>Lo hacen</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos && visibles.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>
                {buscado ? 'Ningún servicio coincide con la búsqueda.' : 'Todavía no hay servicios.'}
              </td></tr>
            )}
            {visibles.map((s) => (
              <tr key={s.id} style={s.activo ? undefined : { opacity: 0.6 }}>
                <td>{s.nombre}{!s.activo && ' (de baja)'}</td>
                <td>{s.categoria_nombre ?? '—'}</td>
                <td>{duracionTexto(s.duracion_min)}</td>
                <td>{s.precio_a_confirmar ? 'A confirmar' : `$ ${formatPesos(s.precio_centavos)}`}</td>
                <td>{s.empleados.join(', ') || 'Nadie todavía'}</td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                    <button className="btn-secondary btn-sm" onClick={() => setModal({ servicio: s })}>Editar</button>
                    <button className="btn-secondary btn-sm" onClick={() => setInsumosDe(s)}>Insumos</button>
                    <button className="btn-secondary btn-sm" onClick={() => cambiarActivo(s)}>{s.activo ? 'Dar de baja' : 'Reactivar'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ padding: '0 1rem', opacity: 0.7 }}>Quién hace cada servicio se marca en Equipo → Empleados, con el botón «Servicios».</p>
      {modal && <ServicioModal servicio={modal.servicio} onClose={() => setModal(null)} onGuardado={recargar} />}
      {insumosDe && <InsumosModal servicio={insumosDe} onClose={() => setInsumosDe(null)} />}
    </div>
  );
}
