# Versiones publicadas

Catálogo de cada versión de las apps: qué trajo, de qué commit sale, dónde está su release y qué ADRs la documentan.
El mapa de versiones vigente es el de ADR-148. Cada app tiene su propia línea de versiones y sus tags (`retail-vX.Y.Z`,
`elaborados-vX.Y.Z`).

**Dónde se publica:**
- **Notas e instaladores:** releases de este repo (`Gestion-Pymes-Apps`).
- **Feed de auto-update de Retail:** `jsinesi-hash/Ferreteria-releases` (repo público, solo assets). La app instalada ofrece
  la última versión publicada ahí.
- **Antes del monorepo (hasta 1.1.1):** el código vivía en `jsinesi-hash/ferreteria-app`.

**Estado del feed (2026-12-14):** ofrece **2.0.0**. Antes de publicarla se probó la actualización sobre una base de 1.1.1 con
datos: pasa de 50 a 64 migraciones y conserva productos, clientes, ventas, movimientos, stock e integridad; los montos
pasan exactos a centavos. En el feed también quedaron 1.2.0 y 2.0.0-beta (como versión de prueba).

**Instaladores:** se construyen desde cada tag con `pnpm dist:full` en la app y se prueban con `pnpm smoke`. No están
firmados (Windows muestra «Windows protegió tu PC»).

## Retail (`ferreteria-client`)

| Versión | Fecha | Tag | Alcance | ADRs |
|---|---|---|---|---|
| 1.0.0 | 2026-07-17 | `v1.0.0` (ferreteria-app) | R1 + R3: núcleo local offline | ADR-001…043 |
| 1.1.0 | 2026-09-14 | `v1.1.0` (ferreteria-app) | Remitos, Presupuestos, Agenda, Motor de Precios v2, mejoras UX | ADR-044…090 |
| 1.1.1 | 2026-09-18 | `v1.1.1` (ferreteria-app) | Arreglo de instalación y mejoras menores | — |
| 1.2.0 | 2026-11-16 | `retail-v1.2.0` | **Cierre de Retail offline:** base multi-rubro, seguridad y RBAC editable | ADR-091…148 |
| 2.0.0-beta | 2026-11-23 | `retail-v2.0.0-beta` | **Versión distribuida (red local):** varias cajas con un servidor en el local | ADR-149…158 |
| 2.0.0 | 2026-12-08 | `retail-v2.0.0` | **Operación distribuida:** conflictos, indicador, caja compartida, backup del servidor y recuperación tras restaurarlo | ADR-155, 159, 160 |

### 1.0.0 — Estable pre-ARCA (R1 + R3)
- **Núcleo local:** se vende y se trabaja sin internet. Incluye:
  - POS con lector de códigos;
  - stock con libro de movimientos;
  - catálogo con SKU propio y QR;
  - caja con arqueo;
  - clientes y cuenta corriente;
  - roles Operador y Supervisor.
- **Compras y crédito:** órdenes de compra, recepción, costos por proveedor e importación de listas de costos.
- **Sin fiscal:** el ticket es interno; la facturación ARCA queda para 1.3.0.

### 1.1.0 — Remitos, Presupuestos, Agenda y mejoras UX
- Remitos de entrega: emitir, conformar y anular.
- Presupuestos: crear, emitir y convertir a venta.
- Agenda con rutinas y avisos operativos.
- Motor de Precios v2: listas, promociones, recálculos y cambios programados.
- Búsqueda por similitud y sinónimos.
- Temas y modos de la app.
- Inicio con favoritos.

### 1.1.1 — Arreglo de instalación
- Matriz de roles y permisos, en modo consulta.
- Modo oscuro legible y nuevas tipografías.
- Costos de proveedor con matcheo global.
- Exportación en más listados.
- Corrección del acceso directo del instalador.

### 1.2.0 — Cierre de Retail offline
Última versión pensada solo para trabajar en una PC.
- Roles y permisos editables.
- Autorizaciones en el momento por permiso, no por rol.
- Recuperación de contraseña por mail.
- Bloqueo tras intentos fallidos.
- Registro de errores y backups firmados.
- Ticket con todos los medios de pago.
- **Por dentro:**
  - el monorepo multi-rubro con el núcleo `@core/*` (ADR-091/092);
  - los permisos en el proceso principal (ADR-145…147);
  - las revisiones P0–P2 (ADR-114…125).

### 2.0.0-beta — Versión distribuida en la red local
- Varias cajas con los mismos datos: una PC del local hace de servidor.
- Cada caja sigue vendiendo sin red y se pone al día sola.
- Emparejamiento con certificado y huella.
- «Servidor en esta PC» lo instala como servicio.
- Stock que queda negativo por ventas simultáneas: avisa una vez y bloquea ese producto hasta corregirlo (ADR-153).
- Códigos de producto por bloques, sin repetirse entre cajas (ADR-154).
- **Por dentro:**
  - la preparación local de F1 (registro de sync, numeración por terminal, saldos como proyección);
  - el dinero en centavos (ADR-157);
  - el hub de F2 (ADR-150, 152, 158).

### 2.0.0 — Operación distribuida
- **Conflictos:** el Supervisor los ve y los resuelve desde cualquier caja (ADR-159).
- **Indicador de sync** en la barra superior de cada caja.
- **Caja compartida** con un solo turno para todo el local (ADR-155).
- **Backup diario del servidor,** y recuperación automática de las cajas si se lo restaura (ADR-160).
- Sigue funcionando sola, sin servidor, si no se empareja.

## Elaborados (`elaborados-client`, heladería)

| Versión | Fecha | Tag | Alcance | ADRs |
|---|---|---|---|---|
| 1.0.0 | 2026-10-15 | `elaborados-v1.0.0` | Primera versión: POS con sabores, producción, compras, listas de precio, reportes | ADR-092…113 |

### 1.0.0 — Primera versión
- **POS:** categorías, sabores con mínimo, máximo y recargo, pedidos en espera y para llevar, anulación con Supervisor.
- **Producción:** recetas y consumo de insumos a granel.
- **Compras:** insumos con costo promedio.
- **Comercial:** listas de precio por cliente, reportes y exportación.
- **Datos demo** gestionables.
- **Instalación manual** con NSIS; no tiene feed de actualización.

## Pendiente
- **Retail 1.3.0:** fiscal ARCA (R2; ADR-013 sigue abierto).
- **F4, el hub en la nube (ADR-161):** en curso. Va a salir en una versión `2.x` de Retail.
- **Elaborados:** en `main` ya tiene la fase online (cajas en red local, conflictos, caja compartida), pero su versión sigue en 1.0.0. Falta decidir qué número lleva.
