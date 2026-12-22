# Respuestas de ARCA para los tests

- `grabado/`: respuestas reales de homologación del 2026-12-22, obtenidas sin certificado de ARCA. Ninguna trae token, sign ni
  datos de un contribuyente.
  - `fedummy.xml`; `fault-cms-bad.xml` (un CMS que no es tal).
  - `fault-cert-untrusted.xml` y `fault-firma-invalida.xml`: nuestra firma con un certificado inventado, bien hecha y alterada.
  - `ultimo-error-600.xml`: `FECompUltimoAutorizado` con un token inventado. Trae `CbteNro` 0 junto al error.
- `manual/`: armadas a partir de los ejemplos del manual v4.8 y del WSDL vigente (leído el 2026-12-22). **No son
  respuestas reales:** el PR8 de R2 las reemplaza por grabaciones de homologación.
  - `cae-aprobado.xml`: ejemplo 1. `cae-errores.xml`: ejemplo 3. `cae-rechazado.xml`: ejemplo 4.
  - `ultimo-autorizado.xml`, `consultar.xml`, `puntos-venta.xml`, `sin-datos.xml`, `cae-observado.xml`: forma del WSDL, datos inventados.
  - `login.xml`: forma de la especificación de WSAA 1.2.2, token y firma inventados.
