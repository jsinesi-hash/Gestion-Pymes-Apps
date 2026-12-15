# Plan: F4 de la fase online — el hub en la nube

**Origen:** análisis `docs/Revisiones/2026-11-16-analisis-fase-online.md` §5 (F4 · SaaS), ADR-149 (Postgres en la nube detrás de la misma interfaz), ADR-150 (protocolo), ADR-156 (acceso remoto = una caja más contra el hub en la nube). **ADR nuevo:** ADR-161.
**Complejidad:** alta (5 PRs). **Estado:** aprobado el 2026-12-14 (con las decisiones A–D); PR1 a PR5 hechos (F4 cerrada; servidor real sin verificar).

## Decisiones del usuario (2026-12-08)

1. **Servidor Linux, sin atarse a un proveedor.** F4 entrega un servicio Node + Postgres que se instala en cualquier VPS Linux, probado acá, y una guía de instalación. Contratar y crear el servidor queda para después y es decisión del usuario.
2. **Un esquema de Postgres por negocio.** Cada negocio tiene sus tablas en su propio esquema, con el mismo DDL que ya genera ADR-149. Los índices únicos (SKU, nombres) funcionan igual y un negocio no puede leer los datos de otro.
3. **Un hub o el otro.** Un negocio usa el hub de la red local o el de la nube, nunca los dos encadenados. Pasar de la red local a la nube es volver a emparejar las cajas, y la primera sube su base como semilla.
4. **Alta por comando.** El operador da de alta un negocio con un comando en el servidor, que devuelve el primer código de emparejamiento. No hay registro público ni cobro: los medios de pago electrónicos están fuera de alcance (CLAUDE.md §10).

## Decisiones que propone este plan (a confirmar al aprobarlo)

- **A. Certificado: el mismo esquema que en la red local** (autofirmado, con la huella fijada al emparejar), en lugar del TLS público que preveía ADR-150 §1.
  - Así no hace falta dominio ni renovar certificados.
  - Fijar la huella sigue protegiendo contra un intermediario.
  - El TLS público queda para cuando haya un frontend web (§3.14 del análisis), que es cuando un navegador lo necesita.
  - Esto **corrige ADR-150 §1** y se anota en ADR-161.
- **B. Dependencia nueva `pg` (node-postgres)** en `@core/hub`, como dependencia de ejecución. Es el driver estándar de Postgres, sin dependencias nativas. Alternativa descartada: `postgres` (porsager), igual de liviano pero menos conocido.
- **C. Dependencia nueva `@electric-sql/pglite-socket`**, como devDependency, solo para la prueba de punta a punta. Expone el PGlite que ya usamos en B3 como un servidor Postgres local, así que `pg` se conecta sin instalar Postgres ni Docker en este equipo.
- **D. Un proceso por app en el servidor:** el hub de Retail y el de Elaborados por separado, con su puerto, porque cada uno sirve el esquema de su app. Cada proceso atiende a todos los negocios de esa app.

## Diseño

### Almacenamiento asíncrono (`@core/hub`)
Hoy `AlmacenHub`, `RegistroTerminales` y `CoordinacionHub` son síncronos porque better-sqlite3 lo es. Postgres es asíncrono, así que las tres interfaces pasan a devolver promesas.
- La implementación SQLite las envuelve sin cambiar su lógica.
- El servidor ya atiende cada pedido de forma asíncrona y solo agrega `await`.

Las dos implementaciones corren **los mismos tests de contrato**: los de `almacen`, `epoca`, `terminales` y `coordinacion`, parametrizados por motor.

### Postgres (`@core/hub/postgres`)
- **Cliente SQL mínimo:** `consulta(sql, params)` y `transaccion(fn)` con savepoints. Tiene dos adaptadores: `pg` (producción) y PGlite (tests).
- **Tablas del hub** (`hub_cambio`, `hub_recibido`, `hub_conflicto`, `hub_en_espera`, `hub_terminal`, `hub_codigo`, `hub_coordinadora`, `hub_bloque`, `hub_caja_compartida`, `hub_epoca`): DDL Postgres propio y versionado.
- **Tablas de la app:** `ddlPostgres` de ADR-149, con las FK diferidas y los índices únicos parciales.
- **Actualizar el esquema de un negocio** al cambiar de versión. Como las migraciones son aditivas (baranda de F3 PR6), el hub compara las tablas Drizzle con `information_schema` y crea las tablas, columnas e índices que faltan. No hace falta mantener una segunda cadena de migraciones a mano.
- **Conversión de tipos**, en los dos sentidos:
  - los booleanos viajan como 0/1 y en Postgres son `boolean`;
  - `bigint` vuelve de `pg` como texto y se convierte a número;
  - lo que sale por pull y snapshot tiene la misma forma que en SQLite.
- **Errores:** los códigos `23505` (unicidad) y `23503` (FK) se traducen a los mismos estados de SQLite.
- **Referencias rotas:** reemplazan a `PRAGMA foreign_key_check` (el hub las usa para los cambios en espera). Se generan desde las FK de Drizzle, solo sobre las filas del lote: `NOT EXISTS` contra la tabla padre.

### Varios negocios (esquema por negocio)
- **Registro global:** `public.hub_negocio` guarda el id (corto, para la URL), el nombre, el esquema, `creado_en` y `baja_en`.
- **URL de cada negocio:** `https://<servidor>:<puerto>/n/<negocio>`. La caja guarda la URL entera; el transporte ya conserva la ruta. Las rutas del protocolo no cambian.
- **Cada pedido** se atiende dentro de una transacción con `SET LOCAL search_path` al esquema del negocio. Un negocio inexistente o dado de baja responde 401, igual que una credencial mala, para no revelar qué negocios existen.
- **Comandos del operador:**
  - `alta-negocio <id> <nombre>` (devuelve el primer código);
  - `negocios`;
  - `codigo <negocio>`;
  - `terminales <negocio>`;
  - `revocar <negocio> <caja>`;
  - `baja-negocio <negocio>` (lógica: deja de atender y no borra datos);
  - `nueva-epoca <negocio>` (después de restaurar un negocio a mano).
- **Límites por dirección:** los de emparejar ya existen y se suma un límite global de pedidos por segundo.

### Despliegue en un servidor Linux
- **Build Node del hub de nube de cada app,** sin Electron (`hub-nube.js`, con el esquema, el registro y las migraciones de la app). Se configura con `DATABASE_URL`, `GESTION_HUB_PUERTO` y `GESTION_HUB_DIR`, que guarda el certificado.
- **Servicio systemd** con su archivo de unidad y los logs en journald.
- **`GET /v1/salud`, sin credencial:** devuelve la versión y si Postgres responde, para un monitor externo.
- **Backup:** `pg_dump` diario de cada esquema con rotación (un script y el timer de systemd). Después de restaurar un negocio, el comando `nueva-epoca` hace que sus cajas se recuperen solas, como con ADR-160.
- **Guía** `docs/hub-nube-linux.md`:
  - crear el servidor;
  - instalar Node y Postgres;
  - firewall;
  - el servicio;
  - el backup;
  - dar de alta un negocio;
  - pasar un negocio de la red local a la nube;
  - acceso remoto.

### Caja
- En la pantalla Sincronización, emparejar acepta una URL con ruta (`/n/<negocio>`) y lo explica en la ayuda.
- **Pasar de la red local a la nube**, con el procedimiento existente:
  1. Desemparejar todas las cajas sin cambios pendientes.
  2. La más al día se empareja con la nube y sube su base como semilla.
  3. Las demás bajan el snapshot.

  Se prueba de punta a punta y se documenta. No hace falta código nuevo salvo lo que aparezca en la prueba.

## PRs

### PR1 — Interfaces asíncronas del hub, sin cambiar el comportamiento — hecho (2026-12-14)

> En vez de volver asíncronas las implementaciones de SQLite, el contrato acepta las dos formas (`Asincronico<I>`: el
> valor o una promesa). SQLite sigue síncrono y sus usuarios directos (comandos, tests) no cambian.
- **Qué cambia:** `AlmacenHub`, `RegistroTerminales` y `CoordinacionHub` devuelven promesas, y la implementación SQLite las envuelve.
- **Dónde:** `servidor.ts`, `arranque.ts`, `respaldo.ts` (traspaso) y los tests del hub y de las apps que los usan directamente (convergencia, `restauracion-hub`, `hub-almacen`).
- **Validación:** la suite completa pasa sin cambios de comportamiento.

### PR2 — Almacén Postgres — hecho (2026-12-14)

> `pg` pasa al PR4: acá alcanza con el cliente SQL y PGlite, y agregar una dependencia obliga a reinstalar (deja huecos
> en `node_modules`). Apareció que hacen falta los valores por defecto en Postgres (convivencia de versiones) y que la
> secuencia puede tener huecos; con varias conexiones (PR4) las escrituras de cada negocio tienen que serializarse.
- **Qué agrega:** el cliente SQL con los adaptadores `pg` y PGlite; el DDL del hub; la conversión de tipos; las referencias rotas; la actualización aditiva del esquema; y terminales y coordinación en Postgres.
- **Tests:** los de contrato corren contra SQLite y contra PGlite, y se agrega uno de actualización del esquema (la versión N+1 agrega una columna y el hub la crea).

### PR3 — Varios negocios — hecho (2026-12-14)

> Los comandos del operador quedan como funciones (`ejecutarComandoNube`); el PR4 los conecta a la línea de comandos
> del servidor junto con `pg`. Los clientes de cada negocio comparten la cola de la conexión.
- **Qué agrega:**
  - `hub_negocio`;
  - el ruteo por `/n/<negocio>` con `search_path`;
  - los comandos del operador;
  - el límite global;
  - la URL con ruta en la pantalla de emparejar.
- **Tests:**
  - dos negocios en el mismo hub no se ven entre sí, ni con una credencial cruzada;
  - un negocio dado de baja responde 401;
  - el alta devuelve un código.

### PR4 — Despliegue — hecho (2026-12-15)

> `pg` no entra al monorepo: lo instala el `package.json` del paquete en el servidor, y la entrada de cada app lo carga
> al conectarse. El cliente del pool serializa las transacciones de cada negocio con `pg_advisory_xact_lock`.
- **Qué agrega:**
  - el build Node de `hub-nube` de Retail y de Elaborados;
  - el servicio systemd;
  - `/v1/salud`;
  - el backup con `pg_dump`;
  - la guía `docs/hub-nube-linux.md`.
- **Tests:**
  - la unidad de systemd generada;
  - `/v1/salud`;
  - el script de backup con un Postgres de prueba (pglite-socket).

### PR5 — Prueba de punta a punta y cierre — hecho (2026-12-15)
Hub de nube de Retail corriendo en este equipo contra pglite-socket, con dos negocios:
1. **Pasar de la red local a la nube:** un negocio con dos cajas en el hub local de F3 se pasa a la nube; los datos y el stock coinciden.
2. **Acceso remoto:** una tercera caja, «desde casa», se empareja con el mismo negocio y ve sus ventas.
3. **Aislamiento:** el otro negocio no ve nada del primero.
4. **Restauración:** se restaura un negocio con `pg_dump` y `nueva-epoca`, y sus cajas se recuperan solas.
5. **Elaborados,** en versión corta.

Al final se pasa la guía de Linux a mano, sin verificar en un servidor real (lo mismo que con el checklist de F3). Va con el cierre documental y la versión de Retail a definir: `2.x`, según el mapa de ADR-148.

## Riesgos

| Riesgo | Mitigación |
|---|---|
| El cambio a interfaces asíncronas toca muchos tests | El PR1 va solo, sin cambios de comportamiento, con la suite como red. |
| Diferencias de tipos SQLite ↔ Postgres (booleanos, `bigint` como texto, `REAL` → `double precision`) | Una sola capa de conversión y tests de contrato con los dos motores, comparando filas de pull y snapshot. |
| Postgres no informa qué FK diferida falla | Las consultas de referencias rotas se generan desde Drizzle y se corren antes del `COMMIT`, como hoy `foreign_key_check`. |
| Latencia por red: hoy el hub hace varias consultas por fila | Para un negocio chico alcanza. Se mide en la prueba de punta a punta y se agrupa por lote solo si hace falta. |
| Seguridad expuesta a internet | Credencial por caja (hash en la base), certificado con la huella fijada, límites por dirección y globales, cuerpo limitado (ya existe), 401 sin distinguir el negocio. Firewall y actualizaciones del sistema en la guía. |
| Sin Postgres ni servidor real para probar | PGlite y pglite-socket en los tests y en la prueba de punta a punta. El primer despliegue real va con la guía y se anota como no verificado. |
| Costos de infraestructura | Fuera del código: la guía apunta a un VPS chico (un núcleo, 1–2 GB) y no contrata nada. |

## Aceptación
- [x] PR1–PR5 mergeados, cada uno con la suite completa en serie en verde y su cierre documental.
- [x] Los mismos tests de contrato pasan con SQLite y con Postgres.
- [x] Un servidor atiende a varios negocios, cada uno en su esquema, sin que se vean.
- [x] Un negocio pasa de la red local a la nube sin perder datos.
- [x] Una caja fuera del local, emparejada con la nube, trabaja como las demás (acceso remoto, ADR-156).
- [x] Restaurar un negocio y correr `nueva-epoca` hace que sus cajas se recuperen solas. (verificado `nueva-epoca` con el servicio andando; `pg_dump`/`pg_restore` sin probar: no hay Postgres en este equipo)
- [x] El hub de la red local y el modo standalone, sin cambios.
