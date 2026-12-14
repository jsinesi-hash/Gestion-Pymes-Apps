import { describe, it, expect, afterEach } from 'vitest';
import { PGlite } from '@electric-sql/pglite';
import { sqliteTable, text, integer } from 'drizzle-orm/sqlite-core';
import { clienteSobreConexion } from './cliente';
import { indicesDeMigraciones, prepararEsquemaPostgres } from './esquema';
import { abrirAlmacenHubPostgres } from './almacen';
import { esquemaPrueba, registroPrueba } from '../__fixtures__/esquema';
import { MIGRACIONES_PRUEBA } from '../__fixtures__/motores';

// F4 PR2 (ADR-161): el esquema del hub en Postgres sale de las tablas Drizzle y de las migraciones de la app, y se
// completa al abrir: una versión nueva solo agrega (migraciones aditivas, F3 PR6), así que no hace falta otra cadena.
describe('esquema del hub en Postgres', () => {
  const abiertos: PGlite[] = [];
  afterEach(async () => { for (const p of abiertos.splice(0)) await p.close(); });
  const nuevo = () => { const p = new PGlite(); abiertos.push(p); return { pg: p, c: clienteSobreConexion(p) }; };

  it('lee los índices de las migraciones (el único de la marca)', () => {
    expect(indicesDeMigraciones(MIGRACIONES_PRUEBA)).toMatchObject([{ nombre: 'marca_nombre_unique', tabla: 'marca' }]);
  });

  it('crea las tablas de la app y del hub, con los índices únicos, y abrir dos veces no cambia nada', async () => {
    const { c } = nuevo();
    const o = { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA };
    await prepararEsquemaPostgres(c, o);
    await prepararEsquemaPostgres(c, o);
    const tablas = (await c.consulta<{ table_name: string }>(
      "select table_name from information_schema.tables where table_schema = current_schema() order by 1")).filas.map((f) => f.table_name);
    expect(tablas).toEqual(expect.arrayContaining(['marca', 'articulo', 'movimiento', 'hub_cambio', 'hub_epoca', 'hub_terminal']));
    expect(tablas).not.toContain('nota_local'); // las tablas locales no van al hub
    const indices = (await c.consulta<{ indexname: string }>("select indexname from pg_indexes where tablename = 'marca'")).filas.map((f) => f.indexname);
    expect(indices).toContain('marca_nombre_unique');
  });

  it('una versión nueva de la app agrega sus columnas, con su valor por defecto, sin tocar lo que ya había', async () => {
    const { c } = nuevo();
    const v1 = await abrirAlmacenHubPostgres(c, { schema: esquemaPrueba, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA });
    await v1.aplicarLote('C1', [{ tabla: 'marca', fila: { id: 'm1', nombre: 'Stanley', activo: 1, version: 1, origin_id: 'C1', sync_state: 'pending', updated_at: 100 } }]);

    // La versión siguiente agrega una columna con valor por defecto a `marca` (como lo haría su migración aditiva).
    const marcaV2 = sqliteTable('marca', {
      id: text('id').primaryKey(),
      nombre: text('nombre').notNull().unique(),
      activo: integer('activo', { mode: 'boolean' }).notNull().default(true),
      pais: text('pais').notNull().default('AR'),
      version: integer('version').notNull().default(1),
      origin_id: text('origin_id').notNull(),
      sync_state: text('sync_state').notNull().default('pending'),
      updated_at: integer('updated_at').notNull(),
    });
    const v2 = await abrirAlmacenHubPostgres(c, { schema: { ...esquemaPrueba, marca: marcaV2 }, registro: registroPrueba, migracionesApp: MIGRACIONES_PRUEBA });
    // Una caja de la versión anterior todavía sube filas sin la columna nueva: el hub completa el valor por defecto.
    await v2.aplicarLote('C2', [{ tabla: 'marca', fila: { id: 'm2', nombre: 'Bahco', activo: 1, version: 1, origin_id: 'C2', sync_state: 'pending', updated_at: 200 } }]);
    const filas = (await v2.snapshot()).tablas.find((t) => t.tabla === 'marca')!.filas;
    expect(filas).toEqual([
      expect.objectContaining({ id: 'm1', nombre: 'Stanley', activo: 1 }),
      expect.objectContaining({ id: 'm2', nombre: 'Bahco', pais: 'AR', activo: 1 }),
    ]);
  });
});
