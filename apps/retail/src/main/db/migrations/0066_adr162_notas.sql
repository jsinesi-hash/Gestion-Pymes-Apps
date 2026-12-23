-- R2 PR6 (ADR-162) — Buscar los comprobantes de una venta y las ventas anuladas sin recorrer las tablas enteras: la caja lo
-- hace cada 30 segundos para emitir las notas de crédito que falten.
CREATE INDEX IF NOT EXISTS `ix_comprobante_venta` ON `comprobante` (`venta_id`);
--> statement-breakpoint
CREATE INDEX IF NOT EXISTS `ix_venta_anulada` ON `venta` (`id`) WHERE `estado` = 'anulada';
