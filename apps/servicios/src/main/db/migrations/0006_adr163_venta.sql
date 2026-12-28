CREATE TABLE `venta_linea` (
	`id` text PRIMARY KEY NOT NULL,
	`venta_id` text NOT NULL,
	`tipo` text NOT NULL,
	`servicio_id` text,
	`articulo_id` text,
	`turno_servicio_id` text,
	`empleado_id` text,
	`descripcion` text NOT NULL,
	`cantidad` real NOT NULL,
	`precio_unitario_centavos` integer NOT NULL,
	`descuento_linea_pct` real DEFAULT 0 NOT NULL,
	`alicuota_iva` real NOT NULL,
	`impuesto_tipo` text NOT NULL,
	`subtotal_centavos` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`articulo_id`) REFERENCES `articulo`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turno_servicio_id`) REFERENCES `turno_servicio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_venta_linea_venta` ON `venta_linea` (`venta_id`);--> statement-breakpoint
CREATE INDEX `ix_venta_linea_empleado` ON `venta_linea` (`empleado_id`);