import { useState } from 'react';
import type { NotaDebitoArca } from '@core/preload';
import { bridge } from '../../bridge';
import { Modal } from '../../components/Modal';
import { aCentavos } from '../../lib/importe';
import { SupervisorAuthModal } from '../caja/SupervisorAuthModal';

type Props = {
  ventaId: string;
  /** En clase C el IVA no se informa. */
  conIva: boolean;
  onSuccess: () => void;
  onCancel: () => void;
};

/** Cobra un importe más sobre una venta facturada (ADR-162). */
export function NotaDebitoModal({ ventaId, conIva, onSuccess, onCancel }: Readonly<Props>) {
  const [importe, setImporte] = useState('');
  const [alicuota, setAlicuota] = useState('21');
  const [motivo, setMotivo] = useState('');
  const [medio, setMedio] = useState<NotaDebitoArca['medio_pago']>('efectivo');
  const [autorizar, setAutorizar] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const centavos = aCentavos(importe);

  function continuar(e: React.FormEvent) {
    e.preventDefault();
    if (!centavos) { setError('Ingresá un importe mayor a cero, por ejemplo 1500,50.'); return; }
    if (!motivo.trim()) { setError('El motivo es obligatorio: sale impreso en la nota.'); return; }
    setError(null);
    setAutorizar(true);
  }

  if (autorizar) {
    return (
      <SupervisorAuthModal
        onCancel={() => setAutorizar(false)}
        onConfirm={async (supervisor_credenciales) => {
          await bridge().arca.notaDebito({ venta_id: ventaId, importe_centavos: centavos!, alicuota: Number(alicuota), motivo: motivo.trim(), medio_pago: medio, supervisor_credenciales });
          onSuccess();
        }}
      />
    );
  }

  return (
    <Modal titulo="Nota de débito" onClose={onCancel} ocultarCerrar as="form" onSubmit={continuar}>
      <div className="modal-body">
        <p className="text-muted text-sm">Cobra un importe más sobre la factura de esta venta. Queda registrado en el momento y la nota se le pide a ARCA.</p>
        <div className="field">
          <label htmlFor="nd-importe">{conIva ? 'Importe con IVA incluido' : 'Importe'}</label>
          <input id="nd-importe" className="input num" inputMode="decimal" value={importe} onChange={(e) => setImporte(e.target.value)} autoFocus />
        </div>
        {conIva && (
          <div className="field">
            <label htmlFor="nd-iva">IVA</label>
            <select id="nd-iva" className="input" value={alicuota} onChange={(e) => setAlicuota(e.target.value)}>
              <option value="21">21%</option>
              <option value="10.5">10,5%</option>
              <option value="27">27%</option>
              <option value="0">Exento</option>
            </select>
          </div>
        )}
        <div className="field">
          <label htmlFor="nd-motivo">Motivo</label>
          <input id="nd-motivo" className="input" maxLength={200} placeholder="Flete, intereses…" value={motivo} onChange={(e) => setMotivo(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="nd-medio">Se cobra con</label>
          <select id="nd-medio" className="input" value={medio} onChange={(e) => setMedio(e.target.value as NotaDebitoArca['medio_pago'])}>
            <option value="efectivo">Efectivo</option>
            <option value="transferencia">Transferencia</option>
            <option value="tarjeta">Tarjeta</option>
            <option value="cuenta_corriente">Cuenta corriente</option>
          </select>
        </div>
        {error && <div className="alert-danger" role="alert">{error}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onCancel}>Cancelar</button>
        <button type="submit" className="btn-primary">Continuar</button>
      </div>
    </Modal>
  );
}
