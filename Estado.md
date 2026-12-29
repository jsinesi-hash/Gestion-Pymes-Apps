# Estado del Proyecto — Sistema de Gestión Ferretería

> Fuente de verdad sobre qué está hecho, qué está en curso y qué viene después.
> Actualizar al completar cada fase o tomar una decisión de diseño significativa.

**Última actualización:** 2026-12-29 (**Las restauraciones quedan registradas en las tres apps** (ADR-169) — rama `claude/angry-chaum-e76015`: Elaborados y Servicios no tenían la tabla `restore_log`, así que restauraban bien pero sin anotar quién, cuándo ni desde qué archivo. La suma una migración aditiva en cada una. Sin cambios en pantalla. → siguiente: probar Servicios en una PC limpia y publicar.)

**Anterior:** 2026-12-29 (**Backups con contraseña** (ADR-168) — rama `claude/gracious-thompson-3f3596`: en las tres apps se define una contraseña en Backup/Restore y desde ahí todas las copias salen cifradas, también la del cierre de caja. Se abren con la contraseña o con un código de rescate que se ve una sola vez. Las copias viejas se siguen restaurando. Se quitó la casilla de certificados, que no hacía nada. → siguiente: probar Servicios en una PC limpia y publicar.)

**Anterior:** 2026-12-29 (**Servicios · PR12 — Reportes, demo e instalador 1.0.0** (ADR-163) — rama `feat/servicios-pr12-reportes`: ingresos por servicio, empleado y producto; ocupación y ausencias; todo exportable, también las comisiones. Datos de demo de estética e instalador probado con `pnpm smoke`. Último PR del plan. **Sin publicar ni etiquetar.** PR9 a PR12 están abiertos y encadenados: #131 → #132 → #133 → este. → siguiente: mergearlos, probar en una PC limpia y mostrárselo a la clienta.)

**Anterior:** 2026-12-29 (**Servicios · PR11 — Ficha del cliente y recordatorios** (ADR-163) — rama `feat/servicios-pr11-ficha`: ficha con lo que hay que saber antes de atender y evoluciones que se corrigen sin borrar, con registro de quién la abrió; recordatorio del turno por WhatsApp a mano y por email automático, apagado de fábrica. Los backups llevan la ficha sin cifrar: la pantalla lo avisa. → siguiente: PR12, reportes e instalador.)

**Anterior:** 2026-12-29 (**Servicios · PR10 — Facturar servicios con ARCA** (ADR-163, ADR-162) — rama `feat/servicios-pr10-facturar`: la factura informa si se vendieron productos, servicios o las dos cosas, con el período prestado y el vencimiento del pago. Retail y Elaborados mandan lo mismo que antes. Servicios suma Facturación ARCA y Comprobantes; apagado de fábrica. Probado solo contra el simulador. → siguiente: PR11, ficha y recordatorios.)

**Anterior:** 2026-12-29 (**Servicios · PR9 — Comisiones y entrega de propinas** (ADR-163) — rama `feat/servicios-pr9-comisiones`: al cobrar un servicio se anota la comisión de quien lo hizo; anular la venta la da vuelta. Equipo → Comisiones muestra lo del período y lo que se debe hoy, y desde ahí se paga la comisión o se entrega la propina, por la caja y sin pasarse. → siguiente: PR10, facturar servicios.)

**Anterior:** 2026-12-29 (**Caja: las señas y propinas devueltas no bajan «Total neto»** (ADR-167) — rama `fix/total-neto-senas`: el número nunca las sumó al entrar, así que tampoco las resta al devolverlas; se siguen viendo en «Otros movimientos». Solo se nota en Servicios. → siguiente: PR9 de Servicios, comisiones.)

**Anterior:** 2026-12-28 (**Caja: «Total neto» sin restar dos veces las anuladas** (ADR-167) — rama `fix/caja-total-neto`, apilada sobre `fix/caja-vuelto`: en las tres apps, el número es ventas confirmadas menos gastos, retiros y otros egresos, sin las anulaciones. La lista de abajo ya no las muestra y pasa a llamarse «Otros movimientos». → siguiente: publicarlo junto con el ADR-166.)

**Anterior:** 2026-12-28 (**Caja: el vuelto ya no infla el efectivo esperado** (ADR-166) — rama `fix/caja-vuelto`: con vuelto, el arqueo esperaba lo que entregó el cliente y no lo que quedaba en el cajón, y el cierre mostraba un faltante falso. Ahora entra el neto en las tres apps y anular saca lo que entró, también en ventas viejas. El dashboard de caja de Retail informa el efectivo neto. **Un turno abierto al actualizar cierra todavía con esa diferencia**: conviene actualizar con la caja cerrada. → siguiente: publicarlo con Retail 2.2.0 y Elaborados 2.1.0.)

**Anterior:** 2026-12-28 (**Servicios · PR8 — Señas y propinas** (ADR-163) — rama `feat/servicios-pr8-senas`: la seña se toma desde el turno, entra a la caja en el momento y se descuenta al cobrar sin volver a sumar. Si el cliente cancela o falta hay que elegir: a favor, perdida o devuelta. La propina se carga al cobrar, por empleado y medio, aparte del total. → siguiente: PR9, comisiones.)

**Anterior:** 2026-12-28 (**Servicios · PR7 — Cobrar** (ADR-163) — rama `feat/servicios-pr7-cobro`: pantalla Cobrar para un turno, productos sueltos o las dos cosas; ticket, anulación y últimas ventas. Finalizar un turno descuenta sus insumos y avisa si no alcanzaban; un producto sin stock no se vende. Anular deja el turno otra vez por cobrar. → siguiente: PR8, señas y propinas.)

**Anterior:** 2026-12-28 (**Servicios · PR6 — Stock compartido** (ADR-163) — rama `feat/servicios-pr6-stock`: el stock de Elaborados pasa al paquete `@core/stock`, sin migración ni cambios para esa app. Servicios suma la pantalla Stock (entradas con costo, conteos, pérdidas, mínimos, precio de venta e historial) y los insumos de cada servicio. Todavía no se descuenta nada solo. → siguiente: PR7, cobrar.)

**Anterior:** 2026-12-28 (**Servicios · PR5 — Agenda** (ADR-163) — rama `feat/servicios-pr5-agenda`: es la pantalla de inicio. Día con una columna por empleado y semana de un empleado; reservar desde un hueco, mover arrastrando o con el formulario, alta rápida de cliente, llegada sin turno y cambios de estado. Cargar una ausencia, un feriado o un horario avisa qué turnos quedaron afuera. → siguiente: PR6, stock compartido.)

**Anterior:** 2026-12-23 (**Servicios · PR4 — Turnos, sin pantalla** (ADR-163) — rama `feat/servicios-pr4-turnos`: disponibilidad, reserva, cambios, estados y huecos libres. Un turno que no entra pide confirmación y queda registrado; en las esperas el empleado queda libre. Sin `turno.ver_todos` cada uno ve y toca solo su agenda. No se da de baja a un empleado o recurso con turnos por venir. → siguiente: PR5, la agenda.)

**Anterior:** 2026-12-23 (**Servicios · PR3 — Catálogo de servicios** (ADR-163) — rama `feat/servicios-pr3-servicios`: menú Servicios con el catálogo (precio o «a confirmar», impuesto, recurso que ocupa y duración en partes, con esperas en las que el empleado queda libre) y sus categorías. En Equipo → Empleados se marca qué hace cada uno, con precio, duración o comisión propios. Permiso `servicio.gestionar`, solo Supervisor. → siguiente: PR4, turnos.)

**Anterior:** 2026-12-23 (**Servicios · PR2 — Empleados, horarios y recursos** (ADR-163) — rama `feat/servicios-pr2-equipo`: menú Equipo con empleados (usuario opcional, comisión, color), horario semanal con horario cortado, ausencias por días o por horas, feriados y recursos. Permiso `empleado.gestionar`, solo Supervisor. → siguiente: PR3, servicios.)

**Anterior:** 2026-12-23 (**Servicios · PR1 — La app arranca** (ADR-163) — rama `feat/servicios-pr1-app-base`: tercera app del monorepo, `apps/servicios`, para negocios que venden tiempo de una persona. Primer cliente: un centro de estética. Una sola PC, sin internet. Este PR trae la base que ya da el núcleo (ingreso, clientes, caja, cuenta corriente, usuarios, backup y correo) y el rol PROFESIONAL. Plan de 12 PRs aprobado. → siguiente: PR2, empleados, horarios y recursos.)

**Anterior:** 2026-12-23 (**Backup: aviso de carpeta sin guardar** (ADR-164) — rama `fix/aviso-carpeta-backup`, apilada sobre `fix/elaborados-claves-backup`: en Retail y Elaborados, Sistema → Backup/Restore avisa «El backup automático no está activo: guardá la carpeta destino.» mientras la carpeta que se ve sea solo la propuesta, y la pantalla de cierre de caja avisa que no se va a hacer la copia. Si falla al guardar, la pantalla lo dice. → siguiente: publicarlo con el ADR-164.)

**Anterior:** 2026-12-23 (**Elaborados: la configuración de backup se guarda** (ADR-164) — rama `fix/elaborados-claves-backup`: Sistema → Backup/Restore decía «Parámetros guardados.» sin guardar, y el backup automático al cerrar la caja no corría. Faltaban las claves `backup_*` en la base; las siembra la migración `0026`. **Quien ya usaba Elaborados 2.0.0 tiene que entrar a esa pantalla y guardar de nuevo**: lo que creyó configurar no quedó en ningún lado. → siguiente: publicarlo en una versión de Elaborados.)

**Anterior:** 2026-12-23 (**Los tests del main fallan si la corrida se corta** (ADR-165) — rama `fix/test-node-caida`: `test-node.cjs` devolvía 0 aunque Electron se cayera antes de terminar la suite. Ahora exige una constancia de que vitest llegó al final, además del código de salida. Los cuatro `test-node.cjs` usan un solo runner en `scripts/`. No cambia nada en las apps.)

**Anterior:** 2026-12-23 (**R2 · PR8 — Homologación real, producción y versiones** (ADR-162) — rama `feat/r2-pr8-homologacion`: con un certificado de WSASS, ARCA de homologación autorizó facturas, notas de crédito y de débito A, B y C sin cambiar el cliente; un corte después de autorizar recupera el mismo CAE. Las respuestas reales quedan en los tests. Cada caja puede pasar a producción desde Sistema → Facturación ARCA: queda apagada y pide su certificado. Versiones Retail 2.2.0 y Elaborados 2.1.0, sin publicar. → siguiente: validar los puntos abiertos con un contador; la primera factura real la emite el usuario.)

**Anterior:** 2026-12-23 (**R2 · PR7 — Pantalla de comprobantes** (ADR-162) — rama `feat/r2-pr7-comprobantes`: listado de facturas y notas con filtros y exportación, volver a pedir las rechazadas y facturar una venta que quedó sin factura. La barra superior dice hace cuánto esperan las pendientes y cuántas se rechazaron. Solo se ve en una caja con la facturación encendida. → siguiente: PR8, homologación real; bloqueado hasta tener el certificado.)

**Anterior:** 2026-12-22 (**R2 · PR6 — Notas de crédito y débito** (ADR-162) — rama `feat/r2-pr6-notas`: anular una venta facturada ya no se rechaza, sale su nota de crédito por el total, aunque la factura esté en duda o la anulación venga de otra caja. Desde el detalle de la venta, un Supervisor puede emitir una nota de débito (al contado o a cuenta corriente). Las notas se imprimen como la factura. → siguiente: PR7, comprobantes y exportación.)

**Anterior:** 2026-12-22 (**R2 · PR5 — Factura impresa** (ADR-162) — rama `feat/r2-pr5-factura-impresa`: con CAE, el ticket del mostrador y el detalle de la venta en Caja imprimen la factura A, B o C con su QR, en rollo de 80 mm o en A4 según lo que elija cada caja. Contenido según las resoluciones vigentes. Cada factura guarda los datos del negocio con que se emitió, para reimprimirla igual. Ingresos Brutos pasa a ser obligatorio. En homologación imprime «SIN VALIDEZ FISCAL». → siguiente: PR6, notas de crédito y débito.)

**Anterior:** 2026-12-22 (**R2 · PR4 — Emitir la factura al vender** (ADR-162) — rama `feat/r2-pr4-emision`: con la facturación encendida, cada venta nace con su factura pendiente y la caja le pide el CAE sin frenar el mostrador. Sin internet la venta se cobra igual y la factura sale sola después; si se pierde la respuesta de ARCA, recupera el CAE ya otorgado en vez de pedir otro. Estado de la factura en el ticket y en el detalle, contador de pendientes en la barra e interruptor en Sistema → Facturación ARCA. Una venta ya facturada no se puede anular hasta tener notas de crédito (PR6). Apagado de fábrica; producción, bloqueada. → siguiente: PR5, factura impresa.)

**Anterior:** 2026-12-22 (**R2 · PR3 — Configuración fiscal** (ADR-162) — rama `feat/r2-pr3-configuracion-fiscal`: Sistema → Facturación ARCA en Retail y Elaborados: datos del negocio, punto de venta de la caja, pedido y carga del certificado (clave cifrada en la PC, fuera de la base y de los backups) y prueba de conexión paso a paso. Aviso en la barra superior cuando el certificado está por vencer. No emite todavía; producción, bloqueada. → siguiente: PR4, emitir la factura al vender.)

**Anterior:** 2026-12-22 (**R2 · PR2 — Cliente de ARCA y simulador** (ADR-162) — rama `feat/r2-pr2-cliente-arca`: `@core/main` sabe pedir el ticket de acceso, el último número, el CAE y la consulta de un comprobante, sin dependencias nuevas, con los errores clasificados por lo que hay que hacer y un simulador local para probar. ARCA de homologación acepta nuestra firma (solo objeta el certificado, que es inventado). Ninguna app lo usa todavía; producción, bloqueada. → siguiente: PR3, configuración fiscal.)

**Anterior:** 2026-12-22 (**R2 · PR1 — Datos e importes** (ADR-162) — rama `feat/r2-pr1-datos-importes`: plan aprobado. Letra, códigos, documento e importes fiscales en `@ferreteria/shared` (la suma da exactamente el total de la venta); columnas fiscales de `comprobante`, `comprobante_iva`, cola local `comprobante_envio`, tipo de impuesto en la línea de venta y configuración `arca_*` en las dos apps, con migraciones aditivas. Flag `facturacion_arca_habilitada` apagado, sin efecto visible. Una caja que se actualiza tarde no pisa los datos del emisor. → siguiente: PR2, cliente de ARCA y simulador.)

**Anterior:** 2026-12-21 (**R2 fiscal: diseño y plan** — sin código. ADR-013 cerrado: cada caja habla con ARCA con su punto de venta y su certificado; sin internet, ticket interno y la factura después. ADR-162: integración directa que replica el flujo de Afip SDK sin depender de él. Referencia en `docs/arca-referencia-wsaa-wsfe.md` y plan de 8 PRs en `docs/superpowers/plans/2026-12-21-r2-facturacion-arca.md`, aprobado el 2026-12-22. Verificado: `FEDummy` responde desde el Electron del proyecto en los dos ambientes. Falta un certificado de homologación. → siguiente: aprobar el plan y PR1, datos e importes.)

**Anterior:** 2026-12-21 (**Chip de caja y pendientes** — rama `fix/chip-caja-y-pendientes`: el chip de la barra superior decía «Caja activa» siempre; ahora `ChipCaja` (`@core/ui`) lee `caja.getActiva` y dice «Caja abierta» o «Caja cerrada», se relee al cambiar de pantalla y cada 5 s (caja compartida), y lleva a Caja con un clic a quien tiene `caja.operar`. Verificado en la app: con la caja cerrada dice «Caja cerrada»; al abrirla pasa a «Caja abierta» en medio segundo. Se corrigieron dos textos viejos: §13 de `CLAUDE.md` (la auditoría de UX ya se ejecutó, ADR-077 a 080) y el pendiente del número de versión con la nube (es 2.1.0, publicada).)

**Anterior:** 2026-12-21 (**Versiones Retail 2.1.0 y Elaborados 2.0.0** — rama `release/retail-2.1.0-elaborados-2.0.0`: Retail 2.1.0 suma el hub en la nube (F4, ADR-161); Elaborados 2.0.0 suma toda la fase online y el dinero en centavos (mismo salto que Retail 1.2 → 2.0; decisión del usuario). Tags, releases con instalador y feed de Retail, con la prueba de actualización antes de publicar. Limpieza: todas las ramas mergeadas o ya contenidas en `main` borradas, locales y en GitHub, y los worktrees viejos.)

**Anterior:** 2026-12-15 (**F4 · PR5 — Prueba de punta a punta y cierre de F4** (ADR-161) — rama `feat/f4-cierre`: el paquete de la nube contra un Postgres real por la red y cajas reales de Retail: semilla, snapshot, sincronización, pasar de un hub a la nube con el mismo stock, 401 para un negocio ajeno y `nueva-epoca` con recuperación sola; Elaborados en versión corta. Dos correcciones del hub en Postgres (el snapshot fallaba en cada caja nueva; la época nueva no se veía sin reiniciar). **F4 cerrada;** queda verificar en un servidor Linux real y decidir el número de versión.)

**Anterior:** 2026-12-15 (**F4 · PR4 — Despliegue del hub en la nube** (ADR-161) — rama `feat/f4-despliegue`: cliente del pool de `pg` con un lock por negocio, línea de comandos de la nube (`iniciar`, `/v1/salud`, comandos del operador), `pnpm nube:build` en Retail y Elaborados (un archivo para Node con sus migraciones, `package.json` y los archivos de systemd y de la copia) y la guía `docs/hub-nube-linux.md`, sin verificar en un servidor real. → siguiente: PR5, prueba de punta a punta y cierre de F4.)

**Anterior:** 2026-12-14 (**F4 · PR3 — Varios negocios en el hub en la nube** (ADR-161) — rama `feat/f4-varios-negocios`: un esquema de Postgres por negocio, las cajas de cada uno entran por `/n/<negocio>`, comandos del operador para dar de alta, listar, revocar y dar de baja, y la caja acepta esa URL al emparejar. Verificado con cajas reales de Retail contra la nube en PGlite. → siguiente: PR4, despliegue en Linux con `pg`.)

**Anterior:** 2026-12-14 (**F4 · PR2 — El almacén del hub en Postgres** (ADR-161) — rama `feat/f4-almacen-postgres`: almacén, terminales y coordinación en Postgres con las mismas reglas que SQLite, el esquema que se prepara y se completa solo al abrir, y los tests de contrato contra los dos motores (PGlite); con el esquema real de Retail y de Elaborados los dos hubs quedan iguales. → siguiente: PR3, varios negocios.)

**Anterior:** 2026-12-14 (**Versiones publicadas** — rama `docs/releases`: catálogo `docs/RELEASES.md` con el alcance, la fecha, el tag y los ADRs de cada versión de Retail y Elaborados. Tags y releases nuevos con instalador: `retail-v2.0.0-beta` (pre-release), `retail-v2.0.0` (Latest) y `elaborados-v1.0.0`; `retail-v1.2.0` suma su instalador. El feed de auto-update (`Ferreteria-releases`) ofrece 2.0.0, probada actualizando una base de 1.1.1. → siguiente: F4 PR2, el almacén Postgres.)

**Anterior:** 2026-12-14 (**F4 · PR1 — Contratos del hub que aceptan Postgres** (ADR-161) — rama `feat/f4-hub-asincrono`: F4 lleva el hub a la nube (Postgres, un esquema por negocio, servidor Linux sin proveedor fijo, alta por comando). Este PR deja los contratos del almacenamiento del hub listos para una implementación asíncrona, sin cambiar el comportamiento. → siguiente: PR2, el almacén Postgres.)

**Anterior:** 2026-12-01 (**Época del hub · PR2 — Caja** (ADR-160, cerrado) — rama `feat/epoca-hub-pr2`: la caja ve que el hub cambió de época, reenvía todo lo que tiene, lleva su cursor al punto de la copia y sigue trabajando sin cerrar sesión; indicador «Recuperando el servidor…» y la fila «Hub restaurado» en Sincronización. Probado en la app con dos cajas y una apagada durante la restauración. → siguiente: el fiscal o la nube.)

**Anterior:** 2026-12-01 (**Época del hub · PR1 — Hub** (ADR-160) — rama `feat/epoca-hub-pr1`: la base del hub tiene una época que cambia al arrancar después de `restaurar-backup` y viaja en toda respuesta (protocolo 3); la restauración trae de la base que pisa las cajas emparejadas, los bloques y el turno compartido; ruta `/v1/reponer` para que cada caja reenvíe lo que tiene, con la caja de origen y la versión de cada fila. → siguiente: PR2, la caja detecta la época, reenvía y sigue trabajando.)

**Anterior:** 2026-11-30 (**F3 · PR7 — Prueba de punta a punta y 2.0.0 (cierre de F3 y de la fase online en la red local)** — rama `feat/f3-cierre-2-0-0`: dos cajas de Retail y un hub en este equipo pasaron por conflictos resueltos, el indicador en cada estado, la caja compartida con una venta sin conexión que llegó después del cierre (un aviso, arqueo marcado) y el backup del hub; Elaborados en versión corta. Corrige el aviso de cajas sin contacto (ahora se revisa con la pantalla abierta) y el mensaje de `restaurar-backup`, que prometía algo falso. Checklist de Linux y macOS, sin verificar. Retail pasa a `2.0.0`, sin publicar. → siguiente: la época del hub al restaurar (decisión de diseño), el fiscal o la nube.)

**Anterior:** 2026-11-25 (**F3 · PR6 — Backup del hub y convivencia de versiones** — rama `feat/f3-backup-hub-versiones`: el hub copia su base una vez por día y guarda las últimas 14; comandos `backup`, `backups` y `restaurar-backup` (con el hub detenido y la base previa guardada). Baranda nueva: desde la fase con hub, toda migración tiene que ser aditiva, para que una caja de la versión anterior siga sincronizando. → siguiente: PR7, prueba de punta a punta, checklist de Linux y macOS y 2.0.0.)

**Anterior:** 2026-11-24 (**F3 · PR5 — Caja compartida: cierre y movimientos tardíos** — rama `feat/f3-cierre-tardios`: al cerrar un turno compartido, la pantalla avisa qué cajas no se comunican con el hub; un movimiento que llega después del cierre queda en el turno, la coordinadora de Retail avisa una vez a quien autoriza diferencias y el panel de caja marca el arqueo; la diferencia no se recalcula. → siguiente: PR6, backup del hub y versiones.)

**Anterior:** 2026-11-24 (**F3 · PR4 — Caja compartida: modo y turno único** — rama `feat/f3-caja-compartida`: el negocio elige en Sincronización una caja por terminal o una compartida; en compartida hay un solo turno abierto (el hub lo reserva al abrir y lo libera al cerrar), todas las cajas operan contra él, también sin conexión, y el cierre suma los movimientos de todas. El esperado queda como foto del cierre (ADR-155 §5). Verificado en la app con hub y dos cajas. → siguiente: PR5, cierre y movimientos tardíos.)

**Anterior:** 2026-11-24 (**F3 · PR3 — Indicador de sync** — rama `feat/f3-indicador-sync`: chip en la barra superior de cada caja emparejada (versión distinta, sin conexión, reloj desfasado, conflictos, cambios en espera, sin subir, sincronizada) que lleva a Sincronización o a Conflictos según el permiso; Sincronización suma la lista de cajas del hub. Verificado en la app cortando el hub. → siguiente: PR4, caja compartida.)

**Anterior:** 2026-11-24 (**F3 · PR2 — Pantalla de conflictos** — rama `feat/f3-pantalla-conflictos`: Configuración → Conflictos en Retail y Elaborados (permiso `sync.conflictos`): lista del hub en lenguaje del negocio, las dos versiones con lo que cambió, «Recuperar», «Marcar como revisado» y «Descartar esta alta» (baja lógica y valor único liberado en la caja de origen). Retail suma el test de NAV ↔ rutas ↔ breadcrumbs. Verificado en la app con un hub y dos cajas. → siguiente: PR3, indicador de sync.)

**Anterior:** 2026-11-23 (**F3 · PR1 — Menos ruido y conflictos que se pueden consultar** — rama `feat/f3-conflictos-consulta`: plan de F3 (`docs/superpowers/plans/2026-11-23-fase-online-f3.md`, 7 PRs, 2.0.0) y ADR-159 con las decisiones del usuario (conflictos desde cualquier caja con el permiso nuevo `sync.conflictos`, unicidad por renombre, Linux y macOS con checklist). El último acceso del usuario deja de viajar; el hub lista y resuelve conflictos y lista las cajas; «Recuperar» devuelve la versión perdida. Corrige dos bugs de F2: una alta rechazada por unicidad frenaba el push (hub) y el pull (caja) de la caja entera; ahora lo que no se puede aplicar espera y entra solo. → siguiente: PR2, pantalla de conflictos.)

**Anterior:** 2026-11-23 (**El instalador de Retail trae la geo-cache y tiene humo** — rama `fix/retail-geo-cache-paquete`: la geo-cache viaja por `packagerConfig.extraResource` de Forge (el `extraResources` de electron-builder no se copiaba con `--prepackaged`); nuevo `pnpm smoke` en Retail. `pnpm dist` + humo en verde: 63 migraciones, admin, 24 provincias, 4027 localidades.)

**Anterior:** 2026-11-23 (**Retail se empaqueta sin toolchain de C++** — rama `fix/retail-package-sin-toolchain`: `apps/retail/forge.config.ts` marca `better-sqlite3` como ya reconstruido (`.forge-meta`, el arreglo de ADR-111 que ya tenía Elaborados); `electron-forge package` termina en 0, `ferreteria.exe` arranca y el hub empaquetado imprime su huella. Hallazgo: el paquete de Retail no trae `geo-cache`.)

**Anterior:** 2026-11-23 (**F2 · PR7 — Prueba de punta a punta y 2.0.0-beta (cierre de F2)** — rama `feat/f2-e2e-beta`: un hub y dos instancias de Retail y de Elaborados en este equipo emparejan, venden, cortan el hub, convergen (stock negativo con un solo aviso), resuelven una edición concurrente y dan SKU de bloques distintos; corrige el log de conflictos (el concurrente que gana también se anota); Retail pasa a `2.0.0-beta`. → siguiente: F3 (caja compartida, pantalla de conflictos, indicador de sync) o el fiscal, a decidir.)

**Anterior:** 2026-11-23 (**F2 · PR6 — El hub como servicio en Windows, Linux y macOS** — rama `feat/f2-hub-servicio`: Configuración → Sincronización suma «Servidor en esta PC», que instala el hub de la app como servicio (en Windows, tarea programada como SYSTEM al arrancar, con permiso de administrador y regla de firewall), muestra si está en marcha, las direcciones y la huella, y genera códigos; la entrada del hub viaja en el build. Probado de punta a punta en Windows; Linux y macOS sin verificar. → siguiente: PR7, prueba de punta a punta y 2.0.0-beta.)

**Anterior:** 2026-11-19 (**F2 · PR5 — Terminal coordinadora, bloques de SKU y alertas** — rama `feat/f2-coordinadora-bloques`: el hub otorga el permiso de coordinadora con vencimiento y reparte bloques de correlativos; las tareas coordinadas corren solo en la terminal que lo tiene; en Retail el SKU sale de bloques del hub y la coordinadora avisa el stock negativo y los clientes sobre el límite. Standalone sin cambios. → siguiente: PR6, el hub como servicio.)

**Anterior:** 2026-11-19 (**F2 · PR4 — Emparejar la terminal, arranque y modo distribuido** — rama `feat/f2-modo-distribuido`: la terminal se empareja con el hub confirmando la huella del certificado; la primera sube su base como semilla y las siguientes bajan el snapshot (sin duplicar el seed); el modo distribuido enciende el cliente al arrancar; restaurar es volver a bajar la base del hub; Configuración → Sincronización en las dos apps. Standalone sin cambios. → siguiente: PR5, coordinadora, bloques de SKU y alertas.)

**Anterior:** 2026-11-19 (**F2 · PR3 — Cliente de sync en la terminal** — rama `feat/f2-cliente-sync`: `@core/main` suma el transporte HTTPS con el certificado fijado, el push de la cola y el pull por páginas con recálculo de proyecciones, el desfasaje del reloj y las tareas `local` de sync; las proyecciones de stock y costo desempatan por terminal para dar lo mismo en todos los nodos. Test de convergencia con dos terminales y un hub HTTPS por app. Standalone sin cambios. → siguiente: PR4, emparejar la terminal y modo distribuido.)

**Anterior:** 2026-11-18 (**F2 · PR2 — Servidor HTTPS del hub** — rama `feat/f2-hub-servidor`: `@core/hub` suma el certificado autofirmado propio (sin dependencias, decisión del usuario), el emparejamiento con código de un solo uso y credencial revocable por terminal, el servidor HTTPS con emparejar, push, pull, snapshot y estado, el control de versiones y los comandos del hub; cada app tiene su entrada y `pnpm hub`. Standalone sin cambios. → siguiente: PR3, cliente de sync en la terminal.)

**Anterior:** 2026-11-18 (**F2 · PR1 — Almacén del hub** — rama `feat/f2-hub-almacen`: plan de F2 (`docs/superpowers/plans/2026-11-18-fase-online-f2.md`, 7 PRs, 2.0.0-beta) y ADR-158 con las decisiones del usuario (hub dentro de cada app, multiplataforma, HTTPS autofirmado, caja compartida a F3). Paquete nuevo `@core/hub`: almacén del hub con las tablas de la app, registro de cambios con cursor, last-write-wins con log de conflictos, libros de solo inserción, unicidades y FK diferidas; contrato probado con los esquemas reales de Retail y Elaborados. Migraciones Retail 0062 y Elaborados 0021: `updated_at` en segundos. Standalone sin cambios. → siguiente: PR2, servidor HTTPS del hub.)

**Anterior:** 2026-11-18 (**Serie de centavos · PR-C4: cierre de la serie** — rama `feat/centavos-cierre`: baranda B5 en cada app (`columnasRealesNoDeclaradas`, `@core/db`), que falla si el esquema compuesto tiene una columna REAL que la app no declaró como no-dinero; las tres respuestas IPC que todavía devolvían pesos (exportación de cuentas corrientes, deuda del dashboard de clientes y gasto por proveedor) pasan a centavos. **La serie de centavos (ADR-157) queda cerrada:** todo el dinero del sistema va en centavos enteros. → siguiente: F2 de la fase online, o el fiscal 1.3.0.)

**Anterior:** 2026-11-18 (**Serie de centavos · PR-C3: precio y costo del producto en centavos** — rama `feat/centavos-producto`: `producto.precio_venta_lista`/`precio_costo_promedio` y `movimiento_stock.costo_unitario` pasan a `*_centavos` en el lugar (migración Retail 0061, que recrea la vista `producto_legible`); el costo promedio de Retail se redondea al centavo en cada entrada con `costoPromedioEntrada`, que pasa de Elaborados a `@ferreteria/shared`, y se reconstruye una vez desde el libro al arrancar. Alta, edición, alta rápida, entrada de stock, recepción, importación (el CSV sigue en pesos), listas de precio, etiquetas, POS, dashboards y exportaciones en centavos. Sin cambios visibles. → siguiente: PR-C4, baranda contra columnas REAL de dinero y cierre de la serie.)

**Anterior:** 2026-11-17 (**Serie de centavos · PR-C2: venta, comprobante y líneas en centavos** — rama `feat/centavos-venta`: `venta`, `comprobante` y `venta_detalle` (Retail) pasan a `*_centavos` en el lugar (migraciones Retail 0060 y Elaborados 0020); el payload de confirmar y pausar viaja en centavos desde el POS de las dos apps y `verificarTotalesVenta` exige enteros y compara exacto (salvo el IVA, a un centavo); reportes, dashboards de ventas, productos y clientes, exportaciones y tickets en centavos. Arregla el panel de caja del núcleo, que tras el PR-C1 leía `monto` de los movimientos. Sin cambios visibles. → siguiente: PR-C3, precios y costo del producto.)

**Anterior:** 2026-11-17 (**Serie de centavos · PR-C1: caja en centavos** — rama `feat/centavos-caja`: `caja` y `movimiento_caja` pasan a `*_centavos` en el lugar (migraciones Retail 0059 y Elaborados 0019); IPC, resumen de cierre, dashboards de caja y exportación de arqueos en centavos; la UI sigue tipeando y mostrando pesos. `umbral_diferencia_caja` pasa a `umbral_diferencia_caja_centavos` con el mismo valor en pesos. Sin cambios visibles. → siguiente: PR-C2, venta, comprobante y líneas.)

**Anterior:** 2026-11-17 (**Serie de centavos: ADR-157 aceptado y plan** — rama `docs/serie-centavos`: relevadas las 17 columnas de dinero que quedan en pesos `REAL` (12 del núcleo, 5 de Retail); propuesta: renombrarlas a `*_centavos INTEGER` y migrarlas en el lugar en 4 PRs (caja; venta, comprobante y líneas; precios y costo del producto; cierre con baranda), antes de F2 y antes del fiscal; el usuario aprobó las tres decisiones. Solo documentación. → siguiente: PR-C1, caja.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR8: tareas registradas y modo de la terminal** — rama `feat/f1-tareas-modo`: cada tarea declara si es `coordinada` o `local` (obligatorio en la firma) y las coordinadas corren solo en la terminal coordinadora (en standalone, siempre); `config.json` suma `modo` (solo `standalone` en esta versión); ids deterministas (UUID v5) para los eventos de agenda de una rutina y las filas de precio de un cambio programado. Con este PR, **F1 queda completa** (PR1–PR8). Sin cambios visibles. → siguiente: plan y ADR de la serie de centavos; después, F2.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR7: configuración del negocio vs. de la terminal** — rama `feat/f1-configuracion-negocio`: tabla nueva `configuracion_negocio` (`maestro`, sincroniza; el id es la clave) con las 31 claves del negocio de Retail movidas con su valor actual (migración Retail 0058) y `caja_modo` (`por_terminal`) en las dos apps (Elaborados 0018); `parametros_sistema` queda para lo de cada terminal. Acceso único `leerParametro`/`escribirParametro` en `@core/main`; los handlers `parametros:*` y los lectores de Retail lo usan. Baranda por app. Sin cambios visibles. → siguiente: PR8, tareas registradas y modo de la terminal.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR6b: costo promedio como proyección** — rama `feat/f1-costo-promedio`: `proyectarCostoPromedio`/`recalcularCostoPromedio`/`diferenciasDeCostoPromedio` en Retail y Elaborados (se reproducen las entradas con costo siguiendo el stock, con la misma regla y redondeo de cada handler); la importación de un producto nuevo con costo y sin stock deja un movimiento `inicial` de cantidad 0 que fija el costo, y la migración Retail 0057 agrega ese movimiento a los productos viejos que no lo tenían; `pnpm integridad:saldos` revisa también el costo. La caja no cambia: su esperado ya se calcula desde `movimiento_caja`. → siguiente: PR7, configuración del negocio vs. de la terminal.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR6a: saldos como proyección (stock y cuenta corriente)** — rama `feat/f1-saldos-proyeccion`: `proyectarStock`/`recalcularStock`/`diferenciasDeStock` en Retail y Elaborados (último conteo + movimientos posteriores, por fecha y orden de llegada) y lo mismo para la cuenta corriente en `@core/main`; test de integridad sobre operaciones reales, catálogo demo y seeds, y el comando `pnpm integridad:saldos <copia de la base>` (solo lectura). Sin migraciones ni cambios visibles. El costo promedio y la caja pasan al PR6b. La integridad sobre una copia de la base real dio 0 diferencias (60 productos, 3 cuentas). → siguiente: PR6b, costo promedio y caja.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR5: numeración por terminal y SKU por bloques** — rama `feat/f1-numeracion-terminal`: remito y presupuesto numeran `RE-<terminal>-NNNNNN` y `PR-<terminal>-NNNNNN` con `siguienteNumeroPorTerminal` (`@core/main`); la migración Retail 0056 retira los contadores globales sin tocar los números emitidos; los listados ordenan por fecha y por número. El SKU sale de `reservarSku`, sobre un bloque local (en standalone, todo el rango). → siguiente: PR6, saldos como proyección.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR4c: sin borrados físicos en Elaborados** — rama `feat/f1-sin-borrados-elaborados` (apilada sobre el PR4b): ítems de receta, líneas y sabores de pedido pasan a lápida `deleted_at` (migración Elaborados 0017) y sus lecturas la filtran; guardar una receta actualiza por diferencia. Con esto ADR-150 §7 queda completo y las dos listas de excepciones de la baranda, vacías. → siguiente: PR5, numeración.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR4b: sin borrados físicos en las líneas de documentos de Retail** — rama `feat/f1-sin-borrados-lineas` (apilada sobre el PR4a): las líneas de venta (retoma), presupuesto, remito y OC pasan a lápida `deleted_at` (migración Retail 0055) y todas sus lecturas la filtran; emitir un presupuesto congela precios en las mismas líneas. La lista de excepciones de Retail queda vacía. → siguiente: PR4c, Elaborados.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR4a: sin borrados físicos (baranda y casos simples)** — rama `feat/f1-sin-borrados-fisicos` (apilada sobre el PR3): un `BEFORE DELETE` que aborta en cada tabla que sincroniza, activo en todas las bases de test y en modo distribuido; `rol_permiso`, presentaciones e importaciones de costos pasan a lápida `deleted_at` (migraciones Retail 0054 y Elaborados 0016) y los sinónimos a baja lógica. Quedan las líneas de documentos en borrador (PR4b Retail, PR4c Elaborados). → siguiente: PR4b.)

**Anterior:** 2026-11-17 (**Fase online F1 · PR3: captura de cambios** — rama `feat/f1-outbox-triggers`: tablas locales `sync_outbox` y `sync_aplicando` (migraciones Retail 0053 y Elaborados 0015) y triggers de alta y modificación generados desde el registro de sync, que encolan la fila sin columnas proyectadas y suben la versión. Se instalan solo en modo distribuido: en standalone no hay triggers. → siguiente: PR4, sin borrados físicos.)

**Anterior:** 2026-11-16 (**Fase online F1 · PR2: baranda B3 con PGlite** — rama `feat/f1-baranda-b3`: el esquema que sincroniza se genera para Postgres desde Drizzle y un test por app lo aplica en PGlite junto con los índices de la base migrada; PGlite 0.5.13 como devDependency. → siguiente: PR3, captura de cambios con `sync_outbox` y triggers.)

**Anterior:** 2026-11-16 (**Fase online F1 · PR1: registro de sync por app** — rama `feat/f1-registro-sync`: cada tabla declara si es `maestro`, `libro` o `local` (núcleo + Retail + Elaborados); `verificarRegistroSync` reemplaza a la lista de excepciones de B2; el costo promedio ponderado se suma a las columnas proyectadas (corrección de ADR-151). Plan de F1 en `docs/superpowers/plans/2026-11-16-fase-online-f1.md`. → siguiente: PR2, baranda B3 con PGlite.)

**Anterior:** 2026-11-16 (**Fase online F0 completa: ADR-149 a 156 aceptados** — rama `docs/f0-fase-online`: stock y crédito sin conexión «permitir y alertar»; remito y presupuesto numeran por terminal y el SKU por bloques que asigna el hub; caja por terminal o compartida, configurable; hub de red local en PC del cliente o equipo entregado, acceso remoto = app de escritorio vía hub en la nube, sin sucursales. Aprobados por el usuario: F0 queda completa. → siguiente: plan de F1 (preparación local).)

**Anterior:** 2026-11-16 (**Fase online F0: ADR-149 a 152 aceptados** — rama `docs/f0-fase-online`: base del hub (SQLite en la red local, Postgres en la nube) con B3 verificada en PGlite; protocolo de sync con cursor del hub, emparejamiento y sin borrados físicos; saldos de stock y cuenta corriente como proyección de sus libros (el conteo de stock pasa a ser punto de corte); tareas programadas en una terminal coordinadora. Solo documentación; aprobados por el usuario. → siguiente: responder las 5 preguntas al PO para los ADRs de stock/crédito offline y numeración.)

**Anterior:** 2026-11-16 (**Release 1.2.0 de Retail — ADR-148** — rama `release/1.2.0`: RBAC Fases 0–2 mergeado a `main` (#62→#63→#64, suite completa en verde); versión 1.2.0 en Retail y en los paquetes del core, notas de la versión en el changelog de la app (con test que exige la entrada), tag `retail-v1.2.0`; el fiscal ARCA pasa a **1.3.0**. Se suman el análisis de la fase online y su índice de referencias. → siguiente: F0 de la fase online.)

**Anterior:** 2026-11-09 (**RBAC Fase 2: editor de permisos por rol — ADR-147** — rama `feat/rbac-fase2-editor-permisos` (apilada sobre #63): «Roles y permisos» pasa a ser editable para Operador y Supervisor (casillas, Guardar/Descartar); los cambios quedan en la tabla nueva `rol_permiso_override` (migraciones Retail 0052 y Elaborados 0014) y `runSeed` los respeta al reiniciar; guardas: no quitarse «Administrar usuarios» a uno mismo ni dejar el sistema sin administrador. Cierra PERF-3 opción B. Sin verificar en la app real.)

**Anterior:** 2026-11-09 (**RBAC Fase 1: permisos con significado propio y autorizaciones por permiso — ADR-146** — rama `feat/rbac-fase1-permisos-propios` (apilada sobre #62): permisos nuevos `precio.gestionar`, `catalogo.gestionar`, `agenda.gestionar` (ambos roles), `cliente.baja`, `caja.autorizar_diferencia`, `ctacte.autorizar_exceso` y, en Elaborados, `compra.anular`/`produccion.anular`; las autorizaciones del POS piden el permiso de la acción (`verificarAutorizacion`) en vez del rol SUPERVISOR; la regla del último administrador mira `usuario.administrar` y ahora también protege el cambio de rol (antes se podía dejar el sistema sin administrador). Nadie gana ni pierde acceso. Sin migraciones. Sin verificar en la app real.)

**Anterior:** 2026-11-09 (**RBAC Fase 0: cada canal IPC declara qué exige y el main lo hace cumplir — ADR-145** — rama `feat/rbac-fase0-permisos-en-main`: tabla de políticas por canal (`publico`/`sesion`/`permiso:x`) aplicada al registrar con `ipcConPoliticas` (un canal sin política no arranca); registro de handlers extraído a `ipc/registrar.ts` en Retail y Elaborados; guard único con error `FORBIDDEN:<codigo>` (antes un objeto que llegaba al renderer como `[object Object]`); etiquetas de los permisos de Elaborados; test baranda por app que invoca todos los canales reales. Cerró ~45 canales que respondían sin sesión y 62 de Retail que no pedían el permiso correspondiente. Sin migraciones ni permisos nuevos. Sin verificar en la app real. Origen: `docs/Revisiones/2026-11-09-revision-general.md`.)

**Anterior:** 2026-11-03 (**Auditoría de la deuda previa de E4 — ADR-144** — rama `fix/deuda-previa-e4`: las cinco entradas del traspaso de E4 (sabores con baja lógica, errores de dominio, ticket con pagos reales, consultas en lote e índices, `ClienteSelector` controlado) y el precio por lista en el POS de Elaborados ya estaban resueltos en el código; solo se corrigió la documentación (Estado.md y el traspaso, ahora histórico). Sin cambios de código.)

**Anterior:** 2026-11-03 (**Recuperación de contraseña y SMTP en Elaborados — ADR-143** — rama `feat/recuperacion-elaborados` (apilada sobre #59): migración 0013 que siembra las claves `smtp_*` (sin ellas guardar la configuración no persistía nada y no daba error), pantalla Email / SMTP en el grupo Sistema (permiso `config.fiscal`, ruta y breadcrumb) y, con el SMTP configurado, el login ofrece «Olvidé mi contraseña». Se endureció además el test de navegación de Elaborados: «tiene ruta» pasaba para cualquier ítem porque la raíz `/` siempre coincide. PR 2 de 2 del plan `docs/plans/2026-11-03-smtp-al-nucleo-y-recuperacion-elaborados.md`. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**El SMTP pasa al núcleo — ADR-142** — rama `refactor/smtp-al-nucleo` (sobre `main`): configuración, clave en `safeStorage`, enviador, handlers `smtp:*` y la pantalla `ConfigSmtp` se mueven de Retail a `@core/main`/`@core/preload`/`@core/ui` con `git mv`; `registerCoreHandlers` usa por defecto el enviador SMTP real y `nodemailer` pasa a las dependencias del núcleo (lockfile a mano). Sin cambio visible en Retail ni migración de datos (mismo `smtp-secret.bin`). PR 1 de 2 del plan `docs/plans/2026-11-03-smtp-al-nucleo-y-recuperacion-elaborados.md`; la recuperación en Elaborados es el PR 2. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Los tests jsdom toleran la contención de CPU — ADR-141** — rama `fix/posview-test-flaky`: el timeout de `PosView` no era del test sino del límite de 5 s por defecto bajo carga; reproducido con tres corridas simultáneas del renderer de Retail (fallaban `AppShell` y `StockAjusteModal` en las tres, 985/987) y resuelto con `testTimeout`/`hookTimeout` de 20 s en los tres `vitest.config.ts` con jsdom (987/987 en las tres). Solo configuración de tests.)

**Anterior:** 2026-11-03 (**Registro de errores del sistema — ADR-140** — rama `feat/registro-errores-sistema` (apilada sobre #56): los errores de los jobs programados y los no capturados del proceso main, que solo iban al log, ahora quedan en un anillo de los últimos 100 persistido en `errores-sistema.json` de `userData` (sin migraciones) y un Supervisor los ve en una tarjeta de «Backup y restauración» (canales `sistema:erroresListar` y `sistema:erroresLimpiar`, permiso `backup.crear`). Helper compartido `archivo-json.ts`. Cierra el último límite declarado de la revisión P0. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Las ventas en espera verifican sus totales al pausar — ADR-139** — rama `fix/venta-espera-totales` (sobre `main`): `venta.espera:pausar` de Retail rehace la cuenta en centavos con la misma función que la confirmación (`verificarTotalesDePayload`) y rechaza lo inconsistente sin guardar nada ni ocupar un lugar del tope; un test fija que el POS arma el payload con la misma fórmula. Elaborados no lo necesita (valoriza en el servidor). Cierra un límite declarado del ADR de totales. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Límite de intentos de login persistente — ADR-138** — rama `feat/lockout-persistente-archivo` (apilada sobre #54): el estado de bloqueo (3 fallos, 15 minutos) se guarda en `login-lockout.json` de `userData` (y el tope de pedidos de recuperación en `recuperacion-pedidos.json`) con escritura atómica; cerrar y abrir la app ya no lo reinicia. `LimiteIntentos.persistirEn(almacen)` con carga defensiva (vencidos, reloj atrasado, formato inválido, archivo dañado) y sin romper nunca un login. Sin migraciones. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Recuperación de contraseña por mail — ADR-137** — rama `feat/recuperacion-password-mail` (apilada sobre #53): código de 6 dígitos de un solo uso (15 minutos, 5 intentos, solo se guarda el hash) enviado por el SMTP de Retail mediante la interfaz `EnviadorCorreo` del núcleo; el pedido responde siempre lo mismo (no revela qué usuarios existen), confirmar cambia la clave y levanta el bloqueo de login sin abrir sesión, y el login ofrece «Olvidé mi contraseña» solo si hay correo saliente configurado. PR 2 de 2 del plan `docs/plans/2026-11-03-password-vencimiento-y-recuperacion.md`. Elaborados queda sin recuperación. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Contraseña con vigencia de 30 días y mail obligatorio — ADR-136** — rama `feat/password-vencimiento-30-dias` (apilada sobre #52): `usuario.password_changed_at` con migraciones en Retail y Elaborados; con la clave vencida o sin mail el login verifica las credenciales pero no abre sesión (`PASSWORD_VENCIDA` / `EMAIL_REQUERIDO`) y dos canales pre-sesión completan el paso; el alta exige mail, un restablecimiento por Supervisor deja la clave vencida, «Mi cuenta» muestra los días que quedan. PR 1 de 2 del plan `docs/plans/2026-11-03-password-vencimiento-y-recuperacion.md`; la recuperación por mail es el PR 2. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Firma HMAC de los `.fbk` — ADR-135** — rama `feat/backup-firma-hmac` (apilada sobre #51): clave por instalación en `safeStorage`; `crearBackup` agrega `firma.json`; `validarBackup` informa `valida`/`no_verificable`/`sin_firma` y rechaza un manifest manipulado; `ejecutarRestoreAtomico` exige `confirmarSinFirma` si la firma no es válida y `RestoreWizard` muestra el aviso con casilla. Un backup de otra PC se restaura solo con esa confirmación. Sin verificar en la app real.)

**Anterior:** 2026-11-03 (**Tests con BD del núcleo en `@core/main` — ADR-134** — rama `refactor/tests-db-de-core-al-core` (apilada sobre #50): `@core/main` gana runner de Electron (`scripts/test-node.cjs`, tests `*.db.test.ts`) y un esquema de pruebas generado desde Drizzle (`drizzle-kit/api`, sin migraciones de app); se mueven 9 archivos / 97 tests (auth, cuenta corriente, caja, cliente, parámetros) de Retail al núcleo. Los que dependen de código o tablas de la app (`cliente.handlers`, `caja.handlers`, backup/restore, permisos de Retail…) se quedan.)

**Anterior:** 2026-11-03 (**Un solo lector de CSV — ADR-133** — rama `refactor/csv-parser-unico` (apilada sobre #49): `leerCsv`/`detectarDelimitador` en `@ferreteria/shared` reemplazan a los cuatro parsers (importar datos, costos, sinónimos, seed de geografía). Correcciones de paso: BOM de Excel aceptado, `""` y saltos de línea dentro de comillas leídos bien en todos, y las filas de solo delimitadores ya no llegan como filas vacías.)

**Anterior:** 2026-11-03 (**`venta:listByCaja` y `menu:rebuild` al núcleo — ADR-132** — rama `refactor/canales-listbycaja-menu-rebuild` (apilada sobre #48): ambos canales pasan a `registerCoreHandlers`/`coreCanales`; `venta:listByCaja` ahora exige sesión, `menu:rebuild` usa la costura `reconstruirMenu` (Retail la inyecta, Elaborados queda en no-op) y core-ui pierde dos casts. Se sacaron los duplicados de registro y de preload en ambas apps.)

**Anterior:** 2026-11-02 (**`impuesto:list` exige sesión — ADR-131** — rama `fix/impuesto-list-requiere-sesion` (apilada sobre #47): era el único canal de lectura del catálogo que respondía sin login; `impuestoListHandler` ahora llama a `requireSession()` y lanza `UNAUTHENTICATED`. Tests en Retail y Elaborados; los consumidores de renderer ya corren post-login. Corregidos de paso dos `\f` del ADR-130 que se habían grabado como salto de página.)

**Anterior:** 2026-11-02 (**`userData` aislado — ADR-130** — rama `feat/userdata-aislado` (apilada sobre #46): la verificación en la app real abrió por error la BD real (Electron ignora `APPDATA`); ahora `GESTION_USER_DATA_DIR` redirige todos los datos de la app antes de abrir la BD (helper en `@core/main`, import previo a `db/client` en Retail y Elaborados, falla cerrado, con tests). **Previo:** 2026-11-02 (**Modales — lote D (Elaborados y resto de Retail) — ADR-129, cierre de la migración** — rama `refactor/modales-lote-d` (apilada sobre #45): 25 modales en 19 archivos migrados a `<Modal>`; `Modal` gana `estiloOverlay` (panel lateral de pedidos pendientes); los dos Detalle de venta con modales hijos pasan a fragmento. Overlays armados a mano 25→0 y el trinquete pasa a exigir 0. **Previo:** 2026-11-02 (**Modales — lote C (agenda y remitos de Retail) — ADR-128** — rama `refactor/modales-lote-c` (apilada sobre #44): 13 modales en 8 archivos migrados a `<Modal>` sin tocar sus encabezados ni cuerpos y conservando cuándo se cierra cada uno; el Detalle de remito (con modales hijos dentro del overlay) se migró a mano a un fragmento. Overlays armados a mano 38→25, tope del trinquete en 25. Queda el lote D (Elaborados y resto de Retail). **Previo:** 2026-11-02 (**Modales — lote B (productos, precios y presupuestos de Retail) — ADR-127** — rama `refactor/modales-lote-b` (apilada sobre #43): 14 modales en 10 archivos migrados a `<Modal>` sin tocar sus encabezados ni cuerpos y conservando cuándo se cierra cada uno (salvo que dos modales sin Escape ahora lo tienen); overlays armados a mano 52→38, tope del trinquete en 38. Quedan lotes C (agenda, remitos) y D (Elaborados y resto de Retail). **Previo:** 2026-11-02 (**Modales — lote A (config y stock de Retail) — ADR-126** — rama `refactor/modales-lote-a` (apilada sobre #42): 11 modales en 9 archivos migrados a `<Modal>` conservando cuándo se cierra cada uno; overlays armados a mano 63→52, tope del trinquete en 52. Quedan lotes B (productos, precios, presupuestos), C (agenda, remitos) y D (Elaborados). **Previo:** 2026-10-26 (**Revisión P2 (3/3) — `Modal` accesible y filas operables por teclado — ADR-125** — rama `feat/modal-accesible` (apilada sobre #41): `Modal` y `propsFilaActivable` en `@core/ui` (aria-modal, nombre accesible, trampa de foco, restauración del foco, `bloqueado`, click fuera opcional); migrados los 9 modales del núcleo y 9 filas; trinquete `sin-modales-a-mano.test.ts` (overlays crudos 73→63, solo puede bajar). Quedan 63 overlays en las apps para migrar en lotes aparte (config/stock, productos/precios/presupuestos, agenda/remitos, Elaborados). Con esto queda cerrada la tanda P2 de la revisión (ADR-123…125); los parsers CSV siguen diferidos. **Previo:** 2026-10-26 (**Revisión P2 (2/3) — tests del núcleo en el núcleo — ADR-124** — rama `test/tests-del-nucleo-al-nucleo` (apilada sobre #40): 8 tests de main sin base de datos pasan a `@core/main` (10→18 archivos, 55→102 tests) y 9 tests de hooks a `@core/ui` (8→17, 69→112), con `git mv`; los 36 tests con base de datos y `geo-loader` se quedan en Retail (decisión del usuario; moverlos exige runner de Electron y esquema generado desde Drizzle en el núcleo). Sigue en P2: accesibilidad de modales. **Previo:** 2026-10-26 (**Revisión P2 (1/3) — duplicación Retail↔Elaborados al núcleo — ADR-123** — rama `refactor/dedupe-al-nucleo` (apilada sobre #39): `requireSession` única en `@core/main` (22 copias eliminadas), handler y canal `impuesto` al núcleo, y `iniciarTerminal`/`cargarConfigTerminal` en lugar de los dos `config.ts`; trinquete `sin-duplicados.test.ts`. Los parsers CSV quedan diferidos (ADR propio). Siguen en P2: tests del núcleo en el núcleo y accesibilidad de modales. **Previo:** 2026-10-20 (**Revisión P1 (4/4) — `bridge()` tipado — ADR-122** — rama `fix/bridge-tipado` (apilada sobre #38): `bridge()` devuelve el catálogo real (`CoreBridgeApi` + `AppBridgeExtension` por app, derivado del preload) en vez de `any`; el catálogo de cada preload pasa a un módulo puro `canales.ts`; `venta.confirmar`/`anular` con payload tipado; los 146+20 accesos `(globalThis as any).ferreteria|elaborados` del renderer migrados a `bridge()` con un trinquete en 0. El tipado destapó 7 hallazgos reales (p. ej. la pestaña "Detalle" de Listas de precios llamaba al namespace `precios.detalle` retirado por ADR-081). Con esto queda cerrada la tanda P1 de la revisión del 2026-10-20 (ADR-119…122). **Previo:** 2026-10-20 (**Revisión P1 (3/4) — ErrorBoundary en el renderer — ADR-121** — rama `fix/error-boundary-renderer` (apilada sobre #37): `ErrorBoundary`/`PantallaError`/`ErrorDeRuta` en `@core/ui`; `AppShell` contiene el error de una pantalla con "Reintentar" (menú y carrito del POS siguen en pie), `errorElement` en la ruta raíz de ambas apps y un boundary de último recurso en `App.tsx`. Antes una excepción de render dejaba la ventana en blanco. Sigue en P1: `bridge()` tipado. **Previo:** 2026-10-20 (**Revisión P1 (2/4) — límite de intentos de login y política de contraseña — ADR-120** — rama `fix/login-intentos-y-password` (apilada sobre #36): 3 fallos → 15 minutos (login, verificación de contraseña, autorización de Supervisor y contraseña actual al cambiarla; estado en memoria), y contraseña nueva con 8+ caracteres, mayúscula, número y carácter especial, distinta del usuario (`@ferreteria/shared`). El login muestra el tiempo restante. Siguen en P1: ErrorBoundary y `bridge()` tipado. **Previo:** 2026-10-20 (**Revisión P1 (1/4) — totales de venta verificados en el main — ADR-119** — rama `fix/venta-totales-en-main` (apilada sobre #35): `verificarTotalesVenta` en `@ferreteria/shared` rehace subtotal, IVA, total y ajuste en centavos con la fórmula del POS y `validarLineasPrevio` de Retail rechaza lo inconsistente (`TOTALES_INCONSISTENTES`). Siguen en P1: límite de intentos de login, ErrorBoundary, `bridge()` tipado. **Previo:** 2026-10-20 (**Revisión P0 (5/5) — tareas en segundo plano y errores no capturados — ADR-118** — rama `fix/jobs-y-errores-no-capturados` (apilada sobre el PR de stock manual/restore): `tareas.ts` en `@core/main` (`ejecutarSeguro`, `programarTareaSegura`, `registrarErroresNoCapturados`); Retail programa sus tres jobs con él y ambas apps registran `uncaughtException`/`unhandledRejection`. Con esto queda cerrada la tanda P0 de la revisión del 2026-10-20 (ADR-114…118, PRs apilados). Siguen pendientes los P1/P2 del informe. **Previo:** 2026-10-20 (**Revisión P0 (4/5) — `movimiento-stock:create` eliminado y swap del restore endurecido — ADR-117** — rama `fix/stock-manual-y-restore` (apilada sobre el PR de venta): se quita el canal de stock manual sin uso ni permiso; el swap del restore pasa a `swap-bd.ts` (rollback con log y ruta, `unlink` fallido ya no revierte, `RESTORE_SWAP_FALLIDO`/`RESTORE_ROLLBACK_FALLIDO`) y la ruta de la BD sale de la conexión (antes un restore en Elaborados apuntaba a `ferreteria.db`). Deuda: `.fbk` sin firma, temporal en `os.tmpdir()`. **Previo:** 2026-10-20 (**Revisión P0 (3/5) — stock agregado y factor de presentación en la venta de Retail — ADR-116** — rama `fix/venta-stock-agregado-y-factor` (apilada sobre el PR de `origin_id`): el stock se valida por producto (no por línea), el factor de presentación debe coincidir con el de la presentación (`FACTOR_INVALIDO`/`PRESENTACION_INVALIDA`) y `aplicarLineasRetail` no deja `stock_resultante` negativo. Pendiente aparte: recalcular totales en el main y `venta-espera.ts`. **Previo:** 2026-10-20 (**Revisión P0 (2/5) — `origin_id` por terminal — ADR-115** — rama `fix/origin-id-por-terminal` (apilada sobre el PR de guards): `aplicarConfigTerminal` en `@core/main`, llamada al arrancar Retail y Elaborados; `origin_id` inválido lanza `TERMINAL_INVALIDA`. Antes todas las terminales grababan `C1`. **Previo:** 2026-10-20 (**Revisión P0 (1/5) — guards de `usuario:desactivar` y de escrituras de precios — ADR-114** — en rama `fix/guards-usuario-y-precios` (PR pendiente de merge): `desactivarUsuarioHandler` exige `usuario.administrar` y bloquea la auto-desactivación; `listaPrecioValor:setManual/recalcularMasivo` y `cambioProgramado:crear/cancelar` exigen `config.fiscal` en el canal (el scheduler sigue llamando a los handlers sin sesión). Origen: revisión profunda con agentes ECC del 2026-10-20 (hallazgos en el ADR). Siguen PR2–PR5 de la tanda P0 (`origin_id`, stock agregado en venta, stock manual y restore, jobs en segundo plano). **Previo:** 2026-10-15 (**Retail — guarda del CLI `seed:base` — ADR-113** — en rama `fix/retail-base-seed-cli-guard`: `base-seed/index.ts` (Retail) y `dev-seed/index.ts` (Elaborados) dejan de autoejecutarse al bundlearse (`BASE_SEED_CLI=1`/`DEV_SEED_CLI=1` en vez de `require.main === module`, mismo bug que `geo.ts`, ADR-111); tests de guarda agregados. **Previo:** 2026-10-15 (**Elaborados E5-PR4 — cierre de release 1.0.0 — ADR-112** — en rama `e5-pr4-cierre-release` (pendiente de merge): `docs/RUNBOOK-elaborados-release.md` (datos, build, humo, primera instalación, actualización, checklist de PC limpia y de recorrido E1–E4). **Pendiente del usuario:** instalar en PC limpia y recorrer E1–E4 con la checklist; los hallazgos se corrigen con test + ADR. Pendientes: ícono propio, firma, revisar `base-seed` de Retail (mismo patrón `require.main`). Con esto E5 queda cerrado salvo los hallazgos. **Previo:** 2026-10-15 (**Elaborados E5-PR2 — instalador 1.0.0 — ADR-111** — mergeado a `main` (PR #25): `pnpm dist` genera `Heladeria-Setup-1.0.0.exe` (NSIS, instalación manual) y `pnpm smoke` arranca el contenido del instalador contra un userData temporal. Corrige un **bug crítico del core**: `geo.ts` se autoejecutaba al bundlearse (`require.main === module`) y mataba la app empaquetada (afectaba también a Retail con el core actual). `deleteAppDataOnUninstall` pasa a `false`. Gates: Elaborados main 221 · renderer 220 · Retail main 1598 · core-main 5. Siguiente: recorrido E1–E4 sobre el build. **Previo:** 2026-10-15 (**Elaborados E5-PR1 — datos demo gestionables — ADR-110** — mergeado a `main` (PR #24): Configuración → Datos demo (estado / cargar / vaciar) con `demo_registro` (migración 0010), seed demo atómico y registrado, y bloqueo `DEMO_EN_USO` si lo demo ya tiene uso real. Primera pieza de E5 (release 1.0.0 de Elaborados); siguientes: instalador, recorrido E1–E4 y cierre. Gates: Elaborados main 221 · renderer 220 · core-ui 50. **Previo:** 2026-10-15 (**Retail — ticket con todos los medios de pago — ADR-109** — mergeado a `main` (PR #23): el ticket del POS de Retail lista cada medio cobrado (pago mixto) en vez del `forma_pago` legado; solo renderer. Con ADR-107/108/109 queda cerrada la deuda conocida de E4. Gates: Retail renderer 928 (main sin cambios). **Previo:** 2026-10-15 (**Elaborados E5-PR2 — precio por lista en el POS y deuda de UX — ADR-108** — mergeado a `main` (PR #22): `venta:catalogo` por cliente (las tarjetas muestran el precio de la lista, resuelto en el main), `ClienteSelector` controlado y alta rápida de proveedor delegada en el core (código `PROV-NNNN`, documento vacío). Gates Elaborados: main 209 · renderer 211. Siguiente: ticket multi-pago de Retail. **Previo:** 2026-10-15 (**Elaborados E5-PR1 — rendimiento del POS e impresión robusta — ADR-107** — mergeado a `main` (PR #21): índices en `venta_linea`/`venta_linea_modificador` (migración 0009), `venta:catalogo` en cinco consultas en bloque y `crearImpresorHtml` que cierra la ventana si `loadURL` rechaza. Primera de tres piezas de cierre de deuda (siguientes: UX del POS con precio por lista, ticket multi-pago de Retail). **Previo:** 2026-10-14 (**Elaborados E4-PR5 — CRUD de proveedor al core — ADR-106** — mergeado a `main`: CRUD universal en `@core/main` con hook `onProveedorActualizado` (Retail inyecta los lotes de precio, su suite intacta: main 1598 / renderer 925), `proveedor.gestionar` al core y pantalla Compras → Proveedores en Elaborados. Con esto **E4 queda completo** (ADR-102…106). **Previo:** 2026-10-14 (**Elaborados E4-PR4 — reportes y export — ADR-105** — mergeado a `main`: pantalla Reportes (ventas con margen histórico, productos y sabores, stock negativo/bajo mínimo) y 5 exportadores CSV/XLSX en el registry del core; solo ventas confirmadas. Siguiente: CRUD de proveedor (último PR de E4). **Previo:** 2026-10-14 (**Elaborados E4-PR3 — listas de precio — ADR-104** — mergeado a `main`: `lista_precio` y `resolverListaEfectiva` al core (Retail como oráculo), `cliente.lista_precio_id` con FK dura, `producto_venta_precio` (migración 0008), cotizar/confirmar por la lista del cliente, pantalla de listas y slots de cliente. Siguiente: reportes/export, luego proveedores. **Previo:** 2026-10-14 (**Elaborados E4-PR2 — compras de insumos — ADR-103** — mergeado a `main`: `compra`/`compra_item` (migración 0007), costo promedio ponderado al confirmar, anulación con Supervisor, permiso `compra.registrar`, alta rápida de proveedor y pantalla `/compras`. Siguiente: listas de precio. **Previo:** 2026-10-14 (**Elaborados E4-PR1 — ADR-102** — mergeado a `main`: edición de sabores con baja lógica (`activo`, migración 0006, upsert por artículo) y códigos de error de producción/receta en `errores.ts`. Siguiente en E4: compras de insumos. **Previo:** 2026-10-14 (**Reconciliación documental:** ADR-Log (ADR 076, 077 y 091–101) y secciones de Estado.md al día (release actual, R3/1.1.0 integrados, próximas fases, decisiones abiertas, convenciones, estado actual). **Previo:** 2026-10-13 (**Elaborados E3d-2 — pedidos en espera/para llevar y anulación en pantalla — ADR-101** — mergeado a `main` (PR #13). El POS de Elaborados guarda pedidos (alias + observaciones) sin tocar stock ni caja, los lista con antigüedad y vencimiento, los retoma (el carrito queda vinculado al pedido), los confirma al entregar (el stock se descuenta una sola vez) y los descarta; y permite anular una venta desde el ticket y desde el detalle de Caja (Supervisor). Backend `venta.espera:*` sobre el core (ADR-100), `venta:confirmar` con `venta_en_espera_id`. Corrección transversal: `SupervisorAuthModal` traduce los errores envueltos de Electron (afecta a Retail). Gates: **core-ui 40 · Retail renderer 925 · Retail main 1598 (sin cambios) · Elaborados renderer 174 · Elaborados main 160**. Deuda: editar sabores tras la primera venta probablemente rompe (`grupoModificadorOpcionSetHandler` borra y reinserta con FK activas). Con esto E3 queda completo; próximo: **E4** (compras de insumos, listas de precio, reportes, export, CRUD de proveedor) — **ver `docs/Handoff-E4-Elaborados.md`** (alcance, deuda previa, convenciones y gotchas de entorno para retomar en otra sesión). Ver ADR-101. **Previo:** 2026-10-13 (**Elaborados E3d-1 — venta en espera y anulación al core — ADR-100** — mergeado a `main` (PR #12). Promovido al core con Retail re-apuntado sin cambios visibles: `AnulacionModal` a `@core/ui` (sobre `bridge()`), y el encabezado de la venta en espera a `@core/main` (`pausarVentaEspera` con actualización en el lugar vía `venta_id`, `descartarVentaEspera`, `listarVentasEspera`; las líneas las persiste cada app por hook). Gates: **core-ui 36 · Retail renderer 925 · Retail main 1598 (sin cambios) · Elaborados renderer 131 · Elaborados main 141**. Próximo: E3d-2 (pedidos en espera/para llevar y anulación en pantalla en el POS de Elaborados). Ver ADR-100. **Previo:** 2026-10-13 (**Elaborados E3c-2 — POS de Elaborados — ADR-098** — mergeado a `main` (PR #11). Elaborados ya vende desde una pantalla: `/pos` con categorías → grilla de productos → selector de sabores (chips con `min`/`max` y recargo) → carrito valorizado por `venta:cotizar` (el renderer no calcula precios; debounce y descarte de respuestas obsoletas) → cobro/ticket/impresión del core; cliente con búsqueda y cuenta corriente (Supervisor al exceder el límite); caja obligatoria; `venta:catalogo` (una llamada); `VentaDetalleModal` en Caja; el POS es la pantalla de inicio y el NAV suma el grupo Venta. Gates: **Retail renderer 933 · Retail main 1598 (sin cambios) · core-ui 28 · Elaborados renderer 131 · Elaborados main 131**. Incluye la **carga inicial de datos (ADR-099)**: seed base del rubro (categorías de venta y grupo Sabores, una vez por BD), `pnpm seed:base`/`pnpm seed:dev` en `apps/elaborados` (catálogo demo + 6 clientes + 3 ventas, caja abierta; idempotente, sin `--force`) y atajo "Cargar catálogo demo" en el POS vacío. Próximo: E3d (pedidos en espera/para llevar + anulación en pantalla), luego E4. Ver ADR-098. **Previo:** 2026-10-13 (**Elaborados E3c-1 — cobro, ticket (B1) e impresión HTML al core — ADR-097** — mergeado a `main` (PR #10). Promovidos al core por 2º consumidor, con Retail re-apuntado: B1 (`ComprobantePayload`/`ivaPorAlicuota` en `shared`), `TicketModal` genérico + `buildTicketHtml` en `@core/ui` (slot de anulación, `onImprimir` inyectado), `ConfirmarVentaModal` y tipos de medios de pago en `@core/ui`, y `print:html` universal (`crearImpresorHtml` en `@core/main` + `print.html` en `@core/preload`). Convención aclarada: `venta.descuento_global` es un porcentaje (Elaborados lo guardaba como importe; corregido). Gates: **shared 165 · core-ui 26 · Retail renderer 933 · Retail main 1598 · Elaborados renderer 68 · Elaborados main 113**. Próximo: E3c-2 (POS de Elaborados: botonera, selector de sabores, cobro, ticket, clientes/cta cte), luego E3d. Ver ADR-097. **Previo:** 2026-10-12 (**Elaborados E3b — backend de venta de Elaborados — ADR-096** — mergeado a `main` (PR #8). Elaborados ya valoriza, confirma y anula ventas desde el main (sin UI): dominio puro `valorizarCarrito` (precio = base + recargos de sabor, descuento de línea y global con el motor de `shared`, IVA incluido prorrateado, redondeo a $1, consumo con `calcularConsumo`), handlers `venta:cotizar/confirmar/anular/get/listByCaja` sobre `confirmarVenta`/`anularVenta` del core, política de stock R2 (la reventa bloquea; el granel avisa y puede quedar en negativo) y anulación que invierte los movimientos originales. Esquema `venta_linea`/`venta_linea_modificador` (migración 0005) y cliente Consumidor Final asegurado en cada arranque. `ventaListByCajaHandler` promovido a `@core/main`. Gates: **Retail main 141 archivos/1598 · Retail renderer 948 · Elaborados main 20 archivos/113 · Elaborados renderer 68**, typecheck limpio. Brainstorm → spec → plan → TDD con `superpowers:subagent-driven-development` + revisión final independiente. Próximo: E3c (POS UI: botonera, selector de sabores, cobro, ticket con B1/`TicketModal`), luego E3d (pedidos en espera + anulación en pantalla). Ver ADR-096. **Previo:** 2026-10-05 (**Elaborados E3a — `confirmarVenta`/`anularVenta` al core — ADR-095** — en rama `e3a-confirmar-venta-core` (pendiente de merge). Extracción por regla-de-tres de la parte universal de la venta de Retail a `@core/main` (template method con hooks `validarPrevio`/`aplicarLineas`/`revertirLineas`; el core recibe totales ya calculados y crea el correlativo si falta); Retail queda con wrappers finos sin cambio de comportamiento. Brainstorm → spec → plan → TDD con `superpowers:subagent-driven-development`. Gates: **Retail main 141 archivos/1598 · Retail renderer 947 · Elaborados main 79 · Elaborados renderer 68**, typecheck limpio. **Pendiente:** click-through en Retail (venta mixta + anulación, retomar espera, presupuesto→venta). Próximo: E3b (POS de Elaborados, selector de sabores, B1/TicketModal, pedidos en espera). Ver ADR-095. **Previo:** 2026-09-28 (**AnulacionModal/AnularProduccionModal reusan
SupervisorAuthModal en 2 pasos — ADR-094** — cierra uno de los 5 follow-ups de bajo riesgo
detectados en la revisión holística de ADR-093 (duplicación de `SupervisorAuthModal`): Retail
(`AnulacionModal`, venta) y Elaborados (`AnularProduccionModal`, producción) reimplementaban cada
uno el formulario de motivo+credenciales de Supervisor que ya existe en `@core/ui`
(`SupervisorAuthModal`, consumido por `CajaCierreView`), con mensajes de `SUPERVISOR_INVALIDO`
divergentes (comparación exacta vs `.includes(...)`). Ambos pasan a una máquina de 2 estados
(`motivo`→`auth`) que reusa `SupervisorAuthModal` sin modificarlo, replicando el patrón ya usado
por `CajaCierreView`; cancelar/Escape en el paso de credenciales **vuelve** al paso de motivo
preservando lo tipeado (no cierra todo), y el botón del primer paso pasa a decir "Continuar" porque
ese click todavía no ejecuta la acción destructiva. Efecto colateral: mensaje de
`SUPERVISOR_INVALIDO` unificado en ambas apps. Brainstorm → spec → plan → TDD vía
`superpowers:subagent-driven-development` (implementador + spec reviewer + code reviewer por task,
2 tasks). Spec: `docs/specs/2026-09-28-anulacion-two-step-supervisor-auth-design.md`, plan:
`docs/plans/2026-09-28-anulacion-two-step-supervisor-auth.md`. Verificado: typecheck del monorepo
limpio; **Retail 140 archivos/1591 tests · Elaborados renderer 68/68 + main 65/65**; navegación
manual confirmada por el usuario en ambas apps. Ver ADR-094. **Previo:** 2026-09-28 (**Elaborados
E2 — inventario elaborado (stock/producción/catálogo de venta) — ADR-093** — implementado con `superpowers:subagent-driven-development` (26 tasks, implementador + spec reviewer + code reviewer por task + revisión holística final del diff completo) en la rama `elaborados-e1`, **mergeada a `main`** (PR #2 auto-cerrado por GitHub al detectar que `main` ya contenía sus commits — fast-forward, sin conflictos). Stock: `articulo`/`existencia_articulo`/`movimiento_articulo` (saldo + libro inmutable, `bloquea_sin_stock` configurable por artículo, costo promedio ponderado). Producción: `receta_produccion`+`produccion` transaccional (consume insumos escalados, acredita el elaborado al costo del lote, anular exige `verificarSupervisor`). Catálogo de venta: `categoria_venta`/`producto_venta`(+componente)/`grupo_modificador`(+opción)/`producto_venta_grupo`, con `calcularConsumo`/`validarStock` puras (las consume E3). `impuesto` promovido a `@core/db` (Retail re-apuntado sin cambio de comportamiento) — `producto_venta.impuesto_id` sí lleva FK cross-package (se probó que Drizzle lo permite, contrario a una hipótesis inicial del plan). Seed demo de heladería bajo demanda. Permisos nuevos: `articulo.gestionar`/`stock.ajustar`/`produccion.registrar` (Operador+Supervisor), `receta.gestionar`/`producto_venta.gestionar` (Supervisor-only). **Dos bugs de datos corregidos antes de mergear** (visibles solo en la revisión holística final, no por task individual): `movimiento_articulo.tipo` se derivaba del signo de `cantidad` en vez de `motivo` (mermas quedaban `ajuste` en vez de `salida`); FK faltante de `impuesto_id`. Gates finales: **Elaborados renderer 67/67 · Elaborados main 65/65 · Retail 140 archivos/1591 tests + renderer sin cambios · core-db/core-main typecheck limpio**. Quedaron 5 tareas de fondo de bajo riesgo sin ejecutar (duplicación de `SupervisorAuthModal`/`requireAdmin()`, atomicidad del seed demo, auditoría de catch faltante, gating del grupo NAV Stock). Ver ADR-093. **Pendiente:** verificación manual navegando ambas apps (§12). Próximo: E3 (venta/POS). **Previo:** 2026-09-24 (**Elaborados E1 — 2ª app de familia (heladería) + promociones de plataforma al core — ADR-092** — en rama `elaborados-e1`, mergeada junto con E2. App nueva `apps/elaborados` (package `elaborados-client`) que arranca sobre el core: login, caja, clientes/cuenta corriente, usuarios/roles, mi cuenta, backup; BD propia `elaborados.db` con migración base de **solo las 18 tablas del core**; NAV/rutas/shell propios. **Promovido al core por regla-de-tres (2º consumidor real)**, todo re-apuntando a Retail sin cambio de comportamiento: `runSeed(db,{permisos,operador})` con `PERMISOS_CORE` (12); handlers universales + geo-seed/geo-cache en `@core/main`; caja con hook `onCajaCerrada` (el aviso de cierre de Retail pasa a ser ese hook); registro de exportadores (`crearExportarEjecutar`); `registerCoreHandlers`; paquete nuevo **`@core/preload`** (`createBridge`, clave configurable — Retail sigue `window.ferreteria`); en **`@core/ui`**: `bridge()`/`configurarBridge`, `AppProfileProvider`, AppShell/CommandPalette/breadcrumb parametrizados por props (Retail compone vía `RetailShell`), y vistas universales (clientes, cta cte, caja, usuarios, backup) con slots `cargarListasPrecio` y `renderVentaDetalle`. **`crearNavegacion`** en `@ferreteria/shared` (rutas de inicio/favoritos = config por app). **Barandas** B2 (campos de sync por app; sin registro de tablas, diferido a R4) e invariante core↛app como tests. `impuesto`/`lista_precio` **NO** promovidos aún (van en E2/E4). Suite verde: **shared 160 · Retail renderer 929 · Retail main 1591 · Elaborados renderer 14 · Elaborados main 5**; builds `@core/*` + typecheck OK; arranque fresco de Elaborados verificado (crea BD, migra, seed admin, geo-seed). Gotcha: `pnpm rebuild` (electron-rebuild de better-sqlite3) antes de `pnpm dev`. **Pendiente:** verificación manual navegando ambas apps (§12) y merge del PR #2. Ver `docs/ADR-092`. Próximo: E2 (inventario elaborado). **Previo:** 2026-09-22 (**Corte multi-rubro: monorepo `Gestion-Pymes-Apps` + Fase 2 (extracción incremental al core) — ADR-091** — ferretería congelada v1.1.1; el monorepo tiene `packages/shared` + `@core/db` + `@core/ui` + `@core/main` + `apps/retail` (package `ferreteria-client`, 1er perfil Retail). Boundary **Opción C**, invariante **app→core (el core nunca→app)** con **barandas automáticas** (`no-electron` en shared, `no-fk-to-app` en core-db). **`@core/db`:** esquema universal + factory `createDb`/`runMigrations`, se partió `ventas.ts` (venta_detalle queda en app), `cliente.lista_precio_id`→soft FK. **`@core/ui`:** design system + primitivos (renderer-only). **`@core/main`:** plomería-hoja (auth/validation/context/webSecurity, main-only). **Diferido por regla-de-tres** hasta Elaborados (2º consumidor real): `@core/preload`, AppShell/vistas UI, handlers de dominio, `auth/seed`, sync y fiscal. **Mergeado a `main`** (PR #1); suite verde **shared 158 / renderer 927 / main 1578 = 2663**. Pendiente: verificación visual del CSS. Nota de tooling: el runner del main es flaky en paralelo → correr **en serie**. Ver `docs/ADR-091` y `docs/superpowers/`. Fases 3 (perfiles de rubro) y 4 (docs/guía) por delante). **Previo:** 2026-09-18 (**Importar Costos/Catálogo, Exportación y Precios — ADR-090** — **implementado** (TDD en las tres capas, `tsc` limpio, **shared 157 / main 1578 / renderer 927** verdes). **Matcheo** de Importar Costos contra **todo el catálogo** por EAN/COD_INTERNO (revierte el scope estricto de ADR-051; el vínculo se crea al Confirmar); fix de la columna **`DESCRIPCION`** (el parser leía `NOMBRE` → la similitud nunca recibía texto); matcher por similitud que normaliza **en vivo** y puntúa contra `nombre_corto` **y** `nombre_largo` (best-field); **sugerencias inline "Asignar"** (nombre+SKU+score) en Previsualizar con paridad a Importar Catálogo, filtro "Con sugerencia", toolbar en una línea, anchos de columna y nota de ayuda colapsable. **Exportar** (CSV/XLSX, `export.supervisor`) en 8 listados nuevos: Proveedores, Remitos, Presupuestos, Categorías, Marcas, Unidades, Sinónimos, Transportistas (`ExportarButton` pasa a `useAuth()`). **Lote detalle dentro del hub** (ruta `lotes/:id` + navegación contextual `lotesBase`, conserva las pestañas). Falta verificación manual §12). **Previo:** 2026-09-18 (**Apariencia — ADR-086 Modos (skin), ADR-088 contraste modo Oscuro, ADR-089 tipografías bundleadas** — **implementado y mergeado a `main`** (PRs #46/#49/#50 + follow-up #51; TDD, `tsc` limpio, ambos runners verdes). **ADR-086:** eje **Modo** (`skin` `actual`/`maximizar`/`confortable`) que reemplaza al control de Densidad (panel Tema·Modo·Acento·Tipografía; `densidad` se deriva del modo al DOM, `maximizar`→`compact`), migración `0048`, bloques `[data-skin]` en `global.css`; + fix del botón del drawer de Apariencia (reenviaba la fila completa con `favoritos` string → `normalizarFavoritos` lanzaba y `setPreferencias` no corría). **ADR-088:** tokens `--color-success/warning/danger/info` + `*-bg`/`*-text` con **valores literales por tema** en `global.css` (el fallback claro de `var(--color-*, …)` dejaba texto ilegible en Oscuro; un alias `--a: var(--b)` en `:root` no toma el override oscuro), `.alert-*`, `<mark>`/`::selection`, `--accent-soft` en Oscuro; **follow-up #51:** POS dropdown (`PosScanBar`: `<button>` sin `color`) y KPIs del dashboard (`VentasPanel`: `accent-soft`→`surface-2`). **ADR-089:** nuevo set de 6 tipografías (fuera Figtree/Onest), `.woff2` subset latin bundleados en `src/renderer/styles/fonts/` + `fonts.css`, sin Google Fonts en runtime, CSP endurecido, migración `0049` remapea `ui_font`. Falta verificación manual §12. **Previo:** 2026-09-16 (**ADR-087 PERF-3 opción A — pantalla Roles y permisos (matriz RBAC de solo lectura)** — **implementado** (TDD, ambos runners verdes: main 1560, renderer 922, `tsc` limpio; sin migración ni flags). Pantalla nueva en Configuración → Sistema (gate `usuario.administrar`): handler de lectura `permiso:matriz` + preload `permisos.matriz` + `RolesPermisosView` (matriz roles×permisos con nombres amigables via `etiquetaPermiso`, solo lectura) + ruta + NAV + breadcrumb. Primer consumidor del mapa `ETIQUETA_PERMISO` de ADR-085. Cierra PERF-3 en su opción A; la opción B (edición con guardas) sigue abierta con su propio ADR. Falta verificación manual §12. **Previo:** 2026-09-13 (**ADR-085 Fase 3 — SEC-2 en dominios no prioritarios + ruteo por-campo en CajaCierreView + mapa de nombres de permisos** — **implementado** (TDD con subagentes en worktree aislado, sin migraciones; ambos runners verdes: main 1549, renderer 912, `tsc` limpio, build de `shared` OK). Cierra los puntos 1 y 2 del "Fuera de alcance" de ADR-082: (A) validación de payloads en el borde de los 12 dominios restantes —transportista, sinónimos, equivalencias, presentaciones, recepción, OC, presupuestos, remitos, producto-proveedor, reglas de precio, cambios programados, ctacte— con el patrón de ADR-082 (`payload: unknown` → primitivas de `main/validation/core.ts` en locales `v_` + capa C/D `useCallIpc`/`rutearCampoError`/toasts + tests de validación y de ruteo por dominio; sin requeridos nuevos); (B) `CajaCierreView` con validación de monto previa al modal, doble superficie de error (`errorMonto` inline + `errorCierre` banner) y discriminador credencial-vs-dominio (`SUPERVISOR_INVALIDO` queda en el modal, el resto cierra el modal y se rutea a la vista); (C) `ETIQUETA_PERMISO`/`etiquetaPermiso` en `@ferreteria/shared` (29 etiquetas amigables) + test de cobertura contra `PERMISOS` —groundwork para el futuro ADR de permisos, sin consumidor de UI aún—. **PERF-3** (editor de permisos por rol) diferido a un ADR dedicado con insumos listos: `docs/perf3-permisos-analisis.md` (opciones A/B/C + trampa del `runSeed` aditivo) y `docs/perf3-permisos-mockup-opcion-B.html`. Higiene: renombre de locales que ensombrecían primitivas, baja de tipos de payload muertos, alta de códigos de dominio en `errores.ts`. Se planificó como "ADR-084" pero 083/084 los tomaron sesiones concurrentes → renumerado a 085. Falta verificación manual en la app (§12). **Previo:** 2026-09-10 (**ADR-084** — alta de productos en proveedor como pantalla completa (modal→`Panel`, revisa ADR-083 §B, solo UI). Previo: ADR-083 ajustes varios — **implementado** (TDD subagentes, main 1326 + renderer 866 verdes; sin migraciones ni flags): (A) agregar proveedor desde el detalle del producto con auto-preferido/checkbox — Supervisor-only; (B) alta masiva de productos en el proveedor (`ProveedorAgregarProductosModal` + handler `asociarLote`, filtros Marca/Categoría + toggle "mostrar ya asociados"), se retira la búsqueda del toolbar; (C) "Importar datos" al tope de Configuración; (D) `cliente.lista_precio_id` con UI — selector en `ClienteForm`, badge en `ClienteDetalle`, persistencia en `clienteUpsertHandler` (cierra un gap: el motor ya lo consumía). Falta verificación manual en la app. Previo: Fase 3 mejoras UX ADR-082 — **implementado** (TDD, ambos runners verdes: renderer 852, main 1320, `tsc` limpio): **SEC-2** validación de payloads a mano en el borde de los handlers de escritura del tranche (catálogos, producto, cliente, proveedor, stock/caja, venta, precios) vía `main/validation/core.ts` + contrato `CÓDIGO:arg`; **catálogo de errores completo** en `lib/errores.ts` (~64 códigos de dominio traducidos, cubre toda la app); **validación inline** (`useFormErrors`, `useCallIpc` expone `traducido.campo`, helper `rutearCampoError`, ruteo backend→campo en los forms del tranche); **confirmaciones de éxito** estandarizadas. Fuera: dominios no prioritarios (el catálogo ya los cubre), `CajaCierreView` por-campo, **PERF-3** (editor de permisos — decisión abierta), deep-link "abrir el existente". Falta verificación manual en la app. Previo: ADR-081 (SRCH-2/3, PERF-2, BUG-2, PRICE-4), ADR-080 (PERF-1 + NAV-3)).
**Tests actuales:** suite del cliente en verde (renderer + node + shared) tras la integración —
ver corrida de integración. Se integró la cadena **ADR-063→073** (menú nativo Base+Operación;
sinónimos y matching por similitud; ubicaciones canónicas; robustez del importador; fixes de UX;
reuso de GTIN; lote de UI/UX de listados; edición de Costo bruto + botón Re-validar en lotes;
mejoras a listados de precios; redondeo del delta en Ajuste de Stock; búsqueda por similitud en
Catálogo) **más ADR-074 Fase 1** (sustitutos curados: `producto_equivalencia` + `discontinuado`
+ panel en el detalle, flag `sustitutos_habilitado`, default `false`). Las migraciones de
menu-nativo se **renumeraron a `0037`-`0041`** para convivir con `0036_sustitutos_equivalencia`.
**ADR-049 Fases 0-6 completas** (Motor de Precios v2, flag `motor_precios_v2_habilitado`, default
`false`). **Pendiente:** verificación manual en la app (§12) de las features con UI.

---

## Release actual: 2.1.0 (Retail) y 2.0.0 (Elaborados)

Publicadas el 2026-12-21 con instalador: Retail **2.1.0** (tag `retail-v2.1.0`, hub en la nube: F4) es la que ofrece el feed de auto-update; Elaborados **2.0.0** (tag `elaborados-v2.0.0`, fase online completa y centavos), de instalación manual. Antes: Retail 2.0.0 y Elaborados 1.0.0 (2026-12-14). El alcance de cada versión, de 1.0.0 en adelante, está en **`docs/RELEASES.md`**.

### Antes: 1.2.0 (Retail) + base multi-rubro

Retail (`ferreteria-client`) en **1.2.0** (tag `retail-v1.2.0`, ADR-148: base multi-rubro, seguridad de login y backups, RBAC editable; el fiscal pasa a 1.3.0). Antes: R1 y R3 integrados en 1.0.x; **1.1.0** (Remitos, Presupuestos, Agenda/avisos, Motor de Precios v2 y mejoras UX) integrado en `main`; el fiscal ARCA (R2, ADR-013) sigue pendiente. En paralelo, la base multi-rubro (ADR-091…101): **Elaborados (heladería) E1–E3 completos**; **E4** (compras de insumos, listas de precio, reportes, export, proveedores) completo — ADR-102…106, cierre en ADR-112; el traspaso `docs/Handoff-E4-Elaborados.md` quedó como histórico.

---

## Corte multi-rubro — base reutilizable (core + apps por familia) · ADR-091

Track paralelo a los releases R1-R5: reestructurar lo hecho como **base reutilizable** para
disparar apps por familia (Retail, Elaborados, Servicios). Ferretería = primer perfil de Retail.

| Fase | Descripción | Estado |
|------|-------------|--------|
| 0 | Congelar ferretería v1.1.1 (repo `Ferreteria-app`, tag `v1.1.1`) | ✅ |
| 1 | Monorepo en frío: `apps/retail` + `packages/shared`, verde (tag `fase1-monorepo-frio`) | ✅ |
| 2 | Extracción incremental al core: `shared` (baranda B4) → `@core/db` → `@core/ui` → `@core/main`. `@core/preload` **diferido**. Tags `fase2-slice2-core-db`/`-slice3-core-ui`/`-slice5-core-main`. Mergeado a `main` (PR #1). | ✅ |
| 3 | Capa de perfiles de rubro (ferretería + kiosco mínimo, data-driven) | ⏳ pendiente |
| 4 | Docs: guía "cómo nace una app de familia" + reframe de docs del monorepo + numeración ADR | ⏳ pendiente |

**2º consumidor real — Elaborados (heladería), ADR-092/093:** la app `apps/elaborados` disparó la
promoción al core de lo diferido en Fase 2. **E1 (esqueleto + plataforma)** y **E2 (inventario
elaborado: stock/producción/catálogo de venta + `impuesto`→core)** completos, rama `elaborados-e1`
**mergeada a `main`** (PR #2, auto-cerrado por GitHub al detectar que `main` ya contenía sus
commits). Releases de Elaborados: **E1** ✅ · **E2** ✅ · E3a core de venta ✅ (ADR-095) · E3b backend de venta ✅ (ADR-096) · E3c-1 core de cobro/ticket/impresión ✅ (ADR-097, PR #10) · E3c-2 POS UI ✅ (ADR-098, PR #11) · E3d pedidos en espera + anulación UI ✅ (ADR-101, PR #13) · **E4** ✅
compras/listas/reportes/proveedores (+ `lista_precio`→core, ADR-102…106). Ver ADR-093…106 y `docs/Handoff-E4-Elaborados.md` (traspaso de E4, histórico). Specs y planes en `docs/superpowers/` (gitignoreado: solo en la máquina de quien los escribió).
**E3 y E4 completos** (ventas, POS, pedidos y anulación; compras, listas de precio, reportes y proveedores). **Pendiente:** nada de E4 (ver ADR-144: su «deuda previa» ya estaba resuelta).

**Alcance de core (Fase 2):** `@core/db` (esquema universal + migrator), `@core/ui` (design
system + primitivos), `@core/main` (auth/RBAC/validación/seguridad web). **Diferido por
regla-de-tres hasta el 2º consumidor real (Heladería/Elaborados):** AppShell/vistas UI, framework
de preload, handlers de dominio (cliente/caja/proveedor/backup/export), `auth/seed`, y las
barandas B1 (fiscal) y B2 (sync) como implementación. Detalle en `docs/ADR-091` y
`docs/superpowers/plans/2026-09-2*-fase2-*.md`.

---

## Fases completadas

### R1 — Núcleo local ✅

| Fase | Descripción | Tests | Estado |
|------|-------------|-------|--------|
| P1.0 | Bootstrap monorepo: Electron + React + SQLite + Drizzle + vitest, login/sesión, RBAC seed | — | ✅ |
| P1.1 | Esquema completo (migración 0000_init.sql): todas las tablas de R1 | — | ✅ |
| P1.2 | ABM Ubicaciones (UbicacionesDeposito, handler CRUD) | — | ✅ |
| P1.3 | ABM Catálogo: Categorías, Marcas, Productos (lista + detalle + precio) | — | ✅ |
| P1.4 | Stock: MovimientoStock, Existencias, StockListado, modal entrada | 128 | ✅ |
| P1.5 | Localización por QR: escaneo en input, ruta `/localizar`, handler | 157 | ✅ |
| P1.6 | Listas de precios: ABM + motor precio + PrecioPanel en ProductoDetalle | 219 | ✅ |
| P1.7 | Caja: apertura, movimientos, cierre con autorización Supervisor | 244 | ✅ |
| P1.8 | POS/Venta: venta atómica, anulación, hook usePosSession, selector de cliente | 284 | ✅ |
| P1.9 | Importación masiva CSV: wizard 3 pasos, 6 entidades, guard Supervisor | 328 | ✅ |
| P1.10 | Reposición sugerida: vista `/stock/reabastecimiento`, guard doble | 350 | ✅ |
| P1.11 | Dashboard local: bento layout Supervisor, 3 handlers IPC paralelos | 375 | ✅ |
| P1.12 | Exportación CSV/XLSX: 3 capas, 7 entidades, ExportarButton en 4 vistas | 308* | ✅ |

*308 al momento de implementar P1.12; luego subió a 669+ por fixes de calidad.

### Iteraciones de mantenimiento

| Iteración | Descripción | Estado |
|-----------|-------------|--------|
| Iter-01 | 13 bug fixes: POS cursor, Kardex signo, Stock redesign, Config passwords | ✅ |
| Iter-02 | Importación enriquecida: 16 columnas CSV, UPDATE con stock condicional y CPP | ✅ |
| Sonar-01 | Correcciones masivas SonarCloud: 6 BLOCKERs + CC + quality issues (93 archivos) | ✅ |

### R3 — Compras y Crédito ✅ (integrada en 1.0.x)

| Fase | Descripción | Estado |
|------|-------------|--------|
| P3.0 | Migración 0009: campos domicilio extendido cliente/proveedor | ✅ |
| P3.1 | Utils validación/formato documentos (formatDocumento, validarDocumento, etc.) | ✅ |
| P3.2 | Fix DireccionGeo: dropdown localidad via React portal | ✅ |
| P3.3 | ProveedorForm mejorado: calle/numero/aclaracion, tel adicional, máscara CUIT | ✅ |
| P3.4 | ClienteForm mejorado: ídem Proveedor | ✅ |
| P3.5 | POS: selector de cliente, CCC como forma de pago | ✅ |
| P3.6 | Catálogo geográfico (provincias/departamentos/localidades) — ADR-024 | ✅ |
| P3.7 | SKU interno con check digit Luhn — ADR-025 | ✅ |
| P3.8 | Impresión de etiquetas por lote: perfiles hoja/rollo, code128/QR — ADR-026/ADR-027 | ✅ |
| P3.9 | Realineamiento: auth contraseña, sidebar agrupado, ABM Cat/Marcas, baja clientes — ADR-029..033 | ✅ |
| P3.10 | POS venta en espera: pausar/retomar/descartar, audit fix, F8/F9, banner avisos — ADR-033 | ✅ |
| P3.11 | Módulo Compras completo: Proveedores CRUD, Producto-Proveedor, OC ABM + estados + sugerencias (ADR-017), migración 0005 | ✅ |
| P3.12 | Recepción de mercadería: parcial/total, MovimientoStock automático, CPP actualizado (ADR-018) | ✅ |
| P3.13 | Cuenta corriente de clientes: saldo, límite, cobros, integración POS (forma de pago CCC, validación límite) | ✅ |
| ADR-037 | Dashboard Fase 1: tabs Ventas y Productos con Recharts, selector de período, 7 handlers IPC rango | ✅ |
| ADR-038 | Dashboard Fase 2: tabs Caja, Clientes y Proveedores habilitados con handlers, vistas y migración 0020 | ✅ |
| ADR-039 | Reportes: sección sidebar + Detalle de Ventas (filtros, paginación, VentaDetalleModal, export XLSX) | ✅ |
| ADR-040 | Multi-presentación de venta: tabla `producto_presentacion`, factor en stock/anulación, scan GTIN por presentación, UI POS + ProductoDetalle, setDefault | ✅ |
| ADR-041 | ABM de Unidades: tabla `unidad`, IPC `unidad.*`, vista `/config/unidades`, baja bloqueada con productos | ✅ |
| ADR-042 | Corte de versión v1.0.0 y estrategia de branching pre-R2 | Aceptado |
| ADR-043 | Empaquetado NSIS + seed:base + backup pre-migración + auto-update | ✅ |

### 1.1.0 — Remitos + Presupuestos + Agenda + Motor de Precios v2 ✅ (integrado en `main`)

| Fase | Descripción | Estado |
|------|-------------|--------|
| ADR-045 | Remitos fase interna: schema, numeración RE, IPC `remito:*`, UI `/remitos`, impresión PDF sin importes | ✅ |
| ADR-046 | Presupuestos: schema `presupuesto`/`presupuesto_detalle` (migr. 0025), IPC `presupuesto:*`, emisión con snapshot, job de vencimiento, conversión a Venta, PDF, UI `/presupuestos` | ✅ |
| ADR-047 | Agenda operativa + outbox de avisos, Lote 1: schema (migr. 0026), motor de frecuencia, `aviso.emitir`, adapter `in_app`, scheduler/catch-up, IPC `rutina/agenda/aviso`, UI base | ✅ |
| ADR-048 | Agenda Lote 2: productor "Cierre de caja" + adapter email real (nodemailer), migr. 0027, config SMTP (password en safeStorage), IPC `smtp:*`, pantalla `/config/smtp` | ✅ |
| ADR-049 | Motor de Precios v2: costo neto + reglas de margen + publicación por lote (aprobación/rollback) | ✅ Fases 1-6 completas (costo neto, reglas/redondeo, nav `precios`, batch + `precio.aprobar`, UI de lotes, cierre del circuito de costo, POS). Detrás del flag `motor_precios_v2_habilitado` (default `false`). Falta verificación manual en la app real |
| ADR-078 | Fase 2 mejoras UX (ítems 1-3): stock inicial atómico en el alta (PROD-2), hub "Precios y Costos" con pestañas (PRICE-1), paleta de comandos Ctrl+K (SRCH-1) | ✅ Mergeado a `main` (PR #35). Ítems 4-6 diferidos a Fase 2b. Hub **encendido de fábrica** vía migración 0043 (`hub_precios_habilitado='true'`). Falta verificación manual en la app |
| ADR-061 | Pantalla de Funcionalidades: `/config/funcionalidades` (grupo Sistema, `config.fiscal`) para prender/apagar feature flags con auto-descubrimiento (`parametros:listFlags`); migración 0044 enciende los 3 flags restantes | ✅ Implementado en rama `feat/pantalla-funcionalidades`. **Todos los feature flags encendidos de fábrica** tras esta tanda. Falta verificación manual en la app |
| ADR-079 | Fase 2b mejoras UX (ítems 4-6): links de vuelta al producto en Kardex/LoteDetalle (NAV-2), alta express `productoQuickCreateHandler` + `AltaExpressModal` desde POS y OC (PROD-3), auto-bloqueo por inactividad (SEC-3: migr. 0045, `auth:verifyPassword`, `useIdleLock`/`PantallaBloqueo` en AppShell, flag `bloqueo_inactividad_habilitado` en Funcionalidades) | ✅ Implementado en rama `feat/fase2b-mejoras-ux`. Cierra la Fase 2. Auto-bloqueo **apagado de fábrica**. Falta verificación manual en la app |
| ADR-080 | Fase 3 mejoras UX (PERF-1 + NAV-3): inicio personalizable por usuario (`pantalla_inicio`) + favoritos de navegación (`favoritos` JSON) sobre `usuario_preferencias`, flag `inicio_personalizable_habilitado` (default `false`), `InicioRedirect` en la ruta índice, estrella inline + grupo "Favoritos" en el sidebar; NAV-3: aligerar sidebar en dos grupos separados (Configuración operatoria / Sistema) e imports al hub de Precios (o "Sistema" como fallback) | ✅ Implementado en rama `feat/adr080-inicio-favoritos-nav3` (TDD, renderer 793 + main 1232 tests verdes). Flag `inicio_personalizable_habilitado` **apagado de fábrica**. Falta verificación manual en la app. Ítems SEC-2/SRCH-2-3/PERF-2/PERF-3/BUG-2/PRICE-4 de Fase 3 quedan para otras sesiones |
| ADR-083 | Ajustes varios (4): (A) botón "+ Agregar proveedor" en `ProveedoresPanel` con auto-preferido/checkbox; (B) alta masiva de productos en el proveedor vía `ProveedorAgregarProductosModal` + handler `asociarLote`, se quita la búsqueda del toolbar; (C) "Importar datos" al tope de Configuración; (D) `cliente.lista_precio_id` con UI (selector en `ClienteForm`, badge en `ClienteDetalle`, persistencia en `clienteUpsertHandler`) | ✅ Implementado en rama `feat/adr083-ajustes-varios` (TDD subagentes, main 1326 + renderer 866 verdes). Sin migraciones ni flags. Falta verificación manual en la app. A queda Supervisor-only (guard `proveedor.gestionar`) |
| ADR-084 | Revisa ADR-083 §B: el alta masiva de productos en el proveedor pasa de **modal** a **pantalla completa** que reemplaza la lista del tab (early-return en `ProveedorProductosTab`; componente `ProveedorAgregarProductosModal`→`Panel`). Sin cierre por Escape/click-afuera (perdía la carga); única salida "← Volver" o confirmar | ✅ Implementado en rama `feat/adr084-alta-productos-pantalla-completa` (TDD, renderer verde incl. swap del tab). Solo UI, sin migraciones ni handlers. `asociarLote` intacto. Falta verificación manual en la app |

---

## Próximas fases (backlog confirmado)

- ~~Elaborados E4 — gestión~~: **hecho** (ADR-102…106, 112). La «deuda previa» del traspaso se auditó en ADR-144: las cinco entradas ya estaban resueltas.
- **Corte multi-rubro, Fases 3 y 4** (ADR-091): capa de perfiles de rubro data-driven; guía "cómo nace una app de familia" + reframe de docs + numeración de ADR. La tercera familia, Servicios, ya tiene diseño (ADR-163).
- **Fase online (R4)**: análisis en `docs/Revisiones/2026-11-16-analisis-fase-online.md` e índice en `docs/Roadmap-fase-online-referencias.md`. F0 completa: ADR-149 a 156 aceptados. Próximo: plan de F1 (preparación local, en 1.x). F1 (preparación local) en 1.x; multi-terminal en 2.0.0.
- **Servicios 1.0.0** (ADR-163): tercera app, para un centro de estética; después veterinaria, gimnasio y taller mecánico. Plan de 12 PRs aprobado (2026-12-22); los 12 hechos, falta publicar. Guía: `docs/RUNBOOK-servicios-release.md`. Segunda entrega: paquetes de sesiones y turnos fijos.
- **R2 fiscal** (Retail 2.2.0 y Elaborados 2.1.0): facturación ARCA en cada caja (ADR-013, ADR-162), CAE, facturas y notas A/B/C. Plan de 8 PRs aprobado (2026-12-22); PR1 a PR8 hechos; falta la primera factura real, con CUIT inscripto y certificado de producción, y publicar las versiones. La interfaz B1 (`ComprobantePayload`, ADR-097) ya existe con el ticket interno como consumidor.
- **Elaborados, próxima versión:** incluye el arreglo del backup (ADR-164) y el del arqueo con vuelto (ADR-166), y registra las restauraciones (ADR-169). En las notas hay que pedir que se vuelva a guardar Sistema → Backup/Restore y que se actualice con la caja cerrada.
- **R3** restante: CCteProv diferida (ADR-019), comprobantes de compra (tabla existe, sin UI)
- ✅ **2.0.0-beta — F2 de la fase online** (ADR-158): varias cajas con un hub en la red local (emparejar, sync, coordinadora, bloques de SKU, alertas, el hub como servicio). Retail en `2.0.0-beta`, sin publicar.
- ✅ **2.0.0 — F3 de la fase online** (ADR-155, ADR-159): conflictos consultables y resolubles, indicador de sync, caja compartida, backup del hub y convivencia de versiones. Retail en `2.0.0`, sin publicar (el tag se decide aparte).
- ✅ **Época del hub** (ADR-160): las cajas detectan una restauración del hub y se recuperan solas.
- **Fase online, pendiente:** verificar el hub en Linux y macOS (`docs/hub-linux-macos-checklist.md`); la nube (F4, ADR-161, cerrada: PR1 a PR5) en un servidor Linux real con la guía `docs/hub-nube-linux.md`. La versión con la nube es Retail 2.1.0, publicada.
- **R5** reportes consolidados, preparación multi-sucursal
- ✅ **1.1.0 — Remitos + Presupuestos** (ADR-044/045/046): integrado en `main`, detrás de flags independientes.

---

## Stack

- **Cliente**: Electron 32 + React + TypeScript
- **DB local**: SQLite vía Drizzle ORM
- **Monorepo**: pnpm workspaces (`packages/client`, `packages/shared`)
- **Tests**: Vitest

---

## ADRs de arquitectura

| ADR | Título | Estado |
|-----|--------|--------|
| 001 | Arquitectura offline-first con SQLite como fuente de verdad local | Aceptado |
| 002 | Stack TypeScript de punta a punta | Aceptado |
| 003 | Sincronización por outbox e idempotencia | Aceptado |
| 004 | Lector 1D/2D inalámbrico en lugar de captura móvil | Aceptado |
| 005 | QR único por producto; ubicación como atributo | Aceptado |
| 006 | Patrón saldo + libro de movimientos inmutable | Aceptado |
| 007 | Categoría autorreferenciada (N niveles) | Aceptado |
| 008 | Modelo RBAC con dos roles (Operador / Supervisor) | Aceptado |
| 009 | Listas de precios por porcentaje con signo | Aceptado |
| 010 | Redondeo a $1 sobre el total con ajuste de redondeo | Aceptado |
| 011 | Entrega incremental en cinco releases | Aceptado |
| 012 | Política de resolución de conflictos de sincronización | Aceptado |
| 013 | Ubicación de la integración fiscal: en cada caja, con su punto de venta y su certificado | Aceptado |
| 014 | Unidad de compra vs. unidad de venta (factor de conversión) | Aceptado |
| 015 | Formato de impresión de etiquetas y comprobantes | Aceptado |
| 016 | ORM y herramienta de monorepo | Aceptado |
| 017 | Reabastecimiento desacoplado de OC; modo manual y sugerido | Aceptado |
| 018 | Actualización de costo de referencia en recepción de mercadería | Aceptado |
| 019 | Cuenta corriente de proveedores fuera de scope de R3 | Aceptado (diferida) |
| 020 | Sección "Proveedores" en Detalle de Producto (excepción phase-gate R1) | Aceptado |
| 021 | Política de Backup — motor, cifrado y redundancia 3-2-1 | Aceptado |
| 022 | Restore atómico con validación de esquema | Aceptado |
| 023 | Integración nativa con Google Drive (diferida a R4) | Diferida |
| 024 | Catálogo geográfico normalizado para validación offline de direcciones | Aceptado |
| 025 | Formato de SKU interno y modelo de códigos del producto | Aceptado |
| 026 | Módulo aislado de impresión de etiquetas por lote (excepción phase-gate R3) | Aceptado |
| 027 | Implementación etiquetas: perfiles, IPC `etiquetas:*`, pantalla `/etiquetas` | Aceptado |
| 034 | Motor de Precios con Vigencia y Auditoría Histórica | Cerrado |
| 035 | Importación de listas de costo de proveedor | Cerrado |
| 036 | Panel de proveedores en ProductoDetalle — tabla densa + toggle preferido | Cerrado |
| 037 | Dashboard tabbed: Ventas y Productos con selector de período y Recharts | Aceptado |
| 038 | Dashboard Fase 2: Caja, Clientes y Proveedores | Aceptado |
| 039 | Reportes: sección sidebar + Detalle de Ventas con filtros, paginación y exportación XLSX | Aceptado |
| 040 | Multi-presentación de venta (producto_presentacion, factor_a_stock, scan resolution) | Aceptado |
| 041 | ABM de Unidades (tabla unidad, IPC unidad.*, vista /config/unidades) | Aceptado |
| 042 | Corte de versión v1.0.0 y estrategia de branching pre-R2 | Aceptado |
| 043 | Empaquetado NSIS (electron-builder), seed:base idempotente, backup pre-migración, auto-update electron-updater | Aceptado |
| 044 | Corrección del mapa de versiones: Remitos + Presupuestos toman 1.1.0, fiscal ARCA pasa a 1.2.0 | Aceptado |
| 045 | Módulo de Remitos (documento de entrega interno, opt-in, no mueve stock, numeración RE) | Aceptado — implementado |
| 046 | Módulo de Presupuesto (cotización previa a la venta, opt-in, snapshot al emitir, conversión a Venta) | Aceptado — implementado |
| 047 | Agenda operativa y outbox de avisos | Aceptado — Lote 1 implementado |
| 048 | Agenda operativa y outbox de avisos Lote 2 (cierre de caja + adapter email) | Aceptado — implementado |
| 049 | Motor de Precios v2: costo neto, reglas de margen y publicación por lote | Aceptado |
| 051 | Mejoras a la carga masiva (importación de costos y catálogo de proveedor) | Aceptado — implementado |
| 064 | Ubicaciones: identidad canónica (normalización) + ABM completo en Configuración con exportación | Aceptado — implementado |
| 065 | Robustez del importador de productos: booleano canónico, idempotencia sin EAN, cobertura total de campos e informe de carga parcial | Aceptado — implementado |
| 066 | Correcciones de UX y regresiones: presentaciones (eliminar/reactivar), recepción parcial de OC y búsqueda por EAN (scroll descopeado por no reproducible) | Aceptado — implementado |
| 069 | Lote UI/UX: "clic en toda la fila abre detalle" en listados restantes, restyle de Sinónimos y POS, ajustes de Etiquetas/Ventas/Transportistas y reubicación de Sinónimos en el menú | Aceptado — implementado |
| 077 | Fase 1 mejoras UX (6 ítems): feedback central (`ToastProvider`/`useToast`/`callIpc`), traductor de errores, validación inline en `ProductoForm`, fix del hook `useFilaNavegable`, breadcrumb jerárquico clicable (`buildBreadcrumb`) y endurecimiento del main (nav guard + CSP en prod, `main/security/webSecurity.ts`) | Aceptado — implementado |
| 074 | Sustitutos curados entre productos (equivalentes + reemplazos) y flag `discontinuado` | Aceptado — Fase 1 implementada |
| 075 | Match canónico de ubicación en el import de productos (ceros a la izquierda + case-insensitive) | Aceptado — implementado |
| 076 | Política de retención y depuración de backups (híbrida con piso, consulta diferida al Supervisor) | Aceptado — implementado |
| 078 | Fase 2 mejoras UX (ítems 1-3): stock inicial en el alta, hub Precios/Costos, paleta Ctrl+K | Aceptado — implementado |
| 061 | Pantalla de Funcionalidades para administrar feature flags (auto-descubrimiento) | Aceptado — implementado |
| 079 | Fase 2b mejoras UX (ítems 4-6): links de vuelta al producto, alta express, auto-bloqueo por inactividad | Aceptado — implementado |
| 080 | Fase 3 mejoras UX (PERF-1 + NAV-3): inicio personalizable + favoritos y reorganización del sidebar | Aceptado — implementado |
| 081 | Fase 3 mejoras UX (SRCH-2/3 + PERF-2 + BUG-2/PRICE-4): `SearchBox` unificado + persistencia de filtros, vistos recientemente (flag), higiene de código muerto y reporte de errores descargable en importaciones | Aceptado — implementado (TDD). SEC-2 y PERF-3 fuera de alcance |
| 082 | Fase 3 mejoras UX (SEC-2): validación de payloads en el borde y mensajes al usuario | Aceptado — implementado |
| 083 | Ajustes varios proveedor-cliente-nav (lista de precios del cliente con UI, alta de productos en proveedor) | Aceptado — implementado |
| 084 | Alta masiva de productos en el proveedor: pantalla completa en vez de modal | Aceptado — implementado |
| 085 | Fase 3 mejoras UX: SEC-2 en dominios no prioritarios + CajaCierre + nombres de permisos | Aceptado — implementado |
| 086 | Modos de la app (skin) + fix del selector de Apariencia | Aceptado — implementado |
| 087 | PERF-3 (opción A): pantalla Roles y permisos (matriz RBAC de solo lectura) | Aceptado — implementado |
| 088 | Contraste en modo Oscuro + tokens de color semánticos | Aceptado — implementado |
| 089 | Tipografías bundleadas localmente + nuevo set de 6 | Aceptado — implementado |
| 090 | Matcheo de Importar Costos contra todo el catálogo + sugerencias inline; Exportar en 8 listados | Aceptado — implementado |
| 091 | Corte multi-rubro: boundary Opción C, 4 barandas y topología del monorepo (Fase 2) | Aceptado — mergeado (PR #1) |
| 092 | Elaborados E1: la plataforma va al core por el 2º consumidor real | Aceptado — mergeado |
| 093 | Elaborados E2: inventario elaborado (stock, producción, catálogo de venta) | Aceptado — mergeado |
| 094 | AnulacionModal/AnularProduccionModal reusan SupervisorAuthModal (2 pasos) | Aceptado — mergeado (PR #5) |
| 095 | Elaborados E3a: `confirmarVenta`/`anularVenta` al core | Aceptado — mergeado (PR #6) |
| 096 | Elaborados E3b: backend de venta (valorizar, confirmar, anular) | Aceptado — mergeado (PR #8) |
| 097 | Elaborados E3c-1: cobro, ticket (B1) e impresión HTML al core | Aceptado — mergeado (PR #10) |
| 098 | Elaborados E3c-2: POS de Elaborados | Aceptado — mergeado (PR #11) |
| 099 | Elaborados: carga inicial de datos (seed base, seed:dev y atajo en el POS) | Aceptado — mergeado (PR #11) |
| 100 | Elaborados E3d-1: venta en espera y anulación al core | Aceptado — mergeado (PR #12) |
| 101 | Elaborados E3d-2: pedidos en espera/para llevar y anulación en pantalla | Aceptado — mergeado (PR #13) |
| 102–144 | Elaborados E4/E5, revisiones P0–P2, modales, seguridad de login y backups (ver `docs/ADR-Log-ferreteria.md`) | Aceptados — mergeados |
| 145 | RBAC Fase 0: política por canal IPC aplicada en el main + baranda por app | Aceptado — implementado (sin verificar en la app real) |
| 146 | RBAC Fase 1: permisos con significado propio, autorizaciones por permiso y último administrador por permiso | Aceptado — implementado (sin verificar en la app real) |
| 147 | RBAC Fase 2: editor de permisos por rol (PERF-3 opción B) con excepciones que sobreviven al seed | Aceptado — implementado (sin verificar en la app real) |
| 148 | Release 1.2.0 de Retail y corrección del mapa de versiones: el fiscal ARCA pasa a 1.3.0 | Aceptado |
| 149 | Fase online F0: base de datos del hub (SQLite en red local, Postgres en nube) y baranda B3 en PGlite | Aceptado — sin implementar (F1/F2) |
| 150 | Fase online F0: protocolo de sync terminal ↔ hub (cursor del hub, emparejamiento, tipos de tabla, sin borrados físicos) | Aceptado — implementado en la red local (F1 y F2; la pantalla de conflictos es F3) |
| 151 | Fase online F0: saldos de stock y cuenta corriente como proyección; el conteo de stock como punto de corte | Aceptado — en implementación (F1: proyecciones; F2 PR3: recálculo al recibir y orden igual en todos los nodos) |
| 152 | Fase online F0: tareas programadas en una terminal coordinadora (revisa ADR-047 §10) | Aceptado — implementado (F1 PR8: tipos de tarea e ids deterministas; F2 PR5: permiso del hub) |
| 153 | Fase online F0: stock y crédito con terminales sin conexión — permitir y alertar | Aceptado — implementado (F2 PR5: alertas de la coordinadora en Retail) |
| 154 | Fase online F0: remito y presupuesto numeran por terminal; SKU por bloques asignados por el hub | Aceptado — implementado (F1 PR5: numeración por terminal; F2 PR5: bloques de SKU del hub) |
| 155 | Fase online F0: caja por terminal o compartida, configurable por negocio | Aceptado — implementado (F1 PR7 configuración; F3 PR4 modo y turno único; F3 PR5 cierre y tardíos) |
| 156 | Fase online F0: hub de red local (PC del cliente o equipo entregado), acceso remoto y sin sucursales | Aceptado — implementado (F1 PR8 y F2: modo distribuido y el hub como servicio; Linux y macOS sin verificar) |
| 157 | Dinero en centavos en todo el esquema (serie de centavos) | Aceptado — implementado (PR-C1 a PR-C4, serie cerrada) |
| 158 | Fase online F2: hub dentro de cada app, multiplataforma, HTTPS autofirmado (generado sin dependencias); caja compartida a F3 | Aceptado — implementado (F2 PR1 a PR7; caja compartida a F3) |
| 159 | Fase online F3: conflictos desde cualquier caja (`sync.conflictos`), unicidad por renombre, cambios en espera en hub y caja, Linux y macOS con checklist | Aceptado — implementado (F3 PR1 a PR7; Linux y macOS sin verificar) |
| 160 | Época del hub: las cajas detectan una restauración, reenvían todo lo que tienen (cada fila con su caja de origen) y siguen trabajando; la restauración trae del hub previo cajas, bloques y turno | Aceptado — implementado (PR1 hub, PR2 caja) |
| 161 | Fase online F4: hub en la nube con Postgres, un esquema por negocio, servidor Linux sin proveedor fijo, un hub o el otro, alta por comando; certificado con huella fijada (corrige ADR-150 §1) | Aceptado — implementado (PR1 a PR5; servidor real sin verificar) |
| 162 | R2: facturación electrónica directa con ARCA (WSAA + WSFEv1), replicando el flujo de Afip SDK sin depender de él | Aceptado — implementado (PR1 a PR8); producción sin estrenar |
| 163 | Familia Servicios (`apps/servicios`): turnos, empleados y comisiones; una sola PC en la 1.0; un rubro es un conjunto de módulos encendidos | Aceptado; en implementación (los 12 PRs hechos) |
| 164 | Elaborados siembra las claves del backup; un test compara las claves que escribe la pantalla con las sembradas. La pantalla y el cierre de caja avisan si la carpeta no está guardada | Aceptado — implementado (sin publicar) |
| 165 | El runner de tests del main exige constancia de que vitest terminó; runner único en `scripts/` | Aceptado — implementado |
| 168 | Backups con contraseña opcional y código de rescate; la clave vive en `safeStorage`; los certificados de ARCA no van en el backup | Aceptado — implementado |
| 169 | `restore_log` pasa a `@core/db` como tabla local; Elaborados y Servicios la crean, y sus restauraciones quedan registradas | Aceptado — implementado |

> Detalle completo en `docs/ADR-Log-ferreteria.md`. **Nota:** esta tabla saltea 052–063 (el
> ADR-Log está más adelantado que este Estado; pendiente de reconciliar).

---

## Convenciones técnicas vigentes

- **NMV:** Electron 32 = NMV 128; Node 24 sistema = NMV 137. `pnpm rebuild:electron` antes de dev, `pnpm rebuild:node` antes de tests.
- **Tests renderer:** `vitest run` bajo jsdom (rápidos, sin módulos nativos).
- **Tests main:** `node scripts/test-node.cjs` bajo Electron (`ELECTRON_RUN_AS_NODE=1`); runner compartido en `scripts/correr-tests-electron.cjs` (ADR-165).
- **IPC:** Retail bajo `window.ferreteria.<namespace>.*` y Elaborados bajo `window.elaborados.<namespace>.*`; el renderer accede siempre con `bridge()` de `@core/ui`, nunca con `globalThis`. Namespaces activos: `catalogo`, `stock`, `caja`, `pos`, `precios`, `config`, `backup`, `restore`, `geo`, `export`, `importar`, `etiquetas`, `reportes`, `unidad`, `presentacion`, `remito`, `presupuesto`.
- **Precios:** centavos en toda la lógica; formateo solo en render.
- **Migraciones:** Retail en `apps/retail/src/main/db/migrations/` (última `0049_adr089_tipografias.sql`); Elaborados en `apps/elaborados/src/main/db/migrations/` (última `0005_add_venta_linea.sql`, generadas con `drizzle-kit generate`; en Retail el snapshot chain está desactualizado y `generate` no sirve).
  El `meta/_journal.json` se mantiene **a mano**: la entrada nueva necesita un `when`
  mayor al de la última, o Drizzle saltea la migración.
- **Permisos nuevos:** `runSeed` corre en **cada** arranque (`startup.ts` §3). Agregar un
  permiso a `PERMISOS` en `auth/seed.ts` alcanza para que llegue también a instalaciones
  ya inicializadas. Antes vivía dentro del guard de primer arranque y no llegaba nunca.
- **Permisos (ADR-145):** cada canal IPC declara su política en `apps/<app>/src/main/ipc/politicas-canales.ts` (sobre `POLITICAS_CANALES_CORE`); `registrar.ts` la aplica con `ipcConPoliticas` y un canal sin política no arranca. Un canal nuevo = handler + entrada en la tabla; el test `permisos-canales.test.ts` de cada app verifica el resto. La UI además oculta lo que el rol no puede (guard doble).
- **Seeds:** corren con Electron `ELECTRON_RUN_AS_NODE=1` + `tsx` (mismo NMV): Retail `apps/retail/scripts/seed-*.cjs`; Elaborados `pnpm seed:base:elaborados` / `pnpm seed:dev:elaborados` (ADR-099, idempotentes, sin `--force`). Usan el `dist` de `@core/*` y `@ferreteria/shared`: `pnpm -r build` si se tocó `packages/*/src`.
- **Venta (ADR-095…101):** `confirmarVenta`/`anularVenta` y el encabezado de la venta en espera viven en `@core/main` con hooks por app; `venta.descuento_global` es un **porcentaje**; en Elaborados el renderer **no calcula precios** (todo viene de `venta:cotizar`); una venta `en_espera` no toca stock ni caja y todo punto de lectura debe filtrar el estado explícitamente.
- **Cierre documental de cada paso (obligatorio):** actualizar en el mismo PR `Estado.md` (cabecera + Bitácora + tabla "ADRs de arquitectura" + lista de releases) **y** `docs/ADR-Log-ferreteria.md` (entrada del ADR con estado, fecha y enlace). Un paso no está cerrado hasta que ambos están al día.

---

## Decisiones abiertas

- Ninguna de arquitectura. R2 (ADR-162): puntos a validar con un contador.
- ~~Comportamiento de venta POS que excede límite de crédito~~ → **cerrada:** override del Supervisor (matriz RBAC; `LIMITE_CREDITO_EXCEDIDO` + credenciales en `confirmarVenta`, ADR-095).
- ~~Cobro en efectivo sin caja abierta~~ → **cerrada:** se bloquea (`CAJA_REQUERIDA`) en ambas apps.
- Pantalla de Parámetros del sistema: ADR-061 cubrió solo los feature flags (`/config/funcionalidades`); el resto no existe todavía. Falta definir qué parámetros de `parametros_sistema` son editables desde UI (vs. solo seed/valor fijo) antes de agregarla al sidebar. Sacada del grupo Configuración en ADR-030 hasta que se especifique con su propio ADR.
- Unidades: conversión y multi-presentación diferidas → cerrado en ADR-040/ADR-041.
- ~~Revocación de permisos vs. `runSeed` en cada arranque~~ → **cerrada en ADR-147:** las
  revocaciones y agregados hechos desde «Roles y permisos» viven en `rol_permiso_override` y
  `runSeed` los respeta.
- **Remitos: alcance del feature flag.** `remitos_habilitado` gatea solo la UI; el
  namespace IPC `remito:*` responde igual con el flag apagado. Definir si los flags de
  feature deben gatear también el registro de handlers en el main.

- ADR-047:
- Read/unread para avisos `in_app` (`leido_at`) — arranca sin unread.
- Retención del log de avisos (`aviso_retencion_dias`).
- Bajo mínimo: digest diario vs event-driven en el cruce (arranca digest).
- Grilla mensual de agenda (diferida; requiere proyección de fantasmas).

- ADR-048
- Plantilla del email de avisos (texto plano v1; HTML diferido).
- Valor default de `arqueo_diferencia_alerta_centavos` (a confirmar con el comercio).

- Elaborados (ADR-098/101):
- Pedido para llevar con campos estructurados de delivery (teléfono, dirección, hora): diferido (hoy alias + observaciones).
- Reserva de stock para pedidos en espera: diferida (un pedido no toca stock hasta confirmarse).
- ~~Edición de opciones de sabores tras la primera venta~~: resuelto en ADR-102 (upsert por artículo + baja lógica).
- ~~Precio por lista de precios en el POS de Elaborados~~: resuelto en ADR-104 (`venta:cotizar`/`confirmar` por la lista del cliente).

---

## Bitácora de decisiones

- `2026-12-29` — **Registro de restauraciones en Elaborados y Servicios (ADR-169)** (rama `claude/angry-chaum-e76015`). `restore_log` se declara en `@core/db` (`local` en el registro de sync). Migraciones aditivas `0028_adr169_restore_log` (Elaborados) y `0011_adr169_restore_log` (Servicios); Retail ya la tenía. Tests: `restore-log.test.ts` en cada app. Cierra el hallazgo del ADR-168.
- `2026-12-29` — **Backups con contraseña y código de rescate (ADR-168)** (rama `claude/gracious-thompson-3f3596`). `@core/main`: `backup/cifrado.ts`, `cifrado-config.ts` y `clave-backup.ts`; canales `backup:estadoClave`, `definirClave` y `quitarClave`. `@core/ui`: sección «Contraseña» en Backup/Restore y aviso en el cierre de caja. Sin migraciones. **Hallazgo aparte:** Elaborados y Servicios no tienen la tabla `restore_log`, así que sus restauraciones no quedan registradas (ADR-022).
- `2026-12-29` — **Caja: «Total neto» sin restar señas ni propinas devueltas (ADR-167)** (rama `fix/total-neto-senas`). `CajaDashboard` (`@core/ui`) excluye de la resta los egresos con motivo `sena` o `propina`. Solo pantalla.
- `2026-12-28` — **Caja: «Total neto» (ADR-167)** (rama `fix/caja-total-neto`). `CajaDashboard` (`@core/ui`) excluye los egresos con `referencia_tipo = 'anulacion_venta'` del total y de «Otros movimientos». Solo pantalla. Tests en `apps/retail/.../CajaDashboard.test.tsx`.
- `2026-12-28` — **Caja: efectivo neto de vuelto (ADR-166)** (rama `fix/caja-vuelto`). `confirmarVenta` resta el vuelto del ingreso en efectivo; `anularVenta` toma los montos de los ingresos de la venta en `movimiento_caja`; `dashboard:caja-rango` resta el vuelto. Sin migración. Tests: `core-main/src/venta/vuelto.db.test.ts` y uno por app. Probado en la app Retail: ventas con vuelto, anulación de una nueva y una vieja, y cierre sin diferencia.
- `2026-12-29` — **Servicios · PR12: reportes, demo e instalador (ADR-163)** (rama `feat/servicios-pr12-reportes`). `reporte:ingresos`, `reporte:agenda` y cinco exportaciones; `dev-seed`; `forge.config.ts`, `electron-builder.yml`, `scripts/dist.cjs` y `smoke-packaged.cjs`; versión 1.0.0; `docs/RUNBOOK-servicios-release.md`.
- `2026-12-29` — **Servicios · PR11: ficha y recordatorios (ADR-163)** (rama `feat/servicios-pr11-ficha`). Tablas `ficha_cliente`, `ficha_evolucion`, `ficha_acceso` y `recordatorio` (migración `0010`); permisos `ficha.ver` y `ficha.editar`; canales `ficha:*`, `recordatorio:*` y `turno:historial`; `ClienteDetalle` admite contenido de la app y `ConfigBackupRestore`, un aviso.
- `2026-12-29` — **Servicios · PR10: facturar servicios (ADR-163)** (rama `feat/servicios-pr10-facturar`). `LineaFiscal.concepto` y `prestacionFiscal`, cuatro columnas en `comprobante` (migraciones Retail `0067`, Elaborados `0027`, Servicios `0009`), pedido de CAE, notas, factura impresa y simulador. Pantallas de ARCA en Servicios.
- `2026-12-29` — **Servicios · PR9: comisiones y entrega de propinas (ADR-163)** (rama `feat/servicios-pr9-comisiones`). Libros `comision_movimiento` y `propina_entrega` (migración `0008_adr163_comisiones`), `ipc/comision.ts`, permisos `comision.ver` y `comision.pagar` (solo Supervisor) y pantalla Equipo → Comisiones.
- `2026-12-28` — **Servicios · PR8: señas y propinas (ADR-163)** (rama `feat/servicios-pr8-senas`). Tablas `sena` y `propina` (migración `0007_adr163_senas`), `ipc/dinero.ts` e `ipc/sena.ts`, canales `sena:cobrar` y `sena:devolver`. Núcleo, sin migración: medio de pago `anticipo`, que no mueve la caja al vender ni al anular, y motivos de caja `sena`, `propina` y `comision`. Encontrado de paso, sin corregir acá: la caja espera el efectivo entregado sin restar el vuelto, en las tres apps.
- `2026-12-28` — **Servicios · PR7: cobrar (ADR-163)** (rama `feat/servicios-pr7-cobro`). Tabla `venta_linea` (migración `0006_adr163_venta`), `ipc/venta.ts` e `ipc/consumo.ts`, cuentas en `common/venta.ts` (las usan la pantalla y el main) y pantalla `/cobrar` (`views/cobrar/`). Canales `venta:opciones`, `venta:turno`, `venta:confirmar`, `venta:get` y `venta:anular`. `turno:estado` devuelve los insumos que no alcanzaron. Núcleo: `leerPagos` y `leerSupervisor` pasan de Elaborados a `@core/main`; `TicketModal` acepta el texto del botón que cierra.
- `2026-12-28` — **Servicios · PR6: stock compartido (ADR-163)** (rama `feat/servicios-pr6-stock`). `packages/core-stock` recibe de Elaborados las tres tablas de artículos, sus handlers, la proyección y su registro de sync. Servicios: migración `0005_adr163_stock` (esas tablas, `articulo_venta` y `servicio_insumo`), canales `articulo:*` y `servicio:insumos|guardarInsumos`, permisos `articulo.gestionar` y `stock.ajustar` para los dos roles, pantalla `/stock`.
- `2026-12-28` — **Servicios · PR5: agenda (ADR-163)** (rama `feat/servicios-pr5-agenda`). Pantalla `/agenda` (`views/agenda/`), grilla propia en CSS y cuentas puras en `common/agenda.ts`. Canales nuevos `turno:jornada`, `turno:clientes` y `turno:clienteNuevo`, con `turno.gestionar`. `horario`, `ausencia` y `feriado` devuelven `turnos_afuera`. Sin migración.
- `2026-12-23` — **Servicios · PR4: turnos, sin pantalla (ADR-163)** (rama `feat/servicios-pr4-turnos`). `common/disponibilidad.ts` (puro: ocupación, conflictos, huecos) y `common/turnos.ts` (estados). Tablas `turno`, `turno_servicio`, `turno_evento` y `turno_ocupacion` (local), migración `0004_adr163_turnos`; canales `turno:*` en `ipc/turnos.ts`. Permisos `turno.gestionar` (los tres roles) y `turno.ver_todos` (Operador y Supervisor).
- `2026-12-23` — **Servicios · PR3: catálogo de servicios (ADR-163)** (rama `feat/servicios-pr3-servicios`). Tablas `categoria_servicio`, `servicio`, `servicio_tramo` y `empleado_servicio` (migración `0003_adr163_servicios`), handlers en `ipc/catalogo.ts` y pantallas en `views/servicios`. `common/servicios.ts` calcula precio, duración y comisión de un servicio según quién lo hace; los turnos (PR4) usan lo mismo.
- `2026-12-23` — **Servicios · PR2: empleados, horarios y recursos (ADR-163)** (rama `feat/servicios-pr2-equipo`). Tablas `empleado`, `empleado_horario`, `empleado_ausencia`, `feriado` y `recurso` (migración `0002_adr163_equipo`), handlers en `ipc/equipo.ts` y pantallas en `views/equipo`. `common/horarios.ts` revisa las franjas en la pantalla y en el main.
- `2026-12-22` — **Servicios · PR1: la app arranca (ADR-163)** (rama `feat/servicios-pr1-app-base`). `apps/servicios` (`servicios-client`, `servicios.db`, `window.servicios`) solo con lo que da el núcleo. `runSeed` acepta roles de fábrica por app (`roles`). Impuestos y Consumidor Final pasan de Elaborados a `@core/main` (`seed/base.ts`). Las claves de configuración que ofrece la app están todas sembradas y un test lo comprueba: `parametros:set` ignora sin avisar una clave que no existe. Corregido en las tres apps: editar un cliente no guardaba el documento. **Hallazgo, sin corregir acá:** Elaborados nunca sembró las claves `backup_*`.
- `2026-12-23` — **Backup: aviso de carpeta sin guardar (ADR-164)** (rama `fix/aviso-carpeta-backup`). `ConfigBackupRestore` (`@core/ui`) distingue la carpeta guardada de la propuesta y avisa mientras el backup automático esté marcado sin carpeta guardada. «Examinar…» ya no calla un error al guardar, y «Guardar configuración» lo muestra. El cierre de caja avisa lo mismo (`AvisoBackupInactivo`, pedido por el usuario) y deja cerrar igual. Valores de fábrica sin cambios. Verificado en las dos apps, por el menú y con datos aislados.
- `2026-12-23` — **Elaborados: claves del backup (ADR-164)** (rama `fix/elaborados-claves-backup`). Reproducido en la app: guardar, reabrir y ver los valores de fábrica; caja cerrada sin copia. Migración aditiva `0026_adr164_claves_backup` (siete claves, valores de Retail) y `backup-configurable.test.ts`, que también cierra una caja y espera el archivo. Verificado sobre la misma base, ya actualizada. Va después de la `0025` (PR #114, ya en `main`).
- `2026-12-23` — **Runner de tests del main: una corrida cortada ya no figura como aprobada (ADR-165)** (rama `fix/test-node-caida`). Reproducido con Electron y vitest reales: sale con 0 y sin resumen si el proceso se queda sin trabajo pendiente o muere con código 0. `scripts/correr-tests-electron.cjs` y `reporter-fin.mjs`; tests en `@core/main` (`runner-electron.test.ts`). La causa exacta de la caída del 2026-12-23 en Retail no se pudo confirmar.
- `2026-12-23` — **R2 · PR8: homologación real, producción y versiones (ADR-162)** (rama `feat/r2-pr8-homologacion`). Sesión contra homologación con certificado propio: nueve tipos de comprobante, rechazos, observación `10217` y corte con recuperación del CAE. Grabaciones sin credenciales en `__fixtures__/grabado` y `homologacion.test.ts`. Canal `arca:cambiarAmbiente` y botón «Pasar a producción»; un comprobante de prueba no se corrige en producción ni al revés. Huecos de la referencia §8 cerrados: 5, 7, 11 y 13. Retail 2.2.0 y Elaborados 2.1.0, sin tag.
- `2026-12-23` — **R2 · PR7: pantalla de comprobantes (ADR-162)** (rama `feat/r2-pr7-comprobantes`). `arca/comprobantes.ts` (listado, `facturarVenta`, `repetirNota`), canales `arca:comprobantes` y `arca:emitir`, `lineasDeVenta` inyectada por cada app, `ComprobantesView` y `useFacturacionHabilitada` en `@core/ui`, exportación `comprobantes`. Permiso `comprobante.emitir` en los dos roles (38 en Retail, 19 del núcleo). Sin migraciones. Probado en las dos apps contra el simulador.
- `2026-12-22` — **R2 · PR6: notas de crédito y débito (ADR-162)** (rama `feat/r2-pr6-notas`). `arca/notas.ts`: `conciliarAnuladas` deja cada venta anulada con sus notas, desde la anulación y desde el emisor; `crearNotaDebito` con su cobro. `comprobante_envio` ya no se vacía: es la marca de qué caja emitió. Permiso `comprobante.nota_debito` (Supervisor; 37 en Retail, 18 del núcleo), canal `arca:notaDebito`, `NotaDebitoModal`, índices por venta (migraciones 0066 y 0025). Probado en las dos apps contra el simulador.
- `2026-12-22` — **R2 · PR5: factura impresa (ADR-162)** (rama `feat/r2-pr5-factura-impresa`). `fiscal/factura-impresa.ts` en `@ferreteria/shared` (texto del QR, líneas netas en A), canal `arca:facturaImpresa`, `facturaHtml.ts` en `@core/ui` (rollo y A4, `qrcode` declarado en el paquete), columnas `emisor_*` en `comprobante` y `arca_formato_impresion` por caja (migraciones 0065 y 0024, aditivas). Hueco 12 de la referencia cerrado, salvo el modelo gráfico de la RG 3561. Probado en las dos apps contra el simulador.
- `2026-12-22` — **R2 · PR4: emitir la factura al vender (ADR-162)** (rama `feat/r2-pr4-emision`). `arca/factura.ts` (la factura en la transacción de la venta) y `arca/emisor.ts` (cola en serie sobre `comprobante_envio`, número guardado antes de mandar, consulta ante la duda, recuperación con una base restaurada), tarea `arca-pendientes` cada 30 segundos, canales `arca:encender` y `arca:factura`, `FacturaVenta` en el ticket y el detalle. **Verificado en las dos apps** con un intermediario delante del simulador: ARCA responde, conexión cortada y respuesta perdida; seis ventas, seis CAE, ninguno repetido. **Límite de este PR:** anular una venta facturada se rechaza con un mensaje; una rechazada por ARCA se ve en la venta, y volver a pedirla llega en el PR7. → siguiente: PR5.
- `2026-12-22` — **R2 · PR3: configuración fiscal (ADR-162)** (rama `feat/r2-pr3-configuracion-fiscal`). `arca/certificado.ts` (pedido PKCS#10 y lectura del certificado), `arca/secretos.ts` (certificado, clave y ticket con `safeStorage`), siete canales `arca:*` y la pantalla `ConfigFacturacion` en `@core/ui`. Renovar no interrumpe: la clave nueva espera aparte hasta cargar su certificado. Un certificado de otro CUIT se acepta con confirmación (ARCA lo permite con autorización). El interruptor de la facturación pasa al PR4: hoy no haría nada. Las apps también corren sus tests sin salida a internet. **Verificado en las dos apps**, llegando por el menú: pedido leído por OpenSSL, circuito completo contra el simulador y rechazo real de homologación (`cms.cert.untrusted`) bien explicado. **Hallazgo de la prueba:** los resultados salían arriba de la pantalla, fuera de la vista; ahora van junto a cada botón. → siguiente: PR4.
- `2026-12-22` — **R2 · PR2: cliente de ARCA y simulador (ADR-162)** (rama `feat/r2-pr2-cliente-arca`). `@core/main` `arca/` (firma CMS, XML, SOAP, WSAA, WSFE) y `der.ts` extraído del certificado del hub. Un pedido sin respuesta queda «desconocido» y no se repite sin consultar; un solo ticket por ventana. Simulador local con fallas a pedido, fuera del instalador. La suite ya no puede salir a internet desde `@core/main`. **Contra homologación, sin certificado:** WSAA da por buena la firma SHA-256 (`cms.cert.untrusted` con la buena, `cms.sign.invalid` con la alterada); queda cerrado ese hueco de la referencia. El WSDL vigente corrigió el lugar de `CondicionIVAReceptorId` y el parámetro `ClaseCmp`. → siguiente: PR3, configuración fiscal.
- `2026-12-22` — **R2 · PR1: datos e importes (ADR-162)** (rama `feat/r2-pr1-datos-importes`). Plan aprobado. `shared/fiscal`: `importesFiscales` (barrido de 5000 carritos: la suma cierra al centavo), letra, códigos de ARCA y documento del receptor. Migraciones `0064` (Retail) y `0023` (Elaborados): columnas fiscales, `comprobante_iva`, `comprobante_envio`, `impuesto_tipo` en la línea (se guarda desde ahora) y claves `arca_*`. **Hallazgo corregido antes de publicar:** sembrar una clave del negocio por migración subía al hub y la última caja en actualizarse pisaba lo ya cargado; se siembra con la captura apagada. Sin efecto visible.
- `2026-12-21` — **R2 fiscal: ADR-013 cerrado, ADR-162 y plan** (sin código). Leída `@afipsdk/afip.js` (desde la 1.0.0 todo pasa por sus servidores; guía: v0.7.3) y los manuales de ARCA. **Decisiones del usuario:** en cada caja; ticket interno ahora y factura después, sin CAEA; notas de débito incluidas. No tiene CUIT ni certificado: el plan avanza con un simulador local y bloquea producción hasta homologar. A validar con un contador: recargo de tarjeta, fecha de la factura tardía, monto para identificar al consumidor final.
- `2026-12-21` — **Chip de caja (ADR-159, nota)** (rama `fix/chip-caja-y-pendientes`). `ChipCaja` reemplaza el texto fijo «Caja activa» de `AppShell`: lee `caja.getActiva` (que ya resuelve la caja compartida), al cambiar de pantalla y cada 5 s; sin respuesta o con error no dibuja nada; es botón a `/caja` solo con `caja.operar`. 7 tests nuevos. Verificado en Retail en desarrollo. Docs: §13 de `CLAUDE.md` marcada como ejecutada (ADR-077 a 080); el pendiente del número de versión con la nube, cerrado (2.1.0). El checklist de Linux y macOS sigue sin recorrer: hace falta una PC con esos sistemas (este equipo no tiene WSL con distribuciones).
- `2026-12-15` — **F4 · PR5 — Prueba de punta a punta y cierre (ADR-161)** (rama `feat/f4-cierre`). Paquete `dist-nube` contra Postgres por la red (`pglite-socket`) con cajas reales: semilla, snapshot, sync, pasar de un hub a la nube (15 productos, stock 1333 → 1340 en las dos), 401 para negocio ajeno, `nueva-epoca` en caliente con recuperación sola, Elaborados corto; ~40 ms por sync con cambio. Corregido: `SET TRANSACTION` después del lock rompía el snapshot (500), y la época se relee cada 5 s. Test `pool-pg-real.db.test.ts`. Sin verificar en un servidor Linux real.
- `2026-12-15` — **F4 · PR4 — Despliegue (ADR-161)** (rama `feat/f4-despliegue`). `clienteSobrePool` con `pg_advisory_xact_lock` por negocio (tercer motor de los tests de contrato, 135 tests); `ejecutarHubNube` (`iniciar` con `/v1/salud`, `huella`, `sistema`, comandos del operador); `certificadoEnCarpeta` compartido; `pnpm nube:build` en Retail (7443) y Elaborados (7444) con `dist-nube/` probado al armarlo; systemd, entorno de ejemplo y copia diaria con `pg_dump`; guía `docs/hub-nube-linux.md` sin verificar en un servidor real.
- `2026-12-14` — **F4 · PR3 — Varios negocios (ADR-161)** (rama `feat/f4-varios-negocios`). `public.hub_negocio` y un esquema `n_<id>` por negocio (`abrirHubNube`); ruteo `/n/<negocio>` en el servidor con 401 para uno inexistente o dado de baja; `enEsquema` con `SET LOCAL search_path` y la cola compartida; semillas y reenvíos por negocio y caja; límite de pedidos por segundo; comandos del operador (`ejecutarComandoNube`); `normalizarUrlHub` acepta `/n/<negocio>`. Tests de aislamiento por HTTPS y cajas reales de Retail contra la nube. Pantalla de emparejar verificada en la app.
- `2026-12-14` — **F4 · PR2 — El almacén del hub en Postgres (ADR-161)** (rama `feat/f4-almacen-postgres`). `postgres/` en `@core/hub`: `ClienteSql` (transacciones y savepoints, encolado), `prepararEsquemaPostgres` (DDL del hub, tablas de la app por `ddlPostgres`, valores por defecto con `defaultsPostgres` y los índices leídos de las migraciones; agrega lo que falta al abrir), y almacén, terminales y coordinación. Tests de contrato contra SQLite y PGlite (hub 68 → 116) y paridad con el esquema real de Retail y Elaborados. `pg` pasa al PR4.
- `2026-12-21` — **Retail 2.1.0 y Elaborados 2.0.0** (rama `release/retail-2.1.0-elaborados-2.0.0`). Números elegidos por el usuario: Retail 2.1.0 (la nube es funcionalidad nueva compatible sobre 2.0.0) y Elaborados 2.0.0 (fase online y centavos, el salto de Retail 1.2 → 2.0). Entrada 2.1.0 en `changelog.ts`, `docs/RELEASES.md` y el mapa de versiones de `CLAUDE.md` (ADR-148). Limpieza previa: 119 ramas mergeadas borradas (42 locales, 77 en GitHub), 9 más cuyo contenido ya estaba en `main` (ADR-094, guarda de seeds, `.forge-meta`, etc.) y 2 worktrees. Al borrar a mano los restos de un worktree, `rm -rf` siguió las junctions de pnpm y borró `packages/*` y los `node_modules` del checkout: se restauró con `git restore` y `pnpm install --frozen-lockfile` (todo del store local) y la suite completa volvió a pasar (4345 tests).
- `2026-12-14` — **Versiones publicadas** (rama `docs/releases`). Catálogo `docs/RELEASES.md` (alcance, fecha, tag y ADRs de cada versión, incluidas 1.0.0–1.1.1 del repo anterior). Tags nuevos `retail-v2.0.0-beta` (`6a6d379`), `retail-v2.0.0` (`d9656f1`) y `elaborados-v1.0.0` (`ae57455`), con su release e instalador construido desde el tag y probado con el humo del paquete; `retail-v1.2.0` suma su instalador. Feed `Ferreteria-releases`: v1.2.0, v2.0.0-beta (pre-release) y v2.0.0 (Latest). Antes del feed se probó 2.0.0 sobre una base de 1.1.1 generada con su `seed:dev` (50 → 64 migraciones, datos y montos intactos).
- `2026-12-14` — **F4 · PR1 — Contratos del hub que aceptan Postgres (ADR-161)** (rama `feat/f4-hub-asincrono`). Plan de F4 aprobado (`docs/superpowers/plans/2026-12-08-fase-online-f4.md`, 5 PRs). `AlmacenHub`, `RegistroTerminales` y `CoordinacionHub` pasan a `Asincronico<…Sqlite>` (cada método devuelve el valor o una promesa); las implementaciones de SQLite siguen síncronas y el servidor hace `await` de todo. Sin cambios de comportamiento.
- `2026-12-01` — **Época del hub · PR2 — Caja (ADR-160)** (rama `feat/epoca-hub-pr2`). El cliente de sync compara la época de cada respuesta con `sync_epoca_hub`: si cambió, corta la operación y recupera (reenvía toda la base por `/v1/reponer` con sus bloques, cursor a `min(cursor, cursor_al_restaurar)`, guarda la época); si nunca vio una, solo recupera si el hub está detrás de su cursor. La época se guarda también al emparejar y al rebajar la base. Indicador «Recuperando el servidor…» y fila «Hub restaurado». Tests: `epoca.db.test.ts` (núcleo) y `restauracion-hub.test.ts` (Retail, hub real). Prueba de punta a punta en la app: A apagada durante la restauración, B se recupera sola, A al volver también y no se saltea lo nuevo; 0 conflictos. Checklist de Linux y macOS sin el paso manual. ADR-160 cerrado.
- `2026-12-01` — **Época del hub · PR1 — Hub (ADR-160)** (rama `feat/epoca-hub-pr1`). Migración del hub `0005_hub_epoca`; `restaurar-backup` deja la marca `restaurado.json` y el hub, al abrir la base, trae de la base previa `hub_terminal`, `hub_bloque` y `hub_caja_compartida` y genera una época nueva con `cursor_al_restaurar`. Toda respuesta lleva la época (protocolo 3, acepta cajas en 2). `reponerLote` + `POST /v1/reponer` (en partes, con los bloques de la caja): cada fila con su caja de origen; lo viejo pierde sin conflicto. Mensaje de `restaurar-backup` actualizado. Falta la caja (PR2).
- `2026-11-30` — **F3 · PR7 — Prueba de punta a punta y 2.0.0 (cierre de F3)** (rama `feat/f3-cierre-2-0-0`). **Retail:** hub de desarrollo y dos cajas; conflicto `lww` recuperado y unicidad resuelta al renombrar; indicador sin conexión, con conflictos y al día; caja compartida (un solo turno, ventas de las dos, esperado sumado, venta sin conexión que llega después del cierre con un solo aviso y el arqueo marcado); backup y restauración del hub. **Elaborados:** emparejar, indicador y caja compartida. **Corregido:** `AvisoCajasSinContacto` revisa cada 15 s; `restaurar-backup` avisa que lo posterior a la copia no vuelve y manda a rebajar la base en cada caja. **Abierto:** época del hub para que la caja detecte una restauración. **Sin corregir (anterior a F3):** el chip fijo «Caja activa». **Checklist** `docs/hub-linux-macos-checklist.md`, sin verificar. **Versión:** Retail `2.0.0`, sin publicar. F3 cerrada.
- `2026-11-25` — **F3 · PR6 — Backup del hub y convivencia de versiones** (rama `feat/f3-backup-hub-versiones`, análisis §3.8 y §3.9). **Backup del hub:** `respaldo.ts` en `@core/hub` (API de backup de SQLite, un solo archivo, nombre libre, últimas 14), copia automática diaria en `iniciar` y comandos `backup`/`backups`/`restaurar-backup` (`HUB_EN_MARCHA`, `RESPALDO_INVALIDO`, base previa guardada); la pantalla de Backup de la caja lo explica en modo distribuido. **Convivencia:** baranda `problemasDeConvivencia` (`@core/db`) y un test por app desde Retail 0062 y Elaborados 0021; el hub acepta filas sin columnas nuevas con DEFAULT. **Verificado** con el hub de desarrollo; corregidos los `-wal`/`-shm` junto a la copia y dos copias en el mismo segundo. → siguiente: PR7.
- `2026-11-24` — **F3 · PR5 — Caja compartida: cierre y movimientos tardíos** (rama `feat/f3-cierre-tardios`, ADR-155 §4 y §5). **Cierre:** `AvisoCajasSinContacto` (cajas sin contacto con el hub hace más de un minuto). **Tardíos:** `cajasConMovimientosTardios` (`@core/main`) compara el esperado de hoy con la foto del cierre y cuenta los movimientos posteriores; aviso de la coordinadora de Retail a `caja.autorizar_diferencia`, uno por novedad; marca en el panel de arqueos. Elaborados no tiene avisos: ve el aviso al cerrar. **Verificado** en la convergencia (aporte tardío, diferencia intacta, un solo aviso) y en la app (aviso de «Caja B» sin contacto al cerrar). → siguiente: PR6.
- `2026-11-24` — **F3 · PR4 — Caja compartida: modo y turno único** (rama `feat/f3-caja-compartida`, ADR-155 §1, §3, §4 y §6). **Hub:** turno compartido único (migración `0004_hub_caja_compartida`, rutas `/v1/caja/abrir`, `/v1/caja/cerrar` y `/v1/caja`). **Caja:** `modoCaja`; en compartida, la caja activa es la del negocio; abrir y cerrar pasan por el hub y exigen conexión (`CAJA_COMPARTIDA_SIN_CONEXION`); vender y mover caja, no. **Modo:** `sync:cajaModo`/`sync:setCajaModo` y la sección «Caja del negocio» en Sincronización (solo distribuido, sin cajas abiertas, con conexión). **Decisión:** el esperado no es proyectado: queda como foto del cierre, para que la diferencia no cambie sola (§5). **Verificado** en la convergencia de Retail y en la app (B cerró el turno de A con esperado 5.000 + 2.500 + 1.000). → siguiente: PR5.
- `2026-11-24` — **F3 · PR3 — Indicador de sync** (rama `feat/f3-indicador-sync`, análisis §4). `IndicadorSync` (`@core/ui`) en la barra superior, solo en modo distribuido, con `estadoIndicador` (del más grave al menos grave) y conflictos consultados cada minuto solo con `sync.conflictos`. **Desvío del plan:** lo dibuja `AppShell` (universal) en vez de pasarlo cada shell. Sincronización suma «Cajas del hub» (último contacto y versión de cada caja). **Verificado en la app** con hub y dos cajas: sincronizada, sin conexión, 1 conflicto y el clic a Conflictos; corregidos el tamaño de letra del chip y el corte de línea de la barra. → siguiente: PR4.
- `2026-11-24` — **F3 · PR2 — Pantalla de conflictos** (rama `feat/f3-pantalla-conflictos`, ADR-159). `ConfigConflictos` (`@core/ui`) en `/config/conflictos` de las dos apps, en el grupo Sistema y con `sync.conflictos`. Lista con tipo, fila, caja y estado; detalle con las columnas que difieren; «Recuperar esta versión», «Marcar como revisado» y **«Descartar esta alta»** (nuevo `descartarAlta`: baja lógica y libera el valor único que chocó; el conflicto queda `corregido` al subir). **Desvío del plan:** «Editar» no navega a la entidad (el núcleo no conoce las rutas de cada app); el detalle dice qué corregir y dónde. **Retail** suma `shell/nav.test.tsx` (NAV ↔ rutas ↔ breadcrumbs, como Elaborados). **Verificado en la app:** hub y dos cajas de Retail con datos aislados, conflictos reales con el hub cortado, resueltos desde el menú; las dos cajas terminaron iguales y sin nada en espera. → siguiente: PR3.
- `2026-11-23` — **F3 · PR1 — Menos ruido y conflictos que se pueden consultar** (rama `feat/f3-conflictos-consulta`, ADR-159). **Plan de F3** escrito y aprobado: 7 PRs hasta 2.0.0. **Decisiones del usuario:** conflictos desde cualquier caja con permiso (`sync.conflictos`, solo Supervisor), unicidad por renombre o descarte (sin fusionar), Linux y macOS con checklist. **Código:** columnas `locales` en el registro de sync (`usuario.ultimo_acceso`: entrar en dos cajas ya no es un conflicto); hub con resolución de conflictos (migración `0003_hub_conflictos`) y rutas `/v1/conflictos`, `/v1/conflictos/resolver` y `/v1/terminales` (protocolo 2, acepta el 1); caja con listar, resolver, «Recuperar» y lista de cajas por `sync:*`. **Bugs de F2 corregidos:** una alta rechazada por unicidad hacía rechazar el lote siguiente que la referenciaba (`LOTE_FK_ROTA`) y la caja dejaba de subir todo; y el pull de la otra caja chocaba con la fila rechazada (`UNIQUE`) y dejaba de bajar todo. Ahora el hub (`hub_en_espera`) y la caja (`sync_recibido_en_espera`, migraciones Retail 0063 y Elaborados 0022) apartan lo que no pueden aplicar y lo aplican solos cuando llega lo que falta. Retail 36 permisos. → siguiente: PR2.
- `2026-11-23` — **El instalador de Retail trae la geo-cache y tiene humo** (rama `fix/retail-geo-cache-paquete`, nota en ADR-111). `apps/retail/forge.config.ts` agrega `packages/core-main/geo-cache` a `packagerConfig.extraResource` y `electron-builder.yml` pierde el `extraResources` que con `--prepackaged` no se copiaba. Nuevo `pnpm smoke` (`apps/retail/scripts/smoke-packaged.cjs`, portado de Elaborados): extrae el instalador, revisa el contenido y arranca `ferreteria.exe` con `GESTION_USER_DATA_DIR` temporal. **Verificado:** `pnpm dist` → `Ferreteria-Setup-1.2.0.exe`; humo OK (63 migraciones, admin, Consumidor Final, impuestos, 24 provincias, 4027 localidades).
- `2026-11-23` — **Retail se empaqueta sin toolchain de C++** (rama `fix/retail-package-sin-toolchain`, nota en ADR-111). `packageAfterCopy` de `apps/retail/forge.config.ts` escribe `better-sqlite3/build/Release/.forge-meta` con la arquitectura y el ABI de Electron, como Elaborados, para que electron-rebuild no intente compilar (el binario del root ya está compilado con `pnpm rebuild:electron`). **Verificado:** `npx electron-forge package` termina en 0; `ferreteria.exe` arranca con datos aislados (63 migraciones, admin sembrado); `cli.js huella` en modo Node imprime la huella. **Hallazgo pendiente:** el paquete de Forge de Retail no trae `resources/geo-cache` (electron-builder con `--prepackaged` no copia `extraResources`); Retail tampoco tiene humo del paquete.
- `2026-11-23` — **F2 · PR7 — Prueba de punta a punta y 2.0.0-beta (cierre de F2)** (rama `feat/f2-e2e-beta`). **Retail:** hub y dos instancias en desarrollo con datos aislados; semilla y snapshot, coordinadora y bloques, una venta se ve en la otra en 15 s, con el hub cortado las dos venden 8 sobre 13 y al reconectar convergen a −3 con un solo aviso y sin vender ese producto, la edición concurrente termina con un ganador y las ediciones perdidas en el log, y las altas salen de bloques distintos. **Elaborados:** semilla, snapshot y stock que llega de una a la otra. **Corregido:** el concurrente que gana también va al log de conflictos (antes la edición más vieja se perdía sin rastro). **Sin corregir (F3):** conflictos de `usuario` por el último acceso al entrar en dos terminales. **Versión:** Retail `2.0.0-beta` con su changelog. F2 cerrada. → siguiente: F3 o fiscal.
- `2026-11-23` — **F2 · PR6 — El hub como servicio en Windows, Linux y macOS** (rama `feat/f2-hub-servicio`, ADR-156 §1, ADR-158 §2). **Decisiones del usuario:** tarea programada como SYSTEM al arrancar (sin descargar WinSW) y la opción de servidor en la pantalla de Sincronización (no hay instalador). **`@core/hub`:** definición del servicio para Windows (tarea, lanzador que reintenta, firewall, carpeta en ProgramData escribible por los usuarios), Linux (systemd) y macOS (launchd), script de administrador elevado y comandos `instalar-servicio`/`desinstalar-servicio`. **`@core/main`:** canales `hubLocal:*`. **UI:** «Servidor en esta PC» (instalar, estado, direcciones, huella, código, desinstalar). **Apps:** la entrada del hub en el build (`cli.js` con sus migraciones); zip para los tres sistemas. **Prueba real en Windows** con Heladería empaquetada: instalar, en marcha, código, el hub revive solo y desinstalar sin dejar nada; corrigió tres cosas (consulta de la tarea sin permisos, el hub que sobrevivía a `/End`, el código de salida al cancelar el permiso). Linux y macOS sin verificar (qué probar, en el ADR-Log). → siguiente: PR7.
- `2026-11-19` — **F2 · PR5 — Terminal coordinadora, bloques de SKU y alertas** (rama `feat/f2-coordinadora-bloques`, ADR-152 §2, ADR-154 §2, ADR-153 §4 y §5). **Hub:** migración `0002_hub_coordinacion` y rutas `POST /v1/coordinadora` (permiso de 2 minutos para una sola terminal; si no lo renueva, lo toma otra al vencer) y `POST /v1/bloque` (bloques por serie que no se superponen). **Terminal:** cada 30 s renueva el permiso y revisa los bloques; `esTerminalCoordinadora()` lee el permiso en modo distribuido. **SKU por bloques (Retail):** al emparejar espera su primer bloque; con menos de 100 números pide el siguiente por adelantado; al desemparejar vuelve a no tener tope. **Alertas (Retail):** después de cada pull la coordinadora avisa (bandeja de la Agenda) el stock negativo a quien tiene `stock.ajustar` y los clientes sobre el límite a quien tiene `ctacte.autorizar_exceso`, una vez por día. **UI:** Sincronización muestra si coordina y los códigos disponibles. Tests: hub, terminal, programación, alertas y POS, y la convergencia de Retail con permiso único, SKU sin repetir y una venta concurrente que deja el stock en −5 y avisa una vez. → siguiente: PR6.
- `2026-11-19` — **F2 · PR4 — Emparejar la terminal, arranque y modo distribuido** (rama `feat/f2-modo-distribuido`, ADR-150 §2 y §10, ADR-156). **Hub:** `POST /v1/semilla` (la base de la primera terminal en partes, aplicada en un solo lote; solo con el hub vacío). **Emparejar:** la terminal lee el certificado del hub y muestra la huella, el usuario la confirma, canjea el código y guarda URL, certificado y huella (`sync-hub.json`) y la credencial cifrada con safeStorage; `config.json` pasa a `distribuido` con el `origin_id` del hub. **Arranque:** hub vacío → controla la integridad de saldos y sube la semilla; hub con datos → backup, baja el snapshot y reemplaza las tablas que sincronizan (el seed propio no se duplica) y cierra la sesión. **Al abrir la app** en distribuido se instalan los triggers y arranca el cliente. **Restaurar** = volver a bajar el snapshot; el restore local y «Vaciar catálogo demo» se bloquean y se ocultan. **Desemparejar** avisa si hay cambios sin subir. **UI:** Configuración → Sincronización en las dos apps. Tests: 8 en `@core/main`, semilla en `@core/hub`, la vista, el preload, el demo, y las convergencias de las dos apps ahora arrancan por el emparejamiento real. Límite hasta el PR5: SKU, remitos y presupuestos se numeran por terminal sin bloques (darlos de alta desde una sola). → siguiente: PR5.
- `2026-11-19` — **F2 · PR3 — Cliente de sync en la terminal** (rama `feat/f2-cliente-sync`, ADR-150 §4, §6 y §9; ADR-151 §2). **Transporte:** confía solo en el certificado del hub y compara la huella, con un agente HTTPS propio. **Push:** la cola en orden y por lotes; deja la fila en `synced` o en `conflict` (unicidad), y `pending` si volvió a cambiar mientras viajaba. **Pull:** páginas desde el cursor dentro de `aplicandoCambiosRecibidos`, pisando por `id` salvo que haya un cambio local sin subir; ignora tablas y columnas desconocidas; recalcula el saldo de cuenta corriente (núcleo) y el stock y el costo (seam por app). **Reloj:** guarda el desfasaje contra el hub y avisa sobre 60 s. **Frecuencia:** `programarSync`, dos tareas `local` (push cada 3 s si hay pendientes, push + pull cada 15 s); un corte de red no llena el registro de errores. **Hallazgo:** las proyecciones de stock y costo desempataban por `rowid` (orden de llegada, distinto en cada base) y el costo divergía entre terminales; ahora desempatan por `origin_id` y `rowid`. Tests: 14 nuevos en `@core/main` y una convergencia por app (hub HTTPS en el proceso, dos terminales, mismas filas, stock y costo en las tres bases; en Retail, una edición concurrente con un ganador y una entrada en el log). → siguiente: PR4.
- `2026-11-18` — **F2 · PR2 — Servidor HTTPS del hub** (rama `feat/f2-hub-servidor`, ADR-150 y ADR-158). **Decisión del usuario:** el certificado se genera con `node:crypto` y no con la dependencia `selfsigned` (corrige ADR-158 §3): X.509 v3 con ECDSA P-256 armado en DER, validado por Node y por un handshake TLS real. **Emparejamiento:** código `ABCD-EFGH` de un solo uso (15 minutos), `origin_id` asignado por el hub (o el propuesto, si está libre), credencial de 256 bits; se guardan solo hashes; 10 intentos fallidos por dirección cortan con 429. **Servidor:** `node:https` sin framework, cinco rutas versionadas, credencial en cada pedido, el `origin_id` del push sale de la credencial, versiones N y N-1 (409 con las del hub), hora del hub en cada respuesta, errores 400/401/404/409/413/422. **Arranque:** `iniciar`, `codigo`, `terminales`, `revocar` y `huella`, con la carpeta de datos según el sistema operativo o `GESTION_HUB_DIR`; entrada por app en `src/main/hub/` y `pnpm hub`, verificado de punta a punta en Retail (esquema 63, responde por HTTPS). **Hallazgos para el PR3:** con `rejectUnauthorized: false` Node no llama a `checkServerIdentity` (fijar la huella así no fija nada): hay que pasar el certificado del hub como `ca` y comprobar la huella; y el agente HTTPS global reusa sockets ya verificados, así que el cliente usa un agente propio. Tests: 35 en `@core/hub` y uno por app. → siguiente: PR3.
- `2026-11-18` — **F2 · PR1 — Almacén del hub** (rama `feat/f2-hub-almacen`, ADR-150 y ADR-158). **Plan de F2** escrito y aprobado: 7 PRs hasta 2.0.0-beta. El usuario decidió que el hub viva dentro de cada app (librería `@core/hub` + entrada por app, mismo instalador y mismo `electron.exe` en modo Node), que corra como servicio en Windows, Linux y macOS, que use HTTPS con certificado autofirmado y que la caja compartida pase a F3 (ADR-158). **Código:** `packages/core-hub` con `abrirAlmacenHub`, que aplica las migraciones de la app y las propias del hub (`hub_cambio`, `hub_recibido`, `hub_conflicto`) y aplica lotes con las reglas de ADR-150 §5: last-write-wins por `updated_at` y `origin_id` (por versión dentro de una misma terminal), el ganador se reemite cuando alguien pierde, libros de solo inserción, unicidades a conflicto, idempotencia por `(tabla, id, versión, origin_id)`, proyectadas fuera y FK diferidas por lote. Dependencias del paquete agregadas a mano al lockfile, sin instalar (memoria del linker hoisted). **Hallazgos** con los esquemas reales: columnas retiradas del código que siguen en la base (viaja lo de Drizzle); filas sembradas por migraciones con id fijo y hora de cada base (no compiten); y **`updated_at` en milisegundos** en Consumidor Final y en dos claves de configuración, que habrían ganado siempre el last-write-wins: las migraciones Retail 0062 y Elaborados 0021 los pasan a segundos (sobre una copia de la base real cambian solo esas dos claves). Tests: 16 del almacén y un contrato por app (semilla + outbox del día, hub igual a la terminal). → siguiente: PR2.
- `2026-11-18` — **Serie de centavos · PR-C4 — Cierre** (rama `feat/centavos-cierre`, ADR-157). **Baranda B5:** `columnasRealesNoDeclaradas(schema, declaradas)` en `@core/db` recorre el esquema Drizzle compuesto y devuelve cada columna REAL que la app no declaró, y cada declaración que ya no es una REAL; `b5-dinero-centavos.test.ts` en Retail (42 columnas) y en Elaborados (22) declara las suyas, todas cantidades, stock, factores o porcentajes. Una REAL nueva obliga a declararla: si es dinero, va en `*_centavos`. **Limpieza:** se buscaron las conversiones a pesos que quedaban en el main; quedaban tres respuestas IPC en pesos (la exportación de cuentas corrientes del núcleo, `deuda_total`/`deuda_vencida` del dashboard de clientes y `gasto` del ranking de proveedores), que pasan a `*_centavos` y la UI divide al mostrar. Siguen en pesos, a propósito, el payload `datos` del aviso de cierre de caja (foto ya guardada en avisos viejos), el texto de las etiquetas y del PDF del presupuesto, y los CSV. Suite completa en serie en verde (10 paquetes) y `pnpm integridad:saldos` sobre la copia de la base real sin diferencias (60 productos, 3 cuentas corrientes). Verificado en la app: las pestañas Clientes y Proveedores del dashboard muestran la deuda y el gasto por proveedor con los campos en centavos. Con esto la serie queda cerrada. → siguiente: F2 o fiscal.
- `2026-11-18` — **Serie de centavos · PR-C3 — Precio y costo del producto** (rama `feat/centavos-producto`, ADR-157). Con esto no queda dinero en pesos en el esquema de ninguna app. El compilador marcó el main y los tipos; lo que no vio se buscó por nombre de campo: los tipos locales y `any` del renderer (formulario, detalle y listado de producto, alta rápida, entrada de stock, kardex, POS, panel de precios), el SQL crudo del margen y del valor de inventario, y los descriptores de exportación de productos y stock. Los payloads viajan en centavos (`precio_venta_lista_centavos`, `stock_inicial.costo_centavos`, `costo_unitario_centavos`) y la UI sigue tipeando y mostrando pesos. La importación lee pesos del CSV y la fila validada ya lleva centavos; el perfil «Para reimportar» sigue escribiendo pesos. **Costo promedio:** `costoPromedioEntrada` pasa a `@ferreteria/shared` (sin stock previo positivo, o con una entrada de cantidad 0, el costo es el que entra) y lo usan entrada de stock, recepción, importación de stock inicial y la proyección del libro; al arrancar, `recalcularCostosPromedioUnaVez` lo reconstruye desde el libro una sola vez (marca `costo_promedio_centavos_recalculado` en `parametros_sistema`). **Hallazgo:** la vista `producto_legible` (0010) lee las columnas del producto y hacía fallar el `DROP COLUMN`; la 0061 la retira y la recrea en centavos. Se retira el test que reejecutaba el SQL de la 0057, que ya no corre sobre el esquema en centavos. Sobre una copia de la base real: 60 productos y 102 movimientos, 0 diferencias fila por fila entre pesos ×100 y centavos, sumas iguales al centavo, y el recálculo no tuvo nada que corregir (stock y costo cuadran con el libro). **Verificado en la app real** (`pnpm dev` aislado, la base migró a la 0061 al arrancar y quedó marcado el recálculo): alta desde el formulario con precio $ 1.234,56 y stock inicial 3 a $ 333,33 (la lista Mayorista +15% calcula $ 1.419,74); entrada de 7 a $ 100,10 → costo 17007 centavos (redondeo por entrada), con el kardex mostrando los costos en pesos; edición del precio a $ 1.500; venta en el POS por $ 1.500 con el stock en 9 y el costo sin cambio; etiquetas a $ 1.500,00; recepción de una OC de 3 a $ 200 → costo 17755; valor de inventario en el dashboard; `pnpm integridad:saldos` sin diferencias de stock ni de costo en los 37 productos. **Nota:** `pnpm -r build` falla al empaquetar Elaborados (`electron-packager` no puede renombrar `electron.exe` en la carpeta temporal); es del entorno, no del código: las librerías compilan. → siguiente: PR-C4.
- `2026-11-17` — **Serie de centavos · PR-C2 — Venta, comprobante y líneas** (rama `feat/centavos-venta`, ADR-157). El compilador marcó el main, el núcleo y los tipos del renderer; lo que no vio fueron los tipos locales y los `any` del renderer (ticket, detalle de venta, venta en espera, detalle de presupuesto, reporte de ventas) y el SQL crudo de `reportes.ts`: se buscaron por nombre de campo. Los dashboards de ventas, productos y clientes devuelven `*_centavos` y las pantallas dividen al mostrar; el margen convierte el costo del producto ×100 mientras siga en pesos (PR-C3). `verificarTotalesVenta` ahora rechaza importes no enteros: el POS redondea el IVA antes de mandarlo. **Hallazgo:** el panel de caja del núcleo (`CajaDashboard`) seguía leyendo `m.monto` después del PR-C1 y habría mostrado NaN en ingresos y egresos del turno; se corrige acá. Sobre una copia de la base real: 43 ventas, 43 comprobantes y 64 líneas, 0 diferencias fila por fila entre pesos ×100 y centavos, y las sumas coinciden al centavo. **Verificado en la app real** (`pnpm dev` aislado, la base migró a la 0060 al arrancar): venta en el POS con descuento global del 7% y redondeo (+$ 0,30), cobrada en efectivo con vuelto; el ticket cierra al centavo ($ 12.918), la fila queda en 1291800/30/8200 centavos y el comprobante cuadra (neto + IVA = total); el panel de caja, el dashboard y el reporte de ventas muestran los mismos importes, y la anulación revierte el ingreso. → siguiente: PR-C3.
- `2026-11-17` — **Serie de centavos · PR-C1 — Caja** (rama `feat/centavos-caja`, ADR-157). El renombre hizo su trabajo: el compilador marcó cada uso en el main, el núcleo y dos pantallas de Retail; lo que no marcó fueron los payloads sin tipar (`unknown`) que vienen de la UI, y ahí apareció el único olvido de producción, el seed de Elaborados abriendo caja con la clave vieja (lo cazó su test). Hallazgo: `umbral_diferencia_caja` (50000) se comparaba contra la diferencia en **pesos**, o sea $ 50.000; pasarlo a centavos sin tocarlo lo habría bajado a $ 500, así que se renombró a `umbral_diferencia_caja_centavos` con valor ×100. El payload del aviso de cierre (mail y pantalla) conserva sus claves en pesos: es una foto ya guardada en avisos viejos. Sobre una copia de la base real: 8 cajas y 39 movimientos, 0 diferencias entre pesos ×100 y centavos caja por caja. **Verificado en la app real** (`pnpm dev` aislado, la base migró a la 0059 al arrancar): abrir caja con $ 1.000 desde el formulario guarda 100000 centavos y se muestra «$ 1.000,00»; el cierre muestra fondo y esperado de $ 1.000,00 y deja la fila en 100000/100000/100000 con diferencia 0. → siguiente: PR-C2.
- `2026-11-17` — **Serie de centavos — ADR-157 aceptado** (rama `docs/serie-centavos`). Relevamiento: 17 columnas de dinero en pesos (`caja`, `movimiento_caja`, `venta`, `comprobante` en el núcleo; `venta_detalle`, `producto`, `movimiento_stock` en Retail); `descuento_global`, `descuento_linea` y `margen_ganancia` son porcentajes y quedan `REAL`. El motor de precios y los helpers de formato de la UI ya trabajan en centavos: lo que sobra son las conversiones en los bordes. Propuesta de 4 PRs con renombre a `*_centavos` (el compilador marca cada uso) y migración en el lugar sin convivencia (todavía no hay sincronización). **Aprobado por el usuario (2026-11-17):** renombre, costo promedio en centavos enteros y la serie antes del fiscal. → siguiente: PR-C1.
- `2026-11-17` — **F1 · PR8 — Tareas registradas y modo de la terminal** (rama `feat/f1-tareas-modo`, ADR-152 y ADR-156). El tipo de tarea va como campo obligatorio de las opciones: la baranda es el compilador, más la baranda de fuente de Retail que exige el tipo de cada tarea. El catch-up de la agenda corría con un `try` suelto en `index.ts`; ahora va por `ejecutarTareaUnica` como coordinada. `modo` en `config.json`: un archivo viejo queda en `standalone` y se reescribe; cualquier otro valor frena el arranque con un error explícito, como el `origin_id` inválido. Ids deterministas con UUID v5 propio (sin dependencia nueva, `node:crypto`). **Verificado en la app real** (`pnpm dev` aislado): arranca, reescribe el `config.json` viejo con `"modo": "standalone"`, las tareas no dejan errores en el log y muestra el login. **F1 completa:** los ocho PRs (más 4a/4b/4c y 6a/6b) están en `main`. → siguiente: plan y ADR de la serie de centavos.
- `2026-11-17` — **F1 · PR7 — Configuración del negocio vs. de la terminal** (rama `feat/f1-configuracion-negocio`, ADR-155 §1, análisis §3.5). **Decisión del usuario (2026-11-17):** de las tres opciones (mapa declarativo en código, columna `ambito` en la tabla, tabla nueva), **tabla nueva**, por ser el modelo más limpio para sincronizar y el que mejor escala, aunque obliga a cambiar los lectores. `configuracion_negocio` sincroniza como `maestro` y usa la clave como id, así dos terminales que siembran la misma clave no se duplican. Clasificación: del negocio, módulos, precios, presupuestos y remitos, agenda, notificaciones, umbrales de caja y cuenta corriente, bloqueo por inactividad, ventas en espera y dashboard (31 en Retail; Elaborados no tenía); de la terminal, correlativos, bloque de SKU, backups, avisos (locales por ADR-047), **SMTP** (su contraseña vive en el sistema operativo de cada terminal) y estado del seed. Hallazgo sobre la copia de la base real: `cc_dias_vencimiento` y `cliente_dias_inactividad` nunca se habían sembrado (desfasaje de la 0020); la 0058 las agrega con su default. **Verificado en la app real** (`pnpm dev` aislado sobre una base en la 0056, que migró a la 0058 al arrancar): login, Configuración > Funcionalidades lista los 12 flags de las dos tablas; apagar Remitos guarda en `configuracion_negocio` (version 2, `pending`, con usuario) y, al recargar, el ítem sale del menú; prenderlo lo vuelve (version 3). El menú lee el flag al montarse, como antes del PR. Pendiente de UI para F2: el texto de Funcionalidades dice «para todos los usuarios de esta terminal», que con varias terminales vale solo para los flags de la terminal. → siguiente: PR8.
- `2026-11-17` — **F1 · PR6b — Costo promedio como proyección** (rama `feat/f1-costo-promedio`, ADR-151). **Corrección de lo anotado en el PR6a:** la importación que pisa el costo de un producto existente sí deja su movimiento `inicial` con ese costo (y con stock previo 0 pisar y promediar dan lo mismo); el hueco real era el alta por importación de un producto **nuevo** con costo y **sin** stock, que fijaba el costo sin ningún movimiento. Medido sobre la copia de la base real: 59 de 60 productos cuadraban al reproducir el promedio; el que no era exactamente ese caso. Decisión: igual que el alta desde la pantalla (que siempre deja su `inicial`), ese caso deja un movimiento `inicial` de cantidad 0 que fija el costo, y la migración 0057 lo agrega hacia atrás (el libro solo crece: no se modifica ni borra nada). Con la 0057 aplicada sobre una segunda copia: 60 de 60. En Elaborados todo el costo ya pasaba por el libro; la regla va por motivo (`compra`, `produccion_alta`) porque las anulaciones llevan costo y no lo revierten. La caja no necesitó código. → siguiente: PR7.
- `2026-11-17` — **F1 · PR6a — Saldos como proyección: stock y cuenta corriente** (rama `feat/f1-saldos-proyeccion`, ADR-151). Tres hallazgos del relevamiento: (1) el libro de stock de Retail no es uniforme: la venta guarda la salida en positivo y la merma en negativo, las dos con tipo `salida`; como el libro es inmutable, la proyección usa el tipo (`salida` resta el valor absoluto, `entrada` suma, `ajuste` suma con su signo) en vez de reescribirlo. (2) La pantalla de conteo de Elaborados **no** necesita cambiar: ya pide el stock contado y manda la diferencia, así que el `stock_resultante` del conteo es la cantidad contada, igual que en Retail. (3) El costo promedio de Retail no se puede proyectar tal cual: la importación lo pisa en productos existentes sin dejar movimiento (`importar.ts`, actualización de costo); necesita una decisión y va al PR6b junto con la caja. No hizo falta columna nueva ni backfill. **Integridad sobre una copia de la base real de Retail** (con permiso del usuario; copia del 2026-11-10, abierta en solo lectura): 60 productos y 3 cuentas corrientes, **0 diferencias**, sobre 101 movimientos de stock (altas iniciales, 32 ventas guardadas en positivo, devoluciones, recepciones y una entrada manual) y 5 de cuenta corriente; esa base no tiene conteos ni mermas, así que el punto de corte lo cubren solo los tests. → siguiente: PR6b.
- `2026-11-17` — **F1 · PR5 — Numeración por terminal y SKU por bloques** (rama `feat/f1-numeracion-terminal`, ADR-154). Ya había tres copias del correlativo por terminal (venta en el núcleo, OC y producción), así que se sumó `siguienteNumeroPorTerminal` a `@core/main` y remito y presupuesto lo usan; las tres copias anteriores quedan como estaban. Lo que no se veía en el ADR: los dos listados ordenaban por `numero_secuencial`, que con un correlativo por terminal deja de comparar entre formatos (un remito viejo 50 quedaba arriba de uno nuevo 1); ahora el backend ordena por fecha de emisión y las pantallas, por el número. Nada en el código interpretaba el formato del número. **Verificado en la app real** (`pnpm dev` con `GESTION_USER_DATA_DIR` sobre una base sembrada, manejada por DevTools): el presupuesto salió `PR-C1-000001`, el remito `RE-C1-000001` y un alta rápida de producto `P-0000036-8`, el siguiente al catálogo sembrado. Ahí apareció lo único que los tests no veían: en Presupuestos el número nuevo, más largo, se partía en dos líneas; la celda pasó a `nowrap`, como ya estaba en Remitos. El PDF no se abrió: pasa por el diálogo nativo de guardar, que DevTools no maneja; su HTML lleva el número y lo cubren los tests de las plantillas. → siguiente: PR6.
- `2026-11-17` — **F1 · PR4c — Sin borrados físicos: Elaborados** (rama `feat/f1-sin-borrados-elaborados`, ADR-150 §7). Al vaciar la lista de excepciones de Elaborados fallaron 4 tests, todos por los tres borrados de producción (receta de producción y líneas y sabores del pedido en espera). La receta pasó a actualizarse por diferencia (los ítems que siguen conservan su id), y las líneas reemplazadas del pedido quedan con lápida (migración 0017). Las dos listas de excepciones quedaron vacías: en ninguna app hay ya un borrado físico de producción en una tabla que sincroniza, fuera de seeds y «quitar catálogo demo» (solo en standalone). → siguiente: PR5, numeración.
- `2026-11-17` — **F1 · PR4b — Sin borrados físicos: líneas de documentos de Retail** (rama `feat/f1-sin-borrados-lineas`, ADR-150 §7). Al vaciar la lista de excepciones de Retail fallaron 16 tests, todos por los cinco borrados de producción (retoma de venta, editar y emitir presupuesto, línea de remito en 0, quitar ítem de OC). Emitir un presupuesto pasó a actualizar las mismas líneas en vez de borrar y reinsertar, así que no deja lápidas; el resto deja lápida `deleted_at` (migración 0055). Lo más delicado fueron las lecturas: una línea con lápida que se colara en un dashboard, en la anulación o en el pendiente de remito contaría dos veces, así que los tests nuevos cubren justamente eso. → siguiente: PR4c (Elaborados).
- `2026-11-17` — **F1 · PR4a — Sin borrados físicos: baranda y casos simples** (rama `feat/f1-sin-borrados-fisicos`, ADR-150 §7). La baranda (`triggersSinBorrado`) se instala en las bases de test del núcleo y de las dos apps y, junto con la captura, en modo distribuido. En su primera corrida rompió 22 tests: 6 por borrados de producción en Retail (importaciones, presentaciones, sinónimos), 3 del núcleo que simulaban con un borrado la quita de un permiso (ahora lápida, como la pantalla) y 13 que borran a propósito para simular datos viejos o ejercitar seeds y «quitar catálogo demo», que solo existen en standalone; esos llaman a `permitirBorradoFisico(db)`. El PR4 se partió en tres: las líneas de venta, presupuesto, remito y OC (PR4b) y las de Elaborados (PR4c) esperan en una lista de excepciones que tiene que quedar vacía. → siguiente: PR4b.
- `2026-11-17` — **F1 · PR3 — Captura de cambios** (rama `feat/f1-outbox-triggers`, ADR-150 §4 y §6). `triggersSync` en `@core/db` genera, para cada tabla `maestro`/`libro`, un trigger de alta y uno de modificación que encolan en `sync_outbox` la fila en JSON sin las columnas proyectadas; si el handler no subió `version`, la sube. Un cambio solo de proyectadas o de campos de sync no encola. El interruptor de cambios recibidos es una tabla normal que se llena y vacía dentro de la misma transacción del pull. Los triggers no se crean en las migraciones: se instalan con `instalarTriggersSync` al pasar a modo distribuido (PR8). Costo medido: ~11 µs por escritura. → siguiente: PR4.
- `2026-11-16` — **F1 · PR2 — Baranda B3 con PGlite** (rama `feat/f1-baranda-b3`, ADR-149). B3 pasa de intención a test. Los índices se leen de la base migrada porque varios solo existen en las migraciones SQL. La baranda encontró en su primera corrida un índice parcial de Retail que no compilaba en Postgres (`preferido = 1` sin comillas); se corrigió el traductor, con test. PGlite se descargó con aprobación del usuario y se instaló sin reinstalar `node_modules`. → siguiente: PR3.
- `2026-11-16` — **F1 · PR1 — Registro de sync por app** (rama `feat/f1-registro-sync`, ADR-150 §3). Plan de F1 aprobado (8 PRs + serie de centavos). Libros verificados como solo inserción; `venta`, `comprobante` y `produccion` quedan como `maestro` porque cambian de estado. Hallazgos: el costo promedio ponderado es otra columna derivada del libro (ADR-151, corrección) y el seed crea filas con UUID aleatorio por instalación (F2: una terminal nueva arranca del snapshot antes de sembrar; nota en ADR-150). → siguiente: PR2 (B3 con PGlite).
- `2026-11-16` — **ADR-153 a 156 — Fase online F0** (rama `docs/f0-fase-online`, aceptados por el usuario). El usuario respondió las 5 preguntas: stock «permitir y alertar» (y crédito igual), caja configurable por negocio, sin sucursales, hub de red local en las dos modalidades y acceso remoto como app de escritorio. Al relevar la numeración se vio que OC y producción de Elaborados ya numeraban por terminal: solo remito, presupuesto y SKU son globales (el análisis §3.4 se corrigió). F0 completa. → siguiente: plan de F1.
- `2026-11-16` — **ADR-149 a 152 — Fase online F0** (rama `docs/f0-fase-online`, aceptados por el usuario). Los cuatro que no dependen de las preguntas al PO. Al relevar el código aparecieron dos cosas que cambian F1: el conteo de stock guarda una diferencia contra el stock local (incorrecto con varias terminales → pasa a punto de corte, ADR-151) y hay ~12 borrados físicos en tablas que van a sincronizar (→ baja lógica o lápida, ADR-150 §7). También: el compare-and-swap de los cambios de precio programados protege solo dentro de una base (ADR-152 §3). → siguiente: respuestas del PO para los ADRs de stock/crédito offline y numeración.
- `2026-11-16` — **ADR-148 — Release 1.2.0 de Retail** (rama `release/1.2.0`). El usuario eligió publicar lo integrado como 1.2.0 y correr el fiscal ARCA a 1.3.0 (frente a 1.1.2 sin tocar el mapa). Antes se mergeó la pila RBAC #62→#63→#64 con la suite completa en verde y `main` idéntico a la punta probada. Changelog de la app con la entrada 1.2.0 y test que la exige. Tags por app (`retail-vX.Y.Z`). Se incorporan el análisis de la fase online y su índice. → siguiente: F0 de la fase online (ADRs de decisión y respuestas del PO).
- `2026-11-10` — **Fix: restablecer una contraseña no levantaba el bloqueo por intentos** (rama `feat/rbac-fase2-editor-permisos`). Visto al probar: el Operador quedó bloqueado (3 intentos con la clave provisoria) y el Supervisor le restableció la clave, pero siguió bloqueado 15 minutos. Ahora `usuarioChangePasswordHandler` levanta el bloqueo cuando un administrador restablece la clave de otro (el cambio propio no lo levanta). Además: el modal de restablecer dice con qué **usuario** se ingresa (se intentó entrar con el nombre completo «Cajero» en vez del usuario «Marcos») y que la clave es provisoria; el paso de cambio del login ya no dice solo «venció».
- `2026-11-10` — **Fix: el Operador no podía recibir compras** (rama `feat/rbac-fase2-editor-permisos`, ADR-147). Al probar como Operador, «OC Sugerida» terminaba en `FORBIDDEN:proveedor.gestionar` sin traducir. Causa (previa a las fases RBAC): listar y abrir una OC pedían `proveedor.gestionar`, así que el Operador veía el listado vacío y no llegaba a «Recibir mercadería». Ahora `compras.oc:list/get` piden `compra.recibir`; crear, emitir, anular y editar siguen siendo de `proveedor.gestionar` y la UI los oculta a quien no lo tiene (listado, detalle y OC sugerida, que además traduce los errores). Baranda nueva: los canales de la recepción tienen que estar al alcance del Operador de fábrica.
- `2026-11-09` — **ADR-147 — RBAC Fase 2** (rama `feat/rbac-fase2-editor-permisos`). Editor de permisos de Operador y Supervisor; las excepciones a la fábrica viven en `rol_permiso_override` y `runSeed` las respeta. Cierra la decisión abierta «Revocación de permisos vs. runSeed en cada arranque». → siguiente: verificar las tres fases RBAC en la app real; después, si aparece un caso real, «crear rol» y «restablecer valores de fábrica».

- `2026-11-09` — **ADR-146 — RBAC Fase 1** (rama `feat/rbac-fase1-permisos-propios`). El usuario aprobó la lista de permisos nuevos (todos solo Supervisor) y `agenda.gestionar` para ambos roles. Decidió además que el editor de la Fase 2 alcance con Operador y Supervisor (sin roles nuevos por ahora), diseñado por rol para poder sumar «crear rol» más adelante; no se harán permisos por usuario individual. → siguiente: Fase 2, editor de permisos (PERF-3 opción B).

- `2026-11-09` — **ADR-145 — RBAC Fase 0** (rama `feat/rbac-fase0-permisos-en-main`). La revisión general mostró que muchos permisos de la matriz no se verificaban en el main. Ahora cada canal IPC tiene una política en una tabla (núcleo + app) que se aplica al registrar; un canal sin política no arranca. → siguiente: Fase 1 (permisos propios para precios, catálogo y agenda; autorizaciones del POS por permiso y no por nombre de rol) y luego el editor de permisos (PERF-3 opción B).

- `2026-10-14` — **ADR-106 — Elaborados E4-PR5: CRUD de proveedor al core** (rama `e4-pr5-proveedores`). Handler y
  canales `proveedor:*` al core con hook `onProveedorActualizado`; Retail como oráculo; pantalla de proveedores en
  Elaborados. Cierra E4.
- `2026-10-14` — **ADR-105 — Elaborados E4-PR4: reportes y exportación** (rama `e4-pr4-reportes`). Reportes de
  ventas (margen con costo histórico de los movimientos), productos/sabores y stock; export vía registry del core;
  `dashboard.ver` + `export.supervisor`; solo ventas confirmadas.
- `2026-10-14` — **ADR-104 — Elaborados E4-PR3: listas de precio (header al core)** (rama `e4-pr3-listas-precio`).
  Header de listas y resolver al core; en Elaborados precio absoluto por lista (SCD2) con ajuste % de respaldo,
  aplicado por `venta:cotizar`/`confirmar` según el cliente; `lista_precio.gestionar` solo Supervisor.
- `2026-10-14` — **ADR-103 — Elaborados E4-PR2: compras de insumos** (rama `e4-pr2-compras`). Compra simple
  (sin IVA discriminado) que ingresa stock con costo promedio ponderado; anular exige Supervisor y revierte stock
  (granel puede quedar negativo, reventa bloquea). `compra.registrar` para ambos roles; proveedor con alta rápida.
- `2026-10-14` — **ADR-102 — Elaborados E4-PR1: edición de sabores con baja lógica y errores de dominio** (rama
  `e4-pr1-deuda-opciones`). `opcion-set` hace upsert por artículo y da de baja (no borra); catálogo y validación de
  venta filtran `activo=1`; `errores.ts` traduce `STOCK_INSUFICIENTE:<n>` y los códigos de producción.
- `2026-10-14` — **ADR-101 — Elaborados E3d-2 (pedidos en espera/para llevar y anulación en pantalla) mergeado (PR #13).**
  Backend `venta.espera:*` y `venta:confirmar` con `venta_en_espera_id`; un pedido no toca stock
  ni caja y el stock se descuenta una sola vez al confirmar. POS con Guardar pedido, panel de
  pendientes, retomar con vínculo carrito↔pedido y anulación en ticket y Caja. Fix transversal:
  `SupervisorAuthModal` traduce errores envueltos de Electron. Gates: core-ui 40 · Retail renderer
  925 / main 1598 · Elaborados renderer 174 / main 160. E3 completo; siguiente E4 (ver
  `docs/Handoff-E4-Elaborados.md`).

- `2026-10-13` — **ADR-100 — Elaborados E3d-1 (venta en espera y anulación al core) mergeado (PR #12).**
  `AnulacionModal` a `@core/ui`; encabezado de la venta en espera (`pausarVentaEspera` con
  actualización en el lugar, `descartarVentaEspera`, `listarVentasEspera`) a `@core/main`; Retail
  con wrappers y su suite como oráculo.

- `2026-10-13` — **ADR-099 — Elaborados: carga inicial de datos mergeado (PR #11).**
  Seed base del rubro una vez por BD, `pnpm seed:base`/`seed:dev` (desde la raíz
  `seed:*:elaborados`; idempotentes, sin `--force`) y atajo "Cargar catálogo demo" en el POS
  vacío. Motivo: el spec §7.3 prometía un seed base que nunca se había hecho.

- `2026-10-13` — **ADR-098 — Elaborados E3c-2 (POS de Elaborados) mergeado (PR #11).**
  `/pos` con categorías, grilla, selector de sabores, carrito valorizado por `venta:cotizar` (el
  renderer no calcula precios), cobro/ticket/impresión del core, cliente con búsqueda y cta cte,
  caja obligatoria y `VentaDetalleModal` en Caja.

- `2026-10-13` — **ADR-097 — Elaborados E3c-1 (cobro, ticket B1 e impresión al core) mergeado (PR #10).**
  B1 (`ComprobantePayload`) en `shared`, `TicketModal` y `ConfirmarVentaModal` en `@core/ui`,
  `print:html` universal. Convención: `venta.descuento_global` es un porcentaje.

- `2026-10-12` — **ADR-096 — Elaborados E3b (backend de venta) mergeado (PR #8).**
  `valorizarCarrito` puro, `venta:cotizar/confirmar/anular/get/listByCaja`, política de stock R2 y
  anulación que invierte los movimientos originales.

- `2026-10-05` — **ADR-095 — Elaborados E3a (`confirmarVenta`/`anularVenta` al core) mergeado (PR #6).**
  Template method con hooks `validarPrevio`/`aplicarLineas`/`revertirLineas`; el core recibe
  totales ya calculados y crea el correlativo si falta; Retail con wrappers finos.

- `2026-09-28` — **ADR-094 — `AnulacionModal`/`AnularProduccionModal` reusan `SupervisorAuthModal` en 2 pasos (PR #5).**
  Cierra uno de los 5 follow-ups de la revisión de ADR-093: ambos modales pasan a una máquina
  `motivo` → `auth` sin duplicar el formulario de credenciales.

- `2026-09-28` — **ADR-093 — Elaborados E2 (inventario elaborado) implementado y mergeado a `main`.**
  Spec propio (`docs/superpowers/specs/2026-09-24-elaborados-e2-inventario-design.md`) → plan de
  7 slices/26 tasks → ejecución con `superpowers:subagent-driven-development` (implementador +
  spec reviewer + code reviewer por task, todo en una sesión, sin worktree por el costo de rebuild
  nativo de `better-sqlite3`) → revisión holística final del diff completo antes de mergear. Stock
  (`articulo`/`existencia_articulo`/`movimiento_articulo`, costo promedio ponderado,
  `bloquea_sin_stock` configurable por artículo), Producción (`receta_produccion`/`produccion`
  transaccional, anular vía `verificarSupervisor`), Conteo/merma (sin handler nuevo), Catálogo de
  venta (`categoria_venta`/`producto_venta`/componentes/`grupo_modificador`/opciones, con
  `calcularConsumo`/`validarStock` puras para que las use E3), `impuesto`→`@core/db` (Retail
  re-apuntado sin cambio de comportamiento). Seed demo de heladería bajo demanda. La revisión
  holística final (que un proceso task-por-task no puede ver por construcción) encontró y corrigió
  dos bugs de datos antes de mergear: `movimiento_articulo.tipo` derivado del signo en vez del
  motivo, y una FK faltante en `producto_venta.impuesto_id` por una hipótesis incorrecta sobre
  límites de Drizzle. Un bug de UX (modales con `try/finally` sin `catch` → fallo silencioso)
  apareció 4 veces durante la ejecución y se corrigió cada vez — guardado como lección propia en
  memoria para no repetirlo en E3/E4. **Gates: Elaborados renderer 67/67 · Elaborados main 65/65 ·
  Retail sin cambios (140 archivos/1591 tests + renderer) · core-db/core-main typecheck limpio.**
  Merge: push de `elaborados-e1` → PR #2 actualizado → merge local fast-forward a `main` → push de
  `main` → GitHub auto-cerró el PR #2 al detectar que ya estaba contenido. Quedaron 5 tareas de
  fondo de bajo riesgo sin ejecutar (ver ADR-093 §Consecuencias). **Pendiente:** verificación
  manual navegando ambas apps (§12) — no se pudo hacer desde la sesión (sin herramientas de
  interacción con la GUI de Electron). → siguiente: click-through manual, luego E3 (venta/POS).

- `2026-08-26` — **ADR-075 — Match canónico de ubicación en el import de productos.** El import
  masivo de productos resolvía la columna `ubicacion` por igualdad exacta de string contra el
  `codigo` guardado, así que `A-1-3` no matcheaba una ubicación legacy guardada como `A-01-03`
  (creada antes de la canonicalización de ADR-064) ni toleraba mayúsculas/minúsculas. Fix TDD:
  nueva pura `canonicalizarCodigoUbicacion` en `@ferreteria/shared` (misma regla que ADR-064
  sobre un código ya formado) y, en `importar.ts`, `buildUbicacionMap` keyea el mapa por forma
  canónica (prefiriendo la fila canónica ante duplicados legacy) mientras el lookup canonicaliza
  el valor del CSV. El producto se **asigna** a la ubicación existente; no reescribe el código
  legacy (eso lo cubre "Detectar duplicados"). Sin migración/permisos/schema. Suite:
  **`ubicacion.test.ts` 9/9 + renderer 687 + main 1162 verdes**, typecheck limpio. → pendiente
  verificación manual (`pnpm dev`).

- `2026-08-26` — **Integración a `main` + limpieza de ramas + rescate de features ui-pos.**
  Sesión de consolidación. (1) **Merge** de `feat/menu-nativo` (subsume la cadena ADR-063→073:
  menú nativo, sinónimos/matching, ubicaciones canónicas, importador robusto, fixes UX, reuso
  GTIN, UI/UX de listados, Costo bruto + Re-validar, listados de precios, redondeo Ajuste de
  Stock, búsqueda por similitud) sobre `main` (ADR-074 sustitutos): 4 conflictos resueltos
  —migraciones de menu-nativo renumeradas `0036-0040`→`0037-0041` manteniendo `0036_sustitutos`;
  `producto.ts` conserva ambos handlers; docs combinados—. (2) **Merge** del manual de usuario
  (11 guías HTML). (3) **Limpieza:** 22 ramas mergeadas/subsumidas borradas; worktrees obsoletos
  des-registrados (quedan `main` + 4 ramas de julio reservadas). (4) **Rescate de
  `feat/ui-pos-export-login-escape`** (98 commits detrás, ~90% ya superado por la cadena ADR):
  se portó lo genuinamente faltante — **ver contraseña** (`PasswordInput`), **Escape** unificado
  (`useEscapeAction` con pila LIFO; `useEscapeToClose` pasa a ser su wrapper; +Escape en 5
  pantallas de detalle y 2 modales que faltaban), regla **`MEDIO_PAGO_DUPLICADO`** al confirmar
  venta (+ guard en el modal), y 3 campos (Marca, Descripción larga, Stock máx.) en el export
  Completo de Productos. POS multi-pago y diseño ya estaban en main (ADR-032/056/069). Suite:
  **shared 132 + renderer 687 + node 1160 verdes**, typecheck limpio. **`main` local = 81 commits
  ahead de `origin/main`, sin push.** → siguiente: verificación manual en la app (`pnpm dev`) y
  push; luego decidir sobre las 4 ramas de julio restantes (Fase 5).

- `2026-08-25` — **ADR-074 Fase 1 (fundación) implementada — Sustitutos curados.** Rama
  `feat/sustitutos-curados` (sobre `main`), TDD, detrás del flag `sustitutos_habilitado`
  (default `false`). Relaciones **curadas** producto↔producto, complementarias al matcher de
  similitud automático (ADR-063/067/073): dos tipos, `equivalente` (simétrico) y `reemplazo`
  (direccional A→B), en tabla nueva `producto_equivalencia` (una fila dirigida por relación,
  soft-delete por `deleted_at` como `producto_proveedor`); más columna `producto.discontinuado`
  (marca al producto viejo sin impedir la venta hasta agotar stock). Servicio
  `catalogo.producto.equivalencia.{list,add,remove}` + `setDiscontinuado`, session-gated
  (permiso `producto.editar` gateado en el renderer, sin permisos nuevos); `list` devuelve tres
  grupos enriquecidos con precio final (via `getPrecioEnListaHandler` × factor de presentación
  default), stock, marca y `discontinuado`, excluyendo relacionados inactivos; integridad en el
  handler (sin auto-relación / duplicado / inversa duplicada de equivalente). UI: `EquivalenciasPanel`
  en `ProductoDetalle` (ABM por buscador + toggle discontinuado). Migración **`0036_sustitutos_equivalencia.sql`**
  (originalmente `0036`; al integrar `feat/menu-nativo` se **mantuvo `0036_sustitutos` y se renumeró
  la cadena de menu-nativo a `0037`-`0041`**). **574 renderer + 1030 node verdes** (pre-merge), typecheck limpio. **Pendiente:**
  verificación manual en la app real y **Fase 2** (consumidores: POS ofrece alternativa al elegir un
  producto discontinuado/sin stock, badge en el listado de Catálogo, sugerencia en Presupuesto).
  → siguiente: verificación manual + plan de Fase 2.

- `2026-08-24` — **Documentación de usuario: 11 guías HTML + índice + manual completo.**
  No es una decisión de arquitectura ni toca código de producción — se registra acá (no en
  el ADR Log, que es estrictamente para decisiones de arquitectura, §0) para dejar rastro
  del trabajo. Generado en `docs/Documentacion/Usuario/guias/`: una guía por módulo (POS,
  Caja, Presupuestos y Remitos, Clientes/Cuenta Corriente, Catálogo de Productos, Stock,
  Abastecimiento, Precios/Costos, Reportes y Dashboard, Agenda, Configuración/Sistema),
  cada una con **capturas reales** tomadas vía Chrome DevTools Protocol contra la app
  corriendo (`pnpm dev`), **diagramas de flujo en SVG** y **FAQs** — contenido verificado
  contra el código fuente (schema, handlers IPC, componentes), no inventado. `index.html`
  (vista de tarjetas por módulo) y `manual-completo.html` (las 11 guías concatenadas en un
  documento navegable, con IDs prefijados por módulo para evitar colisiones) enlazan todo.
  Sidebar de navegación fijo con scroll-spy (`IntersectionObserver` + auto-scroll del ítem
  activo) en las 12 páginas, patrón provisto por el usuario. Ronda de correcciones por
  feedback del usuario: superposición/mala dirección de flechas en 5 diagramas SVG
  (POS, Caja, Abastecimiento, Precios/Costos ×2, Agenda), recorte de capturas
  sobredimensionadas, zoom con lightbox (delegación de eventos, sin colisión de IDs al
  concatenar) en capturas chicas de Catálogo/Abastecimiento, y FAQs faltantes agregadas en
  Precios/Costos. **Sin cambios de código de producción, sin migraciones.**
  → siguiente: nada pendiente de esta sesión.
- `2026-08-18` — **ADR-066 implementado (paraguas de fixes de UX/regresiones, lote 064-066).**
  Brainstorm → ADR en `docs/ADR-Log-ferreteria.md` → plan
  (`docs/superpowers/plans/2026-08-18-adr-066-fixes-ux-regresiones.md`) → TDD por ítem (subagent-driven,
  review de spec + calidad por tarea). **Sin migraciones.** Rama `feat/adr-066-fixes-ux-regresiones`.
  **Tres ítems** (el 4º del lote —scroll en previews— se **descopeó por no reproducible**: el chain de
  scroll del preview es correcto y sin cambios desde antes del reporte; systematic-debugging, no se
  arregla lo que no se reproduce):
  **(2) Recepción parcial** (`9e53585`,`292e8dc`): `RecepcionView` deja de clampear en `onChange`
  (guarda crudo) y clampa en `onBlur`, normalizando vacío/inválido → `'0'` (evita descarte silencioso del
  ítem en el submit). Test 10→4→(6 pend.) + edición sin revertir (8/8).
  **(1) Presentaciones** (backend `837bd3a`,`26ff900`; UI `69953a9`,`b5756ed`): `presentacion:eliminar`
  (físico si sin historial en las 4 FK / baja lógica si tiene; bloquea la default) + `presentacion:reactivar`
  (excluye el propio id en la colisión GTIN); panel con reactivar/eliminar por fila + `confirm()` + ícono
  papelera; la default sólo Editar. 21/21 backend + 4/4 UI.
  **(3) Búsqueda por EAN** (`0d8ec31`,`65939c8`): `like(gtin_barcode)` en `buildProductoWhereClause` **y**
  `productoQueryAll` (listado + exportación consistentes); placeholder actualizado; test previo invertido.
  59/59. Los reviews cerraron 3 huecos que el research no vio (pérdida silenciosa de datos en recepción,
  self-collision GTIN, EAN faltante en exportación). `tsc` limpio. **Hallazgo abierto (requiere schema,
  fuera de ADR-066):** `ux_pp_gtin` no condiciona por `activo` → dar de baja no libera el GTIN para reuso.
  → siguiente: **verificación manual en la app** (`pnpm dev`) y decidir merge/PR de la rama.

- `2026-08-18` — **ADR-065 implementado (robustez del importador de productos).** Brainstorm →
  gate de clave de matching cerrado **sin migración** → plan escrito
  (`docs/superpowers/plans/2026-08-18-adr-065-importador-productos-robustez.md`) → TDD por lotes
  (subagent-driven) → review final APROBADA. Rama
  `feat/adr-065-importador-productos-robustez` (sobre `feat/adr-064-ubicaciones-canonicas`).
  **L1:** parser booleano canónico `parseBooleanoImport` en `@ferreteria/shared`
  (`si/sí/s/true/verdadero/v/1/x` = true; `no/n/false/falso/f/0` = false; vacío = default por
  campo; token desconocido = error de fila) — cierra el bug `activo="si"` → invisible; reemplaza
  las tres formas divergentes (`activo`/`permite_fraccion`/`habilita_cuenta_corriente`).
  **L2:** cascada de identidad en `validarFilaProducto` — `sku` (columna opcional de plantilla) →
  `gtin_barcode` → detección blanda por `nombre_corto_norm`(+`marca_id`); SKU inexistente =
  `SKU_INEXISTENTE`, match por nombre sin SKU/EAN = `POSIBLE_DUPLICADO` (intra-archivo + BD, nunca
  alta/fusión silenciosa); cierra el triplicado sin EAN. **L3:** informe de carga parcial
  (`useImportar` fusiona rechazadas; Total = Importados + Rechazados). **L4:** test golden
  ida-y-vuelta de las 20 columnas (atrapa el falso "no tomó stock máx/mín"). **Fix de review:**
  `nombre_corto_norm` sincronizado en el UPDATE. **Sin migraciones.** **589 renderer + 1109 node +
  126 shared verdes**, `tsc` limpio. → siguiente: **verificación manual en la app real**
  (`pnpm dev`, §Cierre del plan) antes de mergear; luego ADR-066 del mismo lote.

- `2026-08-18` — **ADR-064 implementado (Ubicaciones: identidad canónica + ABM completo +
  exportación).** Brainstorm → gate de datos aprobado → plan escrito
  (`docs/superpowers/plans/2026-08-18-adr-064-ubicaciones-canonicas.md`) → TDD por lotes
  (subagent-driven). **Sin migraciones de schema** (al persistir la forma canónica, las
  unicidades existentes `codigo` y `(sector,estante,posicion)` pasan a ser efectivas).
  **L1:** función pura `canonicalizarUbicacion` en `@ferreteria/shared` (`trim → upper → sacar
  ceros a izquierda en segmentos all-dígitos`, sin padding); alta manual canonicaliza, pisa lo
  tipeado y rechaza colisión con `YA_EXISTE`; importación matchea por `codigo` canónico y
  colapsa duplicados. **L2:** `ubicacion:delete` (baja lógica; con productos reasigna
  `producto.ubicacion_id` a otra ubicación o `null` y recién da de baja) + `ubicacion:list-all`;
  pantalla nueva `UbicacionesView` en Configuración (ruta + NAV sin permiso = ambos roles +
  CRUMB) con ABM + `ExportarButton` (reusa el descriptor `exportUbicaciones` ya cableado).
  **L3:** `ubicacion:dedup:preview`/`:aplicar` gateados por `usuario.administrar` (Supervisor):
  agrupa por canónica, elige sobreviviente, reasigna productos y da de baja las duplicadas; UI
  "Detectar duplicados" con preview. **2 bugs latentes corregidos con cobertura:** (1)
  `confirmarUbicaciones` hacía `UPDATE ... WHERE id = undefined` (0 filas, silencioso) para
  duplicados intra-archivo → ahora resuelve por `codigo` (last-write-wins) con guard `NO_MATCH`;
  (2) el subquery `cantidad_productos` interpolaba `${ubicacion.id}` como `"id"` pelado, que
  SQLite ligaba a `producto.id` → conteo siempre 0 (afectaba exportación y aviso de baja), ahora
  califica `ubicacion.id`. **588 renderer + 1099 node verdes**, `tsc` limpio. Rama
  `feat/adr-064-ubicaciones-canonicas`, **PR #16** a `feat/adr063-067-sinonimos-matching`.
  → siguiente: **verificación manual en la app real** (`pnpm dev`, recorrido §7 del plan) antes
  de mergear; luego ADR-065/066 del mismo lote.

- `2026-08-17` — **Lote de mejoras y correcciones organizado en 3 ADR (064–066), Propuestos —
  sin implementar.** Surge de probar la app con datos reales.
  (064) Ubicaciones no normaliza ceros a izquierda → `A-0-1` y `A-0-01` quedan como filas
  distintas (`ubicacion.ts`/`importar.ts` insertan crudo); se decide identidad canónica de
  sector/estante/posición + ABM completo (listar/editar/agregar/**eliminar** — hoy no hay
  `ubicacion:delete`) con exportación. **Gate de datos** para deduplicar lo ya cargado.
  (065) Importador de productos: `activo="si"` crea el producto **inactivo** (bug en
  `importar.ts:207`) y las filas sin EAN se re-insertan en cada corrida (duplicados) →
  booleano canónico, idempotencia sin EAN, cobertura total de campos y política "todo-o-nada".
  **Gate** por la clave de matching.
  (066) ADR paraguas de correcciones sin cambio de arquitectura: presentaciones sin
  eliminar/reactivar (basura en el listado), **regresión** de recepción parcial de OC (no
  deja editar la cantidad recibida), scroll roto en previews de importación (Artículos) y
  búsqueda de productos por EAN.
  Numeración desde 064 porque el ADR-Log ya llega a 063 (Estado estaba desalineado, corte
  previo en 051).
  → siguiente: correr el brainstorming de Superpowers con el prompt del lote; redactar los
  3 ADR como Propuesto; frenar en los gates de 064 y 065.

- `2026-07-30` — **ADR-051 implementado (mejoras a la carga masiva).** Surgió de probar
  Importar Costos sobre datos reales. Cambios principales: (1) **formato fijo por nombre de
  columna** (`EAN · COD_PRODUCTO_PROV · COD_INTERNO · DESCRIPCION · COSTO`), se elimina el
  mapeo configurable de ADR-035 (`proveedor_importacion_config` queda muerta); (2) **matching
  estricto al proveedor** (solo productos ya vinculados) con cascada EAN → código del producto
  del proveedor → código interno, y re-matching real al editar; (3) **persistencia diferida**:
  nada se graba hasta Confirmar, preview persistente vía Context, cancelar instantáneo — así no
  se ensucia Histórico/Cola de Revisión antes de tiempo; (4) **validación cruzada** por código
  del producto del proveedor (advertencia) + **detección de duplicados**; (5) **Histórico** con
  desglose en vivo consistente (Total = Identificados + Rechazados + Pendientes) y detalle que
  incluye resuelto_manual/descartado; (6) **Importar catálogo de proveedor** (pantalla nueva,
  `/precios/importar-catalogo-proveedor`): establece la relación producto↔proveedor con matching
  global y **preferido no destructivo** (solo si el producto no tenía ninguno); (7) UX: ventana
  maximizada al inicio, reorden del sidebar, "Importar datos" a Configuración, drag&drop retirado.
  **504 renderer + 970 node verdes.** Rama `feat/adr-051-mejoras-carga-masiva`, PR a `main`
  (jsinesi-hash/ferreteria-app#4). Pendiente: checkbox de "preferido en bloque" (diferido por el
  PO) y verificación manual del catálogo con datos reales.
  → siguiente: revisar/mergear el PR; retomar el borrador ADR-050 (costos reales de compra en OC).

- `2026-07-25` — **Bug pre-existente corregido: scheduler de `cambio_programado` en
  crash-loop.** Al abrir la app con una fila `cambio_programado` pendiente con
  `base_calculo='lista'` y `base_lista_id=null`, `applyPendingCambiosProgramados` fallaba
  cada arranque y cada hora (log de error, sin romper la app). Causa raíz: `RecalcularModal`
  deja elegir «Otra lista de precios» como base de cálculo pero nunca ofrece (ni envía)
  `base_lista_id` — cualquier fila programada con esa combinación queda inválida para
  siempre. Fix en `scheduler/precios.ts`: detecta el caso inválido y **cancela** la fila
  (`estado='cancelado'`) en vez de reintentar por siempre. No es parte del ADR-049 (bug del
  scheduler legado), pero se corrigió en el mismo lote porque bloqueaba la verificación
  manual. Test nuevo en `scheduler-precios.test.ts`.

- `2026-07-25` — **ADR-049 Fases 5 y 6 implementadas — Motor de Precios v2 completo.**
  TDD, detrás del flag `motor_precios_v2_habilitado`; con el flag off (y toda lista en
  `pct_sobre_lista`, su default) el comportamiento es idéntico al actual.

  **Fase 5 — cierre del circuito de costo** (`main/precios/motor.ts`:
  `crearBatchesPorEventoDeCosto`, núcleo compartido `crearBatchInterno` refactorizado de
  `crearBatch`): genera un batch en **borrador** por cada lista en modo `margen_costo`
  (nunca publica), disparado desde:
  - `importacionCostoConfirmarHandler` (`referencia_tipo='importacion_costo_proveedor'`),
    ahora devuelve `{ batches: [...] }`.
  - `productoProveedorSetPreferidoHandler` / `proveedorProductosActualizarHandler` (cambio
    de preferido), acotado a ese producto (`SUPPLIER_CHANGE`).
  - `recepcionCrearHandler`, cuando el operador carga un costo real distinto.
  - `proveedorUpsertHandler`, al editar un default comercial (bonificación/costo
    financiero/flete), acotado a los productos donde ese proveedor es preferido.
  UI: `ImportarCostosView` gana el bloque **«Se generó el lote #N»** + botón **Revisar
  lote →** por cada batch, y **«Importar faltantes»** (reabre el flujo con el proveedor
  precargado). Todos los disparadores están en `try/catch` — un fallo al generar el batch
  nunca revierte la operación de costo que lo originó.

  **Fase 6 — POS** (la más sensible, va detrás del flag):
  - `getPrecioEnListaHandler` acepta `clienteId` opcional; nuevo
    `resolverListaEfectiva()` resuelve `cliente.lista_precio_id → listaId` (fallback,
    la predeterminada que ya resolvía el caller).
  - `usePosSession.addLinea` pasa el `clienteId` actual; nuevo efecto **repregunta el
    precio de todas las líneas al cambiar de cliente** con el carrito armado.
  - `ventaConfirmarHandler` **re-resuelve el precio en el servidor** contra la lista
    efectiva del cliente y rechaza con `PRECIO_DESACTUALIZADO` si difiere del recibido,
    salvo autorización de Supervisor (mismo patrón que el override de límite de crédito,
    `verificarSupervisor`). Sin lista predeterminada configurada, no valida (no rompe
    instalaciones sin `lista_precio` aún).
  - El movimiento de stock de la venta pasa a guardar `costo_unitario` = costo neto del
    momento del proveedor preferido (antes `null`), vía `resolverCostoNetoProducto`
    (nuevo, exportado de `motor.ts`) — habilita margen real por venta para el Dashboard.

  **1368 verdes** (449 renderer + 919 node) + 102 shared. Typecheck limpio. Sin migraciones
  nuevas (Fases 5-6 son wiring, no tocan schema).
  **Motor de Precios v2 queda completo de punta a punta** (costo → margen → validación →
  aprobación → publicación → cierre automático del circuito → POS). **Falta verificación
  manual en la app real** — reiniciar `pnpm dev` (cambió proceso main) y activar el flag.
  → siguiente: verificación manual del circuito completo con datos reales.

- `2026-07-24` — **ADR-049 Fase 4 (UI de lotes) implementada**, TDD, detrás del flag. Vistas
  nuevas `precios/LotesPreciosView` (listado con filtro de estado, default «Activos»; columnas
  lista/origen/estado/OK-Adv-Err/impacto) y `precios/LoteDetalleView` (reporte de impacto en KPIs,
  tabla con costo neto / precio anterior / nuevo / margen / variación / regla / validación, buscador
  + filtro por estado de validación, acciones por estado y permiso). El botón **Aprobar** queda
  deshabilitado con ≥1 error **y muestra el motivo al lado** («excluilas para poder aprobar»);
  aprobar/publicar/revertir sólo con `precio.aprobar`; excluir errores/fila con `config.fiscal`.
  Rutas `/precios/lotes` (NAV «Lotes de precios» en el grupo `precios` + CRUMB) y `/precios/lotes/:id`
  (sin NAV/CRUMB — título propio + back, patrón `ProductoDetalle`). **`RecalcularModal` → «Crear
  lote»** con el flag on: pierde base/porcentaje/modo/fecha, genera un batch `MANUAL_RECALCULATION`
  y navega al detalle; con el flag off conserva «Aplicar ahora»/«Programar». **Primer recorrido
  manual del circuito completo** (crear → revisar → aprobar → publicar → revertir). **1352 verdes**
  (449 renderer + 903 node) + 102 shared. **Falta verificación manual en la app real.**
  → siguiente: Fase 5 (cierre del circuito de costo: disparos desde importación/preferido/recepción
  + salida al lote en `ImportarCostosView`; retiro del backend scheduler/cambioProgramado).

- `2026-07-24` — **ADR-049 Fase 3 (batch, validación y publicación) implementada**, TDD.
  Migración aditiva `0030_adr049_price_batch.sql`: tablas `price_batch` (estado
  `borrador→validado→aprobado→publicado` | `validacion_fallida|cancelado|revertido`, proveedor
  nullable, contadores, impacto) y `price_batch_detalle` (costo neto, precio anterior/propuesto,
  márgenes, regla, validación) + `recalculo_masivo.price_batch_id` + 3 umbrales en
  `parametros_sistema` (`precios.variacion_maxima_pct`=30, `margen_minimo_pct`=0,
  `excluir_manuales_dias_default`=0). Módulos `main/precios/`: `validacion.ts` (pura: precio<costo
  neto / margen fuera de rango / sin preferido / inactivo = error; variación>umbral = advertencia),
  `motor.ts` (`crearBatch` reutiliza `resolveProductosAfectados`; costo neto → `resolverRegla` →
  `precioConMargen` → `redondearComercial`; nada publica), `publicacion.ts` (`aprobarBatch`,
  `excluirFila`/`excluirErrores` para destrabar, `publicarBatch` atómico sobre `lista_precio_valor`,
  `revertirBatch` genera un lote nuevo `ROLLBACK` con los precios anteriores — historia intacta,
  ADR-006). IPC `priceBatch:crear|obtener|listar|excluirFila|excluirErrores|aprobar|publicar|revertir`
  + namespace `precios.batch`. **Permiso nuevo `precio.aprobar`** (solo Supervisor, gatea
  aprobar/publicar/revertir): 28→**29** permisos; conteos exactos actualizados en
  `auth/__tests__/seed.test.ts` e `ipc/__tests__/auth.ipc.test.ts`. La simulación sale gratis
  (crear + mirar + no aprobar). **1346 verdes** (443 renderer + 903 node) + 102 shared.
  **Sin UI todavía** (Fase 4: `LotesPreciosView`/`LoteDetalleView` + `RecalcularModal`→«Crear lote»).
  **Falta verificación manual en la app real.**
  → siguiente: Fase 4 (UI de lotes; primer recorrido manual del circuito completo).

- `2026-07-24` — **ADR-049 Fase 2 (reglas de margen + redondeo comercial + grupo de nav
  `precios`) implementada**, TDD, detrás del flag `motor_precios_v2_habilitado`. Migración
  aditiva `0029_adr049_reglas_margen.sql`: `lista_precio.modo_calculo`
  (`margen_costo | pct_sobre_lista | manual`, default `pct_sobre_lista` ⇒ sin cambio de
  runtime) + tabla `regla_precio` (una regla por producto/lista, resolución por especificidad).
  Shared: `redondearComercial` en `precio.ts` (ninguno/terminación 90/99/múltiplo) y
  `resolverRegla`/`precioConMargen`/`margenRealPct` en `regla.ts` nuevo (markup sobre costo;
  margen real derivado de solo lectura). IPC `reglaPrecio:listByLista/upsert/remove`
  (guard `config.fiscal`) + namespace `precios.reglas` + `modo_calculo` en lista create/update.
  UI (gateada por flag): **alta del grupo de nav `precios`** en `AppShell` (mueve Listas/Importar
  costos/Cola de revisión fuera de Configuración; rutas intactas); `ListasPreciosView` gana la
  columna y el selector «Modo de cálculo» y el **tab «Reglas»** (`ReglasTab`) que reemplaza a
  «Ajustes por producto», y se retira el tab «Cambios programados». Con el flag off, todo queda
  como hoy. **1331 verdes** (443 renderer + 888 node) + 102 shared.
  **Decisión de fase (registrada):** el retiro del **backend** del scheduler + `cambioProgramado`
  (job en `main/index.ts`, IPC `cambioProgramado:*`, `scheduler/precios.ts`) se **difiere a Fase 4**,
  cuando `RecalcularModal` se rehace a «Crear lote» y pierde el campo de fecha — el plan ata el
  retiro a «quitar la fecha», que es Fase 4. En Fase 2 solo se saca el tab de la UI; `cambio_programado`
  queda deprecada sin migración destructiva. **Falta verificación manual en la app real.**
  → siguiente: Fase 3 (batch `price_batch`/`price_batch_detalle` + validación + permiso `precio.aprobar`).

- `2026-07-24` — **ADR-049 Fase 1 (costo neto) implementada** en `feat/adr-049-motor-precios-v2`,
  TDD RED-GREEN, detrás del flag `motor_precios_v2_habilitado` (default `false`). Migración
  aditiva `0028_adr049_costo_neto.sql`: defaults comerciales en `proveedor`
  (`bonificacion_pct_default`/`costo_financiero_pct_default`/`flete_pct_default`, REAL default 0)
  + overrides nullable en `producto_proveedor` (`bonificacion_pct`/`costo_financiero_pct`/
  `flete_pct`/`flete_centavos`/`otros_costos_centavos`) + el flag. Función pura
  `packages/shared/src/costo.ts` (`resolverComponentesComerciales`/`calcularCostoNeto`/`costoNeto`):
  resolución `override ?? default ?? 0`, flete absoluto pisa al %, desglose aditivo exacto
  (bruto − bonif + flete + otros + costFin = neto), 15 tests. Backend: `proveedorUpsert` persiste
  los defaults; `productoProveedorListHandler`/`proveedorProductosListarHandler` devuelven overrides
  + defaults del proveedor; nuevo `productoProveedorSetOverridesHandler` + canal `compras.pp:setOverrides`.
  UI (gateada por flag, con flag off = comportamiento actual): `ProveedorForm` gana la tarjeta
  "Condiciones comerciales"; el panel Proveedores de `ProductoDetalle` pasa a tabla con costo neto
  desglosado y **edición de overrides por producto** (excepción acotada a ADR-036, documentada en el
  ADR-049 y decidida con el PO); `ProveedorProductosTab` muestra el costo neto efectivo en solo-lectura.
  **1320 verdes** (438 renderer + 882 node) + 85 shared. Sin impacto en precios (Fase 1 no toca el
  motor de precios). **Falta verificación manual en la app real** (navegar con el flag encendido).
  → siguiente checkpoint: aprobar Fase 1 y arrancar Fase 2 (reglas de margen + redondeo comercial +
  alta del grupo de nav `precios`).

- `2026-07-24` — **ADR-049 (Motor de Precios v2) — Fase 0 (gate) completada.** Redactado el
  ADR-049 en `docs/ADR-Log-ferreteria.md` (índice + cuerpo) como documento standalone, sin
  migraciones. Cierra la cadena que ADR-034/035/036 dejaron abierta: **costo neto**
  (bonificación/costo financiero/flete como default por proveedor + override nullable por
  producto, función pura `shared/costo.ts`), **reglas de margen** (`regla_precio`, markup
  sobre costo neto, una regla por producto/lista con prioridad) con **modo de cálculo por
  lista** (`margen_costo | pct_sobre_lista | manual`, default sin cambio de runtime),
  **redondeo comercial**, **lote de publicación** (`price_batch`/`price_batch_detalle`) con
  validación, aprobación de 1 nivel (**permiso nuevo `precio.aprobar`, solo Supervisor**),
  publicación atómica y **rollback**, cierre del circuito de costo (importación / preferido /
  recepción / defaults del proveedor generan batch en **borrador**, nunca publican solos) y
  endurecimiento del POS (re-resolución de precio en `ventaConfirmarHandler`,
  `PRECIO_DESACTUALIZADO`, lista por cliente, `costo_unitario` en el movimiento de stock).
  **Se retira** el recálculo programado (`cambio_programado` + `scheduler/precios.ts` + tab
  «Cambios programados» deprecados, sin migración destructiva). **Autorizada el alta del grupo
  de navegación `precios`** (4 ítems: Listas de precios · Lotes · Importar costos · Cola de
  revisión; permiso `config.fiscal`) — precedente de los grupos «Facturación» (ADR-045) y
  «Agenda» (ADR-047). Todo detrás del flag `motor_precios_v2_habilitado` (default `false`),
  en `1.1.x`, antes del fiscal ARCA. Fuentes de verdad: plan aprobado
  `motor-de-precios-quiero-quiet-dove.md` + mockup `docs/Mockups/mock-adr049-motor-precios-circuito.html`.
  **Gate:** esperando aprobación antes de tocar schema (Fase 1 = costo neto). Rama de trabajo:
  `feat/adr-049-motor-precios-v2`.
  → siguiente: confirmar el orden de fases y arrancar Fase 1 (migración aditiva de costo neto).

- `2026-06-24` — Diseño de Backup & Restore cerrado. ADR-021 (política backup), ADR-022 (restore atómico + validación de esquema vía `__drizzle_migrations`), ADR-023 (Drive nativo diferido a R4). `schema_version` resuelto: se lee de `__drizzle_migrations`, `user_version` queda en 0. Certs AFIP opt-in cifrados AES.

- `2026-06-30` — ADR-025: formato de SKU interno (P-0000000-C, opaco + Luhn), secuencial en columna propia vía contador en `parametros_sistema`, `gtin_barcode` nullable, eliminada columna `codigo_qr` (QR/code128 derivados del SKU al imprimir). 636 tests verdes.

- `2026-07-03` — ADR-026/ADR-027: módulo aislado de impresión de etiquetas por lote (excepción phase-gate R3). Selección/filtrado múltiple, perfiles configurables hoja/rollo en `parametros_sistema`, salida imprimir + exportar PDF, code128/QR sobre código interno. Implementado completo: perfiles, IPC `etiquetas:*`, pantalla `/etiquetas`. 725 tests verdes.

- `2026-07-03` — Revisión de menú y funcionalidades pendientes: eliminación de PIN
  (auth usuario/contraseña, ADR-029), sidebar agrupado (ADR-030), ABM Categorías
  (ADR-031), ABM Marcas (ADR-032), baja lógica de Clientes (ADR-033) → todos
  implementados y commiteados. 744 tests verdes (231 renderer + 513 node).

- `2026-07-16` — Eliminadas las opciones grisadas "Productos", "Proveedores" y "Clientes" del menú Reportes. Existían como placeholders (`disabled: true`) sin implementación. Los listados con filtros correspondientes se agregarán en el futuro directamente en las secciones Productos, Abastecimiento y Clientes, respectivamente.

- `2026-07-08` — Diseño cerrado de Lista de Precios (ADR-034): motor de recálculo masivo por alcance (rubro/proveedor/marca/lista), vigencia dual (promoción + cambio programado), costo multi-proveedor con flag preferido, auditoría histórica vía vigencia por rango. Prompt de Superpowers enviado para implementación (schema pendiente de confirmación en gate inicial).
  → siguiente: revisar resultado del gate de schema con Superpowers; retomar diseño del próximo ítem de mayor alcance (Dashboard o módulo Presupuesto).
  
## ADR abiertos

| ADR | Título | Estado |
|-----|--------|--------|
| — | Ninguno (ADR-013 se cerró el 2026-12-21) | — |

## ADR cerrados (no reabrir sin nuevo ADR)

- ADR-001 a ADR-012, ADR-014 a ADR-016, ADR-017 a ADR-027, ADR-029, ADR-030, ADR-031, ADR-032, ADR-033, ADR-034, ADR-035, ADR-039
- [x] ADR-036 — Vistas cruzadas producto↔proveedor definidas (Proveedor = dueño de la relación, Producto = solo lectura)
- ADR-040 a ADR-101: aceptados e implementados (estado y PR en la tabla "ADRs de arquitectura").


## En curso / próximo

- [x] **ADR-069 — implementado** (rama `feat/adr-069-ui-ux-listados`, 13 commits, TDD por listado, hook
  `useFilaNavegable`, 627/627 renderer verde). Las 4 decisiones confirmadas: Transportistas→form de edición;
  SKU negro solo en Etiquetas; POS→`.panel` en el área de ítems; Etiquetas→tildes+filtros persistidos
  (`sessionStorage`). **Pendiente:** verificación manual en la app (§12) y merge de la rama.
- [ ] Motor de promociones automáticas (Lote C, NxM/%/$) — diferido, sin ADR.
- [x] ADR-041 — ABM de Unidades (/config/unidades). ✅
- [x] ADR-040 — Multi-presentación de venta — **completo**: backend (`producto_presentacion`, `crearPresentacionDefault`, factor en stock/anulación, `presentacion_id` en LPV) + UI POS (scan GTIN por presentación, badge unidad×factor, select en tabla) + ProductoDetalle (`PresentacionesPanel` CRUD). ✅

## Bitácora de iteraciones

- `2026-08-19` — **ADR-069 implementado** (rama `feat/adr-069-ui-ux-listados`, 13 commits, subagent-driven
  TDD): hook `useFilaNavegable` + clic-en-fila en Productos/Stock/OC/Caja/tab-Proveedor/Ventas/Transportistas/
  Sinónimos/Etiquetas; Ventas HH:MM 24h + nro en una línea; Sinónimos restyle + movido a Configuración;
  Etiquetas SKU negro + columna EAN + selección/filtros persistentes; POS área de ítems en `.panel`.
  Renderer 627/627 verde; sin migraciones. → siguiente: verificación manual en la app y merge.

- `2026-08-19` — **ADR-069 redactado y aceptado**: relevamiento del renderer + lote de UI/UX.
  Generaliza el patrón de ADR-055 ("clic en toda la fila abre detalle") a los listados que aún no
  lo tienen (Caja, Producto, Stock, tab Productos del proveedor, OC, Ventas, Etiquetas) y agrega:
  restyle de Sinónimos (hoy con estilos inline) y del POS (barras fuera de ADR-056) al CSS estándar;
  Ventas con fecha HH:MM 24h (`hour12:false`) y nro de factura en una línea (`nowrap`); SKU negro y
  columna EAN en Etiquetas con selección persistente al volver; densidad de Transportistas igualada;
  Sinónimos movido a Configuración bajo Ubicaciones. Hallazgos que acotan: el "volver" ya es genérico
  (`ProductoDetalle` usa `navigate(-1)`), y el SKU gris viene de la clase compartida `.p-code`.
  Las 4 decisiones abiertas quedaron confirmadas por el PO el mismo día (Transportistas→form de edición;
  SKU negro solo en Etiquetas; POS→`.panel` en el área de ítems; Etiquetas→preservar tildes + filtros).
  Puramente renderer, sin migraciones. → siguiente: plan Superpowers + TDD por listado.

- `2026-07-06` — ADR-032 (rediseño layout POS + pago combinado: venta_pago, vuelto
  persistido, recargo % opcional por tarjeta) cerrado e implementado. Motor de
  promociones (Lote C) queda diferido explícitamente.

- `2026-07-07` — ADR-033 (venta en espera: pausar/retomar/descartar) cerrado e
  implementado. Migration 0013, handlers `venta.espera.*`, audit fix `ne(borrador)→
  inArray`, UI completa (PausarEsperaModal, VentaEsperaDrawer, F8/F9, banner avisos).
  805 tests verdes (272 renderer + 533 node).

- `2026-07-08` — Diseño cerrado de Importación de listas de costo de proveedor (ADR-035, sigue a ADR-034 Lista de Precios): matching por cadena código de proveedor → GTIN, mapeo de columnas persistente por proveedor, cola de revisión manual para filas sin matchear (sin alta automática de productos), preview obligatorio antes de aplicar.

- `2026-07-11` — ADR-035 implementado completo: migración 0016 (tabla `proveedor_importacion_config`, recrea `importacion_costo_proveedor_detalle` con `producto_id` nullable y campos de auditoría), parser CSV/XLSX puro (`importacion-costo.parser.ts`), 6 handlers IPC (`importacionCosto:*`), UI wizard 4 pasos (`ImportarCostosView`) + cola de revisión (`ColaRevisionCostosView`), rutas `/precios/importar-costos` y `/precios/cola-revision-costos`, sidebar Supervisor. 869 tests verdes (280 renderer + 589 node).

- `2026-07-11` — **Hotfix post-ADR-035**: (1) `0014_adr034_precios.sql`: agregado `IF NOT EXISTS` a los 5 `CREATE TABLE` y 2 `CREATE INDEX`, para que la migración sea idempotente cuando las tablas ya existen en la BD de producción pero no estaban registradas en `__drizzle_migrations`; (2) `importacion-costo.ts`: `fila_original` almacenaba índices de columna en lugar de valores de celda — corregido con array paralelo `rawDataPerFila` que captura los valores reales antes de la transacción. 869 tests verdes (sin cambio).

- `2026-07-13` — Auditoría de estado: confirmadas como completadas las fases P3.11 (Módulo Compras: Proveedores, OC ABM + estados + sugerencias, migración 0005), P3.12 (Recepción de mercadería: parcial/total, MovimientoStock, CPP) y P3.13 (Cuenta corriente de clientes: saldo, límite, cobros, integración POS). CCteProv sigue diferida (ADR-019). Próximo: R2 fiscal o items pendientes de R3.

- `2026-07-13` — ADR-036 cerrado (vistas producto↔proveedor) → siguiente: prompt Superpowers para implementación

- `2026-07-13` — ADR-036 implementado completo: migración 0019 (columna `deleted_at` + índice único parcial `ux_producto_proveedor_preferido`), 4 nuevos handlers IPC (`compras.pp:listByProveedor/asociar/desasociar/actualizar`), handlers existentes actualizados a soft-delete y filtrado de registros eliminados, preload extendido (`compras.proveedor.productos.*`), `ProveedoresPanel` convertido a solo lectura con link al detalle del proveedor, `ProveedorDetalle` con tabs Datos/Productos, nuevo `ProveedorProductosTab` con CRUD completo. 624 tests verdes (54 archivos).

- `2026-07-13` — ADR-037 aceptada: arquitectura de Dashboard/Reportes, separación vista ejecutiva vs. reportes analíticos, fase 1 acotada a Ventas + Productos (Recharts, trimestre calendario, tabs en pantalla única). Reporte de Compras/IVA diferido a fase posterior (depende de R2).  → siguiente: implementar fase 1 con Superpowers; confirmar si tabs
  Caja/Clientes/Proveedores van deshabilitados o no visibles.

- `2026-07-14` — Bug fix UX en `RecalcularModal`: reemplazado el input libre de UUID por selectores (`<select>`) poblados desde los endpoints existentes (`catalogo.categoria.list`, `catalogo.marca.list`, `compras.proveedor.list`) al elegir alcance Rubro, Marca o Proveedor. Se agregan 6 tests nuevos en `RecalcularModal.test.tsx`. 296 tests renderer verdes (42 archivos).
  Hotfix: namespaces corregidos (`ferreteria.catalogo.categoria/marca` en lugar
  de `ferreteria.categoria/marca`); mocks del test también corregidos.

- `2026-07-14` — ADR-038 implementado: Dashboard Fase 2 completo. Tabs Caja (tendencia de turnos en BarChart, breakdown medios de pago, KPI recargo tarjeta), Clientes (ranking facturación, deuda total/vencida con Opción A `fecha_ultimo_movimiento`, clientes nuevos/inactivos) y Proveedores (ranking gasto por OCs recibidas, OCs pendientes y sugeridas sin resolver). Migración 0020 con parámetros `cc_dias_vencimiento=30` y `cliente_dias_inactividad=60`. Deuda vencida y clientes inactivos como KPIs de estado fijos ("hoy") independientes del selector de período. 315 tests renderer + 657 node = 972 verdes.

- `2026-07-13` — ADR-039 aceptada: nueva sección de menú "Reportes", separada del Dashboard. Reportes → Ventas con dos vistas: Detalle de ventas (operativo, sin dependencia fiscal, implementable ya) y Detalle de comprobantes/facturas (diferido, depende de que R2 tenga comprobante_fiscal en uso — hoy no existe). Productos/Proveedores/Clientes quedan reservados en el menú, sin especificar. → siguiente: implementar Detalle de ventas con Superpowers; especificar Reportes → Productos/Proveedores/Clientes en un ADR posterior; retomar detalle de comprobantes cuando R2 tenga comprobante_fiscal poblado.

- `2026-07-16` — ADR-041 implementado completo: migración `0021_adr041_unidad.sql` (tabla `unidad` con `nombre`, `abreviatura` único, `activo`, sync completo), 6 handlers IPC (`unidad:list/list-all/create/update/desactivar/reactivar`), baja bloqueada si hay productos con `unidad_venta` o `unidad_compra` coincidente (`TIENE_PRODUCTOS:N`), vista `UnidadesView` en `/config/unidades` (toolbar con buscador + filtro estado, tabla, modal create/edit), sidebar + ConfigShell actualizados, namespace `ferreteria.unidad.*` en preload. 10 nuevos tests node. 338 renderer + 683 node = 1021 tests verdes.

- `2026-07-15` — ADR-039 implementado completo: sección "Reportes" en sidebar (Ventas habilitada, Productos/Proveedores/Clientes deshabilitados con tooltip "Próximamente"), `ReporteVentasView` con 6 filtros (fechas, cliente, categoría, producto texto, vendedor, medio de pago), paginación server-side (100/página), click en número de venta abre `VentaDetalleModal` reutilizado, `ExportarButton` con perfil cabecera y detalle (default XLSX). Handler `reportes:detalleVentas` con SQL dinámico, EXISTS subqueries, GROUP_CONCAT de medios de pago. `defaultFormato` agregado a `PerfilExport` (backward-compatible). Descriptor `exportReporteVentas` en shared con 2 perfiles y conversión de timestamps Unix. 338 renderer + 673 node = 1011 tests verdes.

- `2026-07-16` — ADR-040 backend completo: migración `0022_adr040_presentaciones.sql` (tabla `producto_presentacion`, columnas `presentacion_id`/`factor_a_stock_aplicado` en `venta_detalle`, `presentacion_id` en `lista_precio_valor`), `presentacion.ts` con `crearPresentacionDefault()` compartida + CRUD handlers + scan resolution `buscarPorGtin`, `productoCreateHandler` y `importar.ts` auto-crean presentación default, `lista-precio-valor.ts` (`setManual`/`recalcularMasivo`) incluye `presentacion_id`, `venta.ts` stock check y deducción usan `cantidad × factor_a_stock_aplicado`, anulación restaura stock con factor, namespace `ferreteria.presentacion.*`, `catalog/seed.ts` siembra unidades comunes (u/unidad/und/kg/lt). 13 tests nuevos. 338 renderer + 694 node = 1032 tests verdes.

- `2026-07-16` — Cerrados ADR-040 (multi-presentación sobre unidad de stock; precio por presentación dentro del motor de ADR-034) y ADR-041 (ABM de Unidades). → siguiente: implementar ADR-041, luego ADR-040 en dos lotes.

- `2026-07-16` — Bug fixes ADR-040/ADR-041: (1) `_journal.json`: timestamps de migraciones 0021/0022 corregidos (estaban en jul-2025, Drizzle las saltaba al comparar contra el `created_at` del último migration aplicado); (2) `useUnidades` hook + `ProductoForm` pasan `unidad_venta`/`unidad_compra` a `<select>` poblado desde la tabla `unidad` (evita valores de texto libre inválidos); (3) `usePosSession` — tres bugs de multi-presentación corregidos: `addLinea` nuevas líneas multiplica `precioListaCentavos × resolvedFactor`, check de stock en línea existente usa `factor_a_stock` de la línea (no el factor entrante), incremento de cantidad no pisa presentacion/factor de la línea; `updatePresentacion` recalcula precio al cambiar factor (`basePrecio / factorAnterior × factorNuevo`). 5 nuevos tests multi-presentación en `usePosSession`. 343 renderer + 694 node = 1037 tests verdes.

- `2026-07-16` — feat(presentaciones) `setDefault`: nuevo handler `presentacionSetDefaultHandler` — transacción atómica que transfiere `es_default` a la presentación seleccionada (limpia todas, activa la elegida); lanza `NOT_FOUND`/`INACTIVO`. Canal `presentacion:setDefault` en IPC y preload. `PresentacionesPanel`: botón ★ en filas no-default activas, botón ✎ habilitado también en la default, mensaje de error de desactivación mejorado. 4 nuevos tests node. 343 renderer + 698 node = 1041 verdes.

- `2026-07-15` — ADR-042: corte v1.0.0 + estrategia de branching pre-R2 (mapa de versiones con 2.0.0=R4 online) → siguiente: redactar ADR-037 (módulo fiscal) y arrancar módulo Fiscal R2 en `main` (ADR fiscal pendiente de redacción)+

- `2026-07-19` — Brainstorming: se decide construir **Remitos** (interno, sin CAE por
  ahora — la integración ARCA queda como fase 2 futura) y **Presupuestos** (interno, sin
  ARCA ni nube) como features nuevas, cada una con su propio diseño. Al ubicarlas en el
  mapa de versiones de ADR-042 se detectó que la fila `1.2.0 = R3` estaba obsoleta (R3
  ya integrado a `v1.0.0`) y que asignarles ese slot generaría un orden de versiones
  cronológicamente inconsistente (Remitos/Presupuestos van a estar listos antes que el
  fiscal, que todavía no arrancó). **ADR-044** corrige el mapa: `1.1.0` = Remitos +
  Presupuestos, `1.2.0` = fiscal ARCA (R2), `2.0.0` = R4 sin cambios. Orden de trabajo
  confirmado: Remitos primero, Presupuestos después, cada uno en sesión separada.
  → siguiente: diseño (brainstorm + spec) de Remitos.

## Estado actual
- **Al 2026-11-16:** `main` en **1.2.0** (Retail, tag `retail-v1.2.0`, ADR-148) con RBAC Fases 0–2 integrado; sin PRs abiertos. El fiscal AFIP/ARCA pasa a **1.3.0**.
- **Al 2026-10-14:** `main` en **1.1.1** (Retail) con la base multi-rubro (`@core/*` + `@ferreteria/shared`, ADR-091) y **Elaborados E1–E3 completos** (ADR-092…101: inventario, producción, catálogo de venta, POS, pedidos en espera, anulación y carga inicial de datos). Pendiente: **E4** (ver `docs/Handoff-E4-Elaborados.md`) y el fiscal 1.2.0. Conteos de referencia: core-ui 40 · Retail renderer 925 / main 1598 · Elaborados renderer 174 / main 160.
- **Release estable congelado:** v1.0.0 (tag sobre `main`, rama `release/1.0.x`)
- **Rama activa de desarrollo:** `main` (1.1.0 **alcanzado**: Remitos + Presupuestos, ADR-044; 1.2.0 publicado, ADR-148); el fiscal AFIP/ARCA es **1.3.0**
- **1.1.0 integrado en `origin/main` (2026-07-21):** **Remitos (ADR-045)** y
  **Presupuestos (ADR-046)** ya están mergeados a `main` y pusheados, ambos detrás de sus
  flags (`remitos_habilitado` / `presupuestos_habilitado`, default `false`). `main` sigue
  liberable. Ramas de referencia en el remoto: `feat/adr-045-remitos`,
  `feat/adr-046-presupuesto`.
- **Regla de branch:** cherry-pick unidireccional `release/1.0.x → main`
- **Trunk único:** `main` (rama `master` retirada; ver §Reconciliación de ramas)
- **Features:** en `main` detrás de feature flags (`parametros_sistema`, default `false`); migraciones aditivas → `main` siempre liberable (ver §Regla de ruteo)

- **Empaquetado/distribución:** definido en ADR-043; en implementación por SP (ver `docs/RUNBOOK-release-e-instalacion.md`)

- `2026-07-18` — ADR-045 aceptado: módulo Remitos (documento de entrega interno,
  opt-in, no mueve stock, numeración RE interna, sin valorizar). Aislado, solo lee
  de venta/comprobante_fiscal. → siguiente: implementar lote 1 (schema remito/remito_linea).

- `2026-07-19` — **ADR-045 implementado completo** en `feat/adr-045-remitos`, 5 lotes con
  TDD. Migración `0023_adr045_remitos.sql` (tablas `remito`/`remito_linea`, 4 índices,
  parámetros `remito_proximo_secuencial`/`remitos_habilitado`/`remito_valorizado`);
  numeración `RE-NNNNNNN` con contador atómico consumido **después** de validar (un
  remito rechazado no deja huecos); emisión atómica con control entregado-vs-pendiente
  que consolida líneas repetidas del mismo `venta_detalle`; 7 handlers `remito:*`;
  UI `/remitos` + modal desde el detalle de venta + grupo Facturación, todo tras el flag;
  impresión PDF sin importes vía `printToPDF`. 3 permisos nuevos a ambos roles.
  53 tests de remito. 1125 verdes. Correcciones al texto del ADR anotadas en el ADR-Log.

- `2026-07-21` — **ADR-046 implementado completo** en `feat/adr-046-presupuesto` (rama
  desde `main`, que primero absorbió por fast-forward la de Remitos ADR-045). Migración
  `0025_adr046_presupuesto.sql` (tablas `presupuesto`/`presupuesto_detalle`, `ALTER venta
  ADD presupuesto_id`, 4 índices incl. parcial por vencimiento, 2 CHECK estado↔nulabilidad,
  parámetros `presupuesto_proximo_secuencial`/`presupuesto_validez_dias_default`/
  `presupuestos_habilitado`). **GATE 0**: dinero en centavos INTEGER, descuentos como
  `_pct REAL` (coincide con el runtime del POS), snapshots `descripcion`/`alicuota_iva`/
  `presentacion_id` en el detalle. Backend `ipc/presupuesto.ts`: ABM borrador con recálculo
  en vivo (motor compartido `resolverPrecio`), emisión atómica con numeración `PR-NNNNNNN`
  y snapshot congelado, job diario de vencimiento (compare-and-swap), `prepararConversion`
  (snapshot si vigente, reprecio + aviso si vencido), conversión enganchada en
  `ventaConfirmarHandler` (marca `convertido` en la misma transacción, rollback si no es
  convertible), export PDF sin plantilla fiscal. Permisos `presupuesto.crear/emitir/anular`
  a ambos roles (25→28; Operador 14→17). UI: grupo **Punto de venta** del sidebar contiene
  ahora `Presupuestos` (decisión de producto), detrás del flag; `PresupuestosView`,
  `PresupuestoFormModal`, y `usePosSession.precargarDesdePresupuesto`. 25 tests de
  presupuesto + 2 de conversión + 5 renderer. **1206 verdes** (817 node + 389 renderer).

- `2026-07-21` — **Ajustes de UI de Presupuesto + fix POS, verificados en la app real:**
  (1) formulario: cliente por combobox con búsqueda por nombre/documento, producto por
  nombre/SKU (se corrigió un bug: `producto.list` es paginado `{items,total}` y el form lo
  trataba como array → no traía resultados), y **stock por línea** (dropdown + columna con
  ⚠ si stock < cantidad); (2) listado: default **Borrador + Emitido**, buscador por
  cliente/número, encabezados ordenables asc/desc, y **detalle al seleccionar la fila**
  (cualquier estado; en convertidos muestra la venta asociada y avisa si el total difiere);
  (3) **el POS ya no traga el error al confirmar**: muestra mensaje claro
  (`STOCK_INSUFICIENTE`, etc.) y avisa proactivamente al convertir si algún producto
  cotizado no tiene stock. Debate cerrado: presupuesto (cotización histórica, total
  congelado) vs venta (lo realmente vendido) pueden diferir legítimamente — es correcto,
  se hizo visible en el detalle. `obtenerInterno` suma `leftJoin` a `venta`.
  **1216 verdes** (817 node + 399 renderer).

- `2026-07-21` — **1.1.0 integrado a `origin/main`:** merge fast-forward de
  `feat/adr-046-presupuesto` → `main` y push. `origin/main` avanzó 30 commits (29 de
  Remitos ADR-045 + Presupuesto ADR-046). Ambas features detrás de flag (default `false`);
  `main` liberable. Ramas `feat/adr-045-remitos` y `feat/adr-046-presupuesto` quedan en el
  remoto como referencia.

- `2026-07-19` — **Bug de fondo detectado al verificar en la app real** (no lo agarraron
  los tests): `runSeed` corría solo dentro del guard de primer arranque, así que **todo
  permiso nuevo nunca llegaba a una instalación ya inicializada** — el módulo asociado
  quedaba invisible por RBAC aunque su flag estuviera encendido. Afectaba a Remitos y
  hubiera afectado a toda feature futura con permisos propios. Arreglado moviendo
  `runSeed(db)` fuera del guard (`startup.ts` §3): es idempotente y estrictamente
  aditivo. Verificado contra la BD de desarrollo real (instalación existente, 0 → 3
  permisos sin intervención manual). 4 tests nuevos en `startup.test.ts`.

  - `2026-07-21` — ADR-047 aceptado: agenda operativa (rutina/agenda_evento/aviso) + outbox de avisos con regla transaccional; grupo "Agenda" en sidebar. → siguiente: Lote 1 (schema + `aviso.emitir` + adapter `in_app` + scheduler/catch-up + UI base). Productores (caja/recepción/OC/bajo-mínimo) y adapter email, en lotes posteriores con su ADR de excepción.
  - `2026-07-21` — **ADR-047 Lote 1 implementado** (rama `feat/adr047-agenda-lote1`, encuadrado en **1.1.0** detrás de flag `agenda_habilitado`, default `false`). Migración `0026` (3 tablas + 9 params), motor de frecuencia propio, servicio `aviso.emitir` (INSERT en tx / envío fuera, best-effort), adapters `in_app` (impl) + `email`/`whatsapp` (stub), motor de rutinas lazy + catch-up, worker de reintentos con backoff, IPC `rutina/agenda/aviso`, y UI (eventos con zonas, bandeja de avisos, rutinas, campana). Verificado: app arranca y migra en BD real; suites completas en verde (**851 node + 415 renderer**). Fuera de Lote 1: productores de dominio, adapter email real, `.ics`, grilla mensual, read/unread.

- `2026-07-22` — **ADR-048 Agenga Operativa y Outbox de avisos Lote 2 aceptado**: productor "Cierre de caja" + adapter email fundido (excepción phase-gate R1). Agrega `usuario.email`, `aviso.severidad`, config SMTP (password en safeStorage). → siguiente: Lote 2 (adapter email + productor cierre). Productores restantes (recepción, OC, bajo-mínimo) en lotes posteriores.

- `2026-07-22` — **ADR-048 Lote 2 implementado** (rama `feat/adr048-agenda-lote2`, sale de
  `feat/adr047-agenda-lote1`). Migración `0027` (**solo** `aviso.severidad` + 7 parámetros:
  `arqueo_diferencia_alerta_centavos`=200000 ($2.000, configurable), `notif_cierre_destinatario`,
  y los 5 `smtp_*`). **`usuario.email` ya existía** desde la migración `0001` y ya era editable
  en Configuración → Usuarios: el ADR lo daba por faltante, no hizo falta migración ni UI.
  **Adapter email real** con `nodemailer` (dep nueva): `crearEmailAdapter(deps)` inyectable +
  instancia default que resuelve `db` con `import()` perezoso (no abre la BD real al importarse
  en tests); cuerpo texto plano, sin `.ics`; errores `SMTP_NO_CONFIGURADO`/`SMTP_SIN_CREDENCIAL`/
  `SMTP_SIN_DESTINATARIO` que el worker de reintentos de Lote 1 maneja. Contraseña SMTP en
  **safeStorage** (`seguridad/smtp-secret.ts`, archivo `userData/smtp-secret.bin`, fuera de la BD
  y del `.fbk` — el backup solo empaqueta `ferreteria.db`). **Productor cierre de caja**:
  `ipc/caja-cierre-aviso.ts` arma el `ComandoAviso` (payload snapshot congelado: fecha, turno,
  quién cerró, total vendido, N ventas, desglose por medio de pago, fondo inicial, esperado vs
  contado, diferencia) y `cajaCerrarHandler` lo emite **dentro de la transacción del cierre**
  (ADR-047 §6), despachando el envío best-effort afuera. Severidad `alerta` si
  `|diferencia|·100 > arqueo_diferencia_alerta_centavos` (Caja trabaja en pesos, el umbral en
  centavos: se convierte en el borde). **Extensión acordada con el PO:** el payload suma un
  bloque `bajo_minimo` (conteo + top 10 por faltante, **incluye stock 0** con mínimo definido);
  es solo informativo, **no** eleva la severidad. IPC `smtp:*` (getConfig sin exponer la
  contraseña, setConfig, setPassword, probar) + pantalla `/config/smtp` solo Supervisor.
  **1290 verdes** (872 node + 418 renderer).

- `2026-07-22` — **Bug latente encontrado al integrar el primer productor** (lo destapó el
  Lote 2, no lo agarraban los tests de Lote 1): `resolverDestinatarios` en `aviso-servicio.ts`
  comparaba el nombre de rol con `eq()` **case-sensitive**, pero el seed crea `'SUPERVISOR'`/
  `'OPERADOR'` en mayúsculas mientras los destinatarios configurados vienen en minúsculas
  (`notif_cierre_destinatario` = `{"tipo":"rol","rol":"supervisor"}`). Resultado: no resolvía
  el rol, devolvía cero destinatarios y **no se insertaba ningún aviso** — en producción el
  aviso de cierre nunca se hubiera generado. Arreglado con match `lower(nombre) = lower(?)`
  en un único punto, que cubre a todos los productores y rutinas. Los tests del productor de
  cierre son ahora la cobertura end-to-end de ese camino.

- `2026-07-22` — **Fix de infraestructura de tests**: `scripts/test-node.cjs` resolvía Electron
  con la ruta absoluta `packages/client/node_modules/electron`, inexistente bajo el
  `node-linker=hoisted` que declara el repo (Electron vive en el `node_modules` de la raíz), así
  que el runner del main rompía con `MODULE_NOT_FOUND`. Ahora usa
  `require.resolve('electron', { paths: [clientDir] })`, que camina hacia arriba — igual que ya
  hacía la resolución de `vitest` en la línea siguiente. Compatible con ambos layouts.
