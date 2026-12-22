import { describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import * as schema from '@core/db';
import { setupCoreDb } from '../testing/helpers';
import { asegurarConsumidorFinal, CONSUMIDOR_FINAL_ID, sembrarImpuestosBase } from './base';

describe('datos de fábrica', () => {
  it('siembra los tres impuestos una sola vez, con el 21% predeterminado', () => {
    const db = setupCoreDb();
    sembrarImpuestosBase(db);
    sembrarImpuestosBase(db);
    const filas = db.select().from(schema.impuesto).all();
    expect(filas.map((f) => f.nombre).sort()).toEqual(['Exento', 'IVA 10.5%', 'IVA 21%']);
    expect(filas.filter((f) => f.predeterminado).map((f) => f.nombre)).toEqual(['IVA 21%']);
  });

  it('no pisa un impuesto editado', () => {
    const db = setupCoreDb();
    sembrarImpuestosBase(db);
    db.update(schema.impuesto).set({ activo: false }).where(eq(schema.impuesto.nombre, 'IVA 10.5%')).run();
    sembrarImpuestosBase(db);
    expect(db.select().from(schema.impuesto).where(eq(schema.impuesto.nombre, 'IVA 10.5%')).get()!.activo).toBe(false);
  });

  it('crea el Consumidor Final una sola vez', () => {
    const db = setupCoreDb();
    asegurarConsumidorFinal(db);
    asegurarConsumidorFinal(db);
    expect(db.select().from(schema.cliente).where(eq(schema.cliente.id, CONSUMIDOR_FINAL_ID)).all()).toHaveLength(1);
  });
});
