// @core/stock — stock simple (artículo, existencia y libro de movimientos) para las apps que no usan el modelo de
// Retail. Va aparte de `@core/db` para que Retail no reciba estas tablas.
// El hub y el esquema de cada app importan `@core/stock/schema`, que no arrastra `@core/main`.
export * from './schema';
export * from './articulo';
export * from './movimiento-articulo';
export * from './proyeccion';
