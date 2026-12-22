// @core/hub — hub de sincronización de la fase online (ADR-149, ADR-150, ADR-158). Solo Node: lo
// arranca cada app con su esquema, sus migraciones y su registro de sync.
export { abrirAlmacenHub } from './almacen';
export type {
  AlmacenHub, AlmacenHubSqlite, OpcionesAlmacen, CambioEntrante, ResultadoCambio, EstadoCambio,
  CambioRegistrado, PaginaCambios, Snapshot, ConflictoHub, EpocaHub, FiltroConflictos, PaginaConflictos, ResolucionConflicto,
} from './almacen';
export { abrirTerminales } from './terminales';
export type { RegistroTerminales, RegistroTerminalesSqlite, TerminalHub } from './terminales';
export type { Asincronico } from './asincronico';
export { generarCertificado, huellaDe } from './certificado';
export type { CertificadoHub, OpcionesCertificado } from './certificado';
export * as der from './der';
export type { ElementoDer } from './der';
export { abrirCoordinacion, VIGENCIA_COORDINADORA_MS } from './coordinacion';
export type { CoordinacionHub, CoordinacionHubSqlite, PermisoCoordinadora, BloqueAsignado, BloqueHub, AperturaCajaCompartida, CierreCajaCompartida, TurnoCompartido } from './coordinacion';
export { crearServidorHub } from './servidor';
export type { OpcionesServidor } from './servidor';
export * from './protocolo';
export { ejecutarComandoHub, carpetaDatosPorDefecto, generarCodigoHub, huellaGuardada, PUERTO_POR_DEFECTO } from './arranque';
export { listarRespaldos, respaldarHub, respaldoVencido, restaurarRespaldo, aplicarRestauracionPendiente, MARCA_RESTAURACION, RETENER_POR_DEFECTO } from './respaldo';
export type { RespaldoHub, RestauracionAplicada } from './respaldo';
export { definicionServicio, prepararServicio, escribirArchivoServicio } from './servicio';
export type {
  DatosServicio, DefinicionServicio, ServicioPreparado, ArchivoServicio, ComandoServicio, PlataformaServicio,
} from './servicio';
export type { OpcionesHub, HubEnMarcha } from './arranque';
export { hub_cambio, hub_recibido, hub_conflicto, hub_en_espera, hub_terminal, hub_codigo, hub_coordinadora, hub_bloque, hub_caja_compartida, hub_epoca } from './schema';
// F4 (ADR-161): el almacén del hub en Postgres, detrás del mismo contrato.
export { clienteSobreConexion } from './postgres/cliente';
export { ESQUEMA_VALIDO } from './postgres/cliente';
export type { ClienteSql, ClienteSqlConEsquemas, ConexionSql, ResultadoSql } from './postgres/cliente';
export { prepararEsquemaPostgres, indicesDeMigraciones } from './postgres/esquema';
export type { IndiceApp, OpcionesEsquemaPostgres } from './postgres/esquema';
export { abrirAlmacenHubPostgres } from './postgres/almacen';
export type { AlmacenHubPostgres } from './postgres/almacen';
export { abrirTerminalesPostgres, abrirCoordinacionPostgres } from './postgres/terminales-coordinacion';
export type { RegistroTerminalesPostgres, CoordinacionHubPostgres } from './postgres/terminales-coordinacion';
export { abrirHubNube, NEGOCIO_VALIDO } from './postgres/nube';
export type { HubNube, NegocioNube, ServiciosNegocio } from './postgres/nube';
export { ejecutarComandoNube } from './postgres/comandos-nube';
export type { ServiciosHub } from './servidor';
export { clienteSobrePool } from './postgres/pool';
export type { PoolPg, ClientePg } from './postgres/pool';
export { ejecutarHubNube, PUERTO_NUBE_POR_DEFECTO } from './nube-arranque';
export type { OpcionesHubNube } from './nube-arranque';
export { certificadoEnCarpeta } from './certificado';
export { archivosDespliegueNube } from './nube-despliegue';
export type { ArchivoDespliegue, DatosDespliegueNube } from './nube-despliegue';
