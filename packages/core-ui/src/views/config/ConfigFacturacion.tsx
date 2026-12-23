import { useCallback, useEffect, useState } from 'react';
import type { EmisorArca, EstadoArca, PruebaArca } from '@core/preload';
import type { FormatoFactura } from '@ferreteria/shared';
import { useAuth } from '../../auth/AuthContext';
import { bridge } from '../../bridge';
import { avisarFacturacion } from '../../hooks/useFacturacionHabilitada';
import { aCentavos } from '../../lib/importe';
import { traducirError } from '../../lib/errores';
import { QUE_HACER } from '../../lib/facturaArca';
import { rutearCampoError } from '../../lib/rutearCampoError';
import { AVISAR_CERTIFICADO_DIAS } from '../../shell/AvisoCertificado';

// ADR-162 (R2 PR3): Sistema → Facturación ARCA. Datos del negocio, punto de venta y certificado de esta caja, y la prueba de
// conexión. La clave privada se genera (o se importa) una vez y no vuelve a la pantalla.

const ayuda: React.CSSProperties = { fontSize: 12, color: 'var(--ink-3)', marginTop: 4 };
const panel: React.CSSProperties = { padding: '1rem', maxWidth: 640, display: 'flex', flexDirection: 'column', gap: 12 };
const boton: React.CSSProperties = { alignSelf: 'flex-start' };
const titulo: React.CSSProperties = { margin: 0, fontSize: '1rem', fontWeight: 700 };
const mono: React.CSSProperties = { fontFamily: 'monospace', fontSize: 12, width: '100%' };

const IDS: Record<string, string> = {
  cuit: 'f-cuit', razon_social: 'f-razon', domicilio_comercial: 'f-domicilio', condicion_iva: 'f-condicion', ingresos_brutos: 'f-iibb',
  inicio_actividades: 'f-inicio', monto_identificar_centavos: 'f-monto', punto_venta: 'f-pv', nombre: 'f-nombre', certPem: 'f-cert', keyPem: 'f-clave',
};

const fecha = (ms: number) => new Date(ms).toLocaleDateString('es-AR');
const enPesos = (centavos: number | null) => (centavos === null ? '' : (centavos / 100).toLocaleString('es-AR', { minimumFractionDigits: 2 }));


const PASOS: Record<PruebaArca['pasos'][number]['paso'], { nombre: string; ok: (m: string) => string; falta: string }> = {
  servidor: { nombre: 'Servidor de ARCA', ok: () => 'ARCA responde.', falta: 'Sin probar.' },
  ticket: { nombre: 'Certificado', ok: () => 'ARCA lo aceptó.', falta: 'Sin probar: falta el certificado o el CUIT.' },
  punto_venta: {
    nombre: 'Punto de venta',
    ok: (m) => (m === '0' ? 'Habilitado. Todavía no tiene facturas.' : `Habilitado. Última factura: ${m}.`),
    falta: 'Sin probar: falta el punto de venta, la condición frente al IVA o que ARCA acepte el certificado.',
  },
};

function ResultadoPrueba({ prueba }: { prueba: PruebaArca }) {
  const color = { ok: 'var(--ok)', error: 'var(--danger)', falta: 'var(--ink-3)' };
  const marca = { ok: '✓', error: '✕', falta: '–' };
  return (
    <>
      <ul aria-label="Resultado de la prueba" style={{ listStyle: 'none', margin: 0, padding: 0, fontSize: 13 }}>
        {prueba.pasos.map((p) => (
          <li key={p.paso} style={{ padding: '6px 0', borderTop: '1px solid var(--line)' }}>
            <strong><span aria-hidden style={{ color: color[p.estado] }}>{marca[p.estado]}</span> {PASOS[p.paso].nombre}:</strong>{' '}
            {p.estado === 'ok' ? PASOS[p.paso].ok(p.mensaje ?? '') : p.estado === 'falta' ? PASOS[p.paso].falta : QUE_HACER[p.categoria ?? ''] ?? 'Falló.'}
            {p.estado === 'error' && p.mensaje && <div style={ayuda}>Respuesta: {p.mensaje.replace(/^ARCA_/, '')}</div>}
          </li>
        ))}
      </ul>
      {prueba.puntos_venta && (
        <div style={ayuda}>
          {prueba.puntos_venta.length > 0 ? `Puntos de venta que informa ARCA: ${prueba.puntos_venta.join(', ')}.` : 'ARCA no informa puntos de venta para este CUIT.'}
        </div>
      )}
    </>
  );
}

/** Nombres de `EstadoArca.falta`. */
const FALTA: Record<string, string> = {
  cuit: 'CUIT', razon_social: 'razón social', domicilio_comercial: 'domicilio comercial', condicion_iva: 'condición frente al IVA',
  ingresos_brutos: 'Ingresos Brutos', inicio_actividades: 'inicio de actividades', monto_identificar_centavos: 'importe para identificar al comprador', punto_venta: 'punto de venta', certificado: 'certificado vigente',
};

type Seccion = 'ambiente' | 'encender' | 'emisor' | 'caja' | 'pedido' | 'certificado' | 'probar';

/** Texto que se pega o se lee de un archivo; el archivo no sale de esta PC. */
function CampoPem(p: { id: string; etiqueta: string; valor: string; cambiar: (v: string) => void; error?: string | undefined }) {
  return (
    <div className="field">
      <label htmlFor={p.id}>{p.etiqueta}</label>
      <textarea id={p.id} className="input" style={mono} rows={4} value={p.valor} spellCheck={false} aria-invalid={!!p.error}
        onChange={(e) => p.cambiar(e.target.value)} placeholder="Pegá el texto o elegí el archivo" />
      <input type="file" aria-label={`Archivo: ${p.etiqueta}`} style={{ marginTop: 4, fontSize: 12 }}
        onChange={(e) => { const f = e.target.files?.[0]; if (f) void f.text().then(p.cambiar); }} />
      {p.error && <span className="field-error">{p.error}</span>}
    </div>
  );
}

export function ConfigFacturacion() {
  const { can } = useAuth();
  const acceso = can('config.fiscal');
  const [estado, setEstado] = useState<EstadoArca | null>(null);
  const [form, setForm] = useState<EmisorArca | null>(null);
  const [monto, setMonto] = useState('');
  const [pv, setPv] = useState('');
  const [formato, setFormato] = useState<FormatoFactura>('rollo');
  const [nombre, setNombre] = useState('');
  const [cert, setCert] = useState('');
  const [clave, setClave] = useState('');
  const [importar, setImportar] = useState(false);
  const [prueba, setPrueba] = useState<PruebaArca | null>(null);
  const [msg, setMsg] = useState<string | null>(null);
  /** Sección de la última acción: su resultado se muestra ahí, junto al botón. */
  const [seccion, setSeccion] = useState('');
  const [err, setErr] = useState<{ campo?: string; mensaje: string } | null>(null);
  const [ocupado, setOcupado] = useState<string | null>(null);

  const cargar = useCallback(async () => {
    try {
      const e: EstadoArca = await bridge().arca.estado();
      setEstado(e); setForm(e.emisor); setMonto(enPesos(e.emisor.monto_identificar_centavos)); setPv(e.punto_venta ? String(e.punto_venta) : ''); setFormato(e.formato);
    } catch (e) { setErr({ mensaje: traducirError(e).mensaje }); }
  }, []);
  useEffect(() => { if (acceso) void cargar(); }, [acceso, cargar]);

  if (!acceso) return <div style={{ padding: '2rem', color: 'var(--danger)' }}>Sin acceso.</div>;
  if (!estado || !form) return err ? <div className="alert-danger" role="alert">{err.mensaje}</div> : <div style={{ padding: '2rem', opacity: 0.5 }}>Cargando...</div>;

  async function accion(cual: Seccion, fn: () => Promise<EstadoArca | null>, listo?: string) {
    setErr(null); setMsg(null); setSeccion(cual); setOcupado(cual);
    try {
      const e = await fn();
      if (e) { setEstado(e); setPrueba(null); if (listo) setMsg(listo); }
    } catch (e) { setErr(rutearCampoError(e, IDS)); } finally { setOcupado(null); }
  }

  const guardarEmisor = (ev: React.FormEvent) => { ev.preventDefault(); void accion('emisor', async () => {
    const centavos = aCentavos(monto);
    if (Number.isNaN(centavos)) throw new Error('VALIDATION:monto_identificar_centavos:TIPO');
    const e: EstadoArca = await bridge().arca.guardarEmisor({ ...form, monto_identificar_centavos: centavos });
    setForm(e.emisor); setMonto(enPesos(e.emisor.monto_identificar_centavos));
    return e;
  }, 'Datos del negocio guardados.'); };

  const guardarCaja = (ev: React.FormEvent) => { ev.preventDefault(); void accion('caja',
    () => bridge().arca.guardarCaja({ punto_venta: Number(pv), formato }), 'Datos de esta caja guardados.'); };

  const generar = () => {
    setImportar(false); setClave('');
    const reemplazar = !!estado.pedido;
    if (reemplazar && !window.confirm('Ya hay un pedido esperando su certificado.\n\nSi generás otro, el certificado que ARCA emita para el anterior no va a servir. ¿Seguir?')) return;
    void accion('pedido', () => bridge().arca.generarPedido({ nombre, ...(reemplazar ? { reemplazar } : {}) }), 'Pedido generado. Subilo a ARCA para obtener el certificado.');
  };

  const cargarCertificado = (ev: React.FormEvent) => { ev.preventDefault(); void accion('certificado', async () => {
    const datos = { certPem: cert, ...(importar ? { keyPem: clave } : {}) };
    let e: EstadoArca;
    try {
      e = await bridge().arca.cargarCertificado(datos);
    } catch (error) {
      const otro = /CERTIFICADO_DE_OTRO_CUIT:(\d*)/.exec(error instanceof Error ? error.message : '');
      if (!otro) throw error;
      if (!window.confirm(`El certificado es del CUIT ${otro[1] || '(no informado)'} y el del negocio es ${estado.emisor.cuit || '(sin cargar)'}.\n\nSirve solo si en ARCA ese CUIT está autorizado a facturar por el negocio. ¿Cargarlo igual?`)) return null;
      e = await bridge().arca.cargarCertificado({ ...datos, aceptarOtroCuit: true });
    }
    setCert(''); setClave(''); setImportar(false);
    return e;
  }, 'Certificado cargado. Probá la conexión.'); };

  const probar = () => void accion('probar', async () => { setPrueba(null); setPrueba(await bridge().arca.probar()); return null; });

  const cambiarAmbiente = () => {
    const aProduccion = estado.ambiente === 'homologacion';
    if (!window.confirm(aProduccion
      ? 'Vas a conectar esta caja a ARCA en producción.\n\nLas facturas que salgan desde que enciendas la facturación tienen validez fiscal y no se pueden borrar: se corrigen con una nota de crédito. Hace falta otro certificado, sacado en ARCA para producción.\n\n¿Seguir?'
      : 'Vas a volver al ambiente de pruebas.\n\nLas facturas que salgan de esta caja dejan de tener validez fiscal. ¿Seguir?')) return;
    void accion('ambiente', async () => {
      const e = await bridge().arca.cambiarAmbiente({ ambiente: aProduccion ? 'produccion' : 'homologacion' });
      avisarFacturacion(false);
      return e;
    }, 'Ambiente cambiado. La facturación quedó apagada: revisá el certificado y el punto de venta, probá la conexión y encendela.');
  };

  const encender = () => {
    const encendida = !estado.habilitada;
    void accion('encender', async () => { const e = await bridge().arca.encender({ encendida }); avisarFacturacion(encendida); return e; }, encendida ? 'Esta caja factura desde la próxima venta.' : 'Las próximas ventas salen solo con ticket interno.');
  };

  const de = (campo: string) => (err?.campo === campo ? err.mensaje : undefined);
  const texto = (campo: keyof EmisorArca, etiqueta: string, extra: React.InputHTMLAttributes<HTMLInputElement> = {}, nota?: string) => (
    <div className="field">
      <label htmlFor={IDS[campo]}>{etiqueta}</label>
      <input id={IDS[campo]} className="input" value={form[campo] ?? ''} aria-invalid={!!de(campo)} {...extra}
        onChange={(e) => setForm({ ...form, [campo]: e.target.value })} />
      {de(campo) && <span className="field-error">{de(campo)}</span>}
      {nota && <div style={ayuda}>{nota}</div>}
    </div>
  );
  const resultado = (cual: Seccion) => seccion === cual && (
    <>
      {msg && <div className="alert-ok" role="status">{msg}</div>}
      {err && !err.campo && <div className="alert-danger" role="alert">{err.mensaje}</div>}
    </>
  );
  const c = estado.certificado;
  const emisorListo = !!estado.emisor.cuit && !!estado.emisor.razon_social;
  const produccion = estado.ambiente === 'produccion';
  const puedeCargar = importar || !!estado.pedido || !!c;

  return (
    <div className="flex-col gap-4">
      <h2 style={{ margin: 0, fontSize: '1.1rem', fontWeight: 700 }}>Facturación ARCA</h2>
      <div className={produccion ? 'alert-ok' : 'alert-warn'}>
        {produccion ? 'Conectada a ARCA en producción. Las facturas que salgan de acá tienen validez fiscal.'
          : `${estado.simulador ? 'Conectada al simulador local de ARCA (desarrollo).' : 'Conectada al ambiente de pruebas de ARCA (homologación).'} Las facturas que salgan de acá no tienen validez fiscal.`}
      </div>
      {!estado.simulador && (
        <button type="button" className="btn-secondary" style={boton} onClick={cambiarAmbiente} disabled={ocupado !== null}>
          {produccion ? 'Volver a pruebas' : 'Pasar a producción'}
        </button>
      )}
      {resultado('ambiente')}

      <section className="panel" style={panel} aria-label="Facturar las ventas">
        <h3 style={titulo}>Facturar las ventas de esta caja</h3>
        <p style={{ ...ayuda, margin: 0 }}>
          {estado.habilitada
            ? 'Encendido. Cada venta pide su factura al confirmarse. Si ARCA no responde, la venta se cobra igual y la factura se pide después.'
            : 'Apagado. Las ventas salen con ticket interno.'}
        </p>
        {estado.pendientes > 0 && <p style={{ ...ayuda, margin: 0 }}>Facturas pendientes: {estado.pendientes}. Se siguen pidiendo aunque lo apagues.</p>}
        {!estado.habilitada && estado.falta.length > 0 && <p style={{ ...ayuda, margin: 0 }}>Para encenderlo falta: {estado.falta.map((f) => FALTA[f] ?? f).join(', ')}.</p>}
        <button type="button" className={estado.habilitada ? 'btn-secondary' : 'btn-primary'} style={boton} onClick={encender} disabled={ocupado !== null || (!estado.habilitada && estado.falta.length > 0)}>
          {estado.habilitada ? 'Dejar de facturar' : 'Empezar a facturar'}
        </button>
        {resultado('encender')}
      </section>

      <form onSubmit={guardarEmisor} className="panel" style={panel}>
        <h3 style={titulo}>Datos del negocio</h3>
        <p style={{ ...ayuda, margin: 0 }}>Salen en cada factura y son los mismos en todas las cajas. Copialos de la constancia de inscripción.</p>
        {texto('cuit', 'CUIT', { inputMode: 'numeric', placeholder: '30-71234567-1' })}
        {texto('razon_social', 'Razón social', { maxLength: 200 })}
        {texto('domicilio_comercial', 'Domicilio comercial', { maxLength: 200 })}
        <div className="field">
          <label htmlFor="f-condicion">Condición frente al IVA</label>
          <select id="f-condicion" className="input" value={form.condicion_iva} aria-invalid={!!de('condicion_iva')} onChange={(e) => setForm({ ...form, condicion_iva: e.target.value })}>
            <option value="">Elegir…</option>
            {['Responsable Inscripto', 'Monotributo', 'Exento'].map((o) => <option key={o}>{o}</option>)}
          </select>
          {de('condicion_iva') && <span className="field-error">Elegí la condición frente al IVA.</span>}
        </div>
        {texto('ingresos_brutos', 'Ingresos Brutos', { maxLength: 40 }, 'Número de inscripción. Si no estás inscripto, escribí «No contribuyente».')}
        {texto('inicio_actividades', 'Inicio de actividades', { type: 'date' })}
        <div className="field">
          <label htmlFor="f-monto">Identificar al comprador desde ($)</label>
          <input id="f-monto" className="input" inputMode="decimal" value={monto} aria-invalid={!!de('monto_identificar_centavos')} onChange={(e) => setMonto(e.target.value)} />
          {de('monto_identificar_centavos') && <span className="field-error">{de('monto_identificar_centavos')}</span>}
          <div style={ayuda}>Importe desde el que ARCA exige el documento del consumidor final. Cambia por resolución: pedíselo a tu contador.</div>
        </div>
        <button type="submit" className="btn-primary" style={boton} disabled={ocupado !== null}>Guardar datos del negocio</button>
        {resultado('emisor')}
      </form>

      <form onSubmit={guardarCaja} className="panel" style={panel}>
        <h3 style={titulo}>Punto de venta e impresión de esta caja</h3>
        <div className="field">
          <label htmlFor="f-pv">Punto de venta</label>
          <input id="f-pv" className="input" type="number" min={1} max={99999} value={pv} aria-invalid={!!de('punto_venta')} onChange={(e) => setPv(e.target.value)} style={{ maxWidth: 140 }} />
          {de('punto_venta') && <span className="field-error">{de('punto_venta')}</span>}
          <div style={ayuda}>Tiene que estar dado de alta en ARCA para web services. Cada caja lleva el suyo: dos cajas con el mismo número se pisan la numeración.</div>
        </div>
        <div className="field">
          <label htmlFor="f-formato">Papel de las facturas</label>
          <select id="f-formato" className="input" value={formato} onChange={(e) => setFormato(e.target.value as FormatoFactura)} style={{ maxWidth: 240 }}>
            <option value="rollo">Rollo de 80 mm</option>
            <option value="a4">Hoja A4</option>
          </select>
        </div>
        <button type="submit" className="btn-primary" style={boton} disabled={ocupado !== null}>Guardar datos de esta caja</button>
        {resultado('caja')}
      </form>

      <section className="panel" style={panel} aria-label="Certificado de esta caja">
        <h3 style={titulo}>Certificado de esta caja</h3>
        {estado.certificado_ilegible && (
          <div className="alert-danger" role="alert">El certificado guardado no se puede leer en esta PC o con este usuario de Windows. Generá un pedido nuevo.</div>
        )}
        {c && (
          <>
            {c.dias <= AVISAR_CERTIFICADO_DIAS && (
              <div className={c.dias > 0 ? 'alert-warn' : 'alert-danger'} role="alert">
                El certificado {c.dias > 0 ? `vence en ${c.dias} ${c.dias === 1 ? 'día' : 'días'}` : 'está vencido'}. Generá un pedido nuevo: el actual sigue en uso hasta que cargues el otro.
              </div>
            )}
            <dl style={{ display: 'grid', gridTemplateColumns: '110px 1fr', gap: '4px 8px', fontSize: 13, margin: 0 }}>
              <dt>Nombre</dt><dd style={{ margin: 0 }}>{c.nombre || '—'}</dd>
              <dt>CUIT</dt><dd style={{ margin: 0 }}>{c.cuit ?? '—'}{c.cuit !== estado.emisor.cuit && ' (distinto del CUIT del negocio)'}</dd>
              <dt>Vence</dt><dd style={{ margin: 0 }}>{fecha(c.vence)}</dd>
            </dl>
          </>
        )}

        <h4 style={{ margin: 0, fontSize: 14 }}>1. Generar el pedido</h4>
        <p style={{ ...ayuda, margin: 0 }}>
          Crea la clave privada en esta PC, donde queda cifrada, y el pedido para subir a ARCA. La clave no se muestra ni entra en los backups.
        </p>
        <div className="field">
          <label htmlFor="f-nombre">Nombre de esta caja en ARCA</label>
          <input id="f-nombre" className="input" value={nombre} maxLength={64} placeholder="caja1" aria-invalid={!!de('nombre')} onChange={(e) => setNombre(e.target.value)} style={{ maxWidth: 240 }} />
          {de('nombre') && <span className="field-error">{de('nombre')}</span>}
          <div style={ayuda}>Solo letras y números, sin espacios.</div>
        </div>
        <button type="button" className="btn-secondary" style={boton} onClick={generar} disabled={ocupado !== null || !emisorListo}>
          {ocupado === 'pedido' ? 'Generando...' : estado.pedido ? 'Generar otro pedido' : 'Generar pedido'}
        </button>
        {resultado('pedido')}
        {!emisorListo && <div style={ayuda}>Primero guardá el CUIT y la razón social.</div>}
        {estado.pedido && (
          <div className="field">
            <label htmlFor="f-csr">Pedido de certificado</label>
            <textarea id="f-csr" className="input" style={mono} rows={6} readOnly value={estado.pedido.csrPem} onFocus={(e) => e.target.select()} />
            <div style={{ display: 'flex', gap: 8, marginTop: 4 }}>
              <button type="button" className="btn-secondary" onClick={() => { setSeccion('pedido'); setErr(null); void navigator.clipboard.writeText(estado.pedido!.csrPem).then(() => setMsg('Pedido copiado.'), () => setErr({ mensaje: 'No se pudo copiar. Seleccioná el texto y usá Ctrl+C.' })); }}>Copiar</button>
              <a className="btn-secondary" download="pedido-arca.csr" href={`data:application/pkcs10;charset=utf-8,${encodeURIComponent(estado.pedido.csrPem)}`}>Guardar archivo</a>
            </div>
          </div>
        )}

        {resultado('certificado')}
        <form onSubmit={cargarCertificado} style={{ display: 'flex', flexDirection: 'column', gap: 12, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
          <h4 style={{ margin: 0, fontSize: 14 }}>2. Cargar el certificado que dio ARCA</h4>
          <p style={{ ...ayuda, margin: 0 }}>
            {produccion
              ? 'Se saca con clave fiscal en «Administración de Certificados Digitales». Después, en el «Administrador de Relaciones», asociá el certificado al servicio «Facturación Electrónica».'
              : 'Se saca con clave fiscal en «WSASS - Autogestión Certificados Homologación». Ahí también hay que crear la autorización al servicio «wsfe».'}
          </p>
          {estado.pedido ? <p style={{ ...ayuda, margin: 0 }}>La clave privada ya está guardada en esta PC: solo hace falta el certificado.</p> : (
            <label style={{ fontSize: 13, display: 'block' }}>
              <input type="checkbox" checked={importar} onChange={(e) => { setImportar(e.target.checked); setClave(''); }} /> Ya tengo un certificado con su clave privada, hecho fuera de esta app
            </label>
          )}
          <CampoPem id="f-cert" etiqueta="Certificado" valor={cert} cambiar={setCert} error={de('certPem')} />
          {importar && <CampoPem id="f-clave" etiqueta="Clave privada" valor={clave} cambiar={setClave} error={de('keyPem')} />}
          <button type="submit" className="btn-primary" style={boton} disabled={ocupado !== null || !puedeCargar || !cert.trim() || (importar && !clave.trim())}>Cargar certificado</button>
          {!puedeCargar && <div style={ayuda}>Primero generá el pedido, o marcá que ya tenés el certificado con su clave.</div>}
        </form>
      </section>

      <section className="panel" style={panel} aria-label="Probar conexión">
        <h3 style={titulo}>Probar conexión</h3>
        <button type="button" className="btn-secondary" style={boton} onClick={probar} disabled={ocupado !== null}>{ocupado === 'probar' ? 'Probando...' : 'Probar conexión'}</button>
        <div style={ayuda}>No emite nada. Puede tardar hasta un minuto.</div>
        {resultado('probar')}
        {prueba && <ResultadoPrueba prueba={prueba} />}
      </section>
    </div>
  );
}
