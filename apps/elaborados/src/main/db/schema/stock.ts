// Las tablas de stock viven en `@core/stock` (ADR-163); acá se suman al esquema de la app, con sus mismas migraciones.
export { articulo, existencia_articulo, movimiento_articulo } from '@core/stock/schema';
