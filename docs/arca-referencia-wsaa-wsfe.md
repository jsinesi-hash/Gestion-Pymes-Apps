# Referencia ARCA: WSAA + WSFEv1 (R2, facturación electrónica)

> Documento de referencia para R2. Arma el paso a paso de la integración directa con ARCA
> replicando lo que hace la librería `@afipsdk/afip.js` en su última versión que hablaba directo con
> ARCA, contrastado con los manuales oficiales. **Si la librería y el manual no coinciden, manda el
> manual.** Lo que no tiene respuesta clara en ninguna de las dos fuentes figura como **HUECO**.
>
> Fecha: 2026-12-21. No es un ADR: la ubicación (en cada caja) la decide ADR-013 y el diseño, ADR-162.
> Plan: [`superpowers/plans/2026-12-21-r2-facturacion-arca.md`](superpowers/plans/2026-12-21-r2-facturacion-arca.md).

## 0. Fuentes

| Clave | Fuente | Versión |
|-------|--------|---------|
| **[LIB]** | `github.com/AfipSDK/afip.js`, tag `v0.7.3`, commit `26a74741184ee9b49ed09a850ff3bb4b55ef3c2f` (2021-12-18). Licencia MIT, «Copyright (c) 2019 Afip SDK». | 0.7.3 |
| **[LIB-1.3]** | Misma librería, `master` (commit `2c8854b`), versión publicada 1.3.0. Solo para mostrar cómo funciona hoy. | 1.3.0 |
| **[WSAA-ET]** | ARCA, *Especificación Técnica del WebService de Autenticación y Autorización* (`/ws/WSAA/Especificacion_Tecnica_WSAA_1.2.2.pdf`). | 1.2.2 |
| **[WSAA-MD]** | ARCA, *WSAA Manual del Desarrollador* (`/ws/WSAA/WSAAmanualDev.pdf`). | Publicación 20.2.19 |
| **[WSASS]** | ARCA, *Manual del Usuario del WSASS* (`/ws/WSASS/WSASS_manual.pdf`). | Publicación 19.10.1 |
| **[CERT-PROD]** | ARCA, *¿Cómo obtener el Certificado Digital para entorno de producción?* y *¿Cómo asociar el Certificado Digital a un WSN?* (`/ws/WSAA/wsaa_obtener_certificado_produccion.pdf`, `/ws/WSAA/wsaa_asociar_certificado_a_wsn_produccion.pdf`). | s/n |
| **[FE]** | ARCA, *Manual para el desarrollador — Facturación Electrónica RG 4291 — Proyecto FE v4.8* (`/ws/documentacion/manuales/manual-desarrollador-ARCA-COMPG.pdf`), revisión del 01/12/2026. La página oficial `ws-factura-electronica.asp` también lista la V. 4.8. | 4.8 |
| **[SDK-DOCS]** | `afipsdk.com/docs/web-services/…` (tutoriales de certificados, errores frecuentes, guías de facturación). Fuente secundaria; se usa solo donde ARCA no dice nada. | leído 2026-12-21 |

Las citas a [FE] usan el título de la sección; el PDF no numera las secciones de forma estable y la
paginación cambia entre versiones.

---

## 1. ¿afip.js habla directo con ARCA?

**Hoy no.** Desde la `v1.0.0` (2023-12-17) la librería es un cliente HTTP de los servidores de Afip SDK:

- `Afip.prototype.createAdminClient` arma un cliente `axios` contra `https://app.afipsdk.com/api/` y
  manda el `access_token` como `Authorization: Bearer …` ([LIB-1.3] `src/Afip.js:105-141`).
- El ticket de acceso **no se pide a ARCA**: `GetServiceTA` hace `POST v1/afip/auth` con el CUIT, el
  entorno y, si están cargados, **el certificado y la clave privada** ([LIB-1.3] `src/Afip.js:152-176`).
- Toda llamada SOAP (`executeRequest`) es un `POST v1/afip/requests` con método, parámetros, URL y WSDL
  ([LIB-1.3] `src/Class/AfipWebService.js:113-130`). La única dependencia es `axios` ([LIB-1.3]
  `package.json`).
- El `access_token` identifica la cuenta en Afip SDK, que cobra por plan (gratis: 1 CUIT y 20
  comprobantes por mes; [SDK-DOCS] `/pricing`).

Usarla así significaría mandar la clave privada del comercio a un tercero. Queda descartado.

**Última versión directa.** La historia de `package.json` y `src/Afip.js`:

| Tag | Fecha | Dependencias | Directo con ARCA | Llamadas a terceros |
|-----|-------|--------------|------------------|---------------------|
| `v0.6.3` | 2019-12-18 | `node-forge`, `soap`, `xml2js` | Sí | No |
| **`v0.7.3`** | **2021-12-18** | `node-forge`, `soap`, `xml2js` | **Sí** | **No** |
| `v0.7.4` | 2022-11-29 | + `mixpanel` | Sí | Telemetría a Mixpanel en cada llamada (incluye el tipo de comprobante) |
| `v0.7.11` – `v0.8.1` | 2023 | + `axios` | Sí | Mixpanel y, **en producción**, `POST app.afipsdk.com/api/v1/sdk-events`; si ese servidor responde con error, la llamada **falla** ([LIB v0.8.1] `src/Afip.js:325-349`) |
| `v1.0.0` → `v1.3.0` | 2023-12 → hoy | `axios` | **No** | Todo pasa por Afip SDK |

**Referencia elegida: `v0.7.3`**, la última sin ninguna llamada a terceros. Su flujo de WSAA y WSFE es,
en sustancia, el mismo que el de `v0.8.1` (el diff de `src/Afip.js` entre ambas solo agrega telemetría,
el cliente de Afip SDK y un arreglo en `RegisterInscriptionProof`).

**Licencia.** MIT. Reescribimos con nuestras convenciones (TypeScript, `@core/main`, errores de dominio,
centavos); no se copia código. Si algún fragmento quedara casi textual, lleva el aviso
`Copyright (c) 2019 Afip SDK` y el texto de la licencia MIT en el encabezado del archivo.

---

## 2. Certificado y clave

### 2.1 Clave privada y CSR

| Paso | Comando | Fuente |
|------|---------|--------|
| Clave RSA de 2048 bits | `openssl genrsa -out MiClavePrivada.key 2048` | [WSASS] §4.1 |
| CSR | `openssl req -new -key MiClavePrivada.key -subj "/C=AR/O=Empresa/CN=Sistema/serialNumber=CUIT nnnnnnnnnnn" -out MiPedidoCSR.csr` | [WSASS] §4.2 |

- `serialNumber` lleva la palabra `CUIT`, un espacio y los 11 dígitos sin guiones ([WSASS] §4.2;
  [WSAA-ET] «Requerimientos de los certificados»).
- Campos obligatorios del DN: `commonName` (nombre del sistema o de la unidad responsable),
  `serialNumber`, `organizationName` (nombre de la persona jurídica), `countryName` ([WSAA-ET]).
- [SDK-DOCS] agrega `-traditional` a `genrsa` (formato PKCS#1) y que el CN admite solo letras y
  números. Ninguna de las dos cosas está en el manual de ARCA; la segunda la tomamos como
  recomendación prudente.
- [LIB] no genera la clave ni el CSR: espera dos archivos PEM (`cert` y `key`) en `Afip_res/` ([LIB]
  `src/Afip.js:93-105`, README «Siguiente paso»).

**Para nosotros:** la clave se genera en la PC del comercio y no sale de ahí. Podemos generarla con
`node:crypto` (`generateKeyPairSync('rsa', { modulusLength: 2048 })`) y armar el CSR (PKCS#10) en DER,
igual que el certificado autofirmado del hub (ADR-158, corrección de §3). Así el usuario no instala
OpenSSL. Es una opción para el plan, no una decisión.

### 2.2 Homologación (testing): WSASS

1. **Adherir el servicio WSASS** desde el *Administrador de Relaciones de Clave Fiscal*. No es
   delegable: se entra con la clave fiscal de una **persona física** ([WSASS] «Introducción»).
2. **Nuevo Certificado:** «Nombre simbólico del DN» (alias), CUIT (fija, la del usuario conectado) y el
   CSR en PKCS#10 → «Crear DN y Obtener Certificado». Devuelve el certificado X.509 en PEM ([WSASS] §5).
   El DN queda como `SERIALNUMBER=CUIT n, CN=<alias>` por diseño. Los certificados no se pueden borrar.
3. **Crear Autorización a Servicio:** alias, «CUIT representado» (la persona física o la empresa que
   factura) y el servicio, `wsfe` ([WSASS] §6, «Crear Autorización a Servicio»; [WSAA-MD] §10.4).

### 2.3 Producción

1. Clave fiscal **nivel 3** ([CERT-PROD] obtener, intro).
2. Servicio *Administración de Certificados Digitales*; si no aparece, habilitarlo desde el
   *Administrador de Relaciones de Clave Fiscal* («Nueva Relación») ([CERT-PROD] paso 2).
3. Elegir el contribuyente, «Agregar alias», subir el CSR, «Agregar alias»; después «Ver» y descargar el
   certificado ([CERT-PROD] pasos 3 a 6).
4. **Asociar el certificado al servicio** «Facturación Electrónica» (`wsfe`) desde el *Administrador de
   Relaciones* → «Nueva Relación» → buscar el WSN → representante → «Confirmar» ([CERT-PROD] asociar;
   [FE] «Autenticación»).
5. **Punto de venta para web services:** hay que darlo de alta en ARCA. El error `11002` dice que el
   punto de venta no está habilitado para el web service ([SDK-DOCS] errores frecuentes; [FE] historial
   2.10 da de alta el 11002). **HUECO:** ni [FE] ni los PDF de certificados describen el trámite de alta
   del punto de venta (nombre exacto del servicio y del sistema a elegir).

### 2.4 Certificados de un ambiente en el otro

Un certificado de homologación no sirve en producción ni al revés: da «Certificado no emitido por AC de
confianza» o «Computador no autorizado a acceder a los servicios de AFIP» ([WSAA-MD] §10.2 y §10.3).

### 2.5 Vigencia del certificado

**HUECO.** Ningún manual leído dice cuánto dura un certificado de producción ni de homologación. Hay que
leerlo del propio certificado (`notAfter`) y avisar antes de que venza.

---

## 3. WSAA: ticket de acceso

### 3.1 TRA (`loginTicketRequest`)

Esquema ([WSAA-ET] «Generación del documento del TRA»):

```xml
<loginTicketRequest version="1.0">
  <header>
    <source>…</source>             <!-- opcional -->
    <destination>…</destination>   <!-- opcional -->
    <uniqueId>…</uniqueId>         <!-- entero de 32 bits sin signo -->
    <generationTime>…</generationTime>
    <expirationTime>…</expirationTime>
  </header>
  <service>wsfe</service>
</loginTicketRequest>
```

- `generationTime`: hasta 24 horas antes del pedido. `expirationTime`: hasta 24 horas después
  ([WSAA-ET]).
- **No incluir `source` ni `destination`**: es la recomendación del FAQ para evitar errores si cambian los
  DN ([WSAA-MD] §10.5).
- Formato de fecha válido: `2018-01-29T13:52:57.467-03:00` ([WSAA-MD] §10.10). Se recomienda restar
  unos minutos a `generationTime` por desfasaje de reloj ([WSAA-MD] §10.9). El reloj tiene que estar
  sincronizado por NTP (`time.afip.gov.ar`) y en GMT-3 ([WSAA-ET] «Fecha y hora de los CEE»; [WSAA-MD]
  §10.7).
- `service` para facturación: `wsfe` ([FE] «Autenticación»).
- [LIB] `src/Afip.js:183-192`: `uniqueId` = segundos Unix, `generationTime` = ahora − 10 min,
  `expirationTime` = ahora + 10 min, ambos con `toISOString()` (UTC, sufijo `Z`), sin `source` ni
  `destination`. Coincide con el manual.

### 3.2 Firma CMS (PKCS#7 SignedData)

- [WSAA-ET] «Generación del TRA»: CMS `SignedData` con el TRA adentro y la firma «utilizando SHA1+RSA»;
  después Base64. El flujo principal dice que el CMS incluye el TRA, la firma y el certificado X.509.
- [WSAA-MD] §5 usa `openssl cms -sign -in TRA.xml -signer cert.pem -inkey key.key -nodetach -outform PEM`,
  es decir: contenido **adjunto** (`-nodetach`), certificado incluido y el algoritmo por defecto de
  OpenSSL. El CMS de ejemplo del manual declara SHA-256 como algoritmo de digest (OID
  `2.16.840.1.101.3.4.2.1`, visible al decodificar el Base64 publicado).
- [LIB] `src/Afip.js:208-229`: `node-forge`, `pkcs7.createSignedData()`, contenido = TRA en UTF-8,
  certificado agregado, firmante con **SHA-256** y atributos firmados `contentType` (data),
  `messageDigest` y `signingTime`; salida DER en Base64.
- **Conclusión:** SHA-256 funciona en la práctica (lo usan la librería y el ejemplo del propio manual de
  ARCA); la especificación 1.2.2 todavía menciona SHA1. Usamos SHA-256. **Confirmado el 2026-12-22** en homologación con un
  certificado inventado: con la firma bien hecha WSAA responde `cms.cert.untrusted`, y alterada, `cms.sign.invalid`. Lo que se manda a `loginCms` es el Base64 del DER, sin las líneas
  `-----BEGIN CMS-----` ([WSAA-MD] §9, notas).

### 3.3 `loginCms`

| Ambiente | URL | Fuente |
|----------|-----|--------|
| Homologación | `https://wsaahomo.afip.gov.ar/ws/services/LoginCms` | [WSAA-ET] WSDL; [LIB] `src/Afip.js:112` |
| Producción | `https://wsaa.afip.gov.ar/ws/services/LoginCms` | [WSAA-ET] WSDL; [LIB] `src/Afip.js:109` |
| WSDL | la misma URL con `?WSDL` | [WSAA-MD] §6 y §10.1 |

- SOAP 1.1, `document/literal`, `soapAction=""`; operación `loginCms` con un único parámetro `in0`
  (string, el CMS en Base64); responde `loginCmsReturn` (string con el XML del TA) ([WSAA-ET] WSDL).
- [WSAA-MD] §10.1 publica también `wsaahomo.arca.gov.ar` y `wsaa.arca.gov.ar`. **HUECO:** no está claro
  si los dominios `.arca.gov.ar` ya son los preferidos o un alias; [FE] y [WSAA-ET] siguen usando
  `afip.gov.ar`. Usamos los de [WSAA-ET] y lo dejamos configurable.
- Respuesta `loginTicketResponse`: `header` (`source`, `destination`, `uniqueId`, `generationTime`,
  `expirationTime`) y `credentials` (`token`, `sign`) ([WSAA-ET] «Extracción y validación del TA»).
- [LIB] usa el paquete `soap` con el WSDL guardado en `Afip_res/wsaa.wsdl` y parsea `loginCmsReturn` con
  `xml2js` ([LIB] `src/Afip.js:7-14`, `231-244`).

### 3.4 Vida del ticket y reutilización

- El TA dura **12 horas**; hay que usarlo mientras sea válido antes de pedir otro ([WSAA-ET]; [FE]
  «Autenticación»).
- Pedir otro TA para el mismo servicio estando vigente el anterior da `coe.alreadyAuthenticated` («El CEE
  ya posee un TA valido…»). La ventana preventiva es de **10 minutos en homologación y 2 en producción**,
  y ARCA puede cambiarla sin aviso ([WSAA-MD] §10.6).
- [LIB] `src/Afip.js:128-170` (`GetServiceTA`): guarda el TA en `TA-<CUIT>-<servicio>[-production].json`
  dentro de la carpeta de recursos; lo reutiliza si vence en más de 10 minutos (`Date.now() + 600000 <
  expirationTime`, línea 143); si no, pide uno nuevo y vuelve a leer el archivo (un solo reintento).
  [LIB] `src/Afip.js:247-258` escribe el archivo en texto plano.

**Para nosotros:** el TA no va a la base sincronizable (regla del proyecto). Va en un archivo local de
la terminal cifrado con `safeStorage`, como la contraseña SMTP (ADR-048 §6, `correo/smtp-secret.ts`), o
solo en memoria más ese archivo. Si se pierde, se pide otro, respetando la ventana de §3.4: un reinicio
de la app dentro de esos minutos no debería quedarse sin poder facturar. Ese es el motivo para
persistirlo.

### 3.5 Errores de WSAA

Se devuelven como SOAP Fault con código y descripción ([WSAA-ET] «Envío del TRA al WSAA»):

| Código | Significado | ¿Reintentar? |
|--------|-------------|--------------|
| `coe.notAuthorized` | Certificado no autorizado para el servicio | No: falta la relación en ARCA |
| `coe.alreadyAuthenticated` | Ya hay un TA vigente | No: usar el guardado; si se perdió, esperar la ventana |
| `cms.bad`, `cms.bad.base64`, `cms.cert.notFound`, `cms.sign.invalid` | CMS mal armado o firma inválida | No: error de desarrollo o de certificado |
| `cms.cert.expired`, `cms.cert.invalid`, `cms.cert.untrusted` | Certificado vencido, inválido o de otro ambiente | No |
| `xml.bad`, `xml.source.invalid`, `xml.destination.invalid`, `xml.version.notSupported` | TRA mal formado | No |
| `xml.generationTime.invalid`, `xml.expirationTime.expired`, `xml.expirationTime.invalid` | Fechas del TRA fuera de rango (reloj) | No hasta corregir el reloj |
| `wsn.unavailable`, `wsaa.unavailable`, `wsaa.internalError` | Servicio caído o error interno | **Sí**, pero no antes de 60 segundos |
| `wsn.notFound` | Servicio inexistente | No |

Regla de [WSAA-ET]: ante un código que no sea `wsaa.*` ni `wsn.unavailable`, **no pedir más TA** hasta
resolver la causa; para los demás, no pedir otro TA durante 60 segundos.

[LIB] no distingue ningún caso: envuelve cualquier falla en `Error('Error getting Token Autorization …')`
([LIB] `src/Afip.js:164-166`).

---

## 4. WSFEv1

### 4.1 URLs

| Ambiente | Servicio | WSDL |
|----------|----------|------|
| Homologación | `https://wswhomo.afip.gov.ar/wsfev1/service.asmx` | `…/service.asmx?WSDL` |
| Producción | `https://servicios1.afip.gov.ar/wsfev1/service.asmx` | `…/service.asmx?WSDL` |

Fuente: [FE] «Dirección URL»; coincide con [LIB] `src/Class/ElectronicBilling.js:10-16`. [LIB] usa SOAP
1.2 (`soapV12: true`, `forceSoap12Headers`, [LIB] `src/Class/ElectronicBilling.js:11` y
`src/Class/AfipWebService.js:132-139`); el WSDL publica bindings SOAP 1.1 y 1.2 ([LIB]
`src/Afip_res/wsfe.wsdl:1451-1454`). Namespace de los mensajes: `http://ar.gov.afip.dif.FEV1/` ([FE]
ejemplos).

### 4.2 Autenticación por operación

Todas las operaciones salvo `FEDummy` llevan `<Auth><Token/><Sign/><Cuit/></Auth>`; `Cuit` es el CUIT
representado (el del comercio) ([FE] «Autenticación» y mensajes de solicitud; [LIB]
`src/Class/ElectronicBilling.js:296-311`).

### 4.3 Operaciones que necesitamos

| Operación | Para qué | [LIB] | [FE] |
|-----------|----------|-------|------|
| `FEDummy` | Estado de `AppServer`, `DbServer`, `AuthServer`; sin `Auth` | `getServerStatus`, l. 254-256 | «Método Dummy…» |
| `FECompUltimoAutorizado` | Último número autorizado por `PtoVta` + `CbteTipo` | `getLastVoucher`, l. 34-41 | «Recuperador de último valor…» |
| `FECAESolicitar` | Pedir CAE | `createVoucher`, l. 61-109 | «Método de autorización… por CAE» |
| `FECompConsultar` | Recuperar un comprobante ya autorizado (y su CAE) | `getVoucherInfo`, l. 151-164 | «Método para consultar Comprobantes Emitidos…» |
| `FECompTotXRequest` | Máximo de registros por pedido | — | «Recuperador de cantidad máxima…» |
| `FEParamGetPtosVenta` | Puntos de venta habilitados para web services | `getSalesPoints`, l. 172-174 | «Recuperador de los puntos de venta…» |
| `FEParamGetTiposCbte`, `…TiposDoc`, `…TiposIva`, `…TiposMonedas`, `…TiposConcepto`, `…TiposOpcional`, `…TiposTributos` | Tablas de referencia | l. 182-244 | «Recuperador de valores referenciales…» |
| `FEParamGetCondicionIvaReceptor` | Códigos de condición frente al IVA del receptor (RG 5616) | — (posterior a 0.7.3) | «Método para consultar… condición frente al IVA» |
| `FEParamGetCotizacion` | Cotización de moneda | — | «Recuperador de cotización de moneda» |

`createNextVoucher` de [LIB] (l. 124-136) es `FECompUltimoAutorizado` + 1 y después `FECAESolicitar`.
Con dos emisores sobre el mismo punto de venta y tipo, los dos leen el mismo último número y uno recibe
`10016`. Es la razón técnica de fondo para ADR-013 (ver el documento de opciones).

### 4.4 `FECAESolicitar`: estructura

`FeCAEReq` = `FeCabReq` (`CantReg`, `PtoVta`, `CbteTipo`) + `FeDetReq` con uno o más
`FECAEDetRequest`. [LIB] arma eso y envuelve los arrays en sus elementos contenedores
(`Iva → AlicIva`, `CbtesAsoc → CbteAsoc`, `Tributos → Tributo`, `Opcionales → Opcional`,
`Compradores → Comprador`) ([LIB] `src/Class/ElectronicBilling.js:62-92`).

Campos de `FECAEDetRequest` ([FE] «Mensaje de solicitud» de FECAESolicitar):

| Campo | Oblig. | Regla |
|-------|:------:|-------|
| `Concepto` | S | 1 productos, 2 servicios, 3 ambos. Para comercio: 1. La app lo deduce de las líneas (ADR-163). |
| `DocTipo`, `DocNro` | S | 80 = CUIT, 96 = DNI, 99 = sin identificar (con `DocNro` 0). Clase A: `DocTipo` 80 (`10013`). |
| `CbteDesde`, `CbteHasta` | S | 1 a 99999999. En A y C deben ser iguales (`10012`). `CbteDesde` = último autorizado + 1 para ese punto de venta y tipo. |
| `CbteFch` | N | `yyyymmdd`. Concepto 1: entre N−5 y N+5 días, sin exceder el mes; concepto 2/3: N±10. Tiene que ser ≥ la fecha del último comprobante del mismo punto de venta y tipo (`10016`). Si falta, toma la fecha de proceso. Notas de crédito/débito: hasta N−5 y ≥ la fecha del comprobante asociado. |
| `ImpTotal` | S | = `ImpTotConc` + `ImpOpEx` + `ImpNeto` + `ImpIVA` + `ImpTrib`. |
| `ImpTotConc` | S | No gravado. En C, 0. |
| `ImpNeto` | S | Neto gravado. **En C es el subtotal.** |
| `ImpOpEx` | S | Exento. En C, 0. |
| `ImpIVA` | S | Suma del array `Iva`. En C, 0. |
| `ImpTrib` | S | Suma del array `Tributos` (0 si no hay). |
| `FchServDesde`, `FchServHasta`, `FchVtoPago` | N | Solo concepto 2/3. |
| `MonId`, `MonCotiz` | S / N | `PES` y cotización 1 (`10039`). |
| `CanMisMonExt` | N | Con `PES`, no se informa o va `N` (`10241`). |
| `CondicionIVAReceptorId` (va después de `CanMisMonExt` y antes de `CbtesAsoc`, WSDL vigente leído el 2026-12-22) | **S (RG 5616)** | El manual lo lista como N, pero el código `10246` rechaza si falta, y el historial 4.0 dice que es opcional desde el 6/4/2025 «hasta tanto entre en vigencia su obligatoriedad». Valores por clase en la tabla de §4.6. |
| `CbtesAsoc` | N | Ver §4.5. |
| `Tributos` | N | Obligatorio si `ImpTrib` > 0 (`10024`). |
| `Iva` (`AlicIva`: `Id`, `BaseImp`, `Importe`) | N | **No se informa en C.** Un registro por alícuota, sin repetir `Id` (`10022`). Si `ImpIVA` = 0 en A/B, solo con `Id` 3 (0 %). |
| `Opcionales`, `Compradores`, `PeriodoAsoc`, `Actividades` | N | No aplican a la primera versión (regímenes especiales). |

**Tolerancia de redondeo** ([FE] `10023`, `10029` y «Margen de error»): error relativo ≤ 0,01 % o error
absoluto ≤ 0,01 × cantidad de alícuotas (o de tributos). Criterio de redondeo de ARCA: *Round Half
Even*. Importes `Double(13+2)`.

**Para nosotros:** ARCA pide netos e IVA por alícuota con dos decimales; nuestros precios llevan IVA
incluido y están en centavos. `ivaPorAlicuota` (`packages/shared/src/comprobante.ts`) redondea por grupo
y hoy es «informativo» (±1 centavo contra la venta). Para factura A/B tiene que dar exactamente
`ImpTotal` = suma de netos + IVA, dentro de la tolerancia. Va en el plan con TDD.

**Códigos de comprobante** (devueltos por `FEParamGetTiposCbte`; los de uso común): 1 Factura A, 2 Nota
de débito A, 3 Nota de crédito A, 6/7/8 lo mismo en B, 11/12/13 en C. **Alícuotas** (`FEParamGetTiposIva`):
3 = 0 %, 4 = 10,5 %, 5 = 21 %, 6 = 27 %, 8 = 5 %, 9 = 2,5 %. **HUECO parcial:** estos valores salen de las
tablas de referencia, que [FE] no reproduce en el texto; hay que verificarlos contra
`FEParamGetTiposCbte`/`FEParamGetTiposIva` en homologación y grabar esas respuestas para los tests.

### 4.5 Notas de crédito y débito: comprobantes asociados

`CbtesAsoc` → `CbteAsoc`: `Tipo` (S), `PtoVta` (S), `Nro` (S), `Cuit` (N), `CbteFch` (N) ([FE] «CbtesAsoc»).
Combinaciones válidas (`10040`): las notas 2/3 asocian 1, 2, 3 (entre otros); 7/8 asocian 6, 7, 8; 12/13
asocian 11, 12, 13. **Es obligatorio** en toda nota de crédito o débito informar al menos un comprobante
asociado o, en su lugar, un período (`PeriodoAsoc`) ([FE] `10197`). Mandamos siempre el comprobante: una
nota nuestra corrige una factura concreta.

### 4.6 Condición frente al IVA del receptor (RG 5616)

Tabla de [FE] «Condición Frente al IVA del receptor» (qué códigos acepta cada clase):

| Código | Descripción | A | B | C |
|-------:|-------------|:-:|:-:|:-:|
| 1 | IVA Responsable Inscripto | ✔ | | ✔* |
| 4 | IVA Sujeto Exento | | ✔ | ✔ |
| 5 | Consumidor Final | | ✔ | ✔ |
| 6 | Responsable Monotributo | ✔ | | ✔* |
| 7 | Sujeto No Categorizado | | ✔ | ✔ |
| 8 / 9 | Proveedor / Cliente del Exterior | | ✔ | ✔ |
| 10 | IVA Liberado – Ley 19.640 | | ✔ | ✔ |
| 13 | Monotributista Social | ✔ | | ✔* |
| 15 | IVA No Alcanzado | | ✔ | ✔ |
| 16 | Monotributo Trabajador Independiente Promovido | ✔ | | ✔* |

\* La tabla impresa alinea mal las columnas en la extracción de texto: las marcas de C para 1, 6, 13 y 16
caen bajo la columna «49 – Bienes usados». **HUECO:** confirmar con `FEParamGetCondicionIvaReceptor`
(parámetro opcional `ClaseCmp` en el WSDL vigente; `Cmp_Clase` es el campo de la respuesta: A, B, C, ALEY o 49; `10244`) en homologación.

Nuestro `cliente.condicion_fiscal` tiene cuatro valores (RI, Monotributo, Consumidor Final, Exento): se
mapean a 1, 6, 5 y 4. Los demás códigos no tienen equivalente en el esquema actual.

### 4.7 Factura B a consumidor final sin identificar

`DocTipo` 99 con `DocNro` 0 se acepta mientras `ImpTotal` sea menor que el monto «resultante según RG
4444»; por encima hay que identificar al comprador (`10014`, `10015`). El monto no está en
[FE] y cambia por resolución: es un parámetro configurable. Vigente: **$10.000.000** desde el 1/7/2026
(RG 1415, Anexo II, inciso d, según la RG 5866; ver §4.12). A validar con un contador.

### 4.8 Respuesta, errores, observaciones y eventos

- `FeCabResp.Resultado` y `FEDetResponse.Resultado`: **A** aprobado, **R** rechazado, **P** parcial
  (lote con algunos rechazados) ([FE] ejemplos, `<Resultado>P</Resultado> A=APROBADO, R=RECHAZADO…`).
- Aprobado: `CAE` (14 caracteres) y `CAEFchVto` (`yyyymmdd`).
- **Validaciones excluyentes** → rechazo; **no excluyentes** → aprobado **con** `Observaciones`
  (`Obs` con `Code`/`Msg`) ([FE] introducción de FECAESolicitar). Una observación no es un rechazo.
- `Errors` (`Err` con `Code`/`Msg`): error del pedido o de infraestructura. Códigos de infraestructura
  ([FE] «Tratamiento de errores»): 500 error interno de aplicación, 501 error interno de base de datos,
  502 error de base de datos del autorizador (transacción activa), 600 token y firma no se corresponden,
  601 CUIT representada no incluida en el token, 602 no existen datos.
- `Events` (`Evt`): avisos informativos de ARCA ([FE] «Tratamiento de eventos»).
- [LIB] `src/Class/ElectronicBilling.js:323-341` (`_checkErrors`): si `Resultado` ≠ `A` y hay
  observaciones, las trata como error; si hay `Errors`, lanza el primero como `Error("(code) msg")`.
  **Defecto:** el constructor de `Error` ignora el segundo argumento, así que `err.code` queda
  indefinido y el `catch` de `getVoucherInfo` que busca `err.code === 602` nunca se cumple
  (l. 160-161). Se corrigió recién en 1.x con `AfipWebServiceError` ([LIB-1.3]
  `src/Class/AfipWebServiceError.js`). Además se pierden los `Events` y las observaciones de un
  aprobado.

### 4.9 Qué reintentar y qué es rechazo

| Situación | Clasificación | Qué hacer | Fuente |
|-----------|---------------|-----------|--------|
| `Resultado` A (con o sin observaciones) | Autorizado | Guardar CAE, vencimiento y observaciones | [FE] |
| `Resultado` R por validación excluyente (p. ej. `10016`, `10242`, `10246`) | Rechazo | No reintentar igual: corregir datos; queda `rechazado` | [FE] |
| `Errors` 500, 501, 502 | Transitorio | Reintentar con espera | [FE] «Tratamiento de errores» |
| `Errors` 600, 601 | Autenticación | Renovar el TA (respetando §3.4) y reintentar una vez | [FE]; [WSAA-MD] |
| Timeout / sin respuesta | **Desconocido** | **No reenviar a ciegas.** Consultar `FECompUltimoAutorizado` y `FECompConsultar` del número que se pidió: si existe, recuperar su CAE; si no, reenviar | [FE] «Operatoria ante errores», *Operatoria con errores de comunicación* |
| `10016` justo después de un timeout | Probable comprobante ya autorizado | Igual que el caso anterior | [FE] (misma sección) |

[LIB] no implementa nada de esto: no tiene timeouts ni recuperación.

### 4.10 Lotes

Un pedido puede llevar varios comprobantes; el máximo sale de `FECompTotXRequest`. Si uno falla, los que
siguen quedan sin procesar por la correlatividad ([FE] «Operatoria ante errores»). Para un POS mandamos
de a uno (`CantReg` = 1).

### 4.11 CAEA (código anticipado)

- Se pide por quincena (`Periodo` `AAAAMM`, `Orden` 1 o 2), desde 5 días corridos antes del inicio de la
  quincena hasta su último día ([FE] «Método de obtención de CAEA»).
- **Desde la RG 5782/2025 (versión 4.6 del manual, 01/08/2026) el CAEA es solo para contingencias:**
  los puntos de venta CAEA pasan a ser de contingencia, tienen que estar en un domicilio que también
  tenga un punto de venta CAE (o controlador fiscal de nueva tecnología) como modalidad principal, y
  `CbteFchHsGen` (fecha y hora de generación) es obligatorio al informar ([FE] historial 4.6; `15016`,
  `15017`, `15018`).
- Los comprobantes emitidos con CAEA se informan con `FECAEARegInformativo`, uno por solicitud; las
  quincenas sin uso, con `FECAEASinMovimientoInformar` ([FE]). Adeudar 2 quincenas seguidas o 4
  alternadas genera la observación `15014`.
- **HUECO:** el plazo para informar los comprobantes de cada CAEA no está en [FE] (lo fija la RG). Hay
  que leerlo de la resolución antes de diseñar el CAEA.
- [LIB] `v0.7.3` no tiene CAEA; [LIB-1.3] agrega solo pedir y consultar (`createCAEA`, `getCAEA`).

---

### 4.12 Comprobante impreso

Fuentes: [RG 1415](https://www.argentina.gob.ar/normativa/nacional/norma-81316/actualizacion) (Anexo II y art. 15),
[RG 4291](https://biblioteca.afip.gob.ar/dcp/REAG01004291_2018_08_02) (art. 15),
[RG 4892](https://www.argentina.gob.ar/normativa/nacional/norma-345661/texto) y su
[especificación del QR](https://www.afip.gob.ar/fe/qr/documentos/QRespecificaciones.pdf),
[RG 5003](https://biblioteca.afip.gob.ar/dcp/REAG01005003_2021_05_31),
[RG 5614](https://biblioteca.afip.gob.ar/dcp/REAG09005614_2024_12_12) y
[RG 5866](https://biblioteca.afip.gob.ar/dcp/REAG09005866_2026_06_26).

- **Emisor:** razón social, domicilio comercial, CUIT, condición frente al IVA, número de Ingresos Brutos o condición de no
  contribuyente, inicio de actividades.
- **Comprobante:** letra y código, «ORIGINAL», punto de venta (5 dígitos) y número (8), fecha de emisión, «C.A.E. N°» y
  «Fecha Vto.:» (letra de 12 puntos o más).
- **Comprador:** inscripto, exento o monotributista: nombre, domicilio, CUIT y condición. Consumidor final: «A CONSUMIDOR
  FINAL», con sus datos desde el monto de §4.7.
- **Operación:** descripción, cantidad, precio unitario, importe, todo concepto que cambie el total y condición de venta.
- **IVA:** en A se discrimina por alícuota. En B, «Régimen de Transparencia Fiscal al Consumidor (Ley 27.743)» con «IVA
  Contenido» y «Otros Impuestos Nacionales Indirectos». En C no se discrimina.
- **A a un monotributista:** leyenda del crédito fiscal de la Ley 27.618 (RG 1415 art. 15).
- **Rollo:** admitido siguiendo el modelo Tique-Factura, con el CAE al pie; el título es «TRANSPARENCIA FISCAL».
- **QR:** `https://www.arca.gob.ar/fe/qr/?p=` + JSON en base64, versión 1: `ver`, `fecha`, `cuit`, `ptoVta`, `tipoCmp`, `nroCmp`,
  `importe`, `moneda`, `ctz`, `tipoDocRec` y `nroDocRec` (si corresponde), `tipoCodAut` (`E` = CAE), `codAut`. No reemplaza a los
  datos impresos.

## 5. Dependencias: SOAP, XML y firma

[LIB] usa tres ([LIB] `package.json`):

| Para qué | [LIB] | Alternativa liviana | Evaluación |
|----------|-------|---------------------|------------|
| SOAP | `soap` (genera el cliente desde el WSDL; arrastra muchas dependencias) | **Sobres armados a mano** + `fetch`/`node:https` | Son ~10 operaciones con esquemas fijos. Un sobre por operación es texto chico y fácil de testear contra respuestas grabadas. No hace falta leer el WSDL en tiempo de ejecución. |
| XML de respuesta | `xml2js` | (a) un lector XML mínimo propio; (b) `fast-xml-parser` (JS puro, sin dependencias) | Las respuestas de ARCA son XML simple (sin atributos relevantes ni mezcla de texto). (a) evita instalar; (b) es más robusto ante entidades y CDATA. |
| Firma CMS | `node-forge` (JS puro, grande) | **CMS armado en DER con `node:crypto`** | `node:crypto` firma (`sign('sha256', …)`) pero no arma el `SignedData`. Armar la estructura ASN.1 son unas 150 líneas, con el mismo enfoque que el certificado del hub (ADR-158, corrección de §3: X.509 en DER sin `selfsigned`). Alternativas: `pkijs` + `asn1js` (más pesadas) o `node-forge` (lo que usa la librería). |

**Propuesta (a confirmar en el plan):** cero dependencias nuevas: sobres SOAP a mano, CMS en DER con
`node:crypto` y un lector XML mínimo; los tests validan el CMS (estructura ASN.1, digest de los atributos
firmados y verificación de la firma con la clave pública del certificado) y el parseo contra respuestas
grabadas. Motivo: en este monorepo instalar paquetes ya rompió `node_modules` (linker hoisted,
ADR-134/158). Si el lector XML propio resulta frágil, `fast-xml-parser` es la salida con menos costo, con
el lockfile editado a mano.

**TLS: verificado el 2026-12-21.** `FEDummy` respondió OK en homologación y en producción, y WSAA de
homologación respondió un Fault `cms.bad` a un CMS inválido, desde Node 22 (OpenSSL 3.5) y desde el
Electron 32 del proyecto. No se probó WSAA de producción. `FEDummy` tardó menos de medio segundo; el
Fault de WSAA, unos 10 segundos: el tiempo de espera de WSAA tiene que ser más largo que el de WSFE.

---

## 6. Probar en homologación

- **Sin certificado propio no se puede hablar directo con ARCA.** WSASS exige clave fiscal de persona
  física y genera certificados para esa CUIT ([WSASS] «Introducción», §5). ARCA no publica ningún CUIT ni
  certificado de prueba ([WSAA-MD] §4; páginas `entorno-prueba.asp` y `certificados.asp`).
- Afip SDK ofrece probar sin certificado con el CUIT `20409378472` en `environment: dev`, pero **solo a
  través de sus servidores** ([SDK-DOCS] «invocar web service»): no sirve para nosotros.
- Lo que hace falta: una persona con CUIT y clave fiscal (el usuario todavía no tiene CUIT;
  puede ser un cliente o su contador), adherir WSASS, generar clave + CSR,
  crear el certificado y autorizarlo para `wsfe` representando a ese CUIT.
- **Punto de venta en homologación.** [SDK-DOCS] dice que en testing no existen puntos de venta y que
  «siempre se usa 1». **HUECO:** ARCA no lo dice en los documentos leídos. Lo verificamos con
  `FEParamGetPtosVenta` y un `FECAESolicitar` real.
- Consultas: aspectos funcionales de homologación a `wsfev1@arca.gov.ar`; certificados y accesos a
  `soporte-ws-testing@arca.gob.ar` ([FE] «Canales de atención»; [WSASS]).

**Respuestas grabadas para la suite.** Con el certificado de homologación, una sesión manual graba los
sobres de ida y vuelta de `loginCms`, `FEDummy`, `FECompUltimoAutorizado`, `FECAESolicitar` (aprobado,
aprobado con observaciones, rechazado), `FECompConsultar`, los `FEParamGet*` y un SOAP Fault de WSAA. Se
guardan como fixtures **sin token, sign ni certificado reales** (se reemplazan por marcadores). La
suite nunca le pega a ARCA.

### 6.1 Lo que se comprobó con certificado propio (2026-12-23)

Con un certificado de WSASS sacado con el CUIL de una persona, negocio configurado como Responsable Inscripto:

- **WSASS:** alcanza un CUIL con clave fiscal. Un alias que ya existe no se crea otra vez: se usa «Agregar Certificado a Alias».
  Sin la autorización a `wsfe`, WSAA contesta `coe.notAuthorized`.
- **Ticket:** dura 12 horas. Se pudo pedir otro a los pocos minutos de tener uno vigente.
- **Los nueve comprobantes** (factura, nota de débito y nota de crédito en A, B y C), aprobados. Homologación no controla la
  condición del emisor: el mismo CUIT emitió A, B y C. **En producción sí puede controlarla.**
- **Punto de venta:** `FEParamGetPtosVenta` contesta `602`, sin datos, y aun así el 1 y el 2 autorizan. No sirve para probar el
  alta de un punto de venta, que se ve recién en producción.
- **Observación `10217`** en clase A («El crédito fiscal discriminado…»): viene con el CAE, el comprobante es válido.
- **`10016`** sale tanto por el número como por una fecha anterior a la del último comprobante.
- **Rechazo de A a un consumidor final:** `10013`, `10015` y `10243` juntos, en `Observaciones` y no en `Errors`.
- **Corte después de autorizar:** el número pedido figura en `FECompConsultar` y el emisor recupera ese CAE sin pedir otro.

Las respuestas están en `packages/core-main/src/arca/__fixtures__/grabado/`.

## 7. Pasar a producción

1. Certificado de producción con la clave fiscal nivel 3 del titular (§2.3), una clave por caja
   (ADR-013).
2. Asociarlo al servicio Facturación Electrónica.
3. Dar de alta el punto de venta para web services (HUECO §2.3.5) y ver que aparezca en
   `FEParamGetPtosVenta`.
4. Configurar CUIT, punto de venta y ambiente `produccion` en la app; cargar certificado y clave
   (`safeStorage`, nunca en la base ni en el repo).
5. Primer `FEDummy` y `FECompUltimoAutorizado` en producción antes de habilitar el flag.

## 8. Resumen de huecos

1. Vigencia de los certificados (§2.5).
2. Trámite exacto de alta del punto de venta para web services (§2.3).
3. Dominios `afip.gov.ar` vs `arca.gov.ar` (§3.3).
4. ~~SHA-256 vs el «SHA1+RSA» de la especificación 1.2.2~~: cerrado, WSAA acepta SHA-256 (§3.2).
5. ~~Códigos de comprobante y alícuotas~~: cerrado, coinciden con `FEParamGetTiposCbte` y `FEParamGetTiposIva` (§6.1).
6. ~~Obligatoriedad de `CbtesAsoc`~~: cerrado, es obligatorio (§4.5).
7. ~~Columna C de la tabla de condición IVA~~: cerrado con `FEParamGetCondicionIvaReceptor`: las 11 condiciones valen en C (§6.1).
8. ~~Monto de la RG 4444~~: $10.000.000 (§4.7); homologación rechaza con `10015` una B sin identificar desde ese importe.
9. Plazo para informar comprobantes CAEA (§4.11).
10. ~~TLS con OpenSSL 3~~: cerrado, funciona (§5).
11. ~~Punto de venta en homologación~~: cerrado, acepta cualquiera sin alta previa (§6.1).
12. ~~Contenido del comprobante impreso, QR y leyendas~~: cerrado (§4.12), salvo el modelo gráfico de Tique-Factura de la
    RG 3561: no se encontró su anexo.
13. ~~Si para WSASS alcanza un CUIL~~: cerrado, alcanza, y homologación autoriza comprobantes con él (§6.1).
