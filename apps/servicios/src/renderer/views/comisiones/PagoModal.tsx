import { useState, type FormEvent } from 'react';
import { aCentavos, bridge, formatPesos, Modal, traducirError, useCajaActiva, useToast } from '@core/ui';
import type { MedioCaja } from '../../../common/senas';
import { FaltaCaja, MedioSelect } from '../agenda/SenasTurno';
import type { ResumenEmpleado } from './api';

/** Pagarle la comisión o entregarle la propina a un empleado. Sale de la caja abierta. */
export function PagoModal({ que, empleado, onClose, onGuardado }: Readonly<{
  que: 'comision' | 'propina'; empleado: ResumenEmpleado; onClose: () => void; onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const { caja } = useCajaActiva();
  const debe = que === 'comision' ? empleado.saldo_centavos : empleado.propinas_pendientes_centavos;
  const [monto, setMonto] = useState(formatPesos(debe));
  const [medio, setMedio] = useState<MedioCaja>('efectivo');
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (!caja) return;
    const monto_centavos = aCentavos(monto) ?? 0;
    if (!(monto_centavos > 0)) { setError('Poné el importe.'); return; }
    if (monto_centavos > debe) { setError(`Es más de lo que se le debe: $ ${formatPesos(debe)}.`); return; }
    setGuardando(true); setError(null);
    try {
      const pago = { empleado_id: empleado.empleado_id, caja_id: caja.id, monto_centavos, medio };
      await (que === 'comision' ? bridge().comision.pagar(pago) : bridge().comision.entregarPropina(pago));
      toast.success(que === 'comision' ? 'Comisión pagada' : 'Propina entregada');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  return (
    <Modal titulo={`${que === 'comision' ? 'Pagar comisión a' : 'Entregar propina a'} ${empleado.nombre}`} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <p style={{ margin: 0 }}>Se le debe $ {formatPesos(debe)}. Sale de tu caja abierta.</p>
        {caja ? (
          <>
            <div className="field">
              <label htmlFor="pag-monto">Importe *</label>
              <input id="pag-monto" className="input" inputMode="decimal" autoFocus value={monto} onChange={(e) => setMonto(e.target.value)} />
            </div>
            <div className="field">
              <label htmlFor="pag-medio">Se paga con</label>
              <MedioSelect id="pag-medio" value={medio} onChange={setMedio} />
            </div>
          </>
        ) : <FaltaCaja />}
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={!caja || guardando}>{guardando ? 'Guardando…' : que === 'comision' ? 'Pagar' : 'Entregar'}</button>
      </div>
    </Modal>
  );
}
