import { describe, it, expect, beforeEach } from 'vitest';
import { setupCoreDb, loginAsAdmin, clearSession } from '../testing/helpers';
import { clienteUpsertHandler, clienteGetHandler } from '../index';

type Db = ReturnType<typeof setupCoreDb>;
let db: Db;

beforeEach(() => {
  db = setupCoreDb();
  clearSession();
  loginAsAdmin(db);
});

// Payload mínimo válido (todos los campos NOT NULL que el handler inserta).
const valido = {
  nombre: 'Juan',
  apellido: 'Perez',
  tipo_documento: 'DNI',
  numero_documento: '12345678',
  condicion_fiscal: 'Consumidor Final',
} as const;

describe('clienteUpsertHandler — validación de payload (ADR-082)', () => {
  it('rechaza nombre vacío', () => {
    expect(() => clienteUpsertHandler(db, { ...valido, nombre: '' } as any))
      .toThrow(/VALIDATION:nombre:REQUERIDO/);
  });

  it('rechaza nombre no-string', () => {
    expect(() => clienteUpsertHandler(db, { ...valido, nombre: 123 } as any))
      .toThrow(/VALIDATION:nombre:TIPO/);
  });

  it('rechaza apellido vacío', () => {
    expect(() => clienteUpsertHandler(db, { ...valido, apellido: '' } as any))
      .toThrow(/VALIDATION:apellido:REQUERIDO/);
  });

  it('rechaza tipo_documento inválido', () => {
    expect(() => clienteUpsertHandler(db, { ...valido, tipo_documento: 'XX' } as any))
      .toThrow(/VALIDATION:tipo_documento:ENUM/);
  });

  it('rechaza condicion_fiscal inválida', () => {
    expect(() => clienteUpsertHandler(db, { ...valido, condicion_fiscal: 'Otra' } as any))
      .toThrow(/VALIDATION:condicion_fiscal:ENUM/);
  });

  it('acepta payload válido', () => {
    const { id } = clienteUpsertHandler(db, { ...valido } as any);
    const row = clienteGetHandler(db, id)!;
    expect(row.nombre).toBe('Juan');
    expect(row.apellido).toBe('Perez');
  });

  it('al editar guarda el documento nuevo; si no viene, conserva el que había', () => {
    const base = { tipo_documento: 'DNI', nombre: 'Luz', apellido: 'Paz', condicion_fiscal: 'Consumidor Final' };
    const { id } = clienteUpsertHandler(db, { ...base, numero_documento: '' });
    const doc = () => {
      const c = clienteGetHandler(db, id)!;
      return `${c.tipo_documento} ${c.numero_documento}`;
    };
    clienteUpsertHandler(db, { ...base, id, tipo_documento: 'CUIT', numero_documento: '20-12345678-6' });
    expect(doc()).toBe('CUIT 20-12345678-6');
    clienteUpsertHandler(db, { ...base, id, nombre: 'Lucía' });
    expect(doc()).toBe('CUIT 20-12345678-6');
  });

  it('acepta numero_documento vacío (opcional en el form)', () => {
    const { id } = clienteUpsertHandler(db, { ...valido, numero_documento: '' } as any);
    const row = clienteGetHandler(db, id)!;
    expect(row.numero_documento).toBe('');
  });
});
