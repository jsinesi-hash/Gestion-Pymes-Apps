import { useCallback, useState } from 'react';
import { bridge, ExportarButton, formatPesos } from '@core/ui';
import { EXPORT_AGENDA, EXPORT_INGRESOS, enHoras, ocupacionPct, type FilaIngreso, type Ingresos, type ReporteAgenda } from '../../../common/reportes';
import { useCarga } from '../../hooks/useCarga';
import { esteMes, PeriodoCampos, type Periodo } from '../comisiones/PeriodoCampos';

const NUMERO = { textAlign: 'right', whiteSpace: 'nowrap' } as const;
const PESTANAS = [['ingresos', 'Ingresos'], ['agenda', 'Ocupación y ausencias']] as const;

export function ReportesView() {
  const [pestana, setPestana] = useState<(typeof PESTANAS)[number][0]>('ingresos');
  const [periodo, setPeriodo] = useState(esteMes);
  return (
    <div className="panel" style={{ flex: 1 }}>
      <div className="toolbar">
        <div role="tablist" aria-label="Reportes" style={{ display: 'flex', gap: 8 }}>
          {PESTANAS.map(([p, nombre]) => (
            <button key={p} type="button" role="tab" aria-selected={pestana === p} className={pestana === p ? 'btn-primary' : 'btn-secondary'} onClick={() => setPestana(p)}>{nombre}</button>
          ))}
        </div>
        <div className="ml-auto" />
        <PeriodoCampos periodo={periodo} onChange={setPeriodo} />
      </div>
      {pestana === 'ingresos' ? <IngresosTab periodo={periodo} /> : <AgendaTab periodo={periodo} />}
    </div>
  );
}

function useReporte<T>(cual: 'ingresos' | 'agenda', periodo: Periodo) {
  return useCarga(useCallback((): Promise<T> => bridge().reporte[cual](periodo), [cual, periodo]));
}

function Titulo({ texto, children }: Readonly<{ texto: string; children: React.ReactNode }>) {
  return <div className="toolbar"><strong>{texto}</strong><div className="ml-auto" />{children}</div>;
}

function IngresosTab({ periodo }: Readonly<{ periodo: Periodo }>) {
  const { datos, error } = useReporte<Ingresos>('ingresos', periodo);
  if (error) return <div className="alert-danger" role="alert">{error}</div>;
  if (!datos) return <p style={{ padding: '1rem', opacity: 0.6 }}>Cargando…</p>;
  const tablas = [['servicios', 'Por servicio', 'Servicio'], ['empleados', 'Por empleado', 'Empleado'], ['productos', 'Productos vendidos', 'Producto']] as const;
  return (
    <>
      <p style={{ margin: 0, padding: '16px var(--pad) 0', fontSize: 18 }}>
        <strong>$ {formatPesos(datos.total_centavos)}</strong> en {datos.ventas === 1 ? 'una venta' : `${datos.ventas} ventas`}
      </p>
      {tablas.map(([clave, titulo, que]) => (
        <section key={clave} aria-label={titulo}>
          <Titulo texto={titulo}><ExportarButton definicion={EXPORT_INGRESOS[clave]} filtrosActivos={periodo} /></Titulo>
          <Tabla filas={datos[clave]} que={que} />
        </section>
      ))}
      <p style={{ margin: 0, padding: 'var(--pad)', color: 'var(--ink-2)' }}>
        Con los descuentos aplicados. No incluye ventas anuladas ni propinas. «Por empleado» suma solo servicios.
      </p>
    </>
  );
}

function Tabla({ filas, que }: Readonly<{ filas: readonly FilaIngreso[]; que: string }>) {
  return (
    <div className="table-wrap">
      <table>
        <thead><tr><th>{que}</th><th style={NUMERO}>Cantidad</th><th style={NUMERO}>Importe</th></tr></thead>
        <tbody>
          {filas.length === 0 && <Vacia columnas={3} />}
          {filas.map((f) => (
            <tr key={f.id}><td>{f.nombre}</td><td style={NUMERO}>{f.cantidad.toLocaleString('es-AR')}</td><td style={NUMERO}>$ {formatPesos(f.importe_centavos)}</td></tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

const Vacia = ({ columnas }: Readonly<{ columnas: number }>) => (
  <tr><td colSpan={columnas} style={{ textAlign: 'center', padding: '1rem', opacity: 0.6 }}>Nada en esas fechas.</td></tr>
);

function AgendaTab({ periodo }: Readonly<{ periodo: Periodo }>) {
  const { datos, error } = useReporte<ReporteAgenda>('agenda', periodo);
  if (error) return <div className="alert-danger" role="alert">{error}</div>;
  if (!datos) return <p style={{ padding: '1rem', opacity: 0.6 }}>Cargando…</p>;
  return (
    <>
      <section aria-label="Por empleado">
        <Titulo texto="Por empleado"><ExportarButton definicion={EXPORT_AGENDA} filtrosActivos={periodo} /></Titulo>
        <div className="table-wrap">
          <table>
            <thead>
              <tr><th>Empleado</th>{['Atendidos', 'Sin finalizar', 'No vinieron', 'Cancelados', 'Ocupación'].map((t) => <th key={t} style={NUMERO}>{t}</th>)}</tr>
            </thead>
            <tbody>
              {datos.empleados.length === 0 && <Vacia columnas={6} />}
              {datos.empleados.map((f) => {
                const pct = ocupacionPct(f);
                return (
                  <tr key={f.empleado_id}>
                    <td>{f.nombre}</td>
                    <td style={NUMERO}>{f.atendidos}</td><td style={NUMERO}>{f.pendientes}</td><td style={NUMERO}>{f.ausentes}</td><td style={NUMERO}>{f.cancelados}</td>
                    <td style={NUMERO}>{pct === null ? 'Sin horario' : `${pct} %`}<br /><small>{enHoras(f.ocupado_min)} de {enHoras(f.disponible_min)} h</small></td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>
      <section aria-label="Quiénes faltaron">
        <Titulo texto="Quiénes faltaron">{null}</Titulo>
        <div className="table-wrap">
          <table>
            <thead><tr><th>Cliente</th><th style={NUMERO}>Turnos a los que no vino</th></tr></thead>
            <tbody>
              {datos.faltaron.length === 0 && <Vacia columnas={2} />}
              {datos.faltaron.map((x) => <tr key={x.cliente_id}><td>{x.nombre}</td><td style={NUMERO}>{x.turnos}</td></tr>)}
            </tbody>
          </table>
        </div>
      </section>
      <p style={{ margin: 0, padding: 'var(--pad)', color: 'var(--ink-2)' }}>
        La ocupación compara las horas con turnos contra el horario de cada uno, sin feriados ni ausencias. Se calcula con el horario que tiene cargado hoy.
      </p>
    </>
  );
}
