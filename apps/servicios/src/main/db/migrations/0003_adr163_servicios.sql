CREATE TABLE `categoria_servicio` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`orden` integer NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `empleado_servicio` (
	`id` text PRIMARY KEY NOT NULL,
	`empleado_id` text NOT NULL,
	`servicio_id` text NOT NULL,
	`precio_centavos` integer,
	`duracion_pct` integer,
	`comision_pct` real,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_empleado_servicio` ON `empleado_servicio` (`empleado_id`,`servicio_id`);--> statement-breakpoint
CREATE INDEX `ix_empleado_servicio_servicio` ON `empleado_servicio` (`servicio_id`);--> statement-breakpoint
CREATE TABLE `servicio` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`categoria_id` text,
	`precio_centavos` integer NOT NULL,
	`precio_a_confirmar` integer DEFAULT false NOT NULL,
	`impuesto_id` text NOT NULL,
	`tipo_recurso` text,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`categoria_id`) REFERENCES `categoria_servicio`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`impuesto_id`) REFERENCES `impuesto`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `servicio_tramo` (
	`id` text PRIMARY KEY NOT NULL,
	`servicio_id` text NOT NULL,
	`orden` integer NOT NULL,
	`minutos` integer NOT NULL,
	`ocupa_empleado` integer NOT NULL,
	`ocupa_recurso` integer NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`servicio_id`) REFERENCES `servicio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_servicio_tramo_servicio` ON `servicio_tramo` (`servicio_id`);