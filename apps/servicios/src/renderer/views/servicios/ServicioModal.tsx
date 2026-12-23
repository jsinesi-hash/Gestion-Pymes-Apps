import { useState, type FormEvent } from 'react';
import { aCentavos, bridge, formatPesos, Modal, traducirError, useToast } from '@core/ui';
import { duracionTexto, duracionTotal, revisarTramos, type Tramo } from '../../../common/servicios';
import { useCarga } from '../../hooks/useCarga';
import { TIPOS_RECURSO } from '../equipo/api';
import { listarCategorias, listarImpuestos, type Servicio } from './api';

/** Lo que se está tipeando: los minutos como texto, porque el campo pasa por vacío. */
type Parte = { clave: number; minutos: string; ocupa_empleado: boolean; ocupa_recurso: boolean };
let proxima = 0;
const parte = (minutos: string, ocupa_empleado = true, ocupa_recurso = true): Parte => ({ clave: proxima++, minutos, ocupa_empleado, ocupa_recurso });

export function ServicioModal({ servicio, onClose, onGuardado }: Readonly<{
  servicio: Servicio | null;
  onClose: () => void;
  onGuardado: () => Promise<void>;
}>) {
  const toast = useToast();
  const categorias = useCarga(listarCategorias);
  const impuestos = useCarga(listarImpuestos);
  const [nombre, setNombre] = useState(servicio?.nombre ?? '');
  const [categoriaId, setCategoriaId] = useState(servicio?.categoria_id ?? '');
  const [aConfirmar, setAConfirmar] = useState(servicio?.precio_a_confirmar ?? false);
  const [precio, setPrecio] = useState(servicio && !servicio.precio_a_confirmar ? formatPesos(servicio.precio_centavos) : '');
  const [impuestoElegido, setImpuestoElegido] = useState(servicio?.impuesto_id ?? '');
  const [recurso, setRecurso] = useState<string>(servicio?.tipo_recurso ?? '');
  const [partes, setPartes] = useState<Parte[]>(() => (servicio
    // Sin recurso, ninguna parte lo ocupa: si después se elige uno, arranca ocupado en todas.
    ? servicio.tramos.map((t) => parte(String(t.minutos), t.ocupa_empleado, servicio.tipo_recurso ? t.ocupa_recurso : true))
    : [parte('60')]));
  const [guardando, setGuardando] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const impuestoId = impuestoElegido || (impuestos.datos?.find((i) => i.predeterminado) ?? impuestos.datos?.[0])?.id || '';
  const variasPartes = partes.length > 1;
  // Con una sola parte no se pregunta nada: atiende el empleado y, si hay recurso, se usa.
  const tramos: Tramo[] = partes.map((p) => ({
    minutos: Number(p.minutos),
    ocupa_empleado: !variasPartes || p.ocupa_empleado,
    ocupa_recurso: recurso !== '' && (!variasPartes || p.ocupa_recurso),
  }));
  const cambiar = (clave: number, cambio: Partial<Parte>) => setPartes((v) => v.map((p) => (p.clave === clave ? { ...p, ...cambio } : p)));
  const incompleto = !nombre.trim() || !impuestoId || (!aConfirmar && !precio.trim()) || partes.some((p) => p.minutos === '');

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    if (incompleto) return;
    setError(null);
    const centavos = aConfirmar ? 0 : aCentavos(precio);
    if (centavos == null || Number.isNaN(centavos)) { setError('Escribí el precio como 25.000 o 25.000,50.'); return; }
    const problema = revisarTramos(tramos, recurso !== '');
    if (problema) { setError(traducirError(new Error(problema)).mensaje); return; }
    setGuardando(true);
    try {
      await bridge().servicio.guardar({
        ...(servicio ? { id: servicio.id } : {}),
        nombre, categoria_id: categoriaId || null, precio_centavos: centavos, precio_a_confirmar: aConfirmar,
        impuesto_id: impuestoId, tipo_recurso: recurso || null, tramos,
      });
      toast.success(servicio ? 'Servicio actualizado' : 'Servicio creado');
      await onGuardado();
      onClose();
    } catch (err) {
      setError(traducirError(err).mensaje);
      setGuardando(false);
    }
  }

  const visible = error ?? categorias.error ?? impuestos.error;
  return (
    <Modal titulo={servicio ? 'Editar servicio' : 'Nuevo servicio'} ancho={600} onClose={onClose} bloqueado={guardando} as="form" onSubmit={handleSubmit}>
      <div className="modal-body">
        <div className="field">
          <label htmlFor="ser-nombre">Nombre *</label>
          <input id="ser-nombre" className="input" value={nombre} maxLength={100} autoFocus onChange={(e) => setNombre(e.target.value)} />
        </div>
        <div className="field">
          <label htmlFor="ser-categoria">Categoría</label>
          <select id="ser-categoria" className="input" value={categoriaId} onChange={(e) => setCategoriaId(e.target.value)}>
            <option value="">Sin categoría</option>
            {categoriaId && !categorias.datos && <option value={categoriaId}>{servicio?.categoria_nombre}</option>}
            {categorias.datos?.filter((c) => c.activo || c.id === servicio?.categoria_id).map((c) => <option key={c.id} value={c.id}>{c.nombre}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ser-precio">Precio, IVA incluido{!aConfirmar && ' *'}</label>
          <input id="ser-precio" className="input" inputMode="decimal" value={aConfirmar ? '' : precio} disabled={aConfirmar} placeholder={aConfirmar ? 'Se carga al cobrar' : '25.000'} onChange={(e) => setPrecio(e.target.value)} />
          <label style={{ display: 'flex', gap: 6, alignItems: 'center', marginTop: 6 }}>
            <input type="checkbox" checked={aConfirmar} onChange={(e) => setAConfirmar(e.target.checked)} /> Precio a confirmar
          </label>
        </div>
        <div className="field">
          <label htmlFor="ser-impuesto">Impuesto</label>
          <select id="ser-impuesto" className="input" value={impuestoId} onChange={(e) => setImpuestoElegido(e.target.value)}>
            {impuestos.datos?.map((i) => <option key={i.id} value={i.id}>{i.nombre}</option>)}
          </select>
        </div>
        <div className="field">
          <label htmlFor="ser-recurso">Qué ocupa</label>
          <select id="ser-recurso" className="input" value={recurso} onChange={(e) => setRecurso(e.target.value)}>
            <option value="">Ninguno</option>
            {Object.entries(TIPOS_RECURSO).map(([k, v]) => <option key={k} value={k}>{v}</option>)}
          </select>
        </div>
        <fieldset style={{ border: 0, padding: 0, margin: 0 }}>
          <legend>Duración{variasPartes && `: ${duracionTexto(duracionTotal(tramos))} en total`}</legend>
          {partes.map((p, i) => (
            <div key={p.clave} role="group" aria-label={`Parte ${i + 1}`} style={{ display: 'flex', gap: 10, alignItems: 'center', padding: '4px 0', flexWrap: 'wrap' }}>
              <input className="input" type="number" min={1} step={1} aria-label="Minutos" value={p.minutos} onChange={(e) => cambiar(p.clave, { minutos: e.target.value })} style={{ width: 90 }} />
              <span>minutos</span>
              {variasPartes && (
                <>
                  <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                    <input type="checkbox" checked={p.ocupa_empleado} onChange={(e) => cambiar(p.clave, { ocupa_empleado: e.target.checked })} /> Atiende el empleado
                  </label>
                  {recurso !== '' && (
                    <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
                      <input type="checkbox" checked={p.ocupa_recurso} onChange={(e) => cambiar(p.clave, { ocupa_recurso: e.target.checked })} /> Ocupa {TIPOS_RECURSO[recurso as keyof typeof TIPOS_RECURSO].toLowerCase()}
                    </label>
                  )}
                  <button type="button" className="btn-secondary btn-sm" aria-label="Quitar parte" onClick={() => setPartes((v) => v.filter((x) => x.clave !== p.clave))}>×</button>
                </>
              )}
            </div>
          ))}
          <button type="button" className="btn-secondary btn-sm" onClick={() => setPartes((v) => [...v, parte('15')])}>+ Agregar una parte</button>
          <p style={{ opacity: 0.7, margin: '6px 0 0' }}>Usá partes si hay una espera en la que el empleado puede atender a otra persona.</p>
        </fieldset>
        {visible && <div className="alert-danger" role="alert">{visible}</div>}
      </div>
      <div className="modal-footer">
        <button type="button" className="btn-secondary" onClick={onClose} disabled={guardando}>Cancelar</button>
        <button type="submit" className="btn-primary" disabled={incompleto || guardando}>{guardando ? 'Guardando…' : 'Guardar'}</button>
      </div>
    </Modal>
  );
}
