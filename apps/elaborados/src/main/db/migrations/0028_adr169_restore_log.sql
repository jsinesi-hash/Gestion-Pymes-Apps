-- ADR-169 — Registro de restauraciones (ADR-022). Aditiva. `@core/main` escribe acá quién restauró, cuándo y
-- desde qué archivo; solo Retail tenía la tabla (su migración 0006) y en Elaborados no quedaba registro.
-- Local: no sincroniza.
CREATE TABLE `restore_log` (
	`id` text PRIMARY KEY NOT NULL,
	`fecha` text NOT NULL,
	`usuario_id` text NOT NULL,
	`archivo_origen` text NOT NULL,
	`manifest_backup` text NOT NULL,
	`row_counts_antes` text NOT NULL,
	`row_counts_despues` text NOT NULL,
	`resultado` text NOT NULL,
	`error_detalle` text
);
