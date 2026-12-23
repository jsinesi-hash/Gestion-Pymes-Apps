// Emisor contra el simulador: cada corte posible, sin pedir dos veces el mismo comprobante (ADR-162, «Emisión»).
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import * as schema from '@core/db';
import { setupCoreDb } from '../testing/helpers';
import { syncConfiguracion } from '../configuracion';
import { invalidateCachedParametro } from '../ipc/parametros-cache';
import { crearClienteArca, ErrorArca, type ClienteArca, type TicketAcceso } from './index';
import { crearEmisor, type Emisor } from './emisor';
import { crearFactura } from './factura';
import { certificadoDePrueba } from './simulador/certificado';
import { iniciarSimuladorArca, type SimuladorArca } from './simulador/servidor';

const MIN = 60_000;
const DIA = 24 * 60 * MIN;
const par = certificadoDePrueba();
let db: ReturnType<typeof setupCoreDb>;
let sim: SimuladorArca;
let reloj: number;
let guardado: TicketAcceso | null;
let emisor: Emisor;
let antesDeEnviar: (() => void) | null;
let n = 0;

function nuevoEmisor(puntoVenta = 1): Emisor {
  const { cliente } = crearClienteArca({
    ambiente: 'homologacion', cuit: '30711111111', par, simulador: sim.urls, ahora: () => reloj,
    almacen: { leer: () => guardado, guardar: (t) => { guardado = t; } },
  });
  const espia: ClienteArca = { ...cliente, solicitarCae: (p) => { antesDeEnviar?.(); return cliente.solicitarCae(p); } };
  return crearEmisor({ db, ahora: () => reloj, ambiente: () => 'homologacion', conectar: () => ({ cliente: espia, puntoVenta }) });
}

beforeEach(async () => {
  db = setupCoreDb();
  invalidateCachedParametro();
  n = 0;
  guardado = null;
  antesDeEnviar = null;
  reloj = Date.UTC(2026, 11, 22, 15);
  db.insert(schema.configuracion_negocio).values(Object.entries({ arca_condicion_iva: 'Responsable Inscripto', arca_monto_identificar_centavos: '1000000' })
    .map(([id, valor]) => ({ id, valor, tipo: 'string' as const, ...syncConfiguracion() }))).run();
  db.insert(schema.parametros_sistema).values([{ clave: 'facturacion_arca_habilitada', valor: 'true', tipo: 'bool' }, { clave: 'arca_ambiente', valor: 'homologacion', tipo: 'string' }]).run();
  const now = new Date(reloj);
  db.insert(schema.cliente).values({
    id: 'cf', tipo_documento: 'DNI', numero_documento: '0', nombre: 'Consumidor', apellido: 'Final', condicion_fiscal: 'Consumidor Final',
    usuario_creacion_id: 'u', fecha_creacion: now, origin_id: 'C1', updated_at: now,
  }).run();
  sim = await iniciarSimuladorArca({ ahora: () => reloj, puntosVenta: [1, 2] });
  emisor = nuevoEmisor();
  reloj += 1000;
});
afterEach(() => sim.cerrar());

function vender(totalCentavos = 12_100): string {
  const now = new Date(reloj);
  const f = db.transaction((tx) => crearFactura(tx, {
    ventaId: `v${++n}`, clienteId: 'cf', totalCentavos, now, sync: { version: 1, origin_id: 'C1', sync_state: 'pending', updated_at: now },
    lineas: [{ subtotalCentavos: totalCentavos, alicuotaIva: 21, impuestoTipo: 'iva' }],
  }))!;
  reloj += 1000;
  return f.id;
}
const fila = (id: string) => db.select().from(schema.comprobante).where(eq(schema.comprobante.id, id)).get()!;
const envio = (id: string) => db.select().from(schema.comprobante_envio).where(eq(schema.comprobante_envio.comprobante_id, id)).get();
/** Como si lo emitido hasta acá lo hubiera hecho otro sistema: esta base no lo conoce. */
const olvidar = () => db.update(schema.comprobante).set({ punto_venta: 9, cae: 'otro' }).run();
const pedidos = () => sim.operaciones.filter((o) => o === 'FECAESolicitar').length;

describe('emisión', () => {
  it('pide el CAE, lo guarda y saca la factura de la cola', async () => {
    const id = vender();
    await emisor.procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado', numero: '1', punto_venta: 1, cae: sim.comprobantes[0]!.cae, importe_neto_centavos: 10_000, importe_iva_centavos: 2_100 });
    expect(fila(id).cae_vencimiento!.toISOString()).toBe('2027-01-01T15:00:00.000Z');
    expect(envio(id)).toMatchObject({ numero_enviado: null, ultimo_error: null });
  });

  it('varias ventas, dos pedidos a la vez: numeradas en orden y una sola vez cada una', async () => {
    const ids = [vender(), vender(), vender()];
    await Promise.all([emisor.procesar(), emisor.procesar()]);
    expect(ids.map((i) => fila(i).numero)).toEqual(['1', '2', '3']);
    expect(pedidos()).toBe(3);
  });

  it('guarda el número antes de mandar el pedido', async () => {
    const id = vender();
    let antes: unknown;
    antesDeEnviar = () => { antes = envio(id)?.numero_enviado; };
    await emisor.procesar();
    expect(antes).toBe(1);
  });

  it('la fecha es la del día en que se pide', async () => {
    const id = vender();
    reloj += 9 * DIA;
    await emisor.procesar();
    expect(fila(id).fecha_emision.toISOString().slice(0, 10)).toBe('2026-12-31');
  });

  it('rechazada: guarda el motivo, no se reintenta y sigue con la próxima', async () => {
    const [a, b] = [vender(), vender()];
    sim.fallar('rechazo');
    await emisor.procesar();
    expect(fila(a)).toMatchObject({ estado: 'rechazado', cae: null });
    expect(fila(a).observaciones_arca).toContain('99001');
    expect(fila(b).estado).toBe('autorizado');
    expect(envio(a)).toMatchObject({ numero_enviado: null });
  });

  it('autorizada con observaciones: quedan guardadas', async () => {
    const id = vender();
    sim.fallar('observacion');
    await emisor.procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado' });
    expect(fila(id).observaciones_arca).toContain('99002');
  });

  it('un pedido mal armado no traba la cola: queda rechazado', async () => {
    const [a, b] = [vender(), vender()];
    db.update(schema.comprobante).set({ importe_total_centavos: 1 }).where(eq(schema.comprobante.id, a)).run();
    await emisor.procesar();
    expect(fila(a)).toMatchObject({ estado: 'rechazado', observaciones_arca: 'PEDIDO_CAE_INVALIDO: importes' });
    expect(fila(b)).toMatchObject({ estado: 'autorizado', numero: '1' });
  });

  it('una pendiente de otro ambiente no se manda', async () => {
    const id = vender();
    db.update(schema.comprobante).set({ ambiente: 'produccion' }).where(eq(schema.comprobante.id, id)).run();
    await emisor.procesar();
    expect(fila(id).estado).toBe('pendiente_cae');
    expect(sim.operaciones).toEqual([]);
  });
});

describe('fallas', () => {
  it('ARCA falla de su lado: espera cada vez más y no repite antes', async () => {
    const id = vender();
    sim.fallar('error_500');
    await emisor.procesar();
    expect(envio(id)).toMatchObject({ intentos: 1, ultimo_error: expect.stringContaining('transitorio|') });
    const operaciones = sim.operaciones.length;
    await emisor.procesar();
    expect(sim.operaciones).toHaveLength(operaciones);
    reloj += 30_000;
    sim.fallar('error_500');
    await emisor.procesar();
    expect(envio(id)!.proximo_intento_at!.getTime() - reloj).toBeGreaterThan(50_000);
    reloj += 61_000;
    await emisor.procesar();
    expect(fila(id).estado).toBe('autorizado');
  });

  it('reintentar() no espera', async () => {
    const id = vender();
    sim.fallar('error_500');
    await emisor.procesar();
    emisor.reintentar();
    await emisor.procesar();
    expect(fila(id).estado).toBe('autorizado');
  });

  it('ARCA otorgó el CAE y se cortó: lo recupera, sin pedir otro', async () => {
    const id = vender();
    sim.fallar('corte_despues');
    await emisor.procesar();
    expect(fila(id).estado).toBe('pendiente_cae');
    reloj += MIN;
    await emisor.procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado', numero: '1', cae: sim.comprobantes[0]!.cae });
    expect(sim.comprobantes).toHaveLength(1);
  });

  it('lo mismo si la app se cerró en el medio y vuelve al día siguiente', async () => {
    const id = vender();
    sim.fallar('corte_despues');
    await emisor.procesar();
    reloj += DIA;
    await nuevoEmisor().procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado', numero: '1' });
    expect(fila(id).fecha_emision.toISOString().slice(0, 10)).toBe('2026-12-22');
    expect(sim.comprobantes).toHaveLength(1);
  });

  it('se cortó antes de otorgarlo: consulta, no existe y lo vuelve a pedir', async () => {
    const id = vender();
    sim.fallar('corte_antes');
    await emisor.procesar();
    reloj += MIN;
    await emisor.procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado', numero: '1' });
    expect(sim.comprobantes).toHaveLength(1);
  });

  it('con una en duda, las demás esperan aunque sean iguales', async () => {
    const [a, b] = [vender(), vender()];
    sim.fallar('corte_despues');
    await emisor.procesar();
    expect([fila(a).estado, fila(b).estado]).toEqual(['pendiente_cae', 'pendiente_cae']);
    reloj += MIN;
    await emisor.procesar();
    expect([fila(a).numero, fila(b).numero]).toEqual(['1', '2']);
    expect(sim.comprobantes).toHaveLength(2);
  });

  it('el número guardado resultó ser de otro comprobante: pide el siguiente', async () => {
    const otra = vender(50_000);
    await emisor.procesar();
    const id = vender();
    db.update(schema.comprobante).set({ punto_venta: 1 }).where(eq(schema.comprobante.id, id)).run();
    db.update(schema.comprobante_envio).set({ numero_enviado: 1, enviado_en: new Date(reloj) }).where(eq(schema.comprobante_envio.comprobante_id, id)).run();
    await emisor.procesar();
    expect([fila(otra).numero, fila(id).numero]).toEqual(['1', '2']);
  });

  it('una consulta con el punto de venta que se usó, aunque la caja haya cambiado', async () => {
    const id = vender();
    sim.fallar('corte_despues');
    await emisor.procesar();
    reloj += MIN;
    await nuevoEmisor(2).procesar();
    expect(fila(id)).toMatchObject({ estado: 'autorizado', punto_venta: 1, numero: '1' });
  });

  it('sin certificado: queda pendiente con el motivo', async () => {
    const id = vender();
    const sin = crearEmisor({ db, ahora: () => reloj, ambiente: () => 'homologacion', conectar: () => { throw new ErrorArca('configuracion', 'SIN_CERTIFICADO'); } });
    await sin.procesar();
    expect(envio(id)!.ultimo_error).toBe('configuracion|ARCA_SIN_CERTIFICADO');
  });
});

describe('base restaurada de un backup', () => {
  it('la venta ya se había facturado después del backup: recupera ese CAE', async () => {
    const [a, b] = [vender(12_100), vender(24_200)];
    const copia = { ...envio(b)! };
    await emisor.procesar();
    // El backup es de antes de facturar: vuelven las dos a pendiente, sin rastro del número.
    for (const id of [a, b]) {
      db.update(schema.comprobante).set({ estado: 'pendiente_cae', numero: null, cae: null, cae_vencimiento: null, punto_venta: null }).where(eq(schema.comprobante.id, id)).run();
      db.update(schema.comprobante_envio).set({ ...copia, comprobante_id: id }).where(eq(schema.comprobante_envio.comprobante_id, id)).run();
    }
    reloj += DIA;
    const nuevo = nuevoEmisor();
    const c = (reloj += 1000, vender(12_100));
    await nuevo.procesar();
    expect([a, b, c].map((i) => fila(i).numero)).toEqual(['1', '2', '3']);
    expect(sim.comprobantes).toHaveLength(3);
  });

  it('punto de venta que ya venía con facturas de otro sistema: no recorre su historia', async () => {
    for (let i = 0; i < 5; i++) vender(1_000 + i);
    await emisor.procesar();
    olvidar();
    reloj += 3 * DIA;
    const id = vender();
    await nuevoEmisor().procesar();
    expect(fila(id).numero).toBe('6');
    expect(sim.operaciones.filter((o) => o === 'FECompConsultar')).toHaveLength(1);
  });

  it('una venta recién hecha nunca toma el CAE de otra igual', async () => {
    vender();
    await emisor.procesar();
    olvidar();
    const id = vender();
    await emisor.procesar();
    expect(fila(id).numero).toBe('2');
  });
});
