import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { eq } from 'drizzle-orm';
import { clienteUpsertHandler, escribirParametro, sembrarImpuestosBase, setSession } from '@core/main';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import * as schema from '../../db/schema';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { empleadoGuardarHandler } from '../equipo';
import { crearAvisador, recordatorioTurnoHandler, recordatorioUltimosHandler, recordatorioWhatsappHandler } from '../recordatorio';
import { turnoEstadoHandler, turnoGuardarHandler } from '../turnos';

let db: ReturnType<typeof setupDb>;
let servicio: string, ana: string, luz: string;
let ahora: Date;
const enviar = vi.fn();
const abrir = vi.fn();
const avisar = () => crearAvisador(db, { disponible: () => true, enviar }, () => ahora)();
const datosTurno = (x: Record<string, unknown> = {}) => ({
  cliente_id: luz, fecha: '2027-01-04', inicio_min: 600, origen: 'agenda', confirmar_superposicion: true, servicios: [{ servicio_id: servicio, empleado_id: ana }], ...x,
});
const turno = (x: Record<string, unknown> = {}) => turnoGuardarHandler(db, datosTurno(x)).id;
const whatsapp = (turno_id: string) => recordatorioWhatsappHandler(db, { turno_id }, abrir, ahora);
const dia = (d: number, hora = 10, min = 0) => new Date(2027, 0, d, hora, min);

beforeEach(() => {
  vi.resetAllMocks();
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  servicio = servicioGuardarHandler(db, {
    nombre: 'Peeling', categoria_id: null, precio_centavos: 100, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id,
    tipo_recurso: null, tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
  }).id;
  ana = empleadoGuardarHandler(db, { nombre: 'Ana', apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 0 }).id;
  empleadoGuardarServiciosHandler(db, { empleado_id: ana, servicios: [{ servicio_id: servicio, precio_centavos: null, duracion_pct: 100, comision_pct: null }] });
  luz = clienteUpsertHandler(db as never, {
    nombre: 'Luz', apellido: 'Paz', telefono: '0341 15 555-1234', email: 'luz@prueba.local', tipo_documento: 'DNI', numero_documento: '', condicion_fiscal: 'Consumidor Final',
  }).id;
  escribirParametro(db as never, 'recordatorios_email_habilitados', 'true');
  ahora = dia(3, 13);
});
afterEach(() => clearSession());

describe('email automático', () => {
  it('sale una vez, dentro de las horas elegidas, y no dice qué se va a hacer', async () => {
    turno({ observaciones: 'Piel sensible' });
    ahora = dia(3, 9);
    expect(await avisar()).toBe(0);
    ahora = dia(3, 10);
    expect(await avisar()).toBe(1);
    ahora = dia(3, 12);
    expect(await avisar()).toBe(0);
    expect(enviar).toHaveBeenCalledOnce();
    expect(enviar).toHaveBeenCalledWith({
      para: 'luz@prueba.local', asunto: 'Recordatorio de turno', texto: 'Hola Luz, te recordamos tu turno del lunes 04/01/2027 a las 10:00. Si no podés venir, avisanos.',
    });
    expect(JSON.stringify(enviar.mock.calls)).not.toMatch(/Peeling|sensible|Ana/);
  });

  it('si el turno se mueve, avisa el horario nuevo y nunca el viejo', async () => {
    const id = turno();
    const [linea] = db.select().from(schema.turno_servicio).all();
    const mover = (x: Record<string, unknown>) => turnoGuardarHandler(db, { ...datosTurno(x), id, servicios: [{ id: linea!.id, servicio_id: servicio, empleado_id: ana }] });
    mover({ inicio_min: 660 });
    await avisar();
    expect(enviar.mock.calls.map(([x]) => x.texto)).toEqual([expect.stringContaining('11:00')]);
    mover({ inicio_min: 720 });
    await avisar();
    expect(enviar.mock.calls.map(([x]) => x.texto)).toEqual([expect.stringContaining('11:00'), expect.stringContaining('12:00')]);
  });

  it('mira cómo está el turno justo antes de mandar cada uno', async () => {
    turno();
    const segundo = turno({ inicio_min: 720 });
    enviar.mockImplementationOnce(async () => { turnoEstadoHandler(db, { id: segundo, estado: 'cancelado' }); });
    expect(await avisar()).toBe(1);
  });

  it('no avisa turnos que pasaron, cancelados o de clientes sin email', async () => {
    turno({ fecha: '2027-01-03', inicio_min: 600 });
    turnoEstadoHandler(db, { id: turno(), estado: 'cancelado' });
    db.update(schema.cliente).set({ email: null }).where(eq(schema.cliente.id, luz)).run();
    turno({ inicio_min: 720 });
    expect(await avisar()).toBe(0);
    expect(enviar).not.toHaveBeenCalled();
  });

  it('apagado no manda nada', async () => {
    turno();
    escribirParametro(db as never, 'recordatorios_email_habilitados', 'false');
    expect(await avisar()).toBe(0);
  });

  it('si falla espera cada vez más, y a la quinta abandona; los demás salen igual', async () => {
    turno();
    turno({ inicio_min: 720 });
    enviar.mockRejectedValueOnce(new Error('sin red'));
    expect(await avisar()).toBe(1);
    expect(await avisar()).toBe(0);
    enviar.mockRejectedValue(new Error('sin red'));
    for (let i = 0; i < 8; i++) {
      ahora = new Date(ahora.getTime() + 81 * 60_000);
      await avisar();
    }
    expect(enviar).toHaveBeenCalledTimes(6);
    expect(recordatorioUltimosHandler(db)).toContainEqual(expect.objectContaining({ estado: 'fallido', intentos: 5, ultimo_error: 'sin red', cliente_nombre: 'Luz Paz', turno_inicio_min: 600 }));
  });

  it('dos vueltas a la vez no lo mandan dos veces', async () => {
    turno();
    const vuelta = crearAvisador(db, { disponible: () => true, enviar }, () => ahora);
    await Promise.all([vuelta(), vuelta()]);
    expect(enviar).toHaveBeenCalledOnce();
  });
});

describe('WhatsApp', () => {
  it('abre la conversación con el mensaje escrito y lo anota en el turno', async () => {
    const id = turno();
    escribirParametro(db as never, 'recordatorio_plantilla', '¡Hola {nombre}! & {hora}');
    await whatsapp(id);
    expect(abrir).toHaveBeenCalledWith(`https://wa.me/5493415551234?text=${encodeURIComponent('¡Hola Luz! & 10:00')}`);
    expect(recordatorioTurnoHandler(db, { turno_id: id })).toMatchObject([{ canal: 'whatsapp', estado: 'abierto' }]);
  });

  it('no abre si el turno ya pasó, el teléfono no sirve o es de otro empleado', async () => {
    const id = turno();
    ahora = dia(4, 10, 1);
    await expect(whatsapp(id)).rejects.toThrow('TURNO_SIN_RECORDATORIO');
    ahora = dia(3, 13);
    db.update(schema.cliente).set({ telefono: '555-1234' }).where(eq(schema.cliente.id, luz)).run();
    await expect(whatsapp(id)).rejects.toThrow('TELEFONO_SIN_CARACTERISTICA');
    setSession({ userId: 'otro', rolId: 'r', permisos: new Set(['turno.gestionar']) } as never, {} as never);
    await expect(whatsapp(id)).rejects.toThrow('FORBIDDEN');
    expect(() => recordatorioTurnoHandler(db, { turno_id: id })).toThrow('FORBIDDEN');
    expect(abrir).not.toHaveBeenCalled();
  });
});
