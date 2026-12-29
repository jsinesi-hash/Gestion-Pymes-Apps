import { useState } from 'react';
import { bridge, traducirError, useAuth, useToast } from '@core/ui';
import { fechaCorta, fechaDe, minutosAHora, sumarDias } from '../../../common/horarios';
import { HORAS_ANTES, PLANTILLA_DE_FABRICA, armarMensaje } from '../../../common/recordatorios';
import { useCarga } from '../../hooks/useCarga';

type Ultimo = {
  clave: string; estado: 'pendiente' | 'enviado' | 'fallido'; fecha: Date; intentos: number; ultimo_error: string | null;
  cliente_nombre: string; turno_fecha: string; turno_inicio_min: number;
};
type Config = { encendido: boolean; horas: string; plantilla: string; hayCorreo: boolean; ultimos: Ultimo[] };

async function traer(): Promise<Config> {
  const leer = (clave: string): Promise<string | null> => bridge().parametros.get({ clave });
  const [encendido, horas, plantilla, smtp, ultimos] = await Promise.all([
    leer('recordatorios_email_habilitados'), leer('recordatorio_horas_antes'), leer('recordatorio_plantilla'), bridge().smtp.getConfig(), bridge().recordatorio.ultimos(),
  ]);
  return {
    encendido: encendido === 'true', horas: horas || String(HORAS_ANTES.fabrica), plantilla: plantilla || PLANTILLA_DE_FABRICA,
    hayCorreo: Boolean(smtp.host && smtp.from && smtp.user && smtp.tiene_password), ultimos,
  };
}

const ESTADO: Readonly<Record<Ultimo['estado'], string>> = { enviado: 'Enviado', pendiente: 'Se vuelve a intentar', fallido: 'No salió' };

const CUERPO = { display: 'grid', gap: 14, padding: '0 var(--pad) var(--pad)' } as const;

export function ConfigRecordatorios() {
  const { can } = useAuth();
  if (!can('config.fiscal')) return <div style={{ padding: '2rem', color: 'var(--danger)' }}>Sin acceso.</div>;
  return <Recordatorios />;
}

function Recordatorios() {
  const toast = useToast();
  const { datos, error: errorCarga, recargar } = useCarga(traer);
  const [cambios, setCambios] = useState<Partial<Config>>({});
  const [ocupado, setOcupado] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!datos) return errorCarga ? <div className="alert-danger" role="alert">{errorCarga}</div> : <p style={{ padding: '2rem', opacity: 0.6 }}>Cargando…</p>;
  const v = { ...datos, ...cambios };

  async function guardar(e: React.FormEvent) {
    e.preventDefault();
    const horas = Number(v.horas);
    if (!Number.isInteger(horas) || horas < HORAS_ANTES.min || horas > HORAS_ANTES.max) { setError(`Las horas van de ${HORAS_ANTES.min} a ${HORAS_ANTES.max}.`); return; }
    if (!v.plantilla.trim()) { setError('Escribí el mensaje.'); return; }
    setOcupado(true); setError(null);
    try {
      const poner = (clave: string, valor: string) => bridge().parametros.set({ clave, valor });
      await poner('recordatorio_plantilla', v.plantilla.trim());
      await poner('recordatorio_horas_antes', String(horas));
      await poner('recordatorios_email_habilitados', String(v.encendido));
      setCambios({});
      await recargar();
      toast.success('Recordatorios guardados');
    } catch (err) {
      setError(traducirError(err).mensaje);
    } finally {
      setOcupado(false);
    }
  }

  return (
    <div style={{ display: 'grid', gap: 16, maxWidth: 760 }}>
      <form className="card" onSubmit={guardar} noValidate>
        <div className="card-title">Mensaje</div>
        <div style={CUERPO}>
        <div className="field">
          <label htmlFor="rec-plantilla">Texto, para WhatsApp y para el email</label>
          <textarea id="rec-plantilla" className="input" rows={4} maxLength={600} value={v.plantilla} onChange={(e) => setCambios({ ...cambios, plantilla: e.target.value })} />
          <p style={{ margin: '4px 0 0', color: 'var(--ink-2)' }}>{'{nombre}, {fecha} y {hora}'} se completan solos. No pongas qué servicio se hace el cliente: otra persona puede leer el mensaje.</p>
        </div>
        <div aria-label="Ejemplo" role="note" className="alert-info">{armarMensaje(v.plantilla, { nombre: 'Laura', fecha: sumarDias(fechaDe(new Date()), 1), inicio_min: 630 })}</div>
        </div>

        <div className="card-title">Email automático</div>
        <div style={CUERPO}>
        <label style={{ display: 'flex', gap: 8, alignItems: 'center' }}>
          <input type="checkbox" checked={v.encendido} onChange={(e) => setCambios({ ...cambios, encendido: e.target.checked })} /> Mandar un email antes de cada turno a los clientes que tienen email cargado
        </label>
        <div className="field">
          <label htmlFor="rec-horas">Horas antes del turno</label>
          <input id="rec-horas" className="input" style={{ width: 100 }} inputMode="numeric" value={v.horas} onChange={(e) => setCambios({ ...cambios, horas: e.target.value })} />
        </div>
        {v.encendido && !v.hayCorreo && <div className="alert-warn" role="alert">Falta configurar el correo en Sistema → Email / SMTP. Hasta entonces no sale ninguno.</div>}
        <p style={{ margin: 0, color: 'var(--ink-2)' }}>Salen con la aplicación abierta y con internet. Un turno que se mueve se avisa de nuevo.</p>
        {error && <div className="alert-danger" role="alert">{error}</div>}
        <div><button type="submit" className="btn-primary" disabled={ocupado}>Guardar</button></div>
        </div>
      </form>

      <section className="card" aria-label="Últimos emails">
        <div className="card-title">Últimos emails</div>
        {v.ultimos.length === 0 ? <p style={{ margin: 0, padding: '0 var(--pad) var(--pad)', color: 'var(--ink-2)' }}>Todavía no salió ninguno.</p> : (
          <div className="table-wrap">
            <table>
              <thead><tr><th>Cliente</th><th>Turno</th><th>Estado</th></tr></thead>
              <tbody>
                {v.ultimos.map((x) => (
                  <tr key={x.clave}>
                    <td>{x.cliente_nombre}</td>
                    <td>{fechaCorta(x.turno_fecha)} {minutosAHora(x.turno_inicio_min)}</td>
                    <td>{ESTADO[x.estado]}{x.ultimo_error && <div style={{ fontSize: 12, color: 'var(--ink-3)' }}>{x.ultimo_error}</div>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </div>
  );
}
