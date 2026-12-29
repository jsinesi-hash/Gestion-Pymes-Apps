import { useEffect, useState, type ComponentProps } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import { ConfirmarVentaModal, SupervisorAuthModal, aCentavos, formatPesos, traducirError, useCajaActiva, useToast } from '@core/ui';
import { CONSUMIDOR_FINAL_ID } from '../../../common/clientes';
import { fechaCorta, minutosAHora } from '../../../common/horarios';
import type { MedioCaja } from '../../../common/senas';
import { calcularCuenta } from '../../../common/venta';
import { useCarga } from '../../hooks/useCarga';
import { ClientePicker } from '../agenda/ClientePicker';
import { MedioSelect } from '../agenda/SenasTurno';
import { precioTexto } from '../agenda/api';
import { cantidadTexto } from '../stock/api';
import { avisoSinStock, confirmarVenta, traerOpcionesVenta, traerTurno, type TurnoACobrar } from './api';
import { VentaTicket } from './VentaTicket';

type Pagos = Parameters<ComponentProps<typeof ConfirmarVentaModal>['onConfirmar']>[0];
type Creds = { nombre_usuario: string; password: string };
type Linea = {
  key: number; nombre: string; detalle: string;
  /** `null` = a confirmar: se escribe acá. */
  precio_centavos: number | null;
  /** Quién hizo el servicio. */
  empleado_id: string | null;
  escrito: string; cantidad: string; descuento: string;
  pedido: { tipo: 'servicio'; turno_servicio_id: string } | { tipo: 'servicio'; servicio_id: string; empleado_id: string } | { tipo: 'articulo'; articulo_id: string };
};

const CONSUMIDOR_FINAL = { id: CONSUMIDOR_FINAL_ID, nombre: 'Consumidor Final' };

type Propina = { key: number; empleado_id: string; monto: string; medio: MedioCaja };

let ultima = 0;
const nueva = (l: Pick<Linea, 'nombre' | 'detalle' | 'precio_centavos' | 'empleado_id' | 'pedido'>): Linea => ({ ...l, key: ++ultima, escrito: '', cantidad: '1', descuento: '' });

/** Vacío vale `vacio`; lo que no es un número, `null`. */
function numero(texto: string, vacio: number | null): number | null {
  if (!texto.trim()) return vacio;
  const n = Number(texto.replace(',', '.'));
  return Number.isFinite(n) ? n : null;
}
const porcentaje = (texto: string) => {
  const n = numero(texto, 0);
  return n != null && n >= 0 && n <= 100 ? n : null;
};

/** Lo que vale la línea, o `null` si le falta algo. */
function valores(l: Linea) {
  const precio_centavos = l.precio_centavos ?? aCentavos(l.escrito) ?? 0;
  const cantidad = numero(l.cantidad, null);
  const descuento_pct = porcentaje(l.descuento);
  // Un precio mal escrito es NaN y tampoco pasa.
  if (!(precio_centavos > 0) || cantidad == null || cantidad <= 0 || descuento_pct == null) return null;
  return { precio_centavos, cantidad, descuento_pct };
}

/** Cobra un turno (`?turno=`), productos sueltos o las dos cosas juntas. */
export function CobrarView() {
  const { caja, isLoading } = useCajaActiva();
  const toast = useToast();
  const navigate = useNavigate();
  const [params, setParams] = useSearchParams();
  const turnoId = params.get('turno');
  const { datos: opciones, error: errorOpciones, recargar } = useCarga(traerOpcionesVenta);

  const [turno, setTurno] = useState<TurnoACobrar | null>(null);
  const [cliente, setCliente] = useState<{ id: string; nombre: string } | null>(CONSUMIDOR_FINAL);
  const [lineas, setLineas] = useState<Linea[]>([]);
  const [descuentoGlobal, setDescuentoGlobal] = useState('');
  const [propinas, setPropinas] = useState<Propina[]>([]);
  const [usarAFavor, setUsarAFavor] = useState(true);
  const [servicioId, setServicioId] = useState('');
  const [cobrando, setCobrando] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [limite, setLimite] = useState<Pagos | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [ventaId, setVentaId] = useState<string | null>(null);
  /** Una venta ya hecha, abierta para ver, imprimir o anular. */
  const [viendo, setViendo] = useState<string | null>(null);

  function limpiar() {
    setTurno(null); setCliente(CONSUMIDOR_FINAL); setLineas([]); setDescuentoGlobal(''); setPropinas([]); setUsarAFavor(true); setServicioId(''); setError(null);
  }

  useEffect(() => {
    let vivo = true;
    limpiar();
    if (!turnoId) return;
    traerTurno(turnoId).then((t) => {
      if (!vivo) return;
      setTurno(t);
      setCliente({ id: t.cliente_id, nombre: t.cliente_nombre });
      setLineas(t.servicios.map((s) => nueva({
        nombre: s.descripcion, detalle: s.empleado_nombre, empleado_id: s.empleado_id, precio_centavos: s.precio_centavos, pedido: { tipo: 'servicio', turno_servicio_id: s.turno_servicio_id },
      })));
    }, (e) => { if (vivo) setError(traducirError(e).mensaje); });
    return () => { vivo = false; };
  }, [turnoId]);

  if (isLoading || caja === undefined) return null;
  if (caja === null) {
    return (
      <div style={{ display: 'grid', placeItems: 'center', gap: 12, padding: 24 }}>
        <p>Para cobrar necesitás una caja abierta.</p>
        <Link className="btn-primary" to="/caja">Abrir caja</Link>
      </div>
    );
  }
  const cajaId = caja.id;

  const cambiar = (key: number, cambio: Partial<Linea>) => setLineas((ls) => ls.map((l) => (l.key === key ? { ...l, ...cambio } : l)));
  const agregar = (l: Linea) => { setError(null); setLineas((ls) => [...ls, l]); };

  function agregarServicio(empleado_id: string) {
    const s = opciones?.servicios.find((x) => x.id === servicioId);
    const e = opciones?.empleados.find((x) => x.id === empleado_id);
    const hace = s?.hacen.find((h) => h.empleado_id === empleado_id);
    if (!s || !e || !hace) return;
    agregar(nueva({ nombre: s.nombre, detalle: `${e.nombre} ${e.apellido}`, empleado_id, precio_centavos: hace.precio_centavos, pedido: { tipo: 'servicio', servicio_id: s.id, empleado_id } }));
    setServicioId('');
  }
  function agregarArticulo(id: string) {
    const x = opciones?.articulos.find((y) => y.id === id);
    if (x) agregar(nueva({ nombre: x.nombre, detalle: `Hay ${cantidadTexto(x.stock)} ${x.unidad}`, empleado_id: null, precio_centavos: x.precio_centavos, pedido: { tipo: 'articulo', articulo_id: x.id } }));
  }

  const vistas = lineas.map((l) => ({ l, v: valores(l) }));
  const listas = vistas.flatMap(({ v }) => (v ? [v] : []));
  const global = porcentaje(descuentoGlobal);
  const cuenta = calcularCuenta(listas, global ?? 0);
  const aFavor = opciones?.a_favor.find((x) => x.cliente_id === cliente?.id)?.monto_centavos ?? 0;
  const sena_centavos = Math.min(cuenta.total_centavos, (turno?.sena_centavos ?? 0) + (usarAFavor ? aFavor : 0));
  const aCobrar = cuenta.total_centavos - sena_centavos;
  const importes = propinas.map((p) => aCentavos(p.monto) ?? 0);
  const totalPropinas = importes.reduce((suma, n) => suma + (n > 0 ? n : 0), 0);
  const cambiarPropina = (key: number, cambio: Partial<Propina>) => setPropinas((ps) => ps.map((p) => (p.key === key ? { ...p, ...cambio } : p)));
  const completa = propinas.every((p, i) => p.empleado_id && importes[i]! > 0) && lineas.length > 0 && listas.length === lineas.length && global != null && cliente != null;
  const quienes = opciones?.servicios.find((s) => s.id === servicioId)?.hacen ?? [];

  async function confirmar(pagos: Pagos, supervisor?: Creds) {
    const { id, sin_stock } = await confirmarVenta({
      caja_id: cajaId, cliente_id: cliente!.id, ...(turno ? { turno_id: turno.id } : {}), descuento_global_pct: global, total_centavos: cuenta.total_centavos, pagos,
      sena_centavos, usar_a_favor: usarAFavor && aFavor > 0,
      propinas: propinas.map((p, i) => ({ empleado_id: p.empleado_id, monto_centavos: importes[i]!, medio: p.medio })),
      lineas: lineas.map((l, i) => ({
        ...l.pedido, descuento_pct: listas[i]!.descuento_pct,
        ...(l.pedido.tipo === 'articulo' ? { cantidad: listas[i]!.cantidad } : {}),
        ...(l.precio_centavos == null ? { precio_centavos: listas[i]!.precio_centavos } : {}),
      })),
      ...(supervisor ? { supervisor_credenciales: supervisor } : {}),
    });
    setCobrando(false); setLimite(null); setError(null);
    if (sin_stock.length > 0) toast.info(avisoSinStock(sin_stock));
    setVentaId(id);
  }

  async function cobrar(pagos: Pagos) {
    setOcupado(true); setError(null);
    try {
      await confirmar(pagos);
    } catch (e) {
      setCobrando(false);
      if (e instanceof Error && e.message.includes('LIMITE_CREDITO_EXCEDIDO')) setLimite(pagos);
      else setError(traducirError(e).mensaje);
    } finally {
      setOcupado(false);
    }
  }

  function cerrarTicket() {
    setVentaId(null);
    if (turno) { navigate('/agenda'); return; }
    limpiar();
    void recargar();
  }

  const visible = error ?? errorOpciones;
  return (
    <div className="panel" style={{ padding: 16, display: 'grid', gap: 16, overflow: 'auto' }}>
      {turno ? (
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          <span><strong>{turno.cliente_nombre}</strong> · turno del {fechaCorta(turno.fecha)} a las {minutosAHora(turno.inicio_min)}</span>
          <button type="button" className="btn-secondary btn-sm" onClick={() => setParams({})}>Cobrar otra cosa</button>
        </div>
      ) : (
        <>
          {opciones && opciones.por_cobrar.length > 0 && lineas.length === 0 && (
            <div role="group" aria-label="Turnos sin cobrar">
              <p style={{ margin: '0 0 8px' }}>Atendidos sin cobrar</p>
              <div style={{ display: 'flex', gap: 8, flexWrap: 'wrap', maxHeight: 140, overflow: 'auto' }}>
                {opciones.por_cobrar.map((t) => (
                  <button key={t.id} type="button" className="btn-secondary" onClick={() => setParams({ turno: t.id })}>{t.cliente_nombre} · {fechaCorta(t.fecha)} {minutosAHora(t.inicio_min)}</button>
                ))}
              </div>
            </div>
          )}
          <ClientePicker elegido={cliente} onElegir={setCliente} />
        </>
      )}

      {opciones && (
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', alignItems: 'end' }}>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="cob-producto">Agregar producto</label>
            <select id="cob-producto" className="input" value="" onChange={(e) => agregarArticulo(e.target.value)}>
              <option value="">{opciones.articulos.length > 0 ? 'Elegí un producto' : 'No hay productos a la venta'}</option>
              {opciones.articulos.map((x) => <option key={x.id} value={x.id} disabled={x.stock <= 0}>{x.nombre} · {precioTexto(x.precio_centavos)}{x.stock <= 0 ? ' · sin stock' : ''}</option>)}
            </select>
          </div>
          <div className="field" style={{ margin: 0 }}>
            <label htmlFor="cob-servicio">Agregar servicio</label>
            <select id="cob-servicio" className="input" value={servicioId} onChange={(e) => setServicioId(e.target.value)}>
              <option value="">Elegí un servicio</option>
              {opciones.servicios.filter((s) => s.hacen.length > 0).map((s) => <option key={s.id} value={s.id}>{s.nombre}</option>)}
            </select>
          </div>
          {servicioId && (
            <div className="field" style={{ margin: 0 }}>
              <label htmlFor="cob-empleado">¿Quién lo hizo?</label>
              <select id="cob-empleado" className="input" value="" onChange={(e) => agregarServicio(e.target.value)}>
                <option value="">Elegí un empleado</option>
                {quienes.map((h) => {
                  const e = opciones.empleados.find((x) => x.id === h.empleado_id)!;
                  return <option key={e.id} value={e.id}>{e.nombre} {e.apellido} · {precioTexto(h.precio_centavos)}</option>;
                })}
              </select>
            </div>
          )}
        </div>
      )}

      {lineas.length > 0 && (
        <div className="table-wrap">
          <table>
            <thead><tr><th>Qué</th><th>Precio</th><th>Cantidad</th><th>Descuento %</th><th>Subtotal</th><th aria-label="Quitar" /></tr></thead>
            <tbody>
              {vistas.map(({ l, v }) => (
                <tr key={l.key}>
                  <td>{l.nombre}<div style={{ color: 'var(--ink-2)' }}>{l.detalle}</div></td>
                  <td>
                    {l.precio_centavos != null ? precioTexto(l.precio_centavos)
                      : <input className="input" style={{ width: 120 }} inputMode="decimal" aria-label={`Precio de ${l.nombre}`} placeholder="Poné el precio" value={l.escrito} onChange={(e) => cambiar(l.key, { escrito: e.target.value })} />}
                  </td>
                  <td>{l.pedido.tipo === 'articulo' ? <input className="input" style={{ width: 80 }} inputMode="decimal" aria-label={`Cantidad de ${l.nombre}`} value={l.cantidad} onChange={(e) => cambiar(l.key, { cantidad: e.target.value })} /> : 1}</td>
                  <td><input className="input" style={{ width: 80 }} inputMode="decimal" aria-label={`Descuento de ${l.nombre}`} placeholder="0" value={l.descuento} onChange={(e) => cambiar(l.key, { descuento: e.target.value })} /></td>
                  <td className="num">{v ? `$ ${formatPesos(calcularCuenta([v], 0).subtotal_centavos)}` : '—'}</td>
                  <td>{!('turno_servicio_id' in l.pedido) && <button type="button" className="btn-secondary btn-sm" aria-label={`Quitar ${l.nombre}`} onClick={() => setLineas((ls) => ls.filter((x) => x.key !== l.key))}>×</button>}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {lineas.length > 0 && opciones && (
        <div role="group" aria-label="Propinas" style={{ display: 'grid', gap: 8 }}>
          {propinas.map((p) => (
            <div key={p.key} style={{ display: 'flex', gap: 8, alignItems: 'center', flexWrap: 'wrap' }}>
              <span>Propina para</span>
              <select className="input" aria-label="Para quién es la propina" value={p.empleado_id} onChange={(e) => cambiarPropina(p.key, { empleado_id: e.target.value })}>
                <option value="">Elegí un empleado</option>
                {opciones.empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre} {e.apellido}</option>)}
              </select>
              <input className="input" style={{ width: 120 }} inputMode="decimal" aria-label="Importe de la propina" placeholder="Importe" value={p.monto} onChange={(e) => cambiarPropina(p.key, { monto: e.target.value })} />
              <MedioSelect aria-label="Medio de la propina" value={p.medio} onChange={(medio) => cambiarPropina(p.key, { medio })} />
              <button type="button" className="btn-secondary btn-sm" aria-label="Quitar propina" onClick={() => setPropinas((ps) => ps.filter((x) => x.key !== p.key))}>×</button>
            </div>
          ))}
          <div><button type="button" className="btn-secondary btn-sm" onClick={() => setPropinas((ps) => [...ps, { key: ++ultima, empleado_id: lineas.find((l) => l.empleado_id)?.empleado_id ?? '', monto: '', medio: 'efectivo' }])}>+ Propina</button></div>
        </div>
      )}

      {visible && <div className="alert-danger" role="alert">{visible}</div>}

      <div style={{ display: 'flex', gap: 16, alignItems: 'center', justifyContent: 'flex-end', flexWrap: 'wrap' }}>
        <label htmlFor="cob-global">Descuento general %</label>
        <input id="cob-global" className="input" style={{ width: 80 }} inputMode="decimal" placeholder="0" value={descuentoGlobal} onChange={(e) => setDescuentoGlobal(e.target.value)} />
        {aFavor > 0 && (
          <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <input type="checkbox" checked={usarAFavor} onChange={(e) => setUsarAFavor(e.target.checked)} /> Usar $ {formatPesos(aFavor)} a favor
          </label>
        )}
        <div style={{ textAlign: 'right' }}>
          <strong style={{ fontSize: 20 }}>Total $ {formatPesos(cuenta.total_centavos)}</strong>
          {sena_centavos > 0 && <div>Seña $ {formatPesos(sena_centavos)} · Falta cobrar $ {formatPesos(aCobrar)}</div>}
          {totalPropinas > 0 && <div>Aparte, propina $ {formatPesos(totalPropinas)}</div>}
        </div>
        <button type="button" className="btn-primary" disabled={!completa || ocupado} style={completa ? undefined : { opacity: 0.5 }} onClick={() => { setError(null); if (sena_centavos > 0 && aCobrar === 0) void cobrar([]); else setCobrando(true); }}>Cobrar</button>
      </div>

      {!turno && opciones && opciones.ultimas.length > 0 && (
        <details>
          <summary style={{ cursor: 'pointer' }}>Últimas ventas ({opciones.ultimas.length})</summary>
          <div className="table-wrap">
            <table>
              <thead><tr><th>Número</th><th>Hora</th><th>Cliente</th><th>Total</th><th aria-label="Ver" /></tr></thead>
              <tbody>
                {opciones.ultimas.map((v) => (
                  <tr key={v.id}>
                    <td>{v.numero_interno}{v.anulada && ' · Anulada'}</td>
                    <td>{new Date(v.fecha).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })}</td>
                    <td>{v.cliente_nombre}</td>
                    <td className="num">$ {formatPesos(v.total_centavos)}</td>
                    <td><button type="button" className="btn-secondary btn-sm" aria-label={`Ver ${v.numero_interno}`} onClick={() => setViendo(v.id)}>Ver</button></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </details>
      )}

      {cobrando && (
        <ConfirmarVentaModal
          totales={{ totalCentavos: aCobrar }} etiquetaTotal="A cobrar" formaPagoDefault="efectivo" loading={ocupado}
          habilitaCcc={opciones?.con_cuenta_corriente.includes(cliente?.id ?? '') ?? false}
          onConfirmar={cobrar} onVolver={() => setCobrando(false)}
        />
      )}
      {limite && <SupervisorAuthModal onConfirm={(creds) => confirmar(limite, creds)} onCancel={() => setLimite(null)} />}
      {viendo && <VentaTicket ventaId={viendo} textoCerrar="Cerrar" onClose={() => { setViendo(null); void recargar(); }} />}
      {ventaId && <VentaTicket ventaId={ventaId} textoCerrar={turno ? 'Volver a la agenda' : 'Nueva venta'} onClose={cerrarTicket} />}
    </div>
  );
}
