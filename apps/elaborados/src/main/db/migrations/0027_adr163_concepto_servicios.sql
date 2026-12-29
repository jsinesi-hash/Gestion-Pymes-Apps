-- ADR-163 (PR10) — Facturar servicios: concepto de ARCA, período prestado y vencimiento del pago. Aditiva: null = productos.
ALTER TABLE `comprobante` ADD `concepto` integer;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `servicio_desde` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `servicio_hasta` text;
--> statement-breakpoint
ALTER TABLE `comprobante` ADD `vencimiento_pago` text;
