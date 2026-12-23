CREATE TABLE `permiso` (
	`id` text PRIMARY KEY NOT NULL,
	`codigo` text NOT NULL,
	`descripcion` text,
	`modulo` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `permiso_codigo_unique` ON `permiso` (`codigo`);--> statement-breakpoint
CREATE TABLE `recuperacion_password` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`codigo_hash` text NOT NULL,
	`expira_en` integer NOT NULL,
	`intentos` integer DEFAULT 0 NOT NULL,
	`usado` integer DEFAULT false NOT NULL,
	`creado_en` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `rol` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`descripcion` text,
	`es_sistema` integer DEFAULT false NOT NULL,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `rol_nombre_unique` ON `rol` (`nombre`);--> statement-breakpoint
CREATE TABLE `rol_permiso` (
	`id` text PRIMARY KEY NOT NULL,
	`rol_id` text NOT NULL,
	`permiso_id` text NOT NULL,
	`deleted_at` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`rol_id`) REFERENCES `rol`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`permiso_id`) REFERENCES `permiso`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `rol_permiso_override` (
	`id` text PRIMARY KEY NOT NULL,
	`rol_id` text NOT NULL,
	`permiso_id` text NOT NULL,
	`otorgado` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`rol_id`) REFERENCES `rol`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`permiso_id`) REFERENCES `permiso`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `usuario` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre_usuario` text NOT NULL,
	`nombre_completo` text NOT NULL,
	`hash_password` text NOT NULL,
	`rol_id` text NOT NULL,
	`email` text,
	`password_changed_at` integer,
	`activo` integer DEFAULT true NOT NULL,
	`ultimo_acceso` integer,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`rol_id`) REFERENCES `rol`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_nombre_usuario_unique` ON `usuario` (`nombre_usuario`);--> statement-breakpoint
CREATE TABLE `usuario_preferencias` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`tema` text DEFAULT 'claro' NOT NULL,
	`acento` text DEFAULT 'blue' NOT NULL,
	`ui_font` text DEFAULT 'Hanken Grotesk' NOT NULL,
	`densidad` text DEFAULT 'comfortable' NOT NULL,
	`skin` text DEFAULT 'actual' NOT NULL,
	`pantalla_inicio` text,
	`favoritos` text DEFAULT '[]' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `usuario_preferencias_usuario_id_unique` ON `usuario_preferencias` (`usuario_id`);--> statement-breakpoint
CREATE TABLE `lista_precio` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`descripcion` text,
	`tipo` text DEFAULT 'general' NOT NULL,
	`ajuste_porcentual` real DEFAULT 0 NOT NULL,
	`modo_calculo` text DEFAULT 'pct_sobre_lista' NOT NULL,
	`predeterminada` integer DEFAULT false NOT NULL,
	`vigencia_desde` integer,
	`vigencia_hasta` integer,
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
CREATE UNIQUE INDEX `lista_precio_nombre_unique` ON `lista_precio` (`nombre`);--> statement-breakpoint
CREATE TABLE `cliente` (
	`id` text PRIMARY KEY NOT NULL,
	`tipo_documento` text NOT NULL,
	`numero_documento` text NOT NULL,
	`nombre` text NOT NULL,
	`apellido` text NOT NULL,
	`nombre_fantasia` text,
	`condicion_fiscal` text NOT NULL,
	`domicilio` text,
	`localidad_id` text,
	`localidad` text,
	`provincia` text,
	`codigo_postal` text,
	`calle` text,
	`numero` text,
	`aclaracion` text,
	`telefono_adicional` text,
	`telefono` text,
	`email` text,
	`habilita_cuenta_corriente` integer DEFAULT false NOT NULL,
	`lista_precio_id` text,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`localidad_id`) REFERENCES `localidad`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`lista_precio_id`) REFERENCES `lista_precio`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `proveedor` (
	`id` text PRIMARY KEY NOT NULL,
	`tipo_documento` text NOT NULL,
	`numero_documento` text NOT NULL,
	`razon_social` text NOT NULL,
	`nombre_fantasia` text,
	`condicion_fiscal` text NOT NULL,
	`domicilio` text,
	`localidad_id` text,
	`localidad` text,
	`provincia` text,
	`codigo_postal` text,
	`calle` text,
	`numero` text,
	`aclaracion` text,
	`telefono_adicional` text,
	`telefono` text,
	`email` text,
	`persona_contacto` text,
	`observaciones` text,
	`codigo` text,
	`bonificacion_pct_default` real DEFAULT 0 NOT NULL,
	`costo_financiero_pct_default` real DEFAULT 0 NOT NULL,
	`flete_pct_default` real DEFAULT 0 NOT NULL,
	`match_umbral_preseleccion` integer,
	`activo` integer DEFAULT true NOT NULL,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`localidad_id`) REFERENCES `localidad`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `proveedor_codigo_unique` ON `proveedor` (`codigo`);--> statement-breakpoint
CREATE TABLE `departamento` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`nombre_norm` text NOT NULL,
	`provincia_id` text NOT NULL,
	FOREIGN KEY (`provincia_id`) REFERENCES `provincia`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_depto_prov` ON `departamento` (`provincia_id`);--> statement-breakpoint
CREATE TABLE `localidad` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`nombre_norm` text NOT NULL,
	`provincia_id` text NOT NULL,
	`departamento_id` text,
	`codigo_postal` text,
	FOREIGN KEY (`provincia_id`) REFERENCES `provincia`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`departamento_id`) REFERENCES `departamento`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `idx_loc_prov` ON `localidad` (`provincia_id`);--> statement-breakpoint
CREATE INDEX `idx_loc_norm` ON `localidad` (`nombre_norm`);--> statement-breakpoint
CREATE INDEX `idx_loc_cp` ON `localidad` (`codigo_postal`);--> statement-breakpoint
CREATE TABLE `provincia` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`nombre_norm` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `cuenta_corriente_cliente` (
	`id` text PRIMARY KEY NOT NULL,
	`cliente_id` text NOT NULL,
	`saldo_centavos` integer DEFAULT 0 NOT NULL,
	`limite_credito_centavos` integer DEFAULT 0 NOT NULL,
	`fecha_ultimo_movimiento` integer,
	`activo` integer DEFAULT true NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `cuenta_corriente_cliente_cliente_id_unique` ON `cuenta_corriente_cliente` (`cliente_id`);--> statement-breakpoint
CREATE TABLE `movimiento_cuenta_corriente` (
	`id` text PRIMARY KEY NOT NULL,
	`cuenta_id` text NOT NULL,
	`tipo` text NOT NULL,
	`motivo` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`saldo_resultante_centavos` integer NOT NULL,
	`referencia_tipo` text,
	`referencia_id` text,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`observaciones` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cuenta_id`) REFERENCES `cuenta_corriente_cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `configuracion_negocio` (
	`id` text PRIMARY KEY NOT NULL,
	`valor` text NOT NULL,
	`tipo` text NOT NULL,
	`descripcion` text,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `parametros_sistema` (
	`clave` text PRIMARY KEY NOT NULL,
	`valor` text NOT NULL,
	`tipo` text NOT NULL,
	`descripcion` text,
	`actualizado_en` integer,
	`actualizado_por` text,
	FOREIGN KEY (`actualizado_por`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `caja` (
	`id` text PRIMARY KEY NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha_apertura` integer NOT NULL,
	`fecha_cierre` integer,
	`monto_inicial_centavos` integer DEFAULT 0 NOT NULL,
	`monto_esperado_centavos` integer,
	`monto_contado_centavos` integer,
	`diferencia_centavos` integer,
	`estado` text DEFAULT 'abierta' NOT NULL,
	`observaciones` text,
	`usuario_cierre_id` text,
	`supervisor_autorizacion_id` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `comprobante` (
	`id` text PRIMARY KEY NOT NULL,
	`venta_id` text,
	`tipo` text NOT NULL,
	`punto_venta` integer,
	`numero` text,
	`fecha_emision` integer NOT NULL,
	`cae` text,
	`cae_vencimiento` integer,
	`condicion_fiscal_emisor` text,
	`condicion_fiscal_receptor` text,
	`importe_neto_centavos` integer DEFAULT 0 NOT NULL,
	`importe_iva_centavos` integer DEFAULT 0 NOT NULL,
	`importe_total_centavos` integer DEFAULT 0 NOT NULL,
	`estado` text DEFAULT 'pendiente_cae' NOT NULL,
	`comprobante_referencia_id` text,
	`cbte_tipo` integer,
	`ambiente` text,
	`doc_tipo` integer,
	`doc_numero` text,
	`receptor_nombre` text,
	`receptor_domicilio` text,
	`condicion_iva_receptor` integer,
	`importe_no_gravado_centavos` integer,
	`importe_exento_centavos` integer,
	`observaciones_arca` text,
	`motivo` text,
	`emisor_cuit` text,
	`emisor_razon_social` text,
	`emisor_domicilio` text,
	`emisor_ingresos_brutos` text,
	`emisor_inicio_actividades` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL
);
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
CREATE UNIQUE INDEX `ux_comprobante_iva_alicuota` ON `comprobante_iva` (`comprobante_id`,`alicuota_id`);--> statement-breakpoint
CREATE TABLE `movimiento_caja` (
	`id` text PRIMARY KEY NOT NULL,
	`caja_id` text NOT NULL,
	`tipo` text NOT NULL,
	`motivo` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`forma_pago` text,
	`referencia_tipo` text NOT NULL,
	`referencia_id` text NOT NULL,
	`usuario_id` text NOT NULL,
	`fecha` integer NOT NULL,
	`observaciones` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`caja_id`) REFERENCES `caja`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `venta` (
	`id` text PRIMARY KEY NOT NULL,
	`numero_interno` text NOT NULL,
	`fecha` integer NOT NULL,
	`cliente_id` text NOT NULL,
	`usuario_id` text NOT NULL,
	`caja_id` text NOT NULL,
	`subtotal_centavos` integer DEFAULT 0 NOT NULL,
	`descuento_global` real DEFAULT 0 NOT NULL,
	`importe_iva_centavos` integer DEFAULT 0 NOT NULL,
	`total_centavos` integer DEFAULT 0 NOT NULL,
	`ajuste_redondeo_centavos` integer DEFAULT 0 NOT NULL,
	`vuelto_centavos` integer,
	`forma_pago` text NOT NULL,
	`estado` text DEFAULT 'borrador' NOT NULL,
	`alias` text,
	`en_espera_desde` integer,
	`turno_creacion_id` text,
	`comprobante_id` text,
	`presupuesto_id` text,
	`observaciones` text,
	`usuario_creacion_id` text NOT NULL,
	`fecha_creacion` integer NOT NULL,
	`usuario_modificacion_id` text,
	`fecha_actualizacion` integer,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`cliente_id`) REFERENCES `cliente`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`usuario_id`) REFERENCES `usuario`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`caja_id`) REFERENCES `caja`(`id`) ON UPDATE no action ON DELETE no action,
	FOREIGN KEY (`comprobante_id`) REFERENCES `comprobante`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE UNIQUE INDEX `venta_numero_interno_unique` ON `venta` (`numero_interno`);--> statement-breakpoint
CREATE TABLE `venta_pago` (
	`id` text PRIMARY KEY NOT NULL,
	`venta_id` text NOT NULL,
	`medio_pago` text NOT NULL,
	`monto_centavos` integer NOT NULL,
	`recargo_pct` real DEFAULT 0 NOT NULL,
	`recargo_centavos` integer DEFAULT 0 NOT NULL,
	`numero_cheque` text,
	`banco` text,
	`fecha_cheque` integer,
	`titular_cheque` text,
	`version` integer DEFAULT 1 NOT NULL,
	`origin_id` text NOT NULL,
	`sync_state` text DEFAULT 'pending' NOT NULL,
	`updated_at` integer NOT NULL,
	FOREIGN KEY (`venta_id`) REFERENCES `venta`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE TABLE `impuesto` (
	`id` text PRIMARY KEY NOT NULL,
	`nombre` text NOT NULL,
	`tipo` text NOT NULL,
	`alicuota` real NOT NULL,
	`codigo_arca` text,
	`predeterminado` integer DEFAULT false NOT NULL,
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
CREATE TABLE `sync_aplicando` (
	`id` integer PRIMARY KEY NOT NULL
);
--> statement-breakpoint
CREATE TABLE `sync_outbox` (
	`seq` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`tabla` text NOT NULL,
	`fila_id` text NOT NULL,
	`operacion` text NOT NULL,
	`version` integer NOT NULL,
	`fila` text NOT NULL,
	`fecha` integer NOT NULL,
	`enviado_en` integer
);
--> statement-breakpoint
CREATE TABLE `sync_recibido_en_espera` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`seq` integer NOT NULL,
	`tabla` text NOT NULL,
	`fila_id` text NOT NULL,
	`cambio` text NOT NULL,
	`motivo` text NOT NULL,
	`recibido_en` integer NOT NULL
);--> statement-breakpoint
CREATE INDEX `ix_comprobante_venta` ON `comprobante` (`venta_id`);
