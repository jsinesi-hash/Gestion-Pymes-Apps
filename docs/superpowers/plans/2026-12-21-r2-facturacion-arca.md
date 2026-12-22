# Plan: R2 — facturación electrónica con ARCA (WSAA + WSFEv1)

**ADR:** ADR-013 (cerrado: en cada caja) y ADR-162 (cómo se hace). **Referencia técnica:** [`docs/arca-referencia-wsaa-wsfe.md`](../../arca-referencia-wsaa-wsfe.md) ([REF]).
**Complejidad:** alta (8 PRs). **Estado:** aprobado el 2026-12-22 (se facturan todas las ventas, un certificado por caja, Retail `2.2.0` y Elaborados `2.1.0`).

## Qué se construye

Cada caja pide el CAE directo a ARCA, con su punto de venta y su certificado. Emite facturas, notas de crédito y notas de débito A, B y C. Vender nunca depende de ARCA: sin internet sale el ticket interno y la factura se pide sola cuando vuelve la conexión. Todo en `@core/*`, para Retail y Elaborados, detrás de `facturacion_arca_habilitada` (`parametros_sistema`, por terminal, default `false`).

**Fuera de esta versión:** CAEA, factura de crédito MiPyME (FCE), servicios (conceptos 2 y 3), moneda extranjera, percepciones y otros tributos, notas de crédito parciales, envío de la factura por mail.

## Avanzar sin CUIT ni certificado

No hay un CUIT de pruebas público para hablar directo con ARCA. Los PR1 a PR7 no lo necesitan:

- **Simulador local de ARCA** para tests y para usar la app: un servidor HTTP que atiende las mismas operaciones, lleva la numeración por punto de venta y tipo, y puede fallar a pedido (rechazo, observación, corte antes y después de autorizar, error 500, ticket ya vigente). Solo en desarrollo y tests; no entra al instalador.
- **Fixtures con origen declarado:** `manual/` (armados desde los ejemplos del manual y el WSDL) y `grabado/` (respuestas reales, sin token, sign ni certificado). Sin certificado ya se pueden grabar dos: `FEDummy` de homologación y el Fault `cms.bad` de WSAA, los dos obtenidos el 2026-12-21.
- **El ambiente `produccion` queda bloqueado en el código hasta el PR8.** Un simulador escrito por nosotros repite nuestros errores de lectura: no reemplaza a homologación.

Grabar las respuestas de homologación necesita **una persona con CUIT y clave fiscal** (vos cuando lo tengas, un cliente o su contador), que genera el certificado en WSASS. **HUECO:** si alcanza con un CUIL no lo dicen los manuales leídos.

## Patrones a seguir

| Tema | Referencia | Patrón |
|---|---|---|
| Secretos | `packages/core-main/src/correo/smtp-secret.ts` | `safeStorage` + archivo en `userData`, dependencias inyectadas, `SAFE_STORAGE_NO_DISPONIBLE` |
| Handlers y políticas | `packages/core-main/src/ipc/smtp.ts`, `packages/core-main/src/auth/politicas-core.ts:51` | `register…Handlers` + una política por canal (ADR-145) |
| DER con `node:crypto` | `packages/core-hub/src/certificado.ts` | Codificador ASN.1 propio; `@core/main` ya depende de `@core/hub` |
| Tareas de fondo | `packages/core-main/src/tareas.ts:63`, `apps/retail/src/main/index.ts:60` | `programarTareaSegura(…, { tipo: 'local', ejecutarAlInicio: true })` |
| Reintentos | tabla `aviso` (agenda) | `intentos`, `ultimo_error`, `proximo_intento_at` con espera creciente |
| Configuración | `packages/core-main/src/configuracion.ts:15` | `CLAVES_NEGOCIO_CORE` + siembra por migración **en las dos apps** |
| Tablas locales | `packages/core-db/src/__boundary__/registro-sync.ts:91` | `{ tipo: 'local' }` en el registro |
| Venta y anulación | `packages/core-main/src/venta/confirmar-venta.ts:213`, `anular-venta.ts` | Transacción síncrona; nada asíncrono adentro |
| Tests con base | `*.db.test.ts` con `packages/core-main/scripts/test-node.cjs` | Esquema generado desde Drizzle, `setupCoreDb`, `loginAsAdmin` |
| Pantalla de configuración | `packages/core-ui/src/views/config/ConfigSmtp.tsx`; rutas, `nav.tsx`/`navRetail.tsx` y crumbs de cada app | Ruta + NAV + breadcrumb en las dos apps |

## Diseño

### Datos (migraciones aditivas; Retail desde `0064`, Elaborados desde `0023`)

- **`comprobante` suma columnas nullable:** `cbte_tipo` (código de ARCA), `ambiente`, `doc_tipo`, `doc_numero`, `receptor_nombre`, `receptor_domicilio`, `condicion_iva_receptor`, `importe_no_gravado_centavos`, `importe_exento_centavos`, `observaciones_arca`, `motivo`. `tipo` no cambia: la letra de una nota sale de `cbte_tipo`.
- **`comprobante_iva`** (sincroniza, solo inserción): `comprobante_id`, `alicuota_id`, `base_centavos`, `importe_centavos`.
- **`comprobante_envio`** (local de la terminal, no sincroniza): `comprobante_id`, `numero_enviado`, `enviado_en`, `intentos`, `proximo_intento_at`, `ultimo_error`. Es el estado de la cola.
- **`venta_detalle.impuesto_tipo`** en cada app (nullable, snapshot): hoy se guarda solo la alícuota, y un 0 no distingue 0 %, exento y no gravado, que ARCA pide por separado.
- **Configuración del negocio:** CUIT, razón social, domicilio comercial, condición frente al IVA, ingresos brutos, inicio de actividades, monto para identificar al consumidor final. **De la terminal:** flag, punto de venta, ambiente.
- `venta.comprobante_id` sigue apuntando al ticket interno. Las facturas y notas se buscan por `comprobante.venta_id` (N por venta).

### Importes (`@ferreteria/shared`, funciones puras)

- Parten de los subtotales de línea, prorratean el descuento global y el ajuste de redondeo, y agrupan por alícuota **sin perder centavos**: netos + IVA + exento + no gravado = `venta.total_centavos`, exacto.
- Clase C: sin desglose de IVA; `ImpNeto` = total.
- Es una función nueva. `ivaPorAlicuota` sigue como está para el ticket interno.
- Letra: emisor Responsable Inscripto → A si el receptor es Responsable Inscripto o Monotributo, B si es Consumidor Final o Exento; emisor Monotributo o Exento → C.

### Emisión: ningún comprobante se pide dos veces

1. `confirmarVenta` inserta, en su transacción, la factura `pendiente_cae` sin número. La venta queda confirmada.
2. Fuera de la transacción, un **emisor único por terminal** (cola en serie, un pedido a la vez) toma los pendientes propios (`origin_id` = esta terminal) en orden.
3. Pide `FECompUltimoAutorizado`. **Guarda el número en `comprobante_envio` antes de mandar** `FECAESolicitar`.
4. Según el resultado:
   - **Aprobado:** guarda número, CAE, vencimiento y observaciones; pasa a `autorizado`.
   - **Rechazado:** pasa a `rechazado` con el motivo de ARCA; se corrige y se vuelve a pedir desde la pantalla.
   - **Error 500, 501 o 502, o sin conexión antes de mandar:** se reintenta con espera creciente.
   - **Sin respuesta después de mandar:** resultado desconocido. Se consulta `FECompConsultar` con el número guardado y se compara receptor, importe y fecha. Si es el nuestro, se recupera el CAE; si no existe, se vuelve a pedir.
5. **Base restaurada de un backup:** si el último número de ARCA es mayor que el último guardado acá, la emisión se frena hasta conciliar esos números con `FECompConsultar`. Sin esto, un backup viejo podría facturar dos veces la misma venta.
6. **Fecha:** la del día en que se pide el CAE. ARCA acepta hasta 5 días de diferencia y no deja volver atrás respecto del último comprobante; con la fecha de la venta, un pendiente viejo quedaría rechazado para siempre.

Al cobrar, la app espera el CAE unos segundos (8 por defecto). Si llega, imprime la factura; si no, sale el ticket interno con la leyenda «Factura pendiente». El Fault de WSAA tardó 10 segundos en la prueba, así que el ticket de acceso se renueva por adelantado en la tarea de fondo, no en el mostrador.

### Anulación y notas

- **La nota de crédito la emite siempre la caja que emitió la factura.** Es la única que escribe esas filas, así que dos cajas no pueden duplicarla. Si se anula desde otra caja (modo compartido), la nota sale cuando la de origen sincroniza.
- Al anular una venta:
  - factura **autorizada** → nota de crédito por el total, asociada a la factura (`CbtesAsoc`, obligatorio por `10197`);
  - **pendiente y nunca enviada** → `anulado`, sin pasar por ARCA;
  - **resultado desconocido** → primero se resuelve; si había quedado autorizada, sale la nota de crédito.
- **Nota de débito:** desde el detalle de una factura autorizada, con importe, alícuota y motivo; pide autorización. En cuenta corriente suma un cargo (`nota_debito`, que ya existe en el libro); al contado, un ingreso de caja.
- La regla actual de anular solo con la caja de origen abierta no cambia.

### Seguridad

- Certificado, clave y ticket de acceso, cada uno en su archivo local cifrado con `safeStorage`. Nunca en la base, el repo, los backups ni los logs; los errores se registran sin token, sign ni XML completo.
- La clave se genera en la PC y solo sale el CSR. También se puede importar un par existente. Los cargás vos.
- Permisos nuevos en el núcleo: `comprobante.emitir` (los dos roles) y `comprobante.nota_debito` (solo Supervisor). La configuración usa `config.fiscal`.

## PRs

Cada uno sale con el flag en `false`, la suite completa en serie, la app abierta con `GESTION_USER_DATA_DIR`, `Estado.md` y ADR-Log al día, y **sin mergear hasta tu OK**.

### PR1 — Datos e importes
- **Archivos:** `packages/core-db/src/schema/ventas.ts`, `registro-sync.ts`; migraciones y `claves-negocio.ts` de las dos apps; `packages/core-main/src/configuracion.ts`; `packages/shared/src/fiscal/` (letra, importes, documento, códigos).
- **Tests:** importes con descuento global, redondeo, tres alícuotas, exento y no gravado, más un barrido de carritos al azar donde la suma tiene que cerrar exacta; matriz de letras; barandas B2, B3, B5 y migraciones aditivas; sync con una caja de la versión anterior.
- **Sin efecto visible.**

### PR2 — Cliente de ARCA y simulador
- **Archivos:** `packages/core-hub/src/der.ts` (se extrae de `certificado.ts`, sin cambiar su comportamiento); `packages/core-main/src/arca/` (`cms.ts`, `xml.ts`, `soap.ts`, `wsaa.ts`, `wsfe.ts`, `errores.ts`, `tipos.ts` con la interfaz `ClienteArca`, `simulador/`).
- **Tests:** el CMS se verifica con la clave pública y, si OpenSSL está en el equipo, con `openssl cms -verify`; cada operación contra fixtures; cada código de error con su clasificación; tiempos de espera; un solo ticket por ventana; ningún secreto en los mensajes de error.
- **Dependencias nuevas:** ninguna.

### PR3 — Configuración fiscal
- **Archivos:** `packages/core-main/src/arca/secretos.ts`, `ipc/arca.ts`, políticas, `coreCanales.ts`, `packages/core-ui/src/views/config/ConfigFacturacion.tsx`; ruta, NAV y breadcrumb en las dos apps.
- **Qué hace:** datos del emisor; punto de venta; generar clave y CSR; cargar el certificado (controla que sea par de la clave, el CUIT y el vencimiento); probar la conexión (`FEDummy` y, con certificado, ticket y puntos de venta); avisar antes de que venza.
- **En la app:** llegar por el menú, generar el CSR y leerlo con OpenSSL; conexión contra el simulador.

### PR4 — Emitir la factura al vender
- **Del PR3:** el interruptor de `facturacion_arca_habilitada` en la pantalla de Facturación ARCA, que exige datos, punto de venta y certificado completos.
- **Archivos:** `packages/core-main/src/arca/emisor.ts`, `conciliar.ts`; `confirmar-venta.ts`; tarea `arca-pendientes` en el `index.ts` de cada app; POS y detalle de venta de las dos apps, con un contador de pendientes.
- **Tests:** cada resultado de «Emisión»; corte en cada paso (antes de guardar el número, después de guardarlo, después de mandar, antes de guardar el CAE) y reinicio; dos ventas a la vez; base restaurada; con el flag apagado, la venta queda idéntica a hoy.
- **En la app:** vender con el simulador, cortarlo, vender, reactivarlo y ver llegar el CAE.

### PR5 — Factura impresa
- **Empieza por cerrar un HUECO:** contenido obligatorio, formato del QR y leyendas al consumidor final, con fuente oficial, en [REF].
- **Archivos:** `ComprobantePayload` (`packages/shared/src/comprobante.ts`) y un `facturaHtml.ts` junto a `ticketHtml.ts`; rollo y A4. El QR usa `qrcode`, que Retail ya tiene; el paquete del núcleo que lo use lo declara editando el lockfile a mano.
- **En homologación imprime «SIN VALIDEZ FISCAL».**

### PR6 — Notas de crédito y débito
- **Archivos:** `anular-venta.ts`, `packages/core-main/src/arca/notas.ts`, `AnulacionModal.tsx`, modal nuevo de nota de débito, permisos y sus tests de conteo.
- **Tests:** los tres casos de anulación, anulación desde otra caja, cuenta corriente y caja de la nota de débito, ninguna nota duplicada al reintentar.

### PR7 — Pantalla de comprobantes
- **Qué hace:** listado con filtros por estado, tipo y fecha; reimprimir; volver a pedir un rechazado; facturar una venta que quedó sin factura; indicador en la barra superior con los pendientes y los días que llevan.
- **Archivos:** vista en `@core/ui`, NAV de las dos apps, exportación a CSV.

### PR8 — Homologación real, producción y versiones (**bloqueado: necesita el certificado**)
- Sesión manual: ticket, tablas de referencia, los nueve tipos de comprobante, un rechazo, una observación y un corte. Se graban las respuestas y reemplazan a los fixtures `manual/`.
- Se cierran los huecos de [REF] §8 que dependen de una llamada autenticada.
- Se habilita el ambiente `produccion`. La primera factura real la emitís vos, con tu certificado.
- Changelog y versiones: Retail `2.2.0` y Elaborados `2.1.0` (a confirmar).

**Dependencias:** PR1 → PR2 → PR3 → PR4 → PR5, PR6 y PR7 (independientes entre sí) → PR8.

## Validación

```bash
pnpm -r build
pnpm -r --workspace-concurrency=1 --no-bail run test   # en segundo plano
```

La suite no le pega a ARCA: un test falla si el cliente intenta salir a un host que no sea local.

## Riesgos

| Riesgo | Nivel | Qué se hace |
|---|:---:|---|
| Sin certificado, el simulador confirma nuestras propias lecturas equivocadas | Alto | Producción bloqueada hasta el PR8; fixtures con su origen; conseguir el certificado cuanto antes, no al final |
| Factura duplicada tras un corte o un backup | Alto | Número guardado antes de mandar, consulta antes de reenviar, conciliación con el último de ARCA |
| Importes que no cierran al centavo | Medio | Funciones puras, barrido de carritos, total de la venta como única referencia |
| Venta demorada por ARCA | Medio | Espera con tope y factura pendiente |
| Pendientes que se acumulan sin que nadie lo note | Medio | Contador en el PR4, indicador con antigüedad en el PR7 |
| Dos cajas con el mismo punto de venta por error | Medio | Al configurarlo, se rechaza uno que ya aparezca en comprobantes de otra caja |
| Una regla fiscal mal interpretada | Medio | La lista de abajo la valida un contador |

## A confirmar

**Decidís vos al aprobar** (entre paréntesis, lo que asume el plan):
1. Qué ventas se facturan (todas, automáticamente, con el flag encendido; alternativa: que el cajero elija en cada venta).
2. Una clave y un certificado por caja (sí).
3. Versiones Retail `2.2.0` y Elaborados `2.1.0` (sí).

**Lo valida un contador antes del PR8:**
1. El recargo de tarjeta hoy no forma parte de `venta.total`. El plan factura el total de la venta, sin el recargo. Si corresponde facturarlo, cambia el cálculo de importes del PR1: conviene preguntarlo primero.
2. Fechar la factura el día en que se obtiene el CAE cuando la venta fue antes.
3. Entregar el ticket interno mientras la factura está pendiente.
4. El monto desde el que hay que identificar al consumidor final.

## Aceptación

- [ ] Una venta en cada app sale con CAE de homologación, y también su nota de crédito y de débito, en A, B y C.
- [ ] Cortar la red en cualquier paso no duplica ni pierde un comprobante.
- [ ] Con el flag apagado, nada cambia respecto de Retail 2.1.0 y Elaborados 2.0.0.
- [ ] Ningún secreto en la base, los backups, los logs ni el repo.
- [ ] Huecos de [REF] §8 cerrados o aceptados por escrito.
