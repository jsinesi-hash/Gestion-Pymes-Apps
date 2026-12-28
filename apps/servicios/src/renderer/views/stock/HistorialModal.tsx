import { useCallback } from 'react';
import { formatPesos, Modal } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { cantidadTexto, listarMovimientos, type Articulo } from './api';

const NOMBRE_MOTIVO: Record<string, string> = { inicial: 'Alta', compra: 'Entrada', conteo: 'Conteo', merma: 'Pérdida', servicio: 'Usado en un servicio', venta: 'Venta', anulacion_venta: 'Venta anulada' };

export function HistorialModal({ articulo, onClose }: Readonly<{ articulo: Articulo; onClose: () => void }>) {
  const { datos, error } = useCarga(useCallback(() => listarMovimientos(articulo.id), [articulo.id]));
  return (
    <Modal titulo={`Historial de ${articulo.nombre}`} ancho={760} onClose={onClose}>
      <div className="modal-body">
        {error && <div className="alert-danger" role="alert">{error}</div>}
        <div className="table-wrap">
          <table>
            <thead><tr><th>Fecha</th><th>Movimiento</th><th>Cantidad</th><th>Quedó</th><th>Costo por {articulo.unidad}</th><th>Observaciones</th></tr></thead>
            <tbody>
              {datos?.map((m) => (
                <tr key={m.id}>
                  <td>{new Date(m.fecha).toLocaleString('es-AR', { dateStyle: 'short', timeStyle: 'short' })}</td>
                  <td>{NOMBRE_MOTIVO[m.motivo] ?? m.motivo}</td>
                  <td>{m.cantidad > 0 && '+'}{cantidadTexto(m.cantidad)}</td>
                  <td>{cantidadTexto(m.stock_resultante)}</td>
                  <td>{m.costo_unitario_centavos == null ? '—' : `$ ${formatPesos(m.costo_unitario_centavos)}`}</td>
                  <td>{m.observaciones ?? ''}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose}>Cerrar</button>
      </div>
    </Modal>
  );
}
