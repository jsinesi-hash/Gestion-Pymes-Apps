import { useRef, useState, type CSSProperties, type DragEvent, type MouseEvent } from 'react';
import { enCarriles, rangoVisible } from '../../../common/agenda';
import { PASO_MIN, type Intervalo } from '../../../common/disponibilidad';
import { fechaDe, minutosAHora } from '../../../common/horarios';
import { NOMBRE_ESTADO } from '../../../common/turnos';
import { sePuedeEditar, type Dia, type ServicioDeTurno, type Turno } from './api';

/** Una columna: un empleado en un día. */
export type Columna = { clave: string; fecha: string; empleado_id: string; titulo: string; detalle?: string | undefined; color?: string; dia: Dia | undefined };
type Bloque = Intervalo & { turno: Turno; servicio: ServicioDeTurno };

/** Alto de un minuto: 15 minutos son 20 px, lo justo para leer un renglón. */
const PX = 4 / 3;
const alPaso = (min: number, redondeo: (x: number) => number) => Math.max(0, redondeo(min / PASO_MIN) * PASO_MIN);

export function Grilla({ columnas, turnos, ahora, onHueco, onAbrir, onMover }: Readonly<{
  columnas: readonly Columna[];
  turnos: readonly Turno[];
  ahora: Date;
  onHueco: (columna: Columna, inicio_min: number) => void;
  onAbrir: (turno: Turno) => void;
  /** `inicio_min` es el del servicio que se arrastró, no el del turno. */
  onMover: (turno: Turno, servicio: ServicioDeTurno, columna: Columna, inicio_min: number) => void;
}>) {
  /** Qué se arrastra y a cuántos minutos de su comienzo se lo agarró. */
  const arrastre = useRef<{ bloque: Bloque; agarre: number } | null>(null);
  const [destino, setDestino] = useState<{ clave: string; inicio: number } | null>(null);

  const bloques = turnos.flatMap((turno) => turno.servicios.map((servicio): Bloque => ({
    turno, servicio, desde_min: servicio.inicio_min, hasta_min: servicio.inicio_min + servicio.duracion_min,
  })));
  const deColumna = (c: Columna) => bloques.filter((b) => b.turno.fecha === c.fecha && b.servicio.empleado_id === c.empleado_id);
  const jornada = (c: Columna) => c.dia?.empleados[c.empleado_id];
  const cerrado = (c: Columna) => c.dia?.feriado?.atiende === false;

  const { desde_min, hasta_min } = rangoVisible(columnas.flatMap((c) => [...(cerrado(c) ? [] : jornada(c)?.franjas ?? []), ...deColumna(c)]));
  const alto = (hasta_min - desde_min) * PX;
  const horas = Array.from({ length: (hasta_min - desde_min) / 60 + 1 }, (_, i) => desde_min + i * 60);
  const lugar = (r: Intervalo): CSSProperties => {
    const desde = Math.max(r.desde_min, desde_min);
    return { top: (desde - desde_min) * PX, height: Math.max(0, Math.min(r.hasta_min, hasta_min) - desde) * PX };
  };
  const minutoEn = (e: MouseEvent<HTMLElement>) => desde_min + (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX;
  const inicioAlSoltar = (e: MouseEvent<HTMLElement>) => alPaso(minutoEn(e) - arrastre.current!.agarre, Math.round);
  const terminar = () => { arrastre.current = null; setDestino(null); };

  function alPasar(e: DragEvent<HTMLElement>, c: Columna) {
    if (!arrastre.current) return;
    e.preventDefault();
    const inicio = inicioAlSoltar(e);
    if (destino?.clave !== c.clave || destino.inicio !== inicio) setDestino({ clave: c.clave, inicio });
  }

  function alSoltar(e: DragEvent<HTMLElement>, c: Columna) {
    if (!arrastre.current) return;
    e.preventDefault();
    const { turno, servicio } = arrastre.current.bloque;
    const inicio = inicioAlSoltar(e);
    terminar();
    if (turno.fecha === c.fecha && servicio.empleado_id === c.empleado_id && servicio.inicio_min === inicio) return;
    onMover(turno, servicio, c, inicio);
  }

  const minutoAhora = ahora.getHours() * 60 + ahora.getMinutes();
  const hayLinea = (c: Columna) => c.fecha === fechaDe(ahora) && minutoAhora >= desde_min && minutoAhora <= hasta_min;

  return (
    <div className="agenda-marco">
      <div className="agenda-grilla" style={{ gridTemplateColumns: `56px repeat(${columnas.length}, minmax(150px, 1fr))` }}>
        <div className="agenda-cabeza agenda-esquina" />
        {columnas.map((c) => (
          <div key={c.clave} className="agenda-cabeza">
            {c.color && <span className="punto" aria-hidden="true" style={{ background: c.color }} />}
            {c.titulo}
            {c.detalle && <small>{c.detalle}</small>}
          </div>
        ))}
        <div className="agenda-horas" style={{ height: alto }}>
          {horas.map((m) => <span key={m} style={{ top: (m - desde_min) * PX }}>{minutosAHora(m)}</span>)}
        </div>
        {columnas.map((c) => (
          // El click en un hueco es un atajo de mouse: con teclado se usa «+ Nuevo turno».
          <div
            key={c.clave} className="agenda-columna" role="group" aria-label={`${c.titulo}, agenda`} style={{ height: alto }}
            onClick={(e) => onHueco(c, alPaso(minutoEn(e), Math.floor))}
            onDragOver={(e) => alPasar(e, c)} onDrop={(e) => alSoltar(e, c)}
          >
            {!cerrado(c) && jornada(c)?.franjas.map((f) => <div key={f.desde_min} className="agenda-abierto" style={lugar(f)} />)}
            {jornada(c)?.ausencias.map((a, i) => <div key={i} className="agenda-ausente" style={lugar(a)}>Ausente</div>)}
            <div className="agenda-rayas" style={{ backgroundImage: `linear-gradient(to bottom, var(--line) 1px, transparent 1px)`, backgroundSize: `100% ${30 * PX}px` }} />
            {enCarriles(deColumna(c)).map(({ bloque, carril, carriles }) => {
              const { turno, servicio } = bloque;
              const hora = minutosAHora(servicio.inicio_min);
              let desde = 0;
              return (
                <button
                  key={servicio.id} type="button" className={`agenda-turno es-${turno.estado}`} draggable={sePuedeEditar(turno)}
                  aria-label={`${hora} ${turno.cliente_nombre}, ${servicio.descripcion}, ${NOMBRE_ESTADO[turno.estado]}`}
                  title={`${hora} ${turno.cliente_nombre}\n${servicio.descripcion}\n${NOMBRE_ESTADO[turno.estado]}`}
                  style={{
                    ...lugar(bloque), left: `calc(${(100 * carril) / carriles}% + 2px)`, width: `calc(${100 / carriles}% - 4px)`,
                    '--color-turno': servicio.empleado_color,
                  } as CSSProperties}
                  onClick={(e) => { e.stopPropagation(); onAbrir(turno); }}
                  onDragStart={(e) => {
                    e.dataTransfer.effectAllowed = 'move';
                    e.dataTransfer.setData('text/plain', turno.id);
                    arrastre.current = { bloque, agarre: (e.clientY - e.currentTarget.getBoundingClientRect().top) / PX };
                  }}
                  onDragEnd={terminar}
                >
                  {servicio.tramos.map((t, i) => {
                    const top = desde * PX;
                    desde += t.minutos;
                    return !t.ocupa_empleado && <i key={i} className="espera" aria-hidden="true" style={{ top, height: t.minutos * PX }} />;
                  })}
                  <strong>{hora} {turno.cliente_nombre}</strong>
                  <span>{servicio.descripcion}{turno.cobrado && ' · Cobrado'}</span>
                  <span>{NOMBRE_ESTADO[turno.estado]}</span>
                </button>
              );
            })}
            {destino?.clave === c.clave && arrastre.current && (
              <div className="agenda-destino" style={lugar({ desde_min: destino.inicio, hasta_min: destino.inicio + arrastre.current.bloque.servicio.duracion_min })}>
                {minutosAHora(destino.inicio)}
              </div>
            )}
            {hayLinea(c) && <div className="agenda-ahora" style={{ top: (minutoAhora - desde_min) * PX }} />}
          </div>
        ))}
      </div>
    </div>
  );
}
