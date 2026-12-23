-- ADR-164 — Claves del backup en Elaborados. Aditiva y retrocompatible.
-- `parametrosSetHandler` solo ACTUALIZA filas que ya existen: sin estas claves, Sistema → Backup/Restore
-- decía «Parámetros guardados.» sin guardar nada, y el backup automático al cerrar la caja no corría.
-- Mismos valores que las migraciones 0006 y 0042 de Retail. Son de la terminal (ADR-155): no sincronizan.
-- `INSERT OR IGNORE`: no pisa nada.
INSERT OR IGNORE INTO parametros_sistema (clave, valor, tipo, descripcion) VALUES
	('backup_auto_habilitado', 'true', 'bool', 'Habilitar backup automático al cerrar caja'),
	('backup_destino_local', '', 'string', 'Carpeta destino de backups (vacío = sin backup automático)'),
	('backup_retencion_dias', '30', 'number', 'Días de retención de archivos de backup'),
	('backup_retencion_cantidad', '10', 'number', 'Cantidad de backups automáticos recientes protegidos por carpeta'),
	('backup_retencion_piso', '3', 'number', 'Mínimo absoluto de backups automáticos conservados por carpeta'),
	('backup_retencion_size_mb', '0', 'number', 'Tope de tamaño por carpeta en MB; 0 = desactivado'),
	('backup_incluir_certs', 'false', 'bool', 'Incluir certificados AFIP en backups (requiere contraseña)');
