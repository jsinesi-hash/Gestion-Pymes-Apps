import { useCallback } from 'react';
import { formatPesos, Modal } from '@core/ui';
import { fechaCorta } from '../../../common/horarios';
import { useCarga } from '../../hooks/useCarga';
import { traerMovimientos, type MovimientoEmpleado, type ResumenEmpleado } from './api';
import type { Periodo } from './PeriodoCampos';

const NO_PARTIR = { whiteSpace: 'nowrap' } as const;
const NOMBRE_TIPO: Readonly<Record<MovimientoEmpleado['tipo'], string>> = {
  devengo: 'Comisión', reversa: 'Venta anulada', pago: 'Comisión pagada', propina: 'Propina', propina_devuelta: 'Propina, venta anulada', propina_entregada: 'Propina entregada',
};

export function DetalleModal({ empleado, periodo, onClose }: Readonly<{ empleado: ResumenEmpleado; periodo: Periodo; onClose: () => void }>) {
  const { empleado_id } = empleado;
  const { desde, hasta } = periodo;
  const { datos, error } = useCarga(useCallback(() => traerMovimientos({ empleado_id, desde, hasta }), [empleado_id, desde, hasta]));
  return (
    <Modal titulo={`${empleado.nombre}, del ${fechaCorta(desde)} al ${fechaCorta(hasta)}`} ancho={900} onClose={onClose}>
      <div className="modal-body">
        {error && <div className="alert-danger" role="alert">{error}</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Movimiento</th><th>Venta</th><th>Servicio</th><th>Cobrado</th><th>%</th><th>Importe</th></tr></thead>
            <tbody>
              {datos?.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>No hubo movimientos en esas fechas.</td></tr>}
              {datos?.map((m) => (
                <tr key={m.id}>
                  <td style={NO_PARTIR}>{new Date(m.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short', hour12: false })}</td>
                  <td>{NOMBRE_TIPO[m.tipo]}</td>
                  <td style={NO_PARTIR}>{m.venta ?? '—'}</td>
                  <td>{m.detalle ?? '—'}</td>
                  <td style={NO_PARTIR}>{m.base_centavos == null ? '—' : `$ ${formatPesos(m.base_centavos)}`}</td>
                  <td>{m.porcentaje == null ? '—' : m.porcentaje.toLocaleString('es-AR')}</td>
                  <td style={NO_PARTIR}>$ {formatPesos(m.monto_centavos)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="modal-footer"><button type="button" className="btn-secondary" onClick={onClose}>Cerrar</button></div>
    </Modal>
  );
}
