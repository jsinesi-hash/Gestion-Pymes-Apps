CREATE TABLE `turno` (
	`id` text PRIMARY KEY NOT NULL,
	`cliente_id` text NOT NULL,
	`fecha` text NOT NULL,
	`inicio_min` integer NOT NULL,
	`estado` text NOT NULL,
	`origen` text NOT NULL,
	`venta_id` text,
	`observaciones` text,
	`motivo_cancelacion` text,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_turno_fecha` ON `turno` (`fecha`);--> statement-breakpoint
CREATE INDEX `ix_turno_cliente` ON `turno` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `turno_evento` (
	`id` text PRIMARY KEY NOT NULL,
	`turno_id` text NOT NULL,
	`tipo` text NOT NULL,
	`antes` text,
	`despues` text,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`turno_id`) REFERENCES `turno`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_turno_evento_turno` ON `turno_evento` (`turno_id`);--> statement-breakpoint
CREATE TABLE `turno_ocupacion` (
	`id` text PRIMARY KEY NOT NULL,
	`turno_id` text NOT NULL,
	`fecha` text NOT NULL,
	`empleado_id` text,
	`recurso_id` text,
	`desde_min` integer NOT NULL,
	`hasta_min` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_turno_ocupacion_fecha` ON `turno_ocupacion` (`fecha`);--> statement-breakpoint
CREATE INDEX `ix_turno_ocupacion_turno` ON `turno_ocupacion` (`turno_id`);--> statement-breakpoint
CREATE TABLE `turno_servicio` (
	`id` text PRIMARY KEY NOT NULL,
	`turno_id` text NOT NULL,
	`orden` integer NOT NULL,
	`servicio_id` text NOT NULL,
	`empleado_id` text NOT NULL,
	`recurso_id` text,
	`inicio_min` integer NOT NULL,
	`descripcion` text NOT NULL,
	`precio_centavos` integer,
	`tramos` text NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`turno_id`) REFERENCES `turno`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`recurso_id`) REFERENCES `recurso`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_turno_servicio_turno` ON `turno_servicio` (`turno_id`);--> statement-breakpoint
CREATE INDEX `ix_turno_servicio_empleado` ON `turno_servicio` (`empleado_id`);