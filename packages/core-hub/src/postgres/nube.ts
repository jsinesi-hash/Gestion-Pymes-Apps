// F4 PR3 (ADR-161 §2 y §4): el hub en la nube atiende varios negocios, cada uno en su propio esquema de Postgres. El
// registro global (`public.hub_negocio`) dice qué negocios hay y en qué esquema vive cada uno; el operador los da de
// alta por comando (no hay registro público). Cada negocio abre su almacén, sus cajas y su coordinación una vez y quedan
// en memoria; todos comparten la conexión y su cola.
import { abrirAlmacenHubPostgres, type AlmacenHubPostgres } from './almacen';
import { ESQUEMA_VALIDO, type ClienteSqlConEsquemas } from './cliente';
import { abrirCoordinacionPostgres, abrirTerminalesPostgres, type CoordinacionHubPostgres, type RegistroTerminalesPostgres } from './terminales-coordinacion';
import type { OpcionesEsquemaPostgres } from './esquema';

/** Id de negocio: va en la URL de sus cajas (`/n/<id>`). Minúsculas, números y guiones. */
export const NEGOCIO_VALIDO = /^[a-z0-9](?:[a-z0-9-]{0,38}[a-z0-9])?$/;

export interface NegocioNube {
  readonly id: string;
  readonly nombre: string;
  readonly esquema: string;
  readonly creado_en: number;
  readonly baja_en: number | null;
}

export interface ServiciosNegocio {
  readonly almacen: AlmacenHubPostgres;
  readonly terminales: RegistroTerminalesPostgres;
  readonly coordinacion: CoordinacionHubPostgres;
}

export interface HubNube {
  /** Crea el esquema del negocio con sus tablas y devuelve el primer código para emparejar una caja. */
  altaNegocio(id: string, nombre: string, ahora?: number): Promise<{ negocio: NegocioNube; codigo: string; vence_en: number }>;
  negocios(): Promise<NegocioNube[]>;
  /** Baja lógica: el negocio deja de atenderse y sus datos quedan. */
  bajaNegocio(id: string, ahora?: number): Promise<void>;
  /** Los servicios de un negocio activo, o null si no existe o está dado de baja. */
  servicios(id: string): Promise<ServiciosNegocio | null>;
}

const esquemaDe = (id: string) => `n_${id.replace(/-/g, '_')}`;
const ahoraS = () => Math.floor(Date.now() / 1000);

export async function abrirHubNube(cliente: ClienteSqlConEsquemas, app: OpcionesEsquemaPostgres): Promise<HubNube> {
  await cliente.ejecutar(`
    CREATE TABLE IF NOT EXISTS public.hub_negocio (
      id text PRIMARY KEY,
      nombre text NOT NULL,
      esquema text NOT NULL UNIQUE,
      creado_en bigint NOT NULL,
      baja_en bigint
    );`);
  const abiertos = new Map<string, Promise<ServiciosNegocio>>();

  const leer = async (id: string): Promise<NegocioNube | undefined> => {
    const f = (await cliente.consulta<NegocioNube>('SELECT id, nombre, esquema, creado_en, baja_en FROM public.hub_negocio WHERE id = $1', [id])).filas[0];
    return f && { ...f, creado_en: Number(f.creado_en), baja_en: f.baja_en == null ? null : Number(f.baja_en) };
  };

  function abrir(n: NegocioNube): Promise<ServiciosNegocio> {
    let p = abiertos.get(n.id);
    if (!p) {
      const c = cliente.enEsquema(n.esquema);
      p = abrirAlmacenHubPostgres(c, app).then((almacen) => ({ almacen, terminales: abrirTerminalesPostgres(c), coordinacion: abrirCoordinacionPostgres(c) }));
      // Si falla al abrir, el próximo pedido lo vuelve a intentar.
      p.catch(() => abiertos.delete(n.id));
      abiertos.set(n.id, p);
    }
    return p;
  }

  return {
    async altaNegocio(id, nombre, ahora = ahoraS()) {
      if (!NEGOCIO_VALIDO.test(id)) throw new Error('NEGOCIO_INVALIDO');
      const limpio = String(nombre ?? '').trim().slice(0, 80);
      if (!limpio) throw new Error('NEGOCIO_SIN_NOMBRE');
      if (await leer(id)) throw new Error('NEGOCIO_EXISTENTE');
      const esquema = esquemaDe(id);
      if (!ESQUEMA_VALIDO.test(esquema)) throw new Error('NEGOCIO_INVALIDO');
      await cliente.transaccion(async (tx) => {
        await tx.ejecutar(`CREATE SCHEMA "${esquema}"`);
        await tx.consulta('INSERT INTO public.hub_negocio (id, nombre, esquema, creado_en) VALUES ($1, $2, $3, $4)', [id, limpio, esquema, ahora]);
      });
      const negocio = (await leer(id))!;
      const s = await abrir(negocio);
      const { codigo, vence_en } = await s.terminales.generarCodigo(ahora);
      return { negocio, codigo, vence_en };
    },

    async negocios() {
      return (await cliente.consulta<NegocioNube>('SELECT id, nombre, esquema, creado_en, baja_en FROM public.hub_negocio ORDER BY id')).filas
        .map((f) => ({ ...f, creado_en: Number(f.creado_en), baja_en: f.baja_en == null ? null : Number(f.baja_en) }));
    },

    async bajaNegocio(id, ahora = ahoraS()) {
      const r = await cliente.consulta('UPDATE public.hub_negocio SET baja_en = $1 WHERE id = $2 AND baja_en IS NULL', [ahora, id]);
      if (r.cambiadas === 0 && !(await leer(id))) throw new Error('NEGOCIO_INEXISTENTE');
      abiertos.delete(id);
    },

    async servicios(id) {
      if (!NEGOCIO_VALIDO.test(id)) return null;
      const n = await leer(id);
      if (!n || n.baja_en != null) return null;
      return abrir(n);
    },
  };
}
