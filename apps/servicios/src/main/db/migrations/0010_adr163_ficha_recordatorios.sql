CREATE TABLE `ficha_acceso` (
	`id` text PRIMARY KEY NOT NULL,
	`cliente_id` text NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_ficha_acceso_cliente` ON `ficha_acceso` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `ficha_cliente` (
	`id` text PRIMARY KEY NOT NULL,
	`alergias` text,
	`medicacion` text,
	`antecedentes` text,
	`contraindicaciones` text,
	`notas` text,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `ficha_evolucion` (
	`id` text PRIMARY KEY NOT NULL,
	`cliente_id` text NOT NULL,
	`fecha` text NOT NULL,
	`turno_id` text,
	`empleado_id` text,
	`zona` text,
	`tratamiento` text NOT NULL,
	`productos` text,
	`observaciones` text,
	`corrige_id` text,
	`usuario_id` text NOT NULL,
	`registrada_en` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`turno_id`) REFERENCES `turno`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`empleado_id`) REFERENCES `empleado`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`corrige_id`) REFERENCES `ficha_evolucion`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `ix_ficha_evolucion_cliente` ON `ficha_evolucion` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `recordatorio` (
	`clave` text PRIMARY KEY NOT NULL,
	`turno_id` text NOT NULL,
	`canal` text NOT NULL,
	`estado` text NOT NULL,
	`intentos` integer DEFAULT 0 NOT NULL,
	`proximo_intento_at` integer,
	`ultimo_error` text,
	`fecha` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `ix_recordatorio_turno` ON `recordatorio` (`turno_id`);
--> statement-breakpoint
-- Con hora 0, como las demás claves del negocio. El email automático sale apagado: necesita el correo configurado.
INSERT INTO `configuracion_negocio` (`id`, `valor`, `tipo`, `descripcion`, `origin_id`, `updated_at`) VALUES
	('recordatorios_email_habilitados', 'false', 'bool', 'Mandar por email un recordatorio antes de cada turno', 'C1', 0),
	('recordatorio_horas_antes', '24', 'number', 'Horas antes del turno en que sale el recordatorio por email', 'C1', 0),
	('recordatorio_plantilla', 'Hola {nombre}, te recordamos tu turno del {fecha} a las {hora}. Si no podés venir, avisanos.', 'string', 'Mensaje del recordatorio, para WhatsApp y email', 'C1', 0);
