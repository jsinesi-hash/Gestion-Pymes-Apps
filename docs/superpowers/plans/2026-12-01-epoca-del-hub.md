# Plan: época del hub (las cajas detectan una restauración y se recuperan solas)

**Origen:** hallazgo de la prueba de punta a punta de F3 (PR7, 2026-11-30). **ADR nuevo:** ADR-160.
**Complejidad:** media (2 PRs). **Estado:** aprobado el 2026-12-01; PR1 y PR2 hechos (ADR-160 cerrado).

## Problema

`restaurar-backup` vuelve la base del hub a una copia. Las cajas no se enteran:

- sus filas siguen `synced`, así que lo que subieron después de la copia no vuelve a subir;
- su cursor queda adelantado. En la prueba, el hub volvió a la secuencia 1058 y la caja siguió en 1094, así que se saltearía los cambios 1059–1094 nuevos de las otras cajas;
- las tablas propias del hub también vuelven atrás:
  - una caja emparejada después de la copia pierde el acceso;
  - un bloque de SKU repartido después de la copia se puede volver a repartir, y eso da números repetidos;
  - el turno de caja compartida puede quedar en un estado viejo.

Hoy la única salida es el mensaje de PR7: «Volver a bajar la base del hub» en cada caja. Con eso se pierde lo que la copia no tenía.

## Decisiones (confirmadas por el usuario, 2026-12-01)

1. **Cada caja reenvía todo lo que tiene**, con el `origin_id` y la `version` propios de cada fila. Así el hub recupera también el trabajo de una caja que no vuelve.
2. **La caja sigue trabajando:** no cierra sesión ni reemplaza su base. Lleva el cursor al punto de la copia y baja lo nuevo.
3. **`restaurar-backup` trae de la base que pisa** (si se puede leer) lo más nuevo de `hub_terminal`, `hub_bloque` y `hub_caja_compartida`. Si no se puede leer, cada caja declara sus bloques al reenviar.

## Diseño

### Hub

- **Época:** tabla nueva `hub_epoca` (una fila), con:
  - `epoca` (UUID);
  - `desde_ms`;
  - `cursor_al_restaurar` (null si la base no viene de una restauración).

  Se agrega con la migración `0005_hub_epoca.sql`. Si la fila no existe, se crea al abrir el almacén. Las bases de antes no tienen época y la reciben así.
- **Marca de restauración:** `restaurarRespaldo` no toca el esquema de la copia, que puede ser más vieja. Deja `restaurado.json` en la carpeta del hub, con la fecha y la copia de origen. Al volver a iniciar, después de las migraciones, el hub:
  - ve la marca;
  - genera una época nueva con `cursor_al_restaurar = ultimoCursor()`;
  - borra la marca.

  De esta forma, restaurar dos veces seguidas genera dos épocas.
- **Traspaso de tablas del hub:** en `restaurarRespaldo`, después de copiar, se abre la base previa, que ya quedó en `hub-antes-de-restaurar-*.db`. Si abre y pasa `quick_check`:
  - `hub_terminal`: se insertan o reemplazan todas las filas, con credenciales y revocaciones;
  - `hub_bloque`: se suma lo que falte (`INSERT OR IGNORE`);
  - `hub_caja_compartida`: se toma el de la base previa.

  Si falla, se avisa en la salida y se sigue. En ese caso las cajas emparejadas después de la copia tienen que volver a emparejarse.
- **Protocolo 3:**
  - toda respuesta lleva `epoca`, igual que `hora_hub_ms`;
  - `GET /v1/estado` suma `epoca` y `cursor_al_restaurar`;
  - ruta nueva `POST /v1/reponer` (ver abajo). Un hub en 3 acepta cajas en 2, que siguen como hoy, sin detección.
- **`/v1/reponer`** (`PedidoReponer`): se sube en partes, con `inicio` y `fin`, igual que la semilla, pero sobre un hub no vacío.
  - El hub junta las partes de cada caja y al recibir `fin` aplica `almacen.reponerLote(cambios)` en un solo lote, con las FK diferidas.
  - Cada fila se aplica con **su propio `origin_id`**, no con el de la credencial, por el mismo LWW e idempotencia de `aplicarUno`:
    - lo idéntico no es cambio;
    - un libro distinto queda como `integridad`;
    - lo que pierde queda como `lww`;
    - una unicidad queda como conflicto.
  - El pedido lleva también los bloques vigentes de la caja (`serie`, `desde`, `hasta`), que se suman a `hub_bloque`.
  - Devuelve los rechazados (conflictos), pero no falla: lo que no entra queda en el log de conflictos como en cualquier push.

### Caja (`@core/main`)

- La caja guarda `sync_epoca_hub` en `parametros_sistema` al emparejar, al bajar el snapshot y al terminar una recuperación.
- **Detección** en `cliente.pedir`:
  - si la respuesta trae `epoca` y la caja tiene otra guardada, el hub fue restaurado;
  - si la caja no tiene ninguna (caja recién actualizada), la guarda sin recuperar;
  - señal de respaldo: un `pull` cuyo `hasta` es menor que el cursor de la caja también cuenta como restauración (cubre a una caja que se actualizó después de una restauración).
- **Recuperación** (`recuperarHubRestaurado`), en serie con push y pull:
  1. Pide `estado` para obtener la época y `cursor_al_restaurar`.
  2. Sube todas sus filas que sincronizan (`filasDeSemilla`) más sus bloques por `/v1/reponer`.
  3. Pone el cursor en `min(cursor, cursor_al_restaurar)`.
  4. Guarda la época.
  5. Hace un push normal de lo pendiente (el hub ya lo tiene y lo deduplica) y un pull.

  Si se corta a mitad de camino, la época no se guardó y se reintenta en el próximo ciclo. Repetirla no duplica nada.
- **Estado e indicador:**
  - `EstadoSync.recuperandoHub` y `ultimaRecuperacionMs`;
  - el indicador muestra «Recuperando el servidor…»;
  - Configuración → Sincronización dice «El servidor fue restaurado el … y esta caja reenvió sus datos».
- **Mensaje de `restaurar-backup`:** las cajas se recuperan solas al conectarse; lo que ninguna caja tenga se pierde.

## PRs

### PR1 — Hub: época, traspaso de tablas y `/v1/reponer` — hecho (2026-12-01)

> La fila que pierde al reponer tampoco se anota como recibida: si su caja de origen todavía la tiene pendiente,
> la sube con el LWW de siempre. El traspaso se hace al abrir la base (después de sus migraciones), no al copiar.

| Archivo | Acción |
|---|---|
| `packages/core-hub/migrations/0005_hub_epoca.sql` + journal | CREAR |
| `packages/core-hub/src/schema.ts` | `hub_epoca` |
| `packages/core-hub/src/respaldo.ts` | marca `restaurado.json` y traspaso de `hub_terminal`, `hub_bloque` y `hub_caja_compartida` |
| `packages/core-hub/src/almacen.ts` | `epoca()`, `abrirEpoca(marca)` y `reponerLote` (con el origen de cada fila) |
| `packages/core-hub/src/servidor.ts` | `epoca` en `responder`, `estado` y ruta `reponer` (partes por caja, como `semillas`) |
| `packages/core-hub/src/protocolo.ts` | `PROTOCOLO_VERSION = 3`, `RUTAS.reponer` y tipos |
| `packages/core-hub/src/arranque.ts` | consumir la marca al iniciar y el mensaje nuevo |
| tests `*.db.test.ts` | época nueva solo tras restaurar; traspaso; `reponerLote` (LWW con el origen de la fila, idempotente, libro distinto → integridad); bloques declarados |

### PR2 — Caja: detección, recuperación, indicador, prueba de punta a punta y cierre — hecho (2026-12-01)

> La señal de respaldo no es `hasta < cursor` en el pull (el hub devuelve el cursor pedido cuando no hay nada): la caja que
> nunca vio una época pide `estado` y compara su cursor. `bajarSnapshot` no conservaba la época: corregido para la rebaja.
> La recuperación vive en `cliente.ts` (no en un archivo aparte): corre en la misma cola que push y pull.

| Archivo | Acción |
|---|---|
| `packages/core-main/src/sync/cliente.ts` | leer y comparar la época; señal `hasta < cursor`; `recuperandoHub` en el estado |
| `packages/core-main/src/sync/recuperacion.ts` | CREAR: `recuperarHubRestaurado` |
| `packages/core-main/src/sync/terminal-sync.ts` / `arranque.ts` | guardar la época al emparejar y al hacer la rebaja |
| `packages/core-ui/` indicador + `ConfigSincronizacion.tsx` | texto «Recuperando el servidor…» y aviso de la última recuperación |
| tests | detección por época y por cursor; recuperación con corte a mitad (se reintenta e idempotente); cursor `min`; la caja sin época guardada no recupera |
| docs | ADR-160, `Estado.md`, ADR-Log, checklist de Linux y macOS (sacar el paso manual), el plan en «hecho» |

**Prueba de punta a punta (PR2):** el mismo escenario de PR7.

- Dos cajas de Retail, el hub con backup, y ventas y altas en las dos después de la copia.
- Se restaura y A queda apagada: B se recupera, su trabajo vuelve al hub y ve lo nuevo.
- Se prende A: se recupera, y su venta posterior a la copia, que solo tenía A, vuelve.
- Una caja emparejada después de la copia sigue entrando.
- No hay SKU repetidos.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| Reenviar la base entera es pesado | Mismo tamaño que la semilla, que ya funciona en partes con timeout largo; pasa una vez por restauración. |
| Una caja reenvía filas de otra con un `origin_id` ajeno | La caja está autenticada en la red del negocio. La fila conserva su autor real y gana por el mismo LWW. Se registra quién la reenvió en el log del hub. |
| Una restauración «para volver atrás» la deshacen las cajas al reenviar | El mensaje y el ADR dicen que restaurar es para una base perdida o dañada, no para deshacer cambios (ya era así en PR7). |
| No se puede leer la base previa, y entonces se reparte un bloque antes de que la caja que lo tenía lo declare | `minimo` del pedido de bloque ya sube con el mayor SKU que la caja conoce. Queda el caso de un bloque sin usar de una caja apagada. El mensaje de restaurar lo advierte y el conflicto de unicidad lo atrapa. |
| Caja en protocolo 2 con hub en 3 | Sigue como hoy, sin detección; el mensaje manual de PR7 vale para ella. |

## Aceptación

- [x] Tras `restaurar-backup` y reiniciar el hub, toda caja en protocolo 3 se recupera sola al conectarse, sin cerrar sesión.
- [x] Lo que tenía cualquier caja y no estaba en la copia vuelve al hub, incluido el trabajo de otra caja que no vuelve.
- [x] Ninguna caja se saltea cambios nuevos.
- [x] Las cajas emparejadas después de la copia siguen entrando, y no se repiten bloques (con la base previa legible).
- [x] Repetir o cortar la recuperación no duplica nada.
- [x] Standalone sin cambios; suite completa en serie en verde; cierre documental en cada PR.
