import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { eq } from 'drizzle-orm';
import { CONSUMIDOR_FINAL_ID, EXPORTADORES_CORE, clienteUpsertHandler, sembrarImpuestosBase, setSession, usuarioCreateHandler } from '@core/main';
import { setupDb, loginAsAdmin, clearSession } from '../../__tests__/helpers';
import * as schema from '../../db/schema';
import { fechaDe, sumarDias } from '../../../common/horarios';
import { SEED_AUTH_SERVICIOS } from '../../auth/seed';
import { empleadoGuardarServiciosHandler, impuestosServicioHandler, servicioGuardarHandler } from '../catalogo';
import { empleadoGuardarHandler } from '../equipo';
import { fichaAccesosHandler, fichaEvolucionHandler, fichaGetHandler, fichaGuardarHandler, historialHandler } from '../ficha';
import { turnoEstadoHandler, turnoGuardarHandler, turnoListHandler } from '../turnos';

let db: ReturnType<typeof setupDb>;
let luz: string, sol: string, servicio: string, ana: string, eva: string;
const HOY = fechaDe(new Date());
const cliente = (nombre: string) => clienteUpsertHandler(db as never, {
  nombre, apellido: 'Paz', telefono: '3415551234', tipo_documento: 'DNI', numero_documento: '', condicion_fiscal: 'Consumidor Final',
}).id;
const turno = (cliente_id: string, empleado_id: string) => turnoGuardarHandler(db, {
  cliente_id, fecha: HOY, inicio_min: 600, origen: 'agenda', confirmar_superposicion: true, servicios: [{ servicio_id: servicio, empleado_id }],
}).id;
const ficha = (cliente_id = luz) => fichaGetHandler(db, { cliente_id });
const evolucion = (x: Record<string, unknown> = {}) => fichaEvolucionHandler(db, { cliente_id: luz, fecha: HOY, tratamiento: 'Peeling', ...x });
const accesos = () => db.select().from(schema.ficha_acceso).all();

function entrarComoAna() {
  const rol = db.select().from(schema.rol).where(eq(schema.rol.nombre, 'PROFESIONAL')).get()!;
  usuarioCreateHandler(db, { nombre_usuario: 'prof', nombre_completo: 'Ana Ruiz', password: 'Clave-segura-91', rol_id: rol.id, email: 'prof@prueba.local' } as never); // NOSONAR
  const userId = db.select().from(schema.usuario).where(eq(schema.usuario.nombre_usuario, 'prof')).get()!.id;
  db.update(schema.empleado).set({ usuario_id: userId }).where(eq(schema.empleado.id, ana)).run();
  setSession({ userId, rolId: rol.id, permisos: new Set(SEED_AUTH_SERVICIOS.roles![0]!.permisos) } as never, {} as never);
}

beforeEach(() => {
  db = setupDb();
  loginAsAdmin(db);
  sembrarImpuestosBase(db);
  servicio = servicioGuardarHandler(db, {
    nombre: 'Limpieza', categoria_id: null, precio_centavos: 100, precio_a_confirmar: false, impuesto_id: impuestosServicioHandler(db)[0]!.id,
    tipo_recurso: null, tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
  }).id;
  [ana, eva] = ['Ana', 'Eva'].map((nombre) => {
    const { id } = empleadoGuardarHandler(db, { nombre, apellido: 'Ruiz', color: '#3366cc', usuario_id: null, comision_pct: 0 });
    empleadoGuardarServiciosHandler(db, { empleado_id: id, servicios: [{ servicio_id: servicio, precio_centavos: null, duracion_pct: 100, comision_pct: null }] });
    return id;
  }) as [string, string];
  [luz, sol] = [cliente('Luz'), cliente('Sol')];
});
afterEach(() => clearSession());

describe('ficha', () => {
  it('guarda los datos y cada apertura queda anotada; guardar no cuenta como abrir', () => {
    expect(ficha()).toMatchObject({ cliente_nombre: 'Luz Paz', datos: { alergias: '' }, evoluciones: [] });
    expect(fichaGuardarHandler(db, { cliente_id: luz, alergias: 'Látex', notas: 'x' }).datos).toMatchObject({ alergias: 'Látex', notas: 'x' });
    fichaGuardarHandler(db, { cliente_id: luz, alergias: 'Látex y yodo' });
    expect(ficha().datos).toMatchObject({ alergias: 'Látex y yodo', notas: '' });
    expect(accesos()).toHaveLength(2);
    expect(fichaAccesosHandler(db, { cliente_id: luz })).toHaveLength(2);
    expect(fichaAccesosHandler(db, { cliente_id: sol })).toEqual([]);
  });

  it('una corrección no borra lo anterior, y se corrige una sola vez', () => {
    const turno_id = turno(luz, ana);
    const [primera] = evolucion({ turno_id, empleado_id: ana, zona: 'Rostro' }).evoluciones;
    const { evoluciones } = evolucion({ corrige_id: primera!.id, tratamiento: 'Peeling suave' });
    expect(evoluciones).toHaveLength(2);
    expect(evoluciones.find((x) => x.corrige_id)).toMatchObject({ tratamiento: 'Peeling suave', corrige_id: primera!.id, turno_id });
    expect(() => evolucion({ corrige_id: primera!.id })).toThrow('EVOLUCION_YA_CORREGIDA');
  });

  it('no admite fechas futuras, turnos de otro cliente ni al consumidor final', () => {
    expect(() => evolucion({ fecha: sumarDias(HOY, 1) })).toThrow('fecha');
    expect(() => evolucion({ turno_id: turno(sol, ana) })).toThrow('NOT_FOUND');
    expect(() => evolucion({ tratamiento: ' ' })).toThrow('tratamiento');
    expect(() => ficha(CONSUMIDOR_FINAL_ID)).toThrow('FICHA_SIN_CLIENTE');
  });

  it('el Operador no tiene los permisos', () => {
    expect(SEED_AUTH_SERVICIOS.operador.filter((p) => p.startsWith('ficha.'))).toEqual([]);
  });

  it('ni los turnos ni ninguna exportación del núcleo traen la ficha', () => {
    turno(luz, ana);
    fichaGuardarHandler(db, { cliente_id: luz, alergias: 'SECRETO', medicacion: 'SECRETO', antecedentes: 'SECRETO', contraindicaciones: 'SECRETO', notas: 'SECRETO' });
    evolucion({ tratamiento: 'SECRETO', observaciones: 'SECRETO' });
    const salidas = [
      turnoListHandler(db, { desde: HOY, hasta: HOY }), historialHandler(db, { cliente_id: luz }), fichaAccesosHandler(db, { cliente_id: luz }),
      ...EXPORTADORES_CORE.map((e) => e.fetch(db as never, { entidad: e.definicion.entidad, perfilId: '', formato: 'csv', filtros: {} } as never)),
    ];
    expect(JSON.stringify(salidas)).toContain('Luz');
    expect(JSON.stringify(salidas)).not.toContain('SECRETO');
  });
});

describe('profesional', () => {
  it('solo entra a la ficha de quien atiende; un turno cancelado no alcanza', () => {
    const cancelado = turno(sol, ana);
    turnoEstadoHandler(db, { id: cancelado, estado: 'cancelado' });
    turno(sol, eva);
    turno(luz, ana);
    entrarComoAna();
    expect(ficha(luz).cliente_nombre).toBe('Luz Paz');
    for (const f of [fichaGetHandler, fichaGuardarHandler]) expect(() => f(db, { cliente_id: sol })).toThrow('FICHA_AJENA');
    expect(() => evolucion({ cliente_id: sol })).toThrow('FICHA_AJENA');
    expect(accesos().map((x) => x.cliente_id)).toEqual([luz]);
  });

  it('firma lo que escribe, ve lo que hizo otro y no lo corrige', () => {
    turno(luz, ana);
    const [deEva] = evolucion({ empleado_id: eva }).evoluciones;
    entrarComoAna();
    expect(ficha().evoluciones).toHaveLength(1);
    expect(() => evolucion({ corrige_id: deEva!.id })).toThrow('EVOLUCION_AJENA');
    expect(evolucion({ empleado_id: eva, tratamiento: 'Máscara' }).evoluciones.find((x) => x.tratamiento === 'Máscara')).toMatchObject({ empleado_nombre: 'Ana Ruiz', usuario_nombre: 'Ana Ruiz' });
  });

  it('del historial ve solo lo suyo', () => {
    turno(luz, ana);
    turno(luz, eva);
    expect(historialHandler(db, { cliente_id: luz })).toHaveLength(2);
    entrarComoAna();
    expect(historialHandler(db, { cliente_id: luz })).toMatchObject([{ servicio: 'Limpieza', empleado_nombre: 'Ana Ruiz', estado: 'reservado' }]);
  });
});
