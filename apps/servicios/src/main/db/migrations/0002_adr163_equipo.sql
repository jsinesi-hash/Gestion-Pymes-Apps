CREATE TABLE `empleado` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`apellido` text NOT NULL,
	`telefono` text,
	`color` text NOT NULL,
	`usuario_id` text,
	`comision_pct` real DEFAULT 0 NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `empleado_ausencia` (
	`id` text PRIMARY KEY NOT NULL,
	`empleado_id` text NOT NULL,
	`fecha_desde` text NOT NULL,
	`fecha_hasta` text NOT NULL,
	`desde_min` integer,
	`hasta_min` integer,
	`tipo` text NOT NULL,
	`nota` text,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_empleado_ausencia_empleado` ON `empleado_ausencia` (`empleado_id`,`fecha_hasta`);--> statement-breakpoint
CREATE TABLE `empleado_horario` (
	`id` text PRIMARY KEY NOT NULL,
	`empleado_id` text NOT NULL,
	`dia_semana` integer NOT NULL,
	`desde_min` integer NOT NULL,
	`hasta_min` integer NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_empleado_horario_empleado` ON `empleado_horario` (`empleado_id`);--> statement-breakpoint
CREATE TABLE `feriado` (
	`id` text PRIMARY KEY NOT NULL,
	`fecha` text NOT NULL,
	`descripcion` text NOT NULL,
	`atiende` integer DEFAULT false NOT NULL,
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
CREATE TABLE `recurso` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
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
-- Índices parciales, a mano: `drizzle-kit` los escribe con el nombre de la tabla y SQLite no lo admite.
CREATE UNIQUE INDEX `ux_empleado_usuario` ON `empleado` (`usuario_id`) WHERE `activo` = 1 AND `usuario_id` IS NOT NULL;
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_feriado_fecha` ON `feriado` (`fecha`) WHERE `activo` = 1;
