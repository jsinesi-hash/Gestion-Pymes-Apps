export interface NotasVersion {
  titulo: string;
  notas: string[];
}

/**
 * Changelog bundled: viaja dentro de la app y se muestra al reabrir tras actualizar.
 * La clave DEBE coincidir exactamente con `app.getVersion()` del build (ver package.json).
 * Al preparar un release nuevo, agregar acá la entrada de esa versión.
 */
export const CHANGELOG: Record<string, NotasVersion> = {
  '2.2.0': {
    titulo: 'Novedades de la versión 2.2.0',
    notas: [
      'Facturación electrónica con ARCA: cada caja pide el CAE de sus facturas A, B o C al vender. Sin internet la venta se cobra igual con ticket interno y la factura sale sola después.',
      'Al anular una venta facturada sale su nota de crédito. Un Supervisor también puede emitir notas de débito desde el detalle de la venta.',
      'Impresión de facturas y notas con su código QR, en rollo de 80 mm o en hoja A4.',
      'Pantalla de Comprobantes: buscar, exportar, volver a pedir los rechazados y facturar ventas que quedaron sin factura.',
      'Viene apagada. Se configura en Sistema → Facturación ARCA, con un certificado y un punto de venta por caja, y tiene un ambiente de pruebas. Si hay varias cajas, conviene actualizarlas todas antes de encenderla.',
      'Backups con contraseña: se define en Sistema → Backup/Restore y desde ahí todos los backups salen cifrados. Da un código de rescate para anotar: sin la contraseña ni el código, esos backups no se pueden abrir.',
      'Arqueo de caja: el efectivo esperado ya no suma de más cuando una venta tiene vuelto. Conviene actualizar con la caja cerrada: un turno que ya estaba abierto cierra con la diferencia de las ventas con vuelto cargadas antes de actualizar.',
    ],
  },
  '2.1.0': {
    titulo: 'Novedades de la versión 2.1.0',
    notas: [
      'Servidor en internet: en vez de una PC del local, las cajas pueden sincronizar con un servidor en la nube. Sirve para negocios sin una PC fija que haga de servidor o con cajas fuera del local.',
      'Para emparejar una caja con la nube se usa la dirección completa que te dan (por ejemplo https://servidor:7443/n/mi-negocio); en la red local sigue alcanzando con la IP o el nombre de la PC.',
      'Un negocio que ya trabaja con el servidor del local puede pasarse a la nube sin perder datos.',
    ],
  },
  '2.0.0': {
    titulo: 'Novedades de la versión 2.0.0',
    notas: [
      'Caja compartida: todas las cajas del local pueden trabajar sobre un mismo turno, que abre y cierra una sola persona; el esperado del arqueo suma lo de todas.',
      'Al cerrar la caja compartida, avisa qué cajas no se comunican con el servidor. Si después llega un movimiento de una caja que estuvo sin conexión, queda en ese turno y el Supervisor recibe un aviso.',
      'Configuración → Sincronización → Conflictos: el Supervisor ve las ediciones que chocaron entre cajas, compara las dos versiones y puede recuperar la que se perdió.',
      'Si dos cajas dan de alta algo con el mismo código o nombre, la pantalla de conflictos dice qué cambiar o permite descartar el alta repetida.',
      'En la barra de arriba, cada caja muestra su estado con el servidor: al día, cambios sin subir, sin conexión, conflictos para revisar o que hay que actualizarla.',
      'El servidor hace una copia de seguridad de sus datos todos los días y guarda las últimas dos semanas.',
      'Si el servidor se restaura desde una copia, cada caja lo detecta al conectarse, le reenvía lo que tiene y sigue trabajando.',
      'Entrar con el mismo usuario en dos cajas ya no genera conflictos.',
    ],
  },
  '2.0.0-beta': {
    titulo: 'Novedades de la versión 2.0.0 (beta)',
    notas: [
      'Varias cajas con los mismos datos: una PC del local hace de servidor y las demás cajas comparten productos, stock, clientes y ventas con ella.',
      'Si se corta la red, cada caja sigue vendiendo; al volver la conexión se ponen al día solas.',
      'Configuración → Sincronización: emparejar la caja con el servidor (confirmando la huella del certificado) y ver el estado de la conexión.',
      '«Servidor en esta PC»: instala el servidor para que arranque con la PC y genera los códigos para emparejar cada caja.',
      'Si dos cajas venden a la vez lo último que quedaba y el stock queda negativo, avisa una sola vez, y ese producto no se vende hasta corregirlo.',
      'Cada caja da de alta productos con sus propios códigos, sin repetirse entre cajas.',
      'Versión de prueba: conviene usarla primero en un local con una sola caja de respaldo.',
    ],
  },
  '1.2.0': {
    titulo: 'Novedades de la versión 1.2.0',
    notas: [
      'Roles y permisos editables: el Supervisor decide qué puede hacer cada rol, y los cambios se mantienen al actualizar.',
      'Las autorizaciones en el momento (anular, cambiar precio, cerrar caja con diferencia, vender sobre el límite) las da quien tenga ese permiso.',
      'El Operador puede ver y recibir órdenes de compra.',
      'Recuperación de contraseña por mail con código de un solo uso; la contraseña vence cada 30 días.',
      'Más seguridad al ingresar: bloqueo temporal tras varios intentos fallidos, que se levanta si el Supervisor restablece la clave.',
      'Registro de errores del sistema visible para el Supervisor en Backup, y backups firmados para detectar archivos alterados.',
      'El ticket lista todos los medios de pago de la venta.',
      'Ventanas más consistentes: se cierran con Escape y se pueden operar con el teclado.',
    ],
  },
  '1.1.1': {
    titulo: 'Novedades de la versión 1.1.1',
    notas: [
      'Nueva pantalla de Roles y permisos (matriz de consulta).',
      'Modo Oscuro con mejor contraste y legibilidad.',
      'Nuevas tipografías y set ampliado de fuentes.',
      'Costos de proveedor: matcheo global y sugerencias al importar.',
      'Exportación disponible en más listados.',
      'Detalle de lote integrado al hub de precios.',
      'Corrección del acceso directo al finalizar la instalación.',
    ],
  },
  '1.1.0': {
    titulo: 'Novedades de la versión 1.1.0',
    notas: [
      'Remitos: emisión, conformación y anulación de remitos de entrega.',
      'Presupuestos: creación, emisión y conversión a venta.',
      'Agenda y avisos operativos.',
      'Búsqueda mejorada: coincidencia por similitud, sinónimos y sustitutos.',
      'Personalización de apariencia: temas, acentos y modos de la app.',
      'Pantalla de inicio con favoritos y navegación renovada.',
      'Mejoras de carga de productos, costos de proveedor y localización.',
      'Aviso de actualización al iniciar sesión como Supervisor.',
    ],
  },
};

export function obtenerNotas(version: string): NotasVersion | null {
  return CHANGELOG[version] ?? null;
}
