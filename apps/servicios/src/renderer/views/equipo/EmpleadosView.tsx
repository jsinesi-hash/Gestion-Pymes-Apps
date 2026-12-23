import { useState } from 'react';
import { bridge, traducirError, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarEmpleados, type Empleado } from './api';
import { AusenciasModal } from './AusenciasModal';
import { EmpleadoModal } from './EmpleadoModal';
import { HorarioModal } from './HorarioModal';
import { ServiciosEmpleadoModal } from './ServiciosEmpleadoModal';

type Abierto = { que: 'datos'; empleado: Empleado | null } | { que: 'servicios' | 'horario' | 'ausencias'; empleado: Empleado };

export function EmpleadosView() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(listarEmpleados);
  const [verBajas, setVerBajas] = useState(false);
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const empleados = (datos ?? []).filter((e) => verBajas || e.activo);
  const cerrar = () => setAbierto(null);

  async function cambiarActivo(e: Empleado) {
    if (e.activo && !globalThis.confirm(`¿Dar de baja a ${e.nombre} ${e.apellido}? Su historial se conserva.`)) return;
    setError(null);
    try {
      await bridge().empleado.activar({ id: e.id, activo: !e.activo });
      toast.success(e.activo ? 'Empleado dado de baja' : 'Empleado reactivado');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} /> Ver dados de baja
        </label>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setAbierto({ que: 'datos', empleado: null })}>+ Nuevo empleado</button>
      </div>
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Nombre</th><th>Teléfono</th><th>Usuario</th><th>Comisión</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos && empleados.length === 0 && (
              <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Todavía no hay empleados. Cargá a quienes atienden.</td></tr>
            )}
            {empleados.map((e) => (
              <tr key={e.id} style={e.activo ? undefined : { opacity: 0.6 }}>
                <td>
                  <span aria-hidden="true" style={{ display: 'inline-block', width: 12, height: 12, borderRadius: 3, background: e.color, marginRight: 8, verticalAlign: 'middle' }} />
                  {e.nombre} {e.apellido}{!e.activo && ' (de baja)'}
                </td>
                <td>{e.telefono ?? '—'}</td>
                <td>{e.usuario_nombre ?? '—'}</td>
                <td>{e.comision_pct.toLocaleString('es-AR')} %</td>
                <td>
                  <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'datos', empleado: e })}>Editar</button>{' '}
                  {e.activo && (
                    <>
                      <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'servicios', empleado: e })}>Servicios</button>{' '}
                      <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'horario', empleado: e })}>Horario</button>{' '}
                      <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'ausencias', empleado: e })}>Ausencias</button>{' '}
                    </>
                  )}
                  <button className="btn-secondary btn-sm" onClick={() => cambiarActivo(e)}>{e.activo ? 'Dar de baja' : 'Reactivar'}</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {abierto?.que === 'datos' && <EmpleadoModal empleado={abierto.empleado} usados={(datos ?? []).filter((e) => e.activo)} onClose={cerrar} onGuardado={recargar} />}
      {abierto?.que === 'servicios' && <ServiciosEmpleadoModal empleado={abierto.empleado} onClose={cerrar} />}
      {abierto?.que === 'horario' && <HorarioModal empleado={abierto.empleado} onClose={cerrar} />}
      {abierto?.que === 'ausencias' && <AusenciasModal empleado={abierto.empleado} onClose={cerrar} />}
    </div>
  );
}
