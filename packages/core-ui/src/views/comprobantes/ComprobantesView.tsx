import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { FilaComprobanteArca, FiltrosComprobantesArca } from '@core/preload';
import { exportComprobantes } from '@ferreteria/shared';
import { bridge } from '../../bridge';
import { ExportarButton } from '../../components/export/ExportarButton';
import { SearchBox } from '../../components/SearchBox';
import { usePersistentListState } from '../../hooks/usePersistentListState';
import { fmtARS } from '../../lib/credito';
import { traducirError } from '../../lib/errores';
import { motivoRechazo, nombreFactura, QUE_HACER } from '../../lib/facturaArca';

const ESTADO: Record<FilaComprobanteArca['estado'], { texto: string; clase: string; color?: string }> = {
  pendiente_cae: { texto: 'Pendiente', clase: 'badge-warn' },
  autorizado: { texto: 'Autorizado', clase: 'badge ok' },
  rechazado: { texto: 'Rechazado', clase: 'badge', color: 'var(--danger)' },
  anulado: { texto: 'Anulado', clase: 'badge' },
  sin_factura: { texto: 'Sin factura', clase: 'badge-warn' },
};
const SIN_FILTROS: FiltrosComprobantesArca = { estado: '', clase: '', desde: '', hasta: '', texto: '' };

function detalle(f: FilaComprobanteArca): string | null {
  if (f.estado === 'rechazado') return motivoRechazo(f.observaciones);
  if (f.estado === 'pendiente_cae' && f.error) return QUE_HACER[f.error.slice(0, f.error.indexOf('|'))] ?? null;
  return f.motivo;
}

type Props = {
  /** El detalle de la venta es de cada app: desde ahí se ve y se imprime. */
  renderVentaDetalle: (ventaId: string, onClose: () => void) => ReactNode;
};

/** Facturas y notas de ARCA (ADR-162): buscarlas, volver a pedir las rechazadas y facturar una venta que quedó sin factura. */
export function ComprobantesView({ renderVentaDetalle }: Readonly<Props>) {
  const [filtros, setFiltros] = usePersistentListState<FiltrosComprobantesArca>('comprobantes-filtros', SIN_FILTROS);
  const [filas, setFilas] = useState<FilaComprobanteArca[] | null>(null);
  const [hayMas, setHayMas] = useState(false);
  const [ventaId, setVentaId] = useState<string | null>(null);
  const [pidiendo, setPidiendo] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [aviso, setAviso] = useState<string | null>(null);
  // Al escribir se pisan los pedidos: solo cuenta la última respuesta.
  const pedido = useRef(0);

  const cargar = useCallback(async (pagina: number) => {
    const n = ++pedido.current;
    try {
      const r = await bridge().arca.comprobantes({ ...filtros, pagina });
      if (n !== pedido.current) return;
      setFilas((antes) => (pagina === 0 ? r.filas : [...(antes ?? []), ...r.filas]));
      setHayMas(r.hay_mas);
    } catch (e) {
      if (n === pedido.current) setError(traducirError(e).mensaje);
    }
  }, [filtros]);

  useEffect(() => { void cargar(0); }, [cargar]);

  const filtrar = (cambio: FiltrosComprobantesArca) => { setError(null); setAviso(null); setFiltros((f) => ({ ...f, ...cambio })); };

  async function emitir(f: FilaComprobanteArca) {
    const esNota = f.cbte_tipo !== null && !nombreFactura({ ...f, cbte_tipo: f.cbte_tipo }).startsWith('Factura');
    setPidiendo(f.id ?? f.venta_id); setError(null); setAviso(null);
    try {
      await bridge().arca.emitir({ venta_id: f.venta_id, ...(esNota ? { comprobante_id: f.id! } : {}) });
      const r = await bridge().arca.factura({ venta_id: f.venta_id, esperar: true });
      const c = esNota ? r?.notas.find((x) => x.id === f.id) : r;
      if (c?.estado === 'autorizado') setAviso(`Listo: ${nombreFactura(c)}.`);
      else if (c?.estado === 'rechazado') setError(motivoRechazo(c.observaciones));
      else setAviso('Quedó en la cola: se pide sola cuando ARCA responda.');
    } catch (e) {
      setError(traducirError(e).mensaje);
    } finally {
      setPidiendo(null);
      void cargar(0);
    }
  }

  const hayFiltros = Object.values(filtros).some(Boolean);
  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <span style={{ fontSize: 16, fontWeight: 600 }}>Comprobantes</span>
        <div className="ml-auto" />
        <ExportarButton definicion={exportComprobantes} {...(hayFiltros ? { filtrosActivos: { ...filtros } } : {})} />
      </div>

      <div style={{ display: 'flex', gap: 8, padding: '8px var(--pad, 16px)', borderBottom: '1px solid var(--line)', flexWrap: 'wrap', alignItems: 'center' }}>
        <div style={{ flex: 2, minWidth: 200, display: 'flex' }}>
          <SearchBox value={filtros.texto ?? ''} onChange={(texto) => filtrar({ texto })} placeholder="Cliente, documento, número o venta..." />
        </div>
        <select className="input" style={{ width: 'auto' }} aria-label="Estado" value={filtros.estado} onChange={(e) => filtrar({ estado: e.target.value as FiltrosComprobantesArca['estado'] & string })}>
          <option value="">Todos los estados</option>
          <option value="pendiente_cae">Pendientes</option>
          <option value="autorizado">Autorizados</option>
          <option value="rechazado">Rechazados</option>
          <option value="anulado">Anulados</option>
          <option value="sin_factura">Ventas sin factura</option>
        </select>
        <select className="input" style={{ width: 'auto' }} aria-label="Tipo" value={filtros.clase} onChange={(e) => filtrar({ clase: e.target.value as FiltrosComprobantesArca['clase'] & string })}>
          <option value="">Todos los tipos</option>
          <option value="factura">Facturas</option>
          <option value="nota_credito">Notas de crédito</option>
          <option value="nota_debito">Notas de débito</option>
        </select>
        <input className="input" style={{ width: 'auto' }} type="date" aria-label="Desde" value={filtros.desde} onChange={(e) => filtrar({ desde: e.target.value })} />
        <input className="input" style={{ width: 'auto' }} type="date" aria-label="Hasta" value={filtros.hasta} onChange={(e) => filtrar({ hasta: e.target.value })} />
        {hayFiltros && <button type="button" className="btn-secondary" onClick={() => filtrar(SIN_FILTROS)}>Limpiar</button>}
      </div>

      {(error || aviso) && (
        <div style={{ padding: '8px var(--pad, 16px) 0' }}>
          {error && <div className="alert-danger" role="alert">{error}</div>}
          {aviso && <div className="alert-ok" role="status">{aviso}</div>}
        </div>
      )}

      <div className="table-wrap">
        <table>
          <thead>
            <tr><th>Fecha</th><th>Comprobante</th><th>Venta</th><th>Cliente</th><th className="r">Total</th><th>Estado</th><th aria-label="Acciones" /></tr>
          </thead>
          <tbody>
            {filas?.map((f) => {
              const extra = detalle(f);
              const nombre = f.cbte_tipo === null ? '—' : nombreFactura({ ...f, cbte_tipo: f.cbte_tipo });
              return (
                <tr key={f.id ?? f.venta_id}>
                  <td className="num">{new Date(f.fecha).toLocaleDateString('es-AR')}</td>
                  <td>{nombre}{f.de_prueba && <span className="text-muted text-sm"> · prueba</span>}</td>
                  <td className="num">{f.numero_interno}</td>
                  <td>{f.receptor_nombre}</td>
                  <td className="r num">{fmtARS(f.importe_total_centavos)}</td>
                  <td>
                    <span className={ESTADO[f.estado].clase} style={{ color: ESTADO[f.estado].color }}>{ESTADO[f.estado].texto}</span>
                    {extra && <div className="text-muted text-sm" style={{ whiteSpace: 'normal', maxWidth: 320 }}>{extra}</div>}
                  </td>
                  <td className="r" style={{ whiteSpace: 'nowrap' }}>
                    {(f.estado === 'rechazado' || f.estado === 'sin_factura') && (f.propio
                      ? <button type="button" className="btn-primary" disabled={pidiendo !== null} onClick={() => void emitir(f)}
                          aria-label={`${f.estado === 'rechazado' ? 'Volver a pedir' : 'Facturar'} ${f.numero_interno}`}>
                          {pidiendo === (f.id ?? f.venta_id) ? 'Pidiendo…' : f.estado === 'rechazado' ? 'Volver a pedir' : 'Facturar'}
                        </button>
                      : <span className="text-muted text-sm">Es de otra caja</span>)}
                    {' '}
                    <button type="button" className="btn-secondary" aria-label={`Ver la venta ${f.numero_interno}`} onClick={() => setVentaId(f.venta_id)}>Ver</button>
                  </td>
                </tr>
              );
            })}
            {filas?.length === 0 && <tr><td colSpan={7} style={{ textAlign: 'center', padding: '2rem', color: 'var(--ink-3)' }}>{hayFiltros ? 'No hay comprobantes con esos filtros.' : 'Todavía no hay comprobantes.'}</td></tr>}
          </tbody>
        </table>
        {hayMas && <div style={{ padding: 12, textAlign: 'center' }}><button type="button" className="btn-secondary" onClick={() => void cargar(Math.ceil(filas!.length / 100))}>Ver más</button></div>}
      </div>

      {ventaId && renderVentaDetalle(ventaId, () => { setVentaId(null); void cargar(0); })}
    </div>
  );
}
