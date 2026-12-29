// ERR-2 (ADR-077): traductor de errores conocidos → mensaje humano y accionable.
// Los errores llegan desde el main a través del bridge IPC y suelen traer el texto crudo
// de SQLite (p. ej. "UNIQUE constraint failed: producto.gtin_barcode"), a veces envuelto
// por Electron ("Error invoking remote method '…': Error: …"). Este módulo es puro y
// testeable con vitest/jsdom, sin Electron.
import { mensajePasswordDebil, type MotivoPasswordDebil } from '@ferreteria/shared';

/** Acción opcional que un error puede ofrecer (p. ej. abrir el registro en conflicto). */
export type AccionError = { etiqueta: string; tipo: string; payload?: unknown };

export type ErrorTraducido = { mensaje: string; accion?: AccionError; campo?: string };

function textoDe(e: unknown): string {
  if (e == null) return '';
  if (typeof e === 'string') return e;
  if (e instanceof Error) return e.message;
  if (typeof e === 'object' && 'message' in e && typeof (e as { message: unknown }).message === 'string') {
    return (e as { message: string }).message;
  }
  return String(e);
}

// Formatea centavos (INTEGER) a pesos "$1.500,00". Los montos de dominio viajan en centavos.
function pesos(centavosStr: string): string {
  const n = Number(centavosStr);
  if (!Number.isFinite(n)) return centavosStr;
  return (n / 100).toLocaleString('es-AR', { style: 'currency', currency: 'ARS' });
}

// El main envuelve el string real; extrae el último "Código:args" del texto (posible envoltura
// del bridge "Error invoking remote method '…': Error: CÓDIGO:arg").
function ultimoSegmentoError(texto: string): string {
  const m = texto.match(/.*Error:\s*([^]*)$/);
  return (m ? m[1] : texto).trim();
}

type Formateador = (args: string[]) => ErrorTraducido;
const msg = (m: string): Formateador => () => ({ mensaje: m });

// Vocabulario cerrado de detalles de ValidationError → mensaje humano.
function detalleValidacion(detalle: string, args: string[]): string {
  switch (detalle) {
    case 'REQUERIDO': case 'VACIO': return 'Este campo es obligatorio.';
    case 'TIPO': return 'El valor tiene un formato inválido.';
    case 'MIN': return `Ingresá un valor mayor o igual a ${args[0]}.`;
    case 'MAX': return `El valor no puede superar ${args[0]}.`;
    case 'RANGO': return `Ingresá un valor entre ${args[0]} y ${args[1]}.`;
    case 'ENUM': return 'El valor elegido no es válido.';
    case 'NO_ENTERO': return 'Ingresá un número entero.';
    case 'CUIT': return 'Ese CUIT no es válido. Revisá los números.';
    case 'ALFANUMERICO': return 'Usá solo letras y números, sin espacios ni acentos.';
    case 'POSITIVO': return 'Ingresá un valor mayor que cero.';
    case 'NEGATIVO': return 'El valor no puede ser negativo.';
    default: return 'El valor ingresado no es válido.';
  }
}

const turnosPorVenir = (n?: string) => (n === '1' ? '1 turno por venir' : `${n ?? 'varios'} turnos por venir`);
const MOTIVOS_TURNO: Record<string, string> = {
  feriado: 'es feriado',
  fuera_de_horario: 'queda fuera del horario del empleado',
  ausente: 'el empleado está ausente',
  empleado_ocupado: 'el empleado ya tiene otro turno a esa hora',
  recurso_ocupado: 'el lugar o equipo ya está ocupado',
};
const DIAS_HORARIO = ['domingo', 'lunes', 'martes', 'miércoles', 'jueves', 'viernes', 'sábado'];

// Catálogo de códigos de dominio (inventario §4 del spec). Clave = primer segmento antes de ':'.
const CODIGOS: Record<string, Formateador> = {
  // Transversales
  UNAUTHENTICATED: msg('Tu sesión expiró. Volvé a iniciar sesión.'),
  FORBIDDEN: msg('No tenés permiso para hacer esta acción.'),
  NOT_FOUND: msg('No se encontró el registro. Puede que haya sido eliminado.'),
  NO_CHANGE: msg('No hay cambios para guardar.'),
  FACTOR_INVALIDO: msg('La presentación de un producto no coincide con la cargada. Volvé a agregarlo al carrito.'),
  PRESENTACION_INVALIDA: msg('La presentación de un producto ya no está disponible. Volvé a agregarlo al carrito.'),
  RESTORE_SWAP_FALLIDO: msg('No se pudo aplicar la restauración. Tus datos originales no se modificaron; la aplicación se reiniciará en unos segundos.'),
  RESTORE_ROLLBACK_FALLIDO: msg('La restauración falló y no se pudo volver atrás automáticamente. NO reinicies la aplicación: avisá a soporte. La base original quedó guardada junto a la carpeta de datos con la extensión .pre-restore.bak.'),
  RESTORE_RUTA_BD: msg('No se pudo determinar el archivo de la base de datos. Avisá a soporte.'),
  RESTORE_LOCAL_NO_DISPONIBLE_EN_DISTRIBUIDO: msg('Esta terminal sincroniza con un hub: para restaurarla, volvé a bajar la base desde Configuración → Sincronización.'),
  DEMO_VACIAR_NO_DISPONIBLE_EN_DISTRIBUIDO: msg('En una terminal que sincroniza no se puede quitar el catálogo demo: daría de baja filas en todas las terminales.'),
  // Sincronización (F2 PR4)
  URL_HUB_INVALIDA: msg('La dirección del hub no es válida. En la red local, escribí la IP o el nombre de la PC del hub (por ejemplo 192.168.0.10); en la nube, la dirección completa que te dieron (por ejemplo https://servidor:7443/n/mi-negocio).'),
  HUB_INALCANZABLE: msg('No se pudo conectar con el hub. Revisá que esté encendido, en la misma red, y la dirección.'),
  TIEMPO_AGOTADO: msg('El hub no respondió a tiempo. Revisá la red y volvé a intentar.'),
  HUB_SIN_CERTIFICADO: msg('El hub no presentó un certificado. Revisá la dirección.'),
  HUELLA_DISTINTA: msg('El certificado del hub no es el que confirmaste. No se emparejó: verificá que la dirección sea la del hub.'),
  CODIGO_USADO: msg('Ese código ya se usó. Generá uno nuevo en el hub.'),
  CODIGO_VENCIDO: msg('El código venció (dura 15 minutos). Generá uno nuevo en el hub.'),
  DEMASIADOS_INTENTOS: msg('Demasiados intentos fallidos. Esperá unos minutos y generá un código nuevo.'),
  HUB_NO_AUTORIZADO: msg('El hub no reconoce a esta terminal (pudo haber sido revocada). Desemparejala y volvé a emparejarla.'),
  VERSION_INCOMPATIBLE: msg('El hub y esta terminal tienen versiones distintas. Actualizá primero el hub y después las terminales.'),
  TERMINAL_YA_EMPAREJADA: msg('Esta terminal ya está emparejada con un hub.'),
  TERMINAL_NO_EMPAREJADA: msg('Esta terminal no está emparejada con ningún hub.'),
  HUB_NO_VACIO: msg('El hub ya tiene datos de otra terminal. Generá un código nuevo y volvé a emparejar: esta terminal va a bajar la base del hub.'),
  INTEGRIDAD_SALDOS: msg('Hay saldos (stock, costo o cuenta corriente) que no coinciden con sus movimientos. Avisá a soporte antes de subir esta base al hub.'),
  CAMBIOS_SIN_SUBIR: (args) => ({ mensaje: `Hay ${args[0]?.trim() ?? 'algunos'} cambios de esta terminal que todavía no subieron al hub y se perderían. Conectá la terminal y sincronizá, o confirmá para seguir igual.` }),
  // Conflictos de sincronización (F3, ADR-159)
  CONFLICTO_INEXISTENTE: msg('Ese conflicto ya no existe en el hub. Actualizá la lista.'),
  CONFLICTO_YA_RESUELTO: msg('Ese conflicto ya lo resolvió alguien desde otra caja. Actualizá la lista.'),
  RESOLUCION_NO_VALIDA: msg('Ese conflicto no se puede resolver así.'),
  CONFLICTO_NO_RECUPERABLE: msg('La versión perdida no se puede recuperar desde esta caja (tiene datos que esta versión no conoce). Marcalo como revisado y corregí a mano.'),
  CONFLICTO_FILA_INEXISTENTE: msg('La fila del conflicto no está en esta caja. Sincronizá y volvé a intentar.'),
  CONFLICTO_NO_DESCARTABLE: msg('Esta alta no se puede descartar desde acá: corregila a mano en su pantalla (otro nombre o código).'),
  CONFLICTO_DE_OTRA_CAJA: msg('Esa alta está solo en la caja que la dio de alta: descartala o corregila desde esa caja.'),
  // Caja compartida (F3, ADR-155)
  CAJA_COMPARTIDA_SIN_CONEXION: msg('Para abrir o cerrar la caja compartida hace falta conexión con el hub. Vender sí se puede sin conexión.'),
  CAJA_COMPARTIDA_YA_ABIERTA: msg('Ya hay una caja compartida abierta en el negocio: usá esa.'),
  CAJA_COMPARTIDA_OTRO_TURNO: msg('El hub tiene abierto otro turno de caja compartida. Sincronizá y volvé a intentar.'),
  CAJA_COMPARTIDA_SOLO_DISTRIBUIDO: msg('La caja compartida solo se puede usar con varias cajas emparejadas con un hub.'),
  CAJA_MODO_CON_CAJAS_ABIERTAS: msg('Para cambiar el modo de caja no puede haber cajas abiertas en el negocio. Cerralas y volvé a intentar.'),
  CAJA_MODO_INVALIDO: msg('Ese modo de caja no existe.'),
  SYNC_NO_CONFIGURADO: msg('Esta versión no tiene la sincronización configurada. Avisá a soporte.'),
  HUB_LOCAL_NO_CONFIGURADO: msg('Esta versión no puede instalar el servidor. Avisá a soporte.'),
  HUB_SERVICIO_NO_INSTALADO: msg('El servidor no quedó instalado. Si el sistema pidió permiso de administrador, hay que aceptarlo; si se repite, avisá a soporte.'),
  HUB_SERVICIO_SIGUE_INSTALADO: msg('El servidor sigue instalado. Si el sistema pidió permiso de administrador, hay que aceptarlo.'),
  TOTALES_INCONSISTENTES: msg('Los importes de la venta no coinciden con sus líneas. Revisá el carrito y volvé a intentar.'),
  PRECIO_INVALIDO: msg('Hay una línea con un precio inválido. Revisá el carrito.'),
  CUENTA_BLOQUEADA: (args) => {
    const segundos = Number(args[0]);
    const minutos = Number.isFinite(segundos) && segundos > 0 ? Math.ceil(segundos / 60) : 15;
    return { mensaje: `Demasiados intentos fallidos. Esperá ${minutos} ${minutos === 1 ? 'minuto' : 'minutos'} para volver a intentar.` };
  },
  PASSWORD_DEBIL: (args) => {
    const motivo = args[0] as MotivoPasswordDebil;
    return { mensaje: mensajePasswordDebil(motivo) ?? 'La contraseña no cumple los requisitos de seguridad.' };
  },
  LAST_SUPERVISOR: msg('Tiene que quedar al menos un usuario activo que pueda administrar usuarios.'),
  // ADR-147: editor de permisos por rol.
  SIN_ADMINISTRADOR: msg('Tiene que quedar al menos un usuario activo que pueda administrar usuarios.'),
  PERMISO_PROPIO_ADMIN: msg('No podés quitarle «Administrar usuarios» a tu propio rol.'),
  PERMISO_DESCONOCIDO: msg('Uno de los permisos no existe. Recargá la pantalla e intentá de nuevo.'),
  AUTO_DESACTIVACION: msg('No podés desactivar tu propio usuario.'),
  CANTIDAD_INVALIDA: msg('Ingresá una cantidad válida.'),
  MOTIVO_REQUERIDO: msg('Ingresá el motivo.'),
  OBSERVACIONES_REQUERIDAS: msg('Ingresá una observación.'),
  // Venta / caja / POS
  CORRELATIVO_NOT_FOUND: msg('No se pudo asignar el número de comprobante. Avisá a soporte.'),
  CAJA_REQUERIDA: msg('Necesitás una caja abierta para operar.'),
  CAJA_NO_ABIERTA: msg('No hay una caja abierta.'),
  CAJA_ORIGEN_CERRADA: msg('La caja de la venta original está cerrada.'),
  CAJA_NOT_FOUND: msg('No se encontró la caja.'),
  CAJA_CERRADA: msg('La caja ya está cerrada.'),
  DIFERENCIA_REQUIERE_AUTORIZACION: msg('La diferencia supera el umbral. Se requiere autorización del Supervisor.'),
  PAGOS_REQUERIDOS: msg('Agregá al menos un medio de pago.'),
  MEDIO_PAGO_DUPLICADO: msg('Hay un medio de pago repetido.'),
  SALDO_PENDIENTE: msg('El pago no cubre el total de la venta.'),
  PRODUCTO_INACTIVO: msg('El producto está inactivo y no se puede vender.'),
  STOCK_INSUFICIENTE: a => ({
    mensaje: a[0] ? `No hay stock suficiente de ${a[0]} para completar la operación.` : 'No hay stock suficiente para completar la operación.',
  }),
  DEMO_EN_USO: a => {
    const frase: Record<string, string> = {
      ventas: 'ventas', compras: 'compras', movimientos: 'movimientos de stock', producciones: 'producciones', recetas: 'recetas propias',
    };
    const motivos = (a[0] ?? '').split(',').map((k) => frase[k] ?? k).filter(Boolean);
    return {
      mensaje: motivos.length
        ? `No se pueden vaciar los datos demo: ya tienen ${motivos.join(', ')}. Anulalos o dejá de usarlos primero.`
        : 'No se pueden vaciar los datos demo porque ya se usaron.',
    };
  },
  PRECIO_DESACTUALIZADO: msg('El precio cambió. Requiere autorización del supervisor.'),
  // ADR-154 §2: solo en modo distribuido, cuando la terminal agotó su bloque de SKU.
  SKU_SIN_BLOQUE: msg('No quedan códigos de producto disponibles en esta terminal. Conectate al servidor para recibir más.'),
  CCC_NO_DISPONIBLE: msg('El cliente no tiene cuenta corriente habilitada.'),
  LIMITE_CREDITO_EXCEDIDO: msg('La venta supera el límite de crédito. Requiere autorización del supervisor.'),
  VENTA_ESPERA_NOT_FOUND: msg('No se encontró la venta en espera.'),
  VENTA_NO_EN_ESPERA: msg('La venta ya no está en espera.'),
  VENTA_YA_ANULADA: msg('La venta ya estaba anulada.'),
  VENTA_NO_CONFIRMADA: a => ({ mensaje: a[0] ? `La venta no está confirmada (${a[0]}).` : 'La venta no está confirmada.' }),
  MAX_EN_ESPERA: msg('Llegaste al máximo de ventas en espera.'),
  CARRITO_VACIO: msg('Agregá al menos un producto a la venta.'),
  PRODUCTO_VENTA_NO_ENCONTRADO: msg('Un producto del carrito ya no está disponible.'),
  DESCUENTO_INVALIDO: msg('El descuento debe estar entre 0% y 100%.'),
  GRUPO_NO_PERMITIDO: msg('Esa opción no corresponde a este producto.'),
  OPCION_INVALIDA: msg('Una de las opciones elegidas no es válida para este producto.'),
  OPCION_DUPLICADA: msg('No podés repetir la misma opción.'),
  MODIFICADOR_MIN: msg('Elegí al menos la cantidad mínima de opciones (por ejemplo, sabores).'),
  MODIFICADOR_MAX: msg('Elegiste más opciones de las permitidas.'),
  // Producción / recetas (Elaborados)
  RECETA_NO_DEFINIDA: msg('El artículo no tiene receta definida.'),
  RINDE_INVALIDO: msg('El rinde de la receta debe ser mayor que cero.'),
  ARTICULO_NO_ELABORADO: msg('Solo los artículos elaborados pueden tener receta.'),
  CANTIDAD_PRODUCIDA_INVALIDA: msg('La cantidad producida debe ser mayor que cero.'),
  ANULACION_REQUIERE_AUTORIZACION: msg('Anular requiere la autorización de un supervisor.'),
  YA_ANULADA: msg('El registro ya estaba anulado.'),
  // Catálogos auxiliares
  TIENE_PRODUCTOS: a => ({ mensaje: `No se puede: tiene ${a[0] ?? '—'} producto(s) asociado(s).` }),
  YA_EXISTE: a => ({ mensaje: `Ya existe un registro con el código ${a[0] ?? '—'}.` }),
  DESTINO_NOT_FOUND: msg('La ubicación de destino no existe.'),
  NO_HAY_UNIDADES: msg('No hay unidades cargadas. Creá una unidad primero.'),
  IMPUESTO_PREDETERMINADO_NO_ENCONTRADO: msg('No hay un impuesto predeterminado configurado.'),
  RAZON_SOCIAL_REQUERIDA: msg('Ingresá la razón social.'),
  // Cliente / cuenta corriente
  CCC_CON_SALDO: msg('El cliente tiene saldo en cuenta corriente. Saldalo antes de dar de baja.'),
  TIENE_SALDO_CC: a => ({ mensaje: `El cliente tiene un saldo de ${pesos(a[0] ?? '0')} en cuenta corriente.` }),
  CCC_YA_TIENE_MOVIMIENTOS: msg('La cuenta corriente ya tiene movimientos.'),
  // Usuarios / auth
  USUARIO_DUPLICADO: msg('Ya existe un usuario con ese nombre.'),
  PASSWORD_REQUERIDA: msg('Ingresá tu contraseña actual.'),
  PASSWORD_INCORRECTA: msg('La contraseña es incorrecta.'),
  PASSWORD_VENCIDA: msg('Tenés que elegir una contraseña nueva para continuar.'),
  PASSWORD_NO_VENCIDA: msg('Tu contraseña todavía está vigente.'),
  PASSWORD_IGUAL_A_LA_ACTUAL: msg('La nueva contraseña tiene que ser distinta de la actual.'),
  EMAIL_REQUERIDO: msg('Ingresá un correo electrónico.'),
  EMAIL_INVALIDO: msg('El correo electrónico no es válido.'),
  EMAIL_YA_CARGADO: msg('Este usuario ya tiene un correo electrónico cargado.'),
  CODIGO_INVALIDO: msg('El código es incorrecto o venció. Pedí uno nuevo.'),
  SUPERVISOR_INVALIDO: msg('Las credenciales del supervisor son inválidas.'),
  // Sinónimos / equivalencias
  CANONICO_REQUERIDO: msg('Ingresá el término canónico.'),
  AUTO_RELACION: msg('Un producto no puede relacionarse consigo mismo.'),
  RELACION_DUPLICADA: msg('La relación ya existe.'),
  // Presentaciones (ADR-066/068/085)
  GTIN_DUPLICADO: msg('Otra presentación activa ya usa ese GTIN; limpiá uno de los dos primero.'),
  NO_DESACTIVAR_DEFAULT: msg('Primero establecé otra presentación como predeterminada.'),
  NO_ELIMINAR_DEFAULT: msg('No se puede eliminar la presentación predeterminada; marcá otra como predeterminada primero.'),
  INACTIVO: msg('No se puede marcar como predeterminada una presentación inactiva.'),
  // Precios (batch/motor)
  BATCH_NO_APROBABLE: msg('El lote no está en un estado aprobable.'),
  BATCH_CON_ERRORES: msg('El lote tiene errores. Revisalos antes de aprobar.'),
  BATCH_NO_APROBADO: msg('El lote todavía no fue aprobado.'),
  BATCH_NO_PUBLICADO: msg('El lote no está publicado.'),
  BATCH_NO_REVALIDABLE: msg('El lote no se puede revalidar en su estado actual.'),
  // Remitos
  SIN_LINEAS: msg('Agregá al menos una línea.'),
  VENTA_NOT_FOUND: msg('No se encontró la venta.'),
  DOMICILIO_REQUERIDO: msg('Ingresá el domicilio de entrega.'),
  TRANSPORTISTA_REQUERIDO: msg('Elegí un transportista.'),
  TRANSPORTISTA_INVALIDO: msg('El transportista elegido no es válido.'),
  RECIBIDO_POR_REQUERIDO: msg('Ingresá quién recibió.'),
  EXCEDE_PENDIENTE: a => ({ mensaje: `La cantidad supera lo pendiente (${a[1] ?? ''}).` }),
  ESTADO_INVALIDO: a => ({ mensaje: a[0] ? `La operación no es válida en el estado "${a[0]}".` : 'Estado inválido para la operación.' }),
  LINEA_NO_PERTENECE_A_VENTA: msg('Una línea no pertenece a la venta.'),
  LINEA_NO_PERTENECE_AL_REMITO: msg('Una línea no pertenece al remito.'),
  FRACCION_NO_PERMITIDA: msg('Este producto no admite fracciones.'),
  REMITO_QUEDARIA_SIN_LINEAS: msg('El remito quedaría sin líneas.'),
  // Export / backup / import
  ENTIDAD_DESCONOCIDA: msg('Tipo de dato desconocido para exportar.'),
  PERFIL_DESCONOCIDO: msg('Perfil de exportación desconocido.'),
  FORMATO_NO_PERMITIDO: msg('Formato de archivo no permitido.'),
  PASSWORD_REQUIRED: msg('Ingresá una contraseña.'),
  CLAVE_BACKUP_INCORRECTA: msg('No es la contraseña actual ni el código de rescate.'),
  CLAVE_BACKUP_ILEGIBLE: msg('No se hizo el backup: esta PC no puede leer la contraseña de los backups. Definila de nuevo en Backup/Restore.'),
  INVALID_PATH: msg('La ruta del archivo no es válida.'),
  SAFE_STORAGE_NO_DISPONIBLE: msg('El almacenamiento seguro del sistema no está disponible.'),
  // Facturación con ARCA (ADR-162)
  ARCA_EMISOR_INCOMPLETO: msg('Primero guardá el CUIT y la razón social del negocio.'),
  ARCA_CONFIGURACION_INCOMPLETA: msg('Faltan datos para facturar. Recargá la pantalla para ver cuáles.'),
  ARCA_ENVIO_EN_CURSO: msg('Hay una factura esperando la respuesta de ARCA con el CUIT actual. Esperá a que se resuelva para cambiarlo.'),
  FACTURACION_APAGADA: msg('Esta caja no tiene encendida la facturación con ARCA.'),
  FACTURA_SIN_CAE: msg('La factura todavía no tiene CAE. Se imprime cuando ARCA la autoriza.'),
  COMPROBANTE_DE_OTRA_CAJA: msg('Lo tiene que pedir la caja que hizo la venta. Así dos cajas no facturan lo mismo.'),
  COMPROBANTE_NO_RECHAZADO: msg('Ese comprobante ya no está rechazado. Recargá la pantalla.'),
  VENTA_YA_FACTURADA: msg('Esta venta ya tiene su factura. Recargá la pantalla.'),
  VENTA_SIN_IMPORTE: msg('Una venta de $0 no lleva factura.'),
  RECEPTOR_SIN_CUIT: msg('No se pudo pedir: el cliente necesita un CUIT cargado para recibir una Factura A.'),
  RECEPTOR_SIN_IDENTIFICAR: msg('No se pudo pedir: por el importe hay que identificar al comprador con su documento.'),
  DOCUMENTO_INVALIDO: msg('No se pudo pedir: el documento del cliente no es válido.'),
  MONTO_IDENTIFICAR_SIN_CONFIGURAR: msg('No se pudo pedir: falta configurar desde qué importe se identifica al comprador.'),
  ALICUOTA_NO_SOPORTADA: msg('No se pudo pedir: un producto tiene una alícuota de IVA que ARCA no admite.'),
  IMPUESTO_TIPO_DESCONOCIDO: msg('No se pudo pedir: es una venta anterior a esta versión y no dice si un producto estaba exento o no gravado.'),
  IMPUESTO_INCONSISTENTE: msg('No se pudo pedir: un producto exento o no gravado tiene una alícuota de IVA cargada.'),
  ARCA_PEDIDO_PENDIENTE: msg('Ya hay un pedido esperando su certificado. Recargá la pantalla para verlo.'),
  ARCA_SIN_PEDIDO: msg('Esta caja no tiene un pedido generado. Generalo, o cargá el certificado junto con su clave.'),
  ARCA_SECRETO_ILEGIBLE: msg('El certificado guardado no se puede leer en esta PC o con este usuario de Windows. Generá un pedido nuevo.'),
  ARCA_SIMULADOR_EN_PRODUCCION: msg('Con el simulador de ARCA no se puede facturar en producción.'),
  ARCA_CAMBIO_CON_PENDIENTES: msg('Hay comprobantes esperando el CAE. Esperá a que ARCA los resuelva para cambiar de ambiente.'),
  COMPROBANTE_DE_OTRO_AMBIENTE: msg('Es un comprobante del otro ambiente de ARCA (pruebas o producción). Esta caja no puede pedirlo ni corregirlo ahora.'),
  CERTIFICADO_ILEGIBLE: msg('Eso no es un certificado. Tiene que empezar con «-----BEGIN CERTIFICATE-----».'),
  CERTIFICADO_VENCIDO: msg('Ese certificado ya venció.'),
  CERTIFICADO_AUN_NO_VIGENTE: msg('Ese certificado todavía no está vigente. Si es nuevo, revisá la fecha y la hora de Windows.'),
  CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE: msg('Ese certificado no corresponde a la clave de esta caja. Tiene que ser el que ARCA emitió para el último pedido generado acá.'),
  CLAVE_ILEGIBLE: msg('No se pudo leer la clave privada. Si tiene contraseña, quitásela antes de importarla.'),
  CLAVE_NO_RSA: msg('La clave privada tiene que ser RSA.'),
  // Servicios (ADR-163)
  USUARIO_DE_OTRO_EMPLEADO: a => ({ mensaje: `Ese usuario ya es de ${a[0] ?? 'otro empleado'}.` }),
  FRANJA_INVERTIDA: a => ({ mensaje: `El ${DIAS_HORARIO[Number(a[0])] ?? 'horario'} tiene una franja que termina antes de empezar.` }),
  FRANJAS_PISADAS: a => ({ mensaje: `Las franjas del ${DIAS_HORARIO[Number(a[0])] ?? 'horario'} se pisan.` }),
  RANGO_FECHAS_INVERTIDO: msg('La fecha final es anterior a la inicial.'),
  RANGO_HORAS_INVERTIDO: msg('La hora final tiene que ser posterior a la inicial.'),
  AUSENCIA_HORAS_UN_DIA: msg('Una ausencia por horas tiene que ser de un solo día.'),
  FERIADO_REPETIDO: msg('Ya hay un feriado cargado en esa fecha.'),
  RECURSO_REPETIDO: msg('Ya hay un recurso activo con ese nombre.'),
  CATEGORIA_REPETIDA: msg('Ya hay una categoría activa con ese nombre.'),
  ARTICULO_REPETIDO: msg('Ya hay un artículo activo con ese nombre.'),
  ARTICULO_INACTIVO: msg('Ese artículo está dado de baja. Reactivalo para usarlo.'),
  ARTICULO_EN_USO: a => ({ mensaje: `No se puede dar de baja: lo ${(a[0] ?? '').includes(', ') ? 'usan' : 'usa'} ${a[0] ?? 'un servicio'}. Sacalo de sus insumos primero.` }),
  INSUMO_REPETIDO: msg('Hay un insumo repetido en la lista.'),
  CATEGORIA_CON_SERVICIOS: a => ({ mensaje: `Esa categoría tiene ${a[0] === '1' ? '1 servicio activo' : `${a[0] ?? 'varios'} servicios activos`}. Cambialos de categoría o dalos de baja primero.` }),
  CATEGORIA_INACTIVA: msg('Esa categoría está dada de baja. Elegí otra.'),
  SERVICIO_REPETIDO: msg('Ya hay un servicio activo con ese nombre.'),
  SERVICIO_SIN_DURACION: msg('Cada parte del servicio tiene que durar al menos un minuto.'),
  SERVICIO_MUY_LARGO: msg('Un servicio no puede durar más de un día.'),
  SERVICIO_SIN_ATENCION: msg('Marcá en qué parte del servicio atiende el empleado.'),
  EMPLEADO_CON_TURNOS: a => ({ mensaje: `Tiene ${turnosPorVenir(a[0])}. Pasalos a otro empleado o cancelalos antes de darlo de baja.` }),
  RECURSO_CON_TURNOS: a => ({ mensaje: `Tiene ${turnosPorVenir(a[0])}. Cambialos de lugar o cancelalos antes de darlo de baja.` }),
  EMPLEADO_NO_HACE_SERVICIO: a => ({ mensaje: `Ese empleado no hace ${a[0] ?? 'el servicio'}. Marcalo en Equipo → Empleados → Servicios.` }),
  SERVICIO_DE_BAJA: a => ({ mensaje: `${a[0] ?? 'El servicio'} está dado de baja.` }),
  RECURSO_NO_SIRVE: msg('Ese recurso no es del tipo que necesita el servicio o está dado de baja.'),
  ARTICULO_NO_SE_VENDE: msg('Uno de los productos ya no está a la venta. Sacalo y probá de nuevo.'),
  PRECIO_A_CONFIRMAR: a => ({ mensaje: `Poné el precio de ${a[0] ?? 'cada servicio'} antes de cobrar.` }),
  TOTAL_CAMBIO: msg('Cambió un precio desde que abriste esta pantalla. Volvé a armar la venta.'),
  TURNO_CAMBIO: msg('El turno cambió mientras lo cobrabas. Volvé a abrirlo.'),
  TURNO_NO_COBRABLE: msg('Ese turno se canceló o el cliente no vino: no se puede cobrar.'),
  TURNO_SIN_SERVICIOS: msg('Elegí al menos un servicio.'),
  TURNO_FUERA_DEL_DIA: msg('El turno tiene que terminar el mismo día.'),
  SENA_SIN_CLIENTE: msg('Para tomar una seña, el turno tiene que estar a nombre de un cliente, no de Consumidor Final.'),
  SENA_SIN_DECIDIR: msg('Este turno tiene una seña. Elegí qué hacer con ella.'),
  SENA_EN_RECEPCION: msg('Este turno tiene una seña. Pedí en recepción que lo cancelen.'),
  SENA_CAMBIO: msg('Cambió la seña del cliente desde que abriste esta pantalla. Volvé a armar la venta.'),
  SENA_USADA: msg('Esa seña ya se usó o se devolvió.'),
  FICHA_SIN_CLIENTE: msg('Consumidor Final no tiene ficha. Poné el turno a nombre de un cliente.'),
  FICHA_AJENA: msg('Solo podés ver la ficha de los clientes que atendés.'),
  EVOLUCION_AJENA: msg('Solo podés corregir lo que anotaste vos.'),
  EVOLUCION_YA_CORREGIDA: msg('Alguien ya la corrigió. Volvé a abrir la ficha.'),
  TURNO_SIN_RECORDATORIO: msg('Ese turno ya empezó o se canceló: no hace falta recordarlo.'),
  TELEFONO_SIN_CARACTERISTICA: msg('El teléfono del cliente no sirve para WhatsApp. Cargalo con la característica, por ejemplo 11 5555-0123.'),
  PERIODO_LARGO: msg('Elegí un período de hasta un año.'),
  PAGO_SUPERA_SALDO: msg('Es más de lo que se le debe. Revisá el importe.'),
  TURNO_COBRADO: msg('Ese turno ya se cobró. Primero hay que anular la venta.'),
  TURNO_CERRADO: msg('Ese turno ya terminó o se canceló, y no se puede cambiar.'),
  TURNO_ESTADO_INVALIDO: msg('El turno ya cambió de estado. Actualizá la agenda y probá de nuevo.'),
  TURNO_SUPERPUESTO: a => ({
    mensaje: `No entra en la agenda: ${(a[0] ?? '').split(',').map(m => MOTIVOS_TURNO[m]).filter(Boolean).join('; ') || 'se superpone con otro turno'}.`,
  }),
  SERVICIO_RECURSO_SIN_USO: msg('Marcá en qué parte del servicio se usa la cabina, el equipo o el box, o elegí «Ninguno».'),
  OC_NO_EMITIDA: msg('La orden de compra no está emitida.'),
};

const REGLAS: ReadonlyArray<{ test: (t: string) => boolean; mensaje: string }> = [
  { test: t => /UNIQUE constraint failed[^]*gtin_barcode/i.test(t), mensaje: 'Ya existe un producto con ese código de barras (EAN).' },
  { test: t => /UNIQUE constraint failed/i.test(t), mensaje: 'Ya existe un registro con ese valor único.' },
  { test: t => /NOT NULL constraint failed/i.test(t), mensaje: 'Falta completar un dato obligatorio.' },
  { test: t => /FOREIGN KEY constraint failed/i.test(t), mensaje: 'El dato referenciado no existe o está en uso.' },
];

const FALLBACK = 'No se pudo completar la operación. Reintentá; si el problema persiste, avisá a soporte.';

export function traducirError(e: unknown): ErrorTraducido {
  const texto = textoDe(e);
  const seg = ultimoSegmentoError(texto);
  const partes = seg.split(':');
  const codigo = partes[0]?.trim();

  if (codigo === 'VALIDATION') {
    const campo = partes[1]?.trim() ?? '';
    const detalle = partes[2]?.trim() ?? '';
    return { campo, mensaje: detalleValidacion(detalle, partes.slice(3)) };
  }
  // Object.hasOwn evita que tokens como "toString" o "__proto__" caigan en miembros
  // heredados de Object.prototype (romperían la invariante: devolverían algo malformado o
  // lanzarían). Solo entradas propias del catálogo resuelven acá.
  if (codigo && Object.hasOwn(CODIGOS, codigo)) {
    return CODIGOS[codigo](partes.slice(1).map(s => s.trim()));
  }
  for (const regla of REGLAS) {
    if (regla.test(texto)) return { mensaje: regla.mensaje };
  }
  return { mensaje: FALLBACK };
}
