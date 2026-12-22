// Ciclo completo contra el simulador. Va con el runner de Electron (sin base) para ejercitar la criptografía y el HTTP del
// mismo binario que usa la app.
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { cbteTipo, importesFiscales, type ClaseCbte, type Letra } from '@ferreteria/shared';
import { crearClienteArca } from './index';
import { certificadoDePrueba } from './simulador/certificado';
import { iniciarSimuladorArca, type SimuladorArca } from './simulador/servidor';
import type { ClienteArca, PedidoCae, TicketAcceso } from './tipos';

const MIN = 60_000;
const par = certificadoDePrueba();
let sim: SimuladorArca;
let cliente: ClienteArca;
let reloj: number;
let guardado: TicketAcceso | null;
const crear = () => crearClienteArca({
  ambiente: 'homologacion', cuit: '30711111118', par, simulador: sim.urls, ahora: () => reloj,
  almacen: { leer: () => guardado, guardar: (t) => { guardado = t; } },
}).cliente;

beforeEach(async () => {
  reloj = Date.now();
  guardado = null;
  sim = await iniciarSimuladorArca({ ahora: () => reloj, ventanaMs: 10 * MIN });
  cliente = crear();
});
afterEach(() => sim.cerrar());

const pedido = (letra: Letra, clase: ClaseCbte, numero: number): PedidoCae => ({
  puntoVenta: 1, cbteTipo: cbteTipo(letra, clase), numero, fecha: '20261222',
  ...(letra === 'A' ? { docTipo: 80, docNumero: '20111111112', condicionIvaReceptorId: 1 } : { docTipo: 99, docNumero: '0', condicionIvaReceptorId: 5 }),
  importes: importesFiscales({ letra, totalCentavos: 30_000, lineas: [
    { subtotalCentavos: 12_103, alicuotaIva: 21, impuestoTipo: 'iva' }, { subtotalCentavos: 9_999, alicuotaIva: 10.5, impuestoTipo: 'iva' },
    { subtotalCentavos: 5_000, alicuotaIva: 0, impuestoTipo: 'exento' }, { subtotalCentavos: 3_000, alicuotaIva: 0, impuestoTipo: 'no_gravado' }] }),
  ...(clase === 'factura' ? {} : { asociados: [{ cbteTipo: cbteTipo(letra, 'factura'), puntoVenta: 1, numero: 1, fecha: '20261222' }] }),
});

describe('cliente de ARCA contra el simulador', () => {
  it.each(['A', 'B', 'C'] as const)('factura, nota de crédito y nota de débito %s, cada una con su numeración', async (letra) => {
    for (const clase of ['factura', 'nota_credito', 'nota_debito'] as const) {
      const tipo = cbteTipo(letra, clase);
      expect(await cliente.ultimoAutorizado(1, tipo)).toBe(0);
      const r = await cliente.solicitarCae(pedido(letra, clase, 1));
      expect(r).toMatchObject({ resultado: 'aprobado', numero: 1 });
      expect(await cliente.ultimoAutorizado(1, tipo)).toBe(1);
      expect(await cliente.consultar(1, tipo, 1)).toMatchObject({ totalCentavos: 30_000, cae: r.resultado === 'aprobado' && r.cae });
    }
    expect(sim.operaciones.filter((o) => o === 'loginCms')).toHaveLength(1);
  });

  it('corte después de autorizar: el pedido queda desconocido y la consulta recupera el CAE', async () => {
    sim.fallar('corte_despues');
    await expect(cliente.solicitarCae(pedido('B', 'factura', 1))).rejects.toMatchObject({ categoria: 'desconocido' });
    expect(await cliente.consultar(1, 6, 1)).toMatchObject({ cae: sim.comprobantes[0]!.cae });
    expect(await cliente.solicitarCae(pedido('B', 'factura', 1))).toMatchObject({ resultado: 'rechazado', motivos: [{ codigo: 10016 }] });
  });

  it('corte antes de autorizar: también es desconocido, y la consulta dice que no existe', async () => {
    sim.fallar('corte_antes');
    await expect(cliente.solicitarCae(pedido('B', 'factura', 1))).rejects.toMatchObject({ categoria: 'desconocido' });
    expect(await cliente.consultar(1, 6, 1)).toBeNull();
    expect(await cliente.solicitarCae(pedido('B', 'factura', 1))).toMatchObject({ resultado: 'aprobado' });
  });

  it('rechazo, observación y error 500 a pedido', async () => {
    sim.fallar('rechazo');
    expect(await cliente.solicitarCae(pedido('B', 'factura', 1))).toMatchObject({ resultado: 'rechazado' });
    sim.fallar('error_500');
    await expect(cliente.solicitarCae(pedido('B', 'factura', 1))).rejects.toMatchObject({ categoria: 'transitorio' });
    sim.fallar('observacion');
    expect(await cliente.solicitarCae(pedido('B', 'factura', 1))).toMatchObject({ resultado: 'aprobado', observaciones: [{ codigo: 99002 }] });
    expect(sim.comprobantes).toHaveLength(1);
  });

  it('un ticket que ARCA deja de aceptar se renueva solo; recién dado, espera', async () => {
    await cliente.ultimoAutorizado(1, 6);
    sim.fallar('ticket_invalido');
    await expect(cliente.ultimoAutorizado(1, 6)).rejects.toMatchObject({ categoria: 'autenticacion' });
    reloj += 11 * MIN;
    sim.fallar('ticket_invalido');
    expect(await cliente.ultimoAutorizado(1, 6)).toBe(0);
    expect(sim.operaciones.filter((o) => o === 'loginCms')).toHaveLength(2);
  });

  it('reiniciar la app no pide otro ticket; si se perdió, ARCA lo niega hasta que pasa la ventana', async () => {
    await cliente.ultimoAutorizado(1, 6);
    expect(await crear().ultimoAutorizado(1, 6)).toBe(0);
    guardado = null;
    const otro = crear();
    await expect(otro.ultimoAutorizado(1, 6)).rejects.toMatchObject({ categoria: 'ticket_vigente' });
    reloj += 10 * MIN;
    expect(await otro.ultimoAutorizado(1, 6)).toBe(0);
  });

  it('puntos de venta y estado', async () => {
    expect(await cliente.puntosVenta()).toEqual([{ numero: 1, tipo: 'CAE', habilitado: true }]);
    expect(await cliente.estado()).toEqual({ aplicacion: 'OK', base: 'OK', autenticacion: 'OK' });
    await expect(cliente.ultimoAutorizado(9, 6)).rejects.toMatchObject({ codigo: '11002' });
  });
});
