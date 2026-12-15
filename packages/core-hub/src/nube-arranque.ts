// F4 PR4 (ADR-161 §1): la línea de comandos del hub en la nube. Corre con Node en un servidor Linux, contra Postgres
// (`DATABASE_URL`), y atiende a todos los negocios de una app. La entrada de cada app (`src/main/hub/nube.ts`) le pasa su
// esquema, su registro y cómo crear el pool de `pg`; acá no se instala ni se importa `pg`.
import fs from 'node:fs';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import type { RegistroSync } from '@core/db';
import { certificadoEnCarpeta } from './certificado';
import { crearServidorHub } from './servidor';
import { PROTOCOLO_VERSION, versionEsquema } from './protocolo';
import { abrirHubNube } from './postgres/nube';
import { ejecutarComandoNube } from './postgres/comandos-nube';
import { clienteSobrePool, type PoolPg } from './postgres/pool';
import type { HubEnMarcha } from './arranque';
import { archivosDespliegueNube } from './nube-despliegue';

export const PUERTO_NUBE_POR_DEFECTO = 7443;

export interface OpcionesHubNube {
  /** Nombre del hub (CN del certificado), p. ej. `hub-retail-nube`. */
  readonly nombre: string;
  /** Nombre corto de la app (`retail`, `elaborados`): nombra el servicio y las carpetas en el servidor. */
  readonly app: string;
  readonly schema: Record<string, unknown>;
  readonly registro: RegistroSync;
  readonly migracionesApp: string;
  /** Carpeta del certificado y su clave (`GESTION_HUB_DIR`). La base es Postgres, no un archivo. */
  readonly carpeta: string;
  /** Versión de la app que sirve (la informa `/v1/salud`). */
  readonly version: string;
  /** Crea el pool de `pg` para esa URL (lo hace la entrada de la app, que instala `pg`). */
  readonly crearPool: (url: string) => PoolPg;
  readonly env?: NodeJS.ProcessEnv;
  readonly escribir?: (linea: string) => void;
}

function opcion(argv: readonly string[], nombre: string): string | undefined {
  const i = argv.indexOf(`--${nombre}`);
  return i >= 0 ? argv[i + 1] : undefined;
}

/**
 * Comandos:
 * - `iniciar [--puerto N] [--host H]`: abre Postgres y el servidor HTTPS para todos los negocios (no termina).
 * - `huella`: la huella del certificado, para confirmarla al emparejar cada caja.
 * - `sistema <carpeta>`: escribe ahí los archivos de systemd y la copia de seguridad (`archivosDespliegueNube`).
 * - `alta-negocio <id> <nombre>`, `negocios`, `codigo <negocio>`, `terminales <negocio>`, `revocar <negocio> <caja>`,
 *   `baja-negocio <negocio>`, `nueva-epoca <negocio>`: los del operador (`ejecutarComandoNube`).
 * La URL de Postgres sale de `DATABASE_URL` (o `--base`); `GESTION_HUB_URL_PUBLICA` es la que se muestra a las cajas.
 */
export async function ejecutarHubNube(argv: readonly string[], o: OpcionesHubNube): Promise<HubEnMarcha | undefined> {
  const env = o.env ?? process.env;
  const escribir = o.escribir ?? ((l: string) => console.log(l));
  const [comando = 'iniciar', ...resto] = argv;

  if (comando === 'huella') {
    escribir(certificadoEnCarpeta(o.carpeta, o.nombre).huella);
    return undefined;
  }
  if (comando === 'sistema') {
    const destino = resto[0];
    if (!destino) throw new Error('USO: sistema <carpeta>');
    fs.mkdirSync(destino, { recursive: true });
    const puerto = Number(env['GESTION_HUB_PUERTO'] ?? PUERTO_NUBE_POR_DEFECTO);
    for (const a of archivosDespliegueNube({ app: o.app, puerto })) {
      fs.writeFileSync(path.join(destino, a.nombre), a.contenido, a.ejecutable ? { mode: 0o755 } : undefined);
      escribir(path.join(destino, a.nombre));
    }
    return undefined;
  }

  const url = opcion(resto, 'base') ?? env['DATABASE_URL'];
  if (!url) throw new Error('FALTA_DATABASE_URL: definí DATABASE_URL con la conexión a Postgres');
  const pool = o.crearPool(url);
  const app = { schema: o.schema, registro: o.registro, migracionesApp: o.migracionesApp };

  if (comando !== 'iniciar') {
    try {
      const nube = await abrirHubNube(clienteSobrePool(pool), app);
      const publica = env['GESTION_HUB_URL_PUBLICA'];
      await ejecutarComandoNube([comando, ...resto], { nube, escribir, ...(publica ? { url: publica } : {}) });
    } finally {
      await pool.end();
    }
    return undefined;
  }

  const nube = await abrirHubNube(clienteSobrePool(pool), app);
  const tls = certificadoEnCarpeta(o.carpeta, o.nombre);
  const versiones = { protocolo: PROTOCOLO_VERSION, esquema: versionEsquema(o.migracionesApp) };
  const server = crearServidorHub({
    negocio: (id) => nube.servicios(id),
    tls,
    versiones,
    registrar: (m) => escribir(`[hub-nube] ${m}`),
    salud: async () => {
      await pool.query('SELECT 1');
      return { version: o.version, protocolo: versiones.protocolo, esquema: versiones.esquema, postgres: 'ok' };
    },
  });
  const puerto = Number(opcion(resto, 'puerto') ?? env['GESTION_HUB_PUERTO'] ?? PUERTO_NUBE_POR_DEFECTO);
  const host = opcion(resto, 'host') ?? '0.0.0.0';
  await new Promise<void>((resolve, reject) => { server.once('error', reject); server.listen(puerto, host, resolve); });
  const real = (server.address() as AddressInfo).port;
  escribir(`[hub-nube] ${o.nombre} ${o.version} escuchando en https://${host}:${real} (protocolo ${versiones.protocolo}, esquema ${versiones.esquema})`);
  escribir(`[hub-nube] huella del certificado: ${tls.huella}`);
  return {
    puerto: real,
    huella: tls.huella,
    cerrar: async () => {
      await new Promise<void>((r) => server.close(() => r()));
      await pool.end();
    },
  };
}
