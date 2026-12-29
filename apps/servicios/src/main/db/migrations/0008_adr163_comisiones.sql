CREATE TABLE `comision_movimiento` (
	`id` text PRIMARY KEY NOT NULL,
	`empleado_id` text NOT NULL,
	`tipo` text NOT NULL,
	`venta_id` text,
	`venta_linea_id` text,
	`base_centavos` integer,
	`porcentaje` real,
	`monto_centavos` integer NOT NULL,
	`saldo_resultante_centavos` integer NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`venta_linea_id`) REFERENCES `venta_linea`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_comision_empleado` ON `comision_movimiento` (`empleado_id`,`fecha`);--> statement-breakpoint
CREATE INDEX `ix_comision_venta` ON `comision_movimiento` (`venta_id`);--> statement-breakpoint
CREATE TABLE `propina_entrega` (
	`id` text PRIMARY KEY NOT NULL,
	`empleado_id` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`medio` text NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_propina_entrega_empleado` ON `propina_entrega` (`empleado_id`,`fecha`);