-- ADR-160 — Época de la base del hub (una sola fila). Cambia al restaurar una copia: las cajas la comparan
-- con la que guardaron y, si cambió, reenvían lo que tienen y llevan su cursor a `cursor_al_restaurar`.
-- La fila la crea el hub al abrir la base (con un UUID generado en el código).
CREATE TABLE `hub_epoca` (
  `id` integer PRIMARY KEY NOT NULL CHECK (`id` = 1),
  `epoca` text NOT NULL,
  `desde_ms` integer NOT NULL,
  `cursor_al_restaurar` integer
);
