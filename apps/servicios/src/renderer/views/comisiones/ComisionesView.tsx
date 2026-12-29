import { useCallback, useState } from 'react';
import { ExportarButton, formatPesos, useAuth } from '@core/ui';
import { EXPORT_COMISIONES } from '../../../common/reportes';
import { useCarga } from '../../hooks/useCarga';
import { traerResumen, type ResumenEmpleado } from './api';
import { DetalleModal } from './DetalleModal';
import { PagoModal } from './PagoModal';
import { esteMes, PeriodoCampos } from './PeriodoCampos';

const NO_PARTIR = { whiteSpace: 'nowrap' } as const;

/** Lo que se le debe, con el botón para pagarlo. En negativo es lo que se le pagó de más. */
function Debe({ centavos, accion, onPagar }: Readonly<{ centavos: number; accion: string; onPagar: (() => void) | null }>) {
  if (centavos < 0) return <span style={{ color: 'var(--danger)' }}>$ {formatPesos(-centavos)} en contra</span>;
  return (
    <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
      <strong>$ {formatPesos(centavos)}</strong>
      {onPagar && centavos > 0 && <button className="btn-secondary btn-sm" onClick={onPagar}>{accion}</button>}
    </div>
  );
}

export function ComisionesView() {
  const { can } = useAuth();
  const puedePagar = can('comision.pagar');
  const [periodo, setPeriodo] = useState(esteMes);
  const { datos, error, recargar } = useCarga(useCallback(() => traerResumen(periodo), [periodo]));
  const [abierto, setAbierto] = useState<{ que: 'comision' | 'propina' | 'detalle'; empleado: ResumenEmpleado } | null>(null);
  const cerrar = () => setAbierto(null);

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar"><PeriodoCampos periodo={periodo} onChange={setPeriodo} /><div className="ml-auto" /><ExportarButton definicion={EXPORT_COMISIONES} filtrosActivos={periodo} /></div>
      {error && <div className="alert-danger" role="alert">{error}</div>}
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Empleado</th><th>Comisión</th><th>Propinas</th><th>Comisión por pagar</th><th>Propina por entregar</th>
            </tr>
          </thead>
          <tbody>
            {datos?.length === 0 && <tr><td colSpan={5} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>Todavía no hay empleados.</td></tr>}
            {datos?.map((x) => (
              <tr key={x.empleado_id}>
                <td>
                  <div style={{ display: 'grid', gap: 6, justifyItems: 'start' }}>
                    <span>{x.nombre}{!x.activo && ' (de baja)'}</span>
                    <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'detalle', empleado: x })}>Detalle</button>
                  </div>
                </td>
                <td style={NO_PARTIR}>$ {formatPesos(x.comision_centavos)}<br /><small>sobre $ {formatPesos(x.base_centavos)}</small></td>
                <td style={NO_PARTIR}>$ {formatPesos(x.propinas_centavos)}</td>
                <td style={NO_PARTIR}><Debe centavos={x.saldo_centavos} accion="Pagar comisión" onPagar={puedePagar ? () => setAbierto({ que: 'comision', empleado: x }) : null} /></td>
                <td style={NO_PARTIR}><Debe centavos={x.propinas_pendientes_centavos} accion="Entregar propina" onPagar={puedePagar ? () => setAbierto({ que: 'propina', empleado: x }) : null} /></td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p style={{ padding: '0 1rem', opacity: 0.7 }}>
        Lo que está por pagar es lo de hoy, sin importar las fechas. El porcentaje de cada uno se carga en Equipo → Empleados.
      </p>
      {abierto?.que === 'detalle' && <DetalleModal empleado={abierto.empleado} periodo={periodo} onClose={cerrar} />}
      {abierto && abierto.que !== 'detalle' && <PagoModal que={abierto.que} empleado={abierto.empleado} onClose={cerrar} onGuardado={recargar} />}
    </div>
  );
}
