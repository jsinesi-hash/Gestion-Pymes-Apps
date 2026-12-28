CREATE TABLE `propina` (
	`id` text PRIMARY KEY NOT NULL,
	`venta_id` text NOT NULL,
	`empleado_id` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`medio` text NOT NULL,
	`fecha` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_propina_venta` ON `propina` (`venta_id`);--> statement-breakpoint
CREATE INDEX `ix_propina_empleado` ON `propina` (`empleado_id`);--> statement-breakpoint
CREATE TABLE `sena` (
	`id` text PRIMARY KEY NOT NULL,
	`turno_id` text NOT NULL,
	`cliente_id` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`medio` text NOT NULL,
	`estado` text NOT NULL,
	`venta_id` text,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`turno_id`) REFERENCES `turno`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_sena_turno` ON `sena` (`turno_id`);--> statement-breakpoint
CREATE INDEX `ix_sena_cliente` ON `sena` (`cliente_id`);--> statement-breakpoint
CREATE INDEX `ix_sena_venta` ON `sena` (`venta_id`);