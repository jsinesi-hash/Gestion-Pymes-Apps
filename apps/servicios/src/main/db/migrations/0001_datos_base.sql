-- ADR-163 — Lo que `drizzle-kit` no genera: índices parciales y las claves de configuración de fábrica.
-- `parametros:set` solo ACTUALIZA claves que ya existen: una clave sin sembrar no se guarda y no da error.
CREATE UNIQUE INDEX `ux_rol_permiso_override` ON `rol_permiso_override` (`rol_id`,`permiso_id`);
--> statement-breakpoint
CREATE INDEX `ix_sync_outbox_pendiente` ON `sync_outbox` (`seq`) WHERE `enviado_en` IS NULL;
--> statement-breakpoint
CREATE INDEX `ix_venta_anulada` ON `venta` (`id`) WHERE `estado` = 'anulada';
--> statement-breakpoint
CREATE UNIQUE INDEX `ux_sync_recibido_en_espera_seq` ON `sync_recibido_en_espera` (`seq`);
--> statement-breakpoint
-- Del negocio. Con hora 0: si algún día hay varias cajas, estos valores no pisan los que otra ya cargó.
INSERT INTO `configuracion_negocio` (`id`, `valor`, `tipo`, `descripcion`, `origin_id`, `updated_at`) VALUES
	('caja_modo', 'por_terminal', 'string', 'Cómo trabajan las cajas: por_terminal (cada terminal su turno) o compartida (un turno para todo el negocio, solo con varias terminales)', 'C1', 0),
	('umbral_diferencia_caja_centavos', '5000000', 'number', 'Diferencia máxima de efectivo en el arqueo sin autorización del Supervisor', 'C1', 0),
	('bloqueo_inactividad_habilitado', 'false', 'bool', 'Bloqueo por inactividad: pide la contraseña para retomar', 'C1', 0),
	('bloqueo_inactividad_minutos', '15', 'number', 'Minutos de inactividad antes del bloqueo', 'C1', 0),
	('inicio_personalizable_habilitado', 'true', 'bool', 'Pantalla de inicio según el rol o elegida por cada usuario, y favoritos en el menú', 'C1', 0),
	('arca_cuit', '', 'string', 'Facturación: CUIT del negocio, solo dígitos', 'C1', 0),
	('arca_razon_social', '', 'string', 'Facturación: razón social o nombre del titular', 'C1', 0),
	('arca_domicilio_comercial', '', 'string', 'Facturación: domicilio comercial', 'C1', 0),
	('arca_condicion_iva', '', 'string', 'Facturación: condición frente al IVA (Responsable Inscripto, Monotributo o Exento)', 'C1', 0),
	('arca_ingresos_brutos', '', 'string', 'Facturación: número de ingresos brutos', 'C1', 0),
	('arca_inicio_actividades', '', 'string', 'Facturación: fecha de inicio de actividades (AAAA-MM-DD)', 'C1', 0),
	('arca_monto_identificar_centavos', '', 'number', 'Facturación: importe en centavos desde el que hay que identificar al consumidor final', 'C1', 0);
--> statement-breakpoint
-- De esta PC.
INSERT INTO `parametros_sistema` (`clave`, `valor`, `tipo`, `descripcion`) VALUES
	('smtp_host', '', 'string', 'Host del servidor SMTP para envío de emails'),
	('smtp_port', '587', 'number', 'Puerto SMTP (587 STARTTLS, 465 SSL)'),
	('smtp_secure', 'false', 'bool', 'true = TLS directa (465); false = STARTTLS (587)'),
	('smtp_from', '', 'string', 'Dirección remitente de los emails'),
	('smtp_user', '', 'string', 'Usuario de autenticación SMTP'),
	('backup_auto_habilitado', 'true', 'bool', 'Hacer un backup automático al cerrar la caja'),
	('backup_destino_local', '', 'string', 'Carpeta destino de los backups'),
	('backup_retencion_dias', '30', 'number', 'Días que se conservan los backups'),
	('backup_retencion_cantidad', '10', 'number', 'Backups automáticos recientes protegidos por carpeta'),
	('backup_retencion_piso', '3', 'number', 'Mínimo de backups automáticos que siempre se conservan por carpeta'),
	('backup_retencion_size_mb', '0', 'number', 'Tope de tamaño por carpeta en MB (0 = sin tope)'),
	('backup_incluir_certs', 'false', 'bool', 'Incluir los certificados de ARCA en los backups (requiere contraseña)'),
	('facturacion_arca_habilitada', 'false', 'bool', 'Facturación electrónica con ARCA en esta caja'),
	('arca_punto_venta', '', 'number', 'Facturación: punto de venta de esta caja en ARCA'),
	('arca_ambiente', 'homologacion', 'string', 'Facturación: ambiente de ARCA (homologacion o produccion)'),
	('arca_formato_impresion', 'rollo', 'string', 'Facturación: papel de las facturas en esta caja (rollo o a4)');
