import { describe, it, expect } from 'vitest';
import { verificarRegistroSync } from '@core/db';
import * as schema from '../db/schema';
import { registroSyncServicios } from '../db/registro-sync';

// B2 (ADR-091/092) con el registro de sync (ADR-150 §3): toda tabla del esquema compuesto declara
// si es `maestro`, `libro` o `local`; las que sincronizan tienen id texto + campos de sync.
describe('B2 — registro de sync de Servicios', () => {
  it('sin problemas: toda tabla registrada y con los campos que su tipo exige', () => {
    expect(verificarRegistroSync(schema, registroSyncServicios())).toEqual([]);
  });

  it('las tablas que no sincronizan son exactamente las documentadas', () => {
    // geo = catálogo de referencia; parametros_sistema = clave-valor (PR7 de F1 separa lo del
    // negocio); comprobante_envio = cola de pedidos a ARCA (ADR-162); recuperacion_password = códigos locales (ADR-137);
    // sync_outbox/sync_aplicando = cola de cambios e interruptor de la terminal (ADR-150);
    // sync_recibido_en_espera = lo que bajó del hub y todavía no se puede aplicar (ADR-159);
    // restore_log = restauraciones hechas en esta PC (ADR-022, ADR-169).
    // recordatorio = lo que avisó esta PC (ADR-163).
    // turno_ocupacion = se rehace desde turno_servicio (ADR-163).
    const locales = Object.entries(registroSyncServicios()).filter(([, e]) => e.tipo === 'local').map(([t]) => t).sort();
    expect(locales).toEqual(['comprobante_envio', 'departamento', 'localidad', 'parametros_sistema', 'provincia', 'recordatorio', 'recuperacion_password', 'restore_log', 'sync_aplicando', 'sync_outbox', 'sync_recibido_en_espera', 'turno_ocupacion']);
  });
});
