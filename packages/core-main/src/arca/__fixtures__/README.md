# Respuestas de ARCA para los tests

- `grabado/`: respuestas reales de homologación. Ninguna trae token, sign ni datos de un contribuyente.
  Las cinco primeras son del 2026-12-22, sin certificado de ARCA:
  - `fedummy.xml`; `fault-cms-bad.xml` (un CMS que no es tal).
  - `fault-cert-untrusted.xml` y `fault-firma-invalida.xml`: nuestra firma con un certificado inventado, bien hecha y alterada.
  - `ultimo-error-600.xml`: `FECompUltimoAutorizado` con un token inventado. Trae `CbteNro` 0 junto al error.
  - Las del 2026-12-23 se obtuvieron con un certificado real: `login.xml`, `cae-*.xml`, `nota-credito-a.xml`, `consultar-*.xml`,
    `ultimo-autorizado.xml`, `puntos-venta-sin-datos.xml` y las tablas `tipos-*.xml` y `condiciones-iva.xml`. El token, la firma y el CUIT
    del emisor están reemplazados. `33693450239` es el CUIT público de ARCA, usado como comprador.
- `manual/`: armadas a partir de los ejemplos del manual v4.8 y del WSDL vigente (leído el 2026-12-22). **No son
  respuestas reales:** quedan para lo que homologación no contesta a pedido (avisos, `Errors` en un pedido de CAE, lista de puntos de venta).
  - `cae-aprobado.xml`: ejemplo 1. `cae-errores.xml`: ejemplo 3. `cae-rechazado.xml`: ejemplo 4.
  - `ultimo-autorizado.xml`, `consultar.xml`, `puntos-venta.xml`, `sin-datos.xml`, `cae-observado.xml`: forma del WSDL, datos inventados.
  - `login.xml`: forma de la especificación de WSAA 1.2.2, token y firma inventados.
