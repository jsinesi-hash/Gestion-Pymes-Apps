import { and, desc, eq, gte, inArray, lte, ne } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { nombreCompletoCliente } from '@ferreteria/shared';
import { id as vId, leerFlag, leerParametro, leerParametroNumero, programarTareaSegura, requirePermission, requireSession, crearEnviadorSmtpReal } from '@core/main';
import { fechaDe, sumarDias } from '../../common/horarios';
import { HORAS_ANTES, PLANTILLA_DE_FABRICA, armarMensaje, faltaPara, numeroWhatsapp, seRecuerda } from '../../common/recordatorios';
import * as schema from '../db/schema';
import { datos, existe, type Db } from './comun';
import { exigirPropios, lineasDe, soloDe } from './turnos';

const { recordatorio: r, turno: t, cliente: c } = schema;
type Canal = (typeof r.$inferSelect)['canal'];
type Turno = typeof t.$inferSelect;
type Cliente = typeof c.$inferSelect;
export type AbrirEnlace = (url: string) => Promise<void>;
type Enviador = ReturnType<typeof crearEnviadorSmtpReal>;

const claveDe = (x: Turno, canal: Canal) => `${x.id}:${x.fecha}:${x.inicio_min}:${canal}`;

const mensajeDe = (db: Db, x: Turno, cliente: Cliente) => armarMensaje(
  leerParametro(db, 'recordatorio_plantilla')?.trim() || PLANTILLA_DE_FABRICA,
  { nombre: cliente.nombre, fecha: x.fecha, inicio_min: x.inicio_min },
);

function anotar(db: Db, x: Turno, canal: Canal, valores: Omit<typeof r.$inferInsert, 'clave' | 'turno_id' | 'canal'>): void {
  db.insert(r).values({ clave: claveDe(x, canal), turno_id: x.id, canal, ...valores }).onConflictDoUpdate({ target: r.clave, set: valores }).run();
}

/** Abre WhatsApp con el mensaje escrito. Lo manda la persona. */
export async function recordatorioWhatsappHandler(db: Db, payload: unknown, abrir: AbrirEnlace, ahora = new Date()): Promise<void> {
  requireSession();
  const id = vId(datos(payload)['turno_id'], 'turno_id');
  const { turno, cliente } = existe(db.select({ turno: t, cliente: c }).from(t).innerJoin(c, eq(c.id, t.cliente_id)).where(eq(t.id, id)).get());
  exigirPropios(soloDe(db), lineasDe(db, id).map((l) => l.empleado_id));
  if (!seRecuerda(turno, ahora)) throw new Error('TURNO_SIN_RECORDATORIO');
  const numero = numeroWhatsapp(cliente.telefono ?? '');
  if (!numero) throw new Error('TELEFONO_SIN_CARACTERISTICA');
  await abrir(`https://wa.me/${numero}?text=${encodeURIComponent(mensajeDe(db, turno, cliente))}`);
  anotar(db, turno, 'whatsapp', { estado: 'abierto', fecha: ahora });
}

// ── Email automático ─────────────────────────────────────────────────────────

const MAX_INTENTOS = 5;
const ESPERA_MS = 5 * 60_000;

/** El próximo aviso que hay que mandar. Se busca de nuevo antes de cada envío: mientras salía el anterior, el turno pudo cambiar. */
function siguiente(db: Db, ahora: Date): { turno: Turno; cliente: Cliente; intentos: number } | undefined {
  const horas = Math.min(HORAS_ANTES.max, Math.max(HORAS_ANTES.min, leerParametroNumero(db, 'recordatorio_horas_antes', HORAS_ANTES.fabrica)));
  const hoy = fechaDe(ahora);
  // Ningún aviso sale con más anticipación que el máximo.
  const desde = new Date(ahora.getTime() - (HORAS_ANTES.max + 48) * 3_600_000);
  const ya = new Map(db.select().from(r).where(and(eq(r.canal, 'email'), gte(r.fecha, desde))).all().map((x) => [x.clave, x]));
  return db.select({ turno: t, cliente: c }).from(t).innerJoin(c, eq(c.id, t.cliente_id))
    .where(and(inArray(t.estado, ['reservado', 'confirmado']), gte(t.fecha, hoy), lte(t.fecha, sumarDias(hoy, Math.ceil(horas / 24) + 1)), ne(c.email, '')))
    .orderBy(t.fecha, t.inicio_min).all()
    .map((x) => ({ ...x, previo: ya.get(claveDe(x.turno, 'email')) }))
    .filter(({ turno, previo }) => {
      const falta = faltaPara(turno, ahora);
      return falta > 0 && falta <= horas * 3_600_000 && (!previo || (previo.estado === 'pendiente' && (previo.proximo_intento_at?.getTime() ?? 0) <= ahora.getTime()));
    })
    .map(({ turno, cliente, previo }) => ({ turno, cliente, intentos: previo?.intentos ?? 0 }))[0];
}

/** Manda los emails que correspondan. Devuelve cuántos salieron. Un error de uno no frena a los demás. */
export function crearAvisador(db: Db, enviador: Enviador, reloj = () => new Date()): () => Promise<number> {
  let enCurso = false;
  return async () => {
    if (enCurso || !leerFlag(db, 'recordatorios_email_habilitados') || !enviador.disponible()) return 0;
    enCurso = true;
    let enviados = 0;
    try {
      for (let x = siguiente(db, reloj()); x; x = siguiente(db, reloj())) {
        const { turno, cliente } = x;
        const intentos = x.intentos + 1;
        const fecha = reloj();
        // Se cuenta antes de mandarlo: si la app se cierra en el medio, no insiste para siempre.
        const espera = { intentos, fecha, proximo_intento_at: new Date(fecha.getTime() + ESPERA_MS * 2 ** (intentos - 1)) };
        anotar(db, turno, 'email', { estado: 'pendiente', ...espera });
        try {
          await enviador.enviar({ para: cliente.email!, asunto: 'Recordatorio de turno', texto: mensajeDe(db, turno, cliente) });
          anotar(db, turno, 'email', { estado: 'enviado', intentos, fecha: reloj(), proximo_intento_at: null, ultimo_error: null });
          enviados += 1;
        } catch (e) {
          const ultimo_error = (e instanceof Error ? e.message : String(e)).slice(0, 300);
          anotar(db, turno, 'email', { estado: intentos >= MAX_INTENTOS ? 'fallido' : 'pendiente', ...espera, ultimo_error });
        }
      }
      return enviados;
    } finally {
      enCurso = false;
    }
  };
}

/** `coordinada`: si algún día hay varias PC, avisa una sola. */
export function programarRecordatorios(db: Db): void {
  programarTareaSegura('recordatorios de turno', ESPERA_MS, crearAvisador(db, crearEnviadorSmtpReal(db as never)), undefined, { tipo: 'coordinada', ejecutarAlInicio: true });
}

// ── Consultas ────────────────────────────────────────────────────────────────

/** Qué se avisó de un turno, en el horario que tiene ahora. */
export function recordatorioTurnoHandler(db: Db, payload: unknown) {
  requireSession();
  const id = vId(datos(payload)['turno_id'], 'turno_id');
  const turno = existe(db.select().from(t).where(eq(t.id, id)).get());
  const propio = soloDe(db);
  if (propio !== null && !lineasDe(db, id).some((l) => l.empleado_id === propio)) throw new Error('FORBIDDEN:turno.ver_todos');
  const claves = [claveDe(turno, 'whatsapp'), claveDe(turno, 'email')];
  return db.select({ canal: r.canal, estado: r.estado, fecha: r.fecha }).from(r).where(inArray(r.clave, claves)).orderBy(desc(r.fecha)).all();
}

/** Los últimos emails, para saber si están saliendo. */
export function recordatorioUltimosHandler(db: Db) {
  requireSession();
  return db.select({ clave: r.clave, estado: r.estado, fecha: r.fecha, intentos: r.intentos, ultimo_error: r.ultimo_error, turno: t, nombre: c.nombre, apellido: c.apellido })
    .from(r).innerJoin(t, eq(t.id, r.turno_id)).innerJoin(c, eq(c.id, t.cliente_id)).where(eq(r.canal, 'email')).orderBy(desc(r.fecha)).limit(20).all()
    .map(({ turno, nombre, apellido, ...x }) => ({ ...x, cliente_nombre: nombreCompletoCliente({ nombre, apellido }), turno_fecha: turno.fecha, turno_inicio_min: turno.inicio_min }));
}

export function registerRecordatorioHandlers(ipcMain: IpcMain, db: Db, abrir: AbrirEnlace): void {
  const turnos = requirePermission('turno.gestionar');
  ipcMain.handle('recordatorio:whatsapp', turnos(async (_e, p) => recordatorioWhatsappHandler(db, p, abrir)));
  ipcMain.handle('recordatorio:turno', turnos(async (_e, p) => recordatorioTurnoHandler(db, p)));
  ipcMain.handle('recordatorio:ultimos', requirePermission('config.fiscal')(async () => recordatorioUltimosHandler(db)));
}
