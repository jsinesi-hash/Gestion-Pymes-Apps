import { useState } from 'react';
import { bridge, traducirError, validarTelefono } from '@core/ui';
import { useCarga } from '../../hooks/useCarga';
import { listarClientes } from './api';

const MAX = 8;
const llano = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase();
const VACIO = { nombre: '', apellido: '', telefono: '' };

/** Busca un cliente por nombre o teléfono, o lo crea con lo mínimo. */
export function ClientePicker({ elegido, onElegir }: Readonly<{
  elegido: { id: string; nombre: string } | null;
  onElegir: (cliente: { id: string; nombre: string } | null) => void;
}>) {
  const { datos, error: errorCarga } = useCarga(listarClientes);
  const [buscar, setBuscar] = useState('');
  const [alta, setAlta] = useState<typeof VACIO | null>(null);
  const [creando, setCreando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (elegido) {
    return (
      <div className="field">
        <span>Cliente</span>
        <div style={{ display: 'flex', gap: 10, alignItems: 'center' }}>
          <strong>{elegido.nombre}</strong>
          <button type="button" className="btn-secondary btn-sm" onClick={() => onElegir(null)}>Cambiar cliente</button>
        </div>
      </div>
    );
  }

  async function crear() {
    if (!alta) return;
    const malo = validarTelefono(alta.telefono);
    if (malo) { setError(malo); return; }
    setCreando(true); setError(null);
    try {
      const { id } = await bridge().turno.clienteNuevo(alta);
      onElegir({ id, nombre: `${alta.nombre.trim()} ${alta.apellido.trim()}` });
    } catch (e) {
      setError(traducirError(e).mensaje);
      setCreando(false);
    }
  }

  const partes = llano(buscar).split(/\s+/).filter(Boolean);
  const encontrados = partes.length === 0 ? [] : (datos ?? []).filter((c) => {
    const donde = llano(`${c.nombre} ${c.telefono ?? ''}`);
    return partes.every((p) => donde.includes(p));
  });
  const visible = error ?? errorCarga;

  return (
    <div className="field">
      {alta ? (
        <div role="group" aria-label="Cliente nuevo" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 8 }}>
          {(['nombre', 'apellido', 'telefono'] as const).map((campo) => (
            <div key={campo}>
              <label htmlFor={`cli-${campo}`}>{{ nombre: 'Nombre *', apellido: 'Apellido *', telefono: 'Teléfono' }[campo]}</label>
              <input id={`cli-${campo}`} className="input" value={alta[campo]} maxLength={campo === 'telefono' ? 40 : 120} autoFocus={campo === 'nombre'} onChange={(e) => setAlta({ ...alta, [campo]: e.target.value })} />
            </div>
          ))}
          <div style={{ gridColumn: '1 / -1', display: 'flex', gap: 8 }}>
            <button type="button" className="btn-primary btn-sm" disabled={creando || !alta.nombre.trim() || !alta.apellido.trim()} onClick={crear}>Crear cliente</button>
            <button type="button" className="btn-secondary btn-sm" disabled={creando} onClick={() => { setAlta(null); setError(null); }}>Buscar uno existente</button>
          </div>
        </div>
      ) : (
        <>
          <label htmlFor="cli-buscar">Cliente *</label>
          <div style={{ display: 'flex', gap: 8 }}>
            <input id="cli-buscar" className="input" value={buscar} placeholder="Nombre o teléfono" autoComplete="off" autoFocus onChange={(e) => setBuscar(e.target.value)} />
            <button type="button" className="btn-secondary" style={{ whiteSpace: 'nowrap' }} onClick={() => setAlta({ ...VACIO, nombre: /\d/.test(buscar) ? '' : buscar.trim() })}>+ Cliente nuevo</button>
          </div>
          {partes.length > 0 && datos && (
            <div className="turno-clientes" role="group" aria-label="Clientes encontrados">
              {encontrados.slice(0, MAX).map((c) => (
                <button key={c.id} type="button" onClick={() => onElegir({ id: c.id, nombre: c.nombre })}><span>{c.nombre}</span><span>{c.telefono}</span></button>
              ))}
              {encontrados.length === 0 && <p style={{ margin: 10 }}>No hay ningún cliente así.</p>}
              {encontrados.length > MAX && <p style={{ margin: 10 }}>Hay {encontrados.length - MAX} más. Seguí escribiendo.</p>}
            </div>
          )}
        </>
      )}
      {visible && <div className="alert-danger" role="alert">{visible}</div>}
    </div>
  );
}
