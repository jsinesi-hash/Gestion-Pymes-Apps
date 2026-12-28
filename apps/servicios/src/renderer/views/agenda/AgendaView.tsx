import { useCallback, useEffect, useState } from 'react';
import { Navigate } from 'react-router-dom';
import { traducirError, useAuth, useToast } from '@core/ui';
import { semanaDe } from '../../../common/agenda';
import { DIAS, diaSemana, esFecha, fechaCorta, fechaDe, minutosAHora, sumarDias } from '../../../common/horarios';
import { liberaAgenda } from '../../../common/turnos';
import { useCarga } from '../../hooks/useCarga';
import { guardarTurno, listarOpciones, traerAgenda, type ServicioDeTurno, type Turno } from './api';
import { Grilla, type Columna } from './Grilla';
import { TurnoDetalle } from './TurnoDetalle';
import { TurnoModal, type Inicial } from './TurnoModal';
import './agenda.css';

type Abierto = { que: 'nuevo'; inicial: Inicial } | { que: 'ver' | 'editar'; id: string };

export function AgendaView() {
  const { can } = useAuth();
  // Es la pantalla de inicio de todos: quien no maneja turnos va a la suya.
  return can('turno.gestionar') ? <Agenda verTodos={can('turno.ver_todos')} /> : <Navigate to="/config/mi-cuenta" replace />;
}

function Agenda({ verTodos }: Readonly<{ verTodos: boolean }>) {
  const toast = useToast();
  const [ahora, setAhora] = useState(() => new Date());
  const [fecha, setFecha] = useState(() => fechaDe(new Date()));
  const [vista, setVista] = useState<'dia' | 'semana'>('dia');
  const [empleadoElegido, setEmpleadoElegido] = useState('');
  const [verCancelados, setVerCancelados] = useState(false);
  const [abierto, setAbierto] = useState<Abierto | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    const reloj = setInterval(() => setAhora(new Date()), 60_000);
    return () => clearInterval(reloj);
  }, []);

  const fechas = vista === 'dia' ? [fecha] : semanaDe(fecha);
  const [desde, hasta] = [fechas[0]!, fechas.at(-1)!];
  const opciones = useCarga(listarOpciones);
  const { datos, error: errorCarga, recargar } = useCarga(useCallback(() => traerAgenda(desde, hasta), [desde, hasta]));

  const todos = datos?.turnos ?? [];
  const turnos = todos.filter((t) => verCancelados || !liberaAgenda(t.estado));
  const empleados = opciones.datos?.empleados ?? [];
  const dia = (f: string) => datos?.dias.find((d) => d.fecha === f);
  const feriado = dia(fecha)?.feriado;
  const deSemana = empleados.find((e) => e.id === empleadoElegido) ?? empleados[0];

  let columnas: Columna[];
  if (vista === 'dia') {
    // Alguien dado de baja que atendió ese día también tiene su columna.
    const deBaja = new Map(turnos.filter((t) => t.fecha === fecha).flatMap((t) => t.servicios)
      .filter((s) => !empleados.some((e) => e.id === s.empleado_id)).map((s) => [s.empleado_id, s]));
    columnas = [
      ...empleados.map((e) => ({ id: e.id, titulo: `${e.nombre} ${e.apellido}`, color: e.color })),
      ...(opciones.datos ? [...deBaja.values()].map((s) => ({ id: s.empleado_id, titulo: `${s.empleado_nombre} (de baja)`, color: s.empleado_color })) : []),
    ].map(({ id, ...e }) => ({ ...e, clave: id, empleado_id: id, fecha, dia: dia(fecha) }));
  } else {
    columnas = !deSemana ? [] : fechas.map((f) => ({
      clave: f, fecha: f, empleado_id: deSemana.id, titulo: `${DIAS[diaSemana(f)]!.slice(0, 3)} ${fechaCorta(f).slice(0, 5)}`,
      detalle: dia(f)?.feriado?.descripcion, dia: dia(f),
    }));
  }

  const nuevo = (inicial: Partial<Inicial> = {}) => setAbierto({
    que: 'nuevo', inicial: { fecha, inicio_min: null, empleado_id: vista === 'semana' ? deSemana?.id ?? null : null, ...inicial },
  });

  async function mover(t: Turno, servicio: ServicioDeTurno, c: Columna, inicio: number) {
    setError(null);
    try {
      const movido = await guardarTurno({
        id: t.id, cliente_id: t.cliente_id, fecha: c.fecha, observaciones: t.observaciones ?? '',
        // Los servicios van uno detrás del otro: mover uno corre todo el turno.
        inicio_min: Math.max(0, inicio - (servicio.inicio_min - t.inicio_min)),
        servicios: t.servicios.map((s) => ({
          id: s.id, servicio_id: s.servicio_id, empleado_id: s.id === servicio.id ? c.empleado_id : s.empleado_id, recurso_id: null,
        })),
      });
      if (movido) toast.success(`${t.cliente_nombre}: ${c.titulo}, ${minutosAHora(inicio)}`);
      await recargar();
    } catch (e) {
      setError(traducirError(e).mensaje);
    }
  }

  const elegido = abierto && abierto.que !== 'nuevo' ? todos.find((t) => t.id === abierto.id) : undefined;
  const cerrar = () => setAbierto(null);
  const visible = error ?? errorCarga ?? opciones.error;
  const paso = vista === 'dia' ? 1 : 7;

  return (
    <div className="panel agenda">
      <div className="toolbar">
        <button className="btn-secondary btn-sm" aria-label={vista === 'dia' ? 'Día anterior' : 'Semana anterior'} onClick={() => setFecha(sumarDias(fecha, -paso))}>‹</button>
        <button className="btn-secondary btn-sm" onClick={() => setFecha(fechaDe(new Date()))}>Hoy</button>
        <button className="btn-secondary btn-sm" aria-label={vista === 'dia' ? 'Día siguiente' : 'Semana siguiente'} onClick={() => setFecha(sumarDias(fecha, paso))}>›</button>
        <input className="input" type="date" aria-label="Fecha" value={fecha} style={{ width: 150 }} onChange={(e) => { if (esFecha(e.target.value)) setFecha(e.target.value); }} />
        <strong>{vista === 'dia' ? DIAS[diaSemana(fecha)] : `${fechaCorta(desde).slice(0, 5)} al ${fechaCorta(hasta)}`}</strong>
        <div role="group" aria-label="Vista" style={{ display: 'flex', gap: 4 }}>
          <button className={vista === 'dia' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} aria-pressed={vista === 'dia'} onClick={() => setVista('dia')}>Día</button>
          <button className={vista === 'semana' ? 'btn-primary btn-sm' : 'btn-secondary btn-sm'} aria-pressed={vista === 'semana'} onClick={() => setVista('semana')}>Semana</button>
        </div>
        {vista === 'semana' && empleados.length > 1 && (
          <select className="input" aria-label="Empleado" value={deSemana?.id} style={{ width: 180 }} onChange={(e) => setEmpleadoElegido(e.target.value)}>
            {empleados.map((e) => <option key={e.id} value={e.id}>{e.nombre} {e.apellido}</option>)}
          </select>
        )}
        <label style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
          <input type="checkbox" checked={verCancelados} onChange={(e) => setVerCancelados(e.target.checked)} /> Ver cancelados
        </label>
        <button className="btn-primary" style={{ marginLeft: 'auto' }} disabled={empleados.length === 0} onClick={() => nuevo()}>+ Nuevo turno</button>
      </div>
      {visible && <div className="alert-danger" role="alert">{visible}</div>}
      {vista === 'dia' && feriado && <div className="alert-info">{feriado.descripcion}: {feriado.atiende ? 'feriado con atención' : 'feriado, cerrado'}.</div>}
      {opciones.datos && empleados.length === 0 && (
        <p style={{ textAlign: 'center', padding: '2rem', color: 'var(--ink-2)' }}>
          {verTodos
            ? 'Todavía no hay empleados. Cargalos en Equipo → Empleados, con su horario y los servicios que hacen.'
            : 'Tu usuario no está unido a ningún empleado. Pedile a quien administra que lo elija en Equipo → Empleados.'}
        </p>
      )}
      {columnas.length > 0 && datos && (
        <Grilla
          columnas={columnas} turnos={turnos} ahora={ahora} onMover={mover} onAbrir={(t) => setAbierto({ que: 'ver', id: t.id })}
          onHueco={(c, inicio_min) => nuevo({ fecha: c.fecha, inicio_min, empleado_id: empleados.some((e) => e.id === c.empleado_id) ? c.empleado_id : null })}
        />
      )}
      {abierto?.que === 'nuevo' && opciones.datos && <TurnoModal turno={null} inicial={abierto.inicial} opciones={opciones.datos} onClose={cerrar} onGuardado={recargar} />}
      {abierto?.que === 'editar' && elegido && opciones.datos && (
        <TurnoModal turno={elegido} inicial={{ fecha: elegido.fecha, inicio_min: elegido.inicio_min, empleado_id: null }} opciones={opciones.datos} onClose={cerrar} onGuardado={recargar} />
      )}
      {abierto?.que === 'ver' && elegido && <TurnoDetalle turno={elegido} onClose={cerrar} onEditar={() => setAbierto({ que: 'editar', id: elegido.id })} onCambio={recargar} />}
    </div>
  );
}
