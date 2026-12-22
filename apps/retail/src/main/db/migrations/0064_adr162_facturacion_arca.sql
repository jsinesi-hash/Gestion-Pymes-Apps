-- R2 PR1 (ADR-162) — Datos para la facturación electrónica con ARCA. Aditiva y sin efecto visible: el flag
-- `facturacion_arca_habilitada` nace apagado y las columnas nuevas quedan en null.
ALTER TABLE `comprobante` ADD `cbte_tipo` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `ambiente` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `doc_tipo` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `doc_numero` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `receptor_nombre` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `receptor_domicilio` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `condicion_iva_receptor` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `importe_no_gravado_centavos` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `importe_exento_centavos` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `observaciones_arca` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `motivo` text;
--> statement-breakpoint
ALTER TABLE `venta_detalle` ADD `impuesto_tipo` text;
--> statement-breakpoint
CREATE TABLE `comprobante_iva` (
	`id` text PRIMARY KEY NOT NULL,
	`comprobante_id` text NOT NULL,
	`alicuota_id` integer NOT NULL,
	`base_centavos` integer NOT NULL,
	`importe_centavos` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`comprobante_id`) REFERENCES `comprobante`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_comprobante_iva_alicuota` ON `comprobante_iva` (`comprobante_id`, `alicuota_id`);
--> statement-breakpoint
CREATE TABLE `comprobante_envio` (
	`comprobante_id` text PRIMARY KEY NOT NULL,
	`numero_enviado` integer,
	`enviado_en` integer,
	`intentos` integer DEFAULT 0 NOT NULL,
	`proximo_intento_at` integer,
	`ultimo_error` text
);
--> statement-breakpoint
-- Datos del emisor: del negocio, iguales en todas las cajas. Se siembran con la captura de cambios apagada
-- (`sync_aplicando`) y con hora 0. Cada caja corre esta migración cuando se actualiza, con los triggers ya
-- instalados: si la siembra subiera al hub, la caja que se actualiza última pisaría con vacíos los datos que
-- otra ya cargó (gana la hora más nueva).
INSERT INTO `sync_aplicando` (`id`) VALUES (1);
--> statement-breakpoint
INSERT OR IGNORE INTO `configuracion_negocio` (`id`, `valor`, `tipo`, `descripcion`, `origin_id`, `updated_at`)
VALUES ('arca_cuit', '', 'string', 'Facturación: CUIT del negocio, solo dígitos', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_razon_social', '', 'string', 'Facturación: razón social o nombre del titular', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_domicilio_comercial', '', 'string', 'Facturación: domicilio comercial', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_condicion_iva', '', 'string', 'Facturación: condición frente al IVA (Responsable Inscripto, Monotributo o Exento)', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_ingresos_brutos', '', 'string', 'Facturación: número de ingresos brutos', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_inicio_actividades', '', 'string', 'Facturación: fecha de inicio de actividades (AAAA-MM-DD)', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0),
       ('arca_monto_identificar_centavos', '', 'number', 'Facturación: importe en centavos desde el que hay que identificar al consumidor final', COALESCE((SELECT `origin_id` FROM `usuario` ORDER BY `fecha_creacion` LIMIT 1), 'C1'), 0);
--> statement-breakpoint
DELETE FROM `sync_aplicando`;
--> statement-breakpoint
-- De cada terminal: el flag, su punto de venta y el ambiente.
INSERT OR IGNORE INTO `parametros_sistema` (`clave`, `valor`, `tipo`, `descripcion`)
VALUES ('facturacion_arca_habilitada', 'false', 'bool', 'Facturación electrónica con ARCA en esta caja'),
       ('arca_punto_venta', '', 'number', 'Facturación: punto de venta de esta caja en ARCA'),
       ('arca_ambiente', 'homologacion', 'string', 'Facturación: ambiente de ARCA (homologacion o produccion)');
