import { bridge, formatPesos, traducirError } from '@core/ui';
import type { Intervalo } from '../../../common/disponibilidad';
import type { EstadoSena, MedioCaja } from '../../../common/senas';
import type { Tramo } from '../../../common/servicios';
import { esEditable, type EstadoTurno } from '../../../common/turnos';
import type { Recurso } from '../equipo/api';

export type ServicioDeTurno = {
  id: string; servicio_id: string; descripcion: string; empleado_id: string; empleado_nombre: string; empleado_color: string;
  recurso_id: string | null; recurso_nombre: string | null; inicio_min: number; duracion_min: number; precio_centavos: number | null; tramos: Tramo[];
};
export type Turno = {
  id: string; cliente_id: string; cliente_nombre: string; cliente_telefono: string | null; fecha: string; inicio_min: number; fin_min: number;
  estado: EstadoTurno; origen: 'agenda' | 'sin_turno'; cobrado: boolean; observaciones: string | null; motivo_cancelacion: string | null;
  senas: { id: string; monto_centavos: number; medio: MedioCaja; estado: EstadoSena }[];
  servicios: ServicioDeTurno[]; servicios_ajenos: number;
};
export type Opciones = {
  empleados: { id: string; nombre: string; apellido: string; color: string }[];
  servicios: {
    id: string; nombre: string; categoria_nombre: string | null; tipo_recurso: Recurso['tipo'] | null;
    hacen: { empleado_id: string; precio_centavos: number | null; duracion_min: number }[];
  }[];
  recursos: Pick<Recurso, 'id' | 'nombre' | 'tipo'>[];
};
export type Dia = {
  fecha: string; feriado: { descripcion: string; atiende: boolean } | null;
  empleados: Record<string, { franjas: Intervalo[]; ausencias: Intervalo[] }>;
};
export type ClienteDeTurno = { id: string; nombre: string; telefono: string | null };

export type LineaPedida = { id?: string; servicio_id: string; empleado_id: string; recurso_id: string | null };
export type TurnoPedido = {
  id?: string; cliente_id: string; fecha: string; inicio_min: number; origen?: Turno['origen']; observaciones: string; servicios: LineaPedida[];
};

export const listarOpciones = (): Promise<Opciones> => bridge().turno.opciones();
export const listarClientes = (): Promise<ClienteDeTurno[]> => bridge().turno.clientes();
export type Recordatorio = { canal: 'whatsapp' | 'email'; estado: 'pendiente' | 'enviado' | 'fallido' | 'abierto'; fecha: Date };
export const traerRecordatorios = (turno_id: string): Promise<Recordatorio[]> => bridge().recordatorio.turno({ turno_id });
export async function traerAgenda(desde: string, hasta: string): Promise<{ turnos: Turno[]; dias: Dia[] }> {
  const [turnos, dias] = await Promise.all([bridge().turno.list({ desde, hasta }), bridge().turno.jornada({ desde, hasta })]);
  return { turnos, dias };
}

/** Uno con servicios de otro empleado que no se ven no se edita: guardarlo los borraría. */
export const sePuedeEditar = (t: Turno) => esEditable(t.estado) && !t.cobrado && t.servicios_ajenos === 0;

export const precioTexto = (centavos: number | null) => (centavos == null ? 'a confirmar' : `$ ${formatPesos(centavos)}`);

/** Guarda. Si no entra en la agenda, pregunta y lo guarda igual; `false` = prefirieron no hacerlo. */
export async function guardarTurno(pedido: TurnoPedido): Promise<boolean> {
  try {
    await bridge().turno.guardar(pedido);
  } catch (e) {
    if (!(e instanceof Error && e.message.includes('TURNO_SUPERPUESTO'))) throw e;
    if (!globalThis.confirm(`${traducirError(e).mensaje}\n\n¿Guardarlo igual? Va a quedar registrado.`)) return false;
    await bridge().turno.guardar({ ...pedido, confirmar_superposicion: true });
  }
  return true;
}
