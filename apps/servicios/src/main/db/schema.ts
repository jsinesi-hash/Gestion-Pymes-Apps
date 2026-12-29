// Esquema de la app: el del núcleo más las tablas propias (`./schema/*`), que se suman con cada módulo.
export * from '@core/db';
export * from './schema/equipo';
export * from './schema/catalogo';
export * from './schema/turnos';
export * from './schema/stock';
export * from './schema/ventas';
export * from './schema/senas';
export * from './schema/comisiones';
export * from './schema/ficha';
export * from './schema/recordatorios';
