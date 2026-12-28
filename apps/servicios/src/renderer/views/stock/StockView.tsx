import { useState } from 'react';
import { normalizar } from '@ferreteria/shared';
import { bridge, formatPesos, traducirError, useAuth, useToast } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { cantidadTexto, listarArticulos, type Articulo } from './api';
import { ArticuloModal } from './ArticuloModal';
import { HistorialModal } from './HistorialModal';
import { MovimientoModal } from './MovimientoModal';

type Abierto = { que: 'ficha'; articulo: Articulo | null } | { que: 'mover' | 'historial'; articulo: Articulo };

export function StockView() {
  const toast = useToast();
  const { can } = useAuth();
  const { datos, error: errorCarga, recargar } = useCarga(listarArticulos);
  const [buscar, setBuscar] = useState('');
  const [soloFaltantes, setSoloFaltantes] = useState(false);
  const [verBajas, setVerBajas] = useState(false);
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [error, setError] = useState<string | null>(null);

  const buscado = normalizar(buscar);
  const visibles = (datos ?? []).filter((a) => (verBajas || a.activo) && (!soloFaltantes || (a.activo && a.falta)) && normalizar(a.nombre).includes(buscado));
  const faltantes = (datos ?? []).filter((a) => a.activo && a.falta).length;
  const cerrar = () => setAbierto(null);

  async function cambiarActivo(a: Articulo) {
    const queda = a.stock > 0 ? ` Quedan ${cantidadTexto(a.stock)} ${a.unidad} en stock.` : '';
    if (a.activo && !globalThis.confirm(`¿Dar de baja ${a.nombre}?${queda}`)) return;
    setError(null);
    try {
      await bridge().articulo.activar({ id: a.id, activo: !a.activo });
      toast.success(a.activo ? 'Artículo dado de baja' : 'Artículo reactivado');
      await recargar();
    } catch (err) {
      setError(traducirError(err).mensaje);
    }
  }

  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <input className="input" type="search" aria-label="Buscar artículo" placeholder="Buscar" value={buscar} onChange={(e) => setBuscar(e.target.value)} style={{ maxWidth: 260 }} />
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={soloFaltantes} onChange={(e) => setSoloFaltantes(e.target.checked)} /> Para reponer ({faltantes})
        </label>
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={verBajas} onChange={(e) => setVerBajas(e.target.checked)} /> Ver dados de baja
        </label>
        <div className="ml-auto" />
        <button className="btn-primary" onClick={() => setAbierto({ que: 'ficha', articulo: null })}>+ Nuevo artículo</button>
      </div>
      {(error ?? errorCarga) && <div className="alert-danger" role="alert">{error ?? errorCarga}</div>}
      <div className="table-wrap">
        <table>
          <thead><tr><th>Artículo</th><th>Stock</th><th>Mínimo</th><th>Costo promedio</th><th>Precio de venta</th><th>Acciones</th></tr></thead>
          <tbody>
            {datos && visibles.length === 0 && (
              <tr><td colSpan={6} style={{ textAlign: 'center', padding: '1.5rem', opacity: 0.6 }}>
                {datos.length === 0 ? 'Todavía no hay artículos.' : 'Ningún artículo coincide.'}
              </td></tr>
            )}
            {visibles.map((a) => (
              <tr key={a.id} style={a.activo ? undefined : { opacity: 0.6 }}>
                <td>{a.nombre}{!a.activo && ' (de baja)'}</td>
                <td style={a.stock < 0 ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>
                  {cantidadTexto(a.stock)} {a.unidad}{a.activo && a.falta && ' · Reponer'}
                </td>
                <td>{a.stock_minimo == null ? '—' : `${cantidadTexto(a.stock_minimo)} ${a.unidad}`}</td>
                <td>{a.costo_promedio_centavos === 0 ? '—' : `$ ${formatPesos(a.costo_promedio_centavos)} por ${a.unidad}`}</td>
                <td>{a.venta ? `$ ${formatPesos(a.venta.precio_centavos)}` : 'No se vende'}</td>
                <td>
                  <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6, minWidth: 210 }}>
                    {a.activo && can('stock.ajustar') && <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'mover', articulo: a })}>Mover stock</button>}
                    <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'historial', articulo: a })}>Historial</button>
                    <button className="btn-secondary btn-sm" onClick={() => setAbierto({ que: 'ficha', articulo: a })}>Editar</button>
                    <button className="btn-secondary btn-sm" onClick={() => cambiarActivo(a)}>{a.activo ? 'Dar de baja' : 'Reactivar'}</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      {can('servicio.gestionar') && <p style={{ padding: '0 1rem', opacity: 0.7 }}>Cuánto consume cada servicio se carga en Servicios → Catálogo, con el botón «Insumos».</p>}
      {abierto?.que === 'ficha' && <ArticuloModal articulo={abierto.articulo} onClose={cerrar} onGuardado={recargar} />}
      {abierto?.que === 'mover' && <MovimientoModal articulo={abierto.articulo} onClose={cerrar} onGuardado={recargar} />}
      {abierto?.que === 'historial' && <HistorialModal articulo={abierto.articulo} onClose={cerrar} />}
    </div>
  );
}
