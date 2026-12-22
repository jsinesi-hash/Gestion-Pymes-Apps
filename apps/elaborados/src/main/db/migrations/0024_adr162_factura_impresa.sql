-- R2 PR5 (ADR-162) — Datos con que se emitió cada factura, para reimprimirla igual aunque cambie la configuración, y el
-- papel de esta caja. Aditiva: las columnas quedan en null hasta que ARCA autoriza la factura.
ALTER TABLE `comprobante` ADD `emisor_cuit` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `emisor_razon_social` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `emisor_domicilio` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `emisor_ingresos_brutos` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `emisor_inicio_actividades` text;
--> statement-breakpoint
INSERT OR IGNORE INTO `parametros_sistema` (`clave`, `valor`, `tipo`, `descripcion`)
VALUES ('arca_formato_impresion', 'rollo', 'string', 'Facturación: papel de las facturas en esta caja (rollo o a4)');
