import { eq } from 'drizzle-orm';
import type { IpcMain } from 'electron';
import { CONSUMIDOR_FINAL_ID, ValidationError, centavos, id as vId, oneOf, requirePermission, requireSession } from '@core/main';
import { MEDIOS_CAJA, senaDisponible, type MedioCaja } from '../../common/senas';
import * as schema from '../db/schema';
import { datos, existe, type Db } from './comun';
import { cobrarSena, resolverSena } from './dinero';
import { anotar, exigirPropios, lineasDe, soloDe, turnoCobrable } from './turnos';

export const leerMedio = (v: unknown, campo: string): MedioCaja => oneOf(v, campo, MEDIOS_CAJA);

export function importe(v: unknown, campo: string): number {
  const n = centavos(v, campo);
  if (n <= 0) throw new ValidationError(campo, 'POSITIVO');
  return n;
}

export function senaCobrarHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const p = datos(payload);
  const pago = { caja_id: vId(p['caja_id'], 'caja_id'), monto_centavos: importe(p['monto_centavos'], 'monto_centavos'), medio: leerMedio(p['medio'], 'medio') };
  const now = new Date();
  db.transaction((tx) => {
    const { turno } = turnoCobrable(tx, vId(p['turno_id'], 'turno_id'));
    // Si el cliente falta, no habría a nombre de quién dejarla a favor.
    if (turno.cliente_id === CONSUMIDOR_FINAL_ID) throw new Error('SENA_SIN_CLIENTE');
    cobrarSena(tx, turno, pago, { userId, now });
    anotar(tx, turno.id, 'sena', null, { monto_centavos: pago.monto_centavos, medio: pago.medio }, userId, now);
  });
}

/** Devuelve una seña sin tocar el turno: se cobró por error, o el cliente pide lo que tenía a favor. */
export function senaDevolverHandler(db: Db, payload: unknown): void {
  const { userId } = requireSession();
  const p = datos(payload);
  const devolucion = { caja_id: vId(p['caja_id'], 'caja_id'), medio: leerMedio(p['medio'], 'medio') };
  const now = new Date();
  db.transaction((tx) => {
    const sena = existe(tx.select().from(schema.sena).where(eq(schema.sena.id, vId(p['id'], 'id'))).get());
    exigirPropios(soloDe(tx), lineasDe(tx, sena.turno_id).map((l) => l.empleado_id));
    if (!senaDisponible(sena.estado)) throw new Error('SENA_USADA');
    resolverSena(tx, sena, 'devuelta', devolucion, { userId, now });
    anotar(tx, sena.turno_id, 'sena_resuelta', { estado: sena.estado }, { estado: 'devuelta', monto_centavos: sena.monto_centavos }, userId, now);
  });
}

export function registerSenaHandlers(ipcMain: IpcMain, db: Db): void {
  const cobrar = requirePermission('venta.crear');
  ipcMain.handle('sena:cobrar', cobrar(async (_e, p) => senaCobrarHandler(db, p)));
  ipcMain.handle('sena:devolver', cobrar(async (_e, p) => senaDevolverHandler(db, p)));
}
