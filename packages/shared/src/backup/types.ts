export interface BackupManifest {
  app_version: string;
  created_at: string;          // ISO 8601 con offset -03:00
  sucursal_id: string;
  db_sha256: string;
  row_counts: Record<string, number>;
  incluye_certs: boolean;
  cifrado: boolean;
  tipo: 'manual' | 'auto';
  schema: {
    driver: 'drizzle';
    last_migration_hash: string;
    migrations_applied: number;
    last_migration_at: string;
  };
}

export interface BackupListItem {
  ruta: string;
  nombre: string;
  tamano_bytes: number;
  fecha: string;               // ISO 8601
  tipo: 'manual' | 'auto';
  incluye_certs: boolean;
  cifrado: boolean;
  app_version: string;
}

/**
 * Contraseña de los backups de esta PC (ADR-168). `ilegible`: las copias llevan contraseña, pero esta PC no
 * tiene la clave o Windows no la puede abrir; hasta definirla de nuevo no hay copias en la carpeta destino.
 */
export interface EstadoClaveBackup {
  estado: 'sin_clave' | 'activa' | 'ilegible';
  /** Cuándo se definió, en milisegundos Unix. */
  creada: number | null;
}

export type RestoreCompatibilidad = 'direct' | 'migrate' | 'incompatible';

/**
 * Resultado de verificar la firma HMAC del `.fbk` (ADR-135). `valida`: lo firmó esta instalación.
 * `no_verificable`: lo firmó otra instalación (p. ej. backup traído de otra PC) o esta no tiene
 * clave. `sin_firma`: backup anterior a la firma. Una firma que NO coincide con la clave de esta
 * instalación no llega acá: la validación falla (archivo modificado).
 */
export type RestoreFirma = 'valida' | 'no_verificable' | 'sin_firma';

export interface RestoreValidationResult {
  ok: boolean;
  error?: string;
  manifest?: BackupManifest;
  compatibilidad?: RestoreCompatibilidad;
  firma?: RestoreFirma;
  row_counts_actuales?: Record<string, number>;
}

export interface RestoreLogEntry {
  id: string;
  fecha: string;
  usuario_id: string;
  archivo_origen: string;
  manifest_backup: string;    // JSON serializado
  row_counts_antes: string;   // JSON serializado
  row_counts_despues: string; // JSON serializado
  resultado: 'exito' | 'error';
  error_detalle?: string;
}

export interface PoliticaRetencion {
  cantidad: number;   // N: últimos N 'auto' protegidos por carpeta
  dias: number;       // X: 'auto' más nuevos que X días protegidos
  piso: number;       // mínimo absoluto de 'auto' por carpeta
  sizeMb: number;     // tope de tamaño por carpeta; 0 = desactivado
}

export interface ResumenDepuracion {
  candidatos: BackupListItem[];
  protegidos: BackupListItem[];
  bytesALiberar: number;
  porCarpeta: Record<string, { candidatos: number; bytes: number }>;
}
