// F4 PR3 (ADR-161 §4): comandos del operador del hub en la nube. No hay registro público: el operador da de alta cada
// negocio en el servidor y le pasa a su primera caja la URL (`https://<servidor>:<puerto>/n/<negocio>`) y el código.
// El PR de despliegue los conecta a la línea de comandos del servidor; acá reciben el hub ya abierto.
import type { HubNube, ServiciosNegocio } from './nube';

const fecha = (s: number | null) => (s == null ? '—' : new Date(s * 1000).toISOString().slice(0, 16).replace('T', ' '));

export async function ejecutarComandoNube(argv: readonly string[], o: { nube: HubNube; escribir?: (linea: string) => void; url?: string }): Promise<void> {
  const escribir = o.escribir ?? ((l: string) => console.log(l));
  const [comando, ...resto] = argv;
  const servicios = async (id: string | undefined): Promise<ServiciosNegocio> => {
    if (!id) throw new Error('FALTA_NEGOCIO');
    const s = await o.nube.servicios(id);
    if (!s) throw new Error(`NEGOCIO_INEXISTENTE: ${id}`);
    return s;
  };
  const urlDe = (id: string) => (o.url ? `${o.url.replace(/\/+$/, '')}/n/${id}` : `/n/${id}`);

  switch (comando) {
    case 'alta-negocio': {
      const [id, ...nombre] = resto;
      if (!id || nombre.length === 0) throw new Error('USO: alta-negocio <id> <nombre>');
      const r = await o.nube.altaNegocio(id, nombre.join(' '));
      escribir(`Negocio «${r.negocio.nombre}» dado de alta (${r.negocio.id}, esquema ${r.negocio.esquema}).`);
      escribir(`URL para emparejar sus cajas: ${urlDe(r.negocio.id)}`);
      escribir(`Código para la primera caja: ${r.codigo} (vence ${fecha(r.vence_en)} UTC).`);
      return;
    }
    case 'negocios': {
      const lista = await o.nube.negocios();
      if (lista.length === 0) { escribir('No hay negocios dados de alta.'); return; }
      for (const n of lista) escribir(`${n.id}\t${n.nombre}\t${n.baja_en == null ? 'activo' : `baja ${fecha(n.baja_en)}`}`);
      return;
    }
    case 'codigo': {
      const s = await servicios(resto[0]);
      const { codigo, vence_en } = await s.terminales.generarCodigo();
      escribir(`Código para emparejar una caja de ${resto[0]}: ${codigo} (vence ${fecha(vence_en)} UTC).`);
      return;
    }
    case 'terminales': {
      const lista = await (await servicios(resto[0])).terminales.listar();
      if (lista.length === 0) { escribir('Sin cajas emparejadas.'); return; }
      for (const t of lista) {
        escribir(`${t.origin_id}\t${t.nombre}\t${t.revocada_en != null ? 'revocada' : `último contacto ${fecha(t.ultimo_contacto)}`}`);
      }
      return;
    }
    case 'revocar': {
      const [id, caja] = resto;
      if (!caja) throw new Error('USO: revocar <negocio> <caja>');
      await (await servicios(id)).terminales.revocar(caja);
      escribir(`Caja ${caja} de ${id} revocada: ya no puede sincronizar.`);
      return;
    }
    case 'baja-negocio': {
      if (!resto[0]) throw new Error('FALTA_NEGOCIO');
      await o.nube.bajaNegocio(resto[0]);
      escribir(`Negocio ${resto[0]} dado de baja: sus cajas ya no sincronizan. Sus datos quedan en la base.`);
      return;
    }
    case 'nueva-epoca': {
      const e = await (await servicios(resto[0])).almacen.nuevaEpoca();
      escribir(`Época nueva para ${resto[0]} (la base llegaba hasta el cambio ${e.cursor_al_restaurar ?? 0}). Sus cajas reenvían lo suyo al conectarse.`);
      return;
    }
    default:
      throw new Error(`COMANDO_DESCONOCIDO: ${comando ?? ''}`);
  }
}
