import { describe, it, expect } from 'vitest';
import { verificarRegistroSync } from '@core/db';
import * as schema from '../schema';
import { registroSyncRetail } from '../registro-sync';

// B2 (ADR-091/092) con el registro de sync (ADR-150 §3): toda tabla del esquema compuesto declara
// si es `maestro`, `libro` o `local`; las que sincronizan tienen id texto + campos de sync.
describe('B2 — registro de sync de Retail', () => {
  it('sin problemas: toda tabla registrada y con los campos que su tipo exige', () => {
    expect(verificarRegistroSync(schema, registroSyncRetail())).toEqual([]);
  });

  it('las tablas que no sincronizan son exactamente las documentadas', () => {
    // geo = catálogo de referencia; parametros_sistema = clave-valor (PR7 de F1 separa lo del
    // negocio); aviso = outbox local (ADR-047 §10); recuperacion_password = códigos locales (ADR-137);
    // sync_outbox/sync_aplicando = cola de cambios e interruptor de la terminal (ADR-150);
    // comprobante_envio = cola de pedidos a ARCA (ADR-162);
    // sync_recibido_en_espera = lo que bajó del hub y todavía no se puede aplicar (ADR-159);
    // restore_log = restauraciones hechas en esta PC (ADR-022, ADR-169).
    const locales = Object.entries(registroSyncRetail()).filter(([, e]) => e.tipo === 'local').map(([t]) => t).sort();
    expect(locales).toEqual(['aviso', 'comprobante_envio', 'departamento', 'localidad', 'parametros_sistema', 'provincia', 'recuperacion_password', 'restore_log', 'sync_aplicando', 'sync_outbox', 'sync_recibido_en_espera']);
  });
});
