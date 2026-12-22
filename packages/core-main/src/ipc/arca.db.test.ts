import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import * as schema from '@core/db';
import { setupCoreDb, loginAsAdmin, loginAsOperador, clearSession } from '../testing/helpers';
import { invalidateCachedParametro } from './parametros-cache';
import { leerParametro, syncConfiguracion } from '../configuracion';
import { certificadoDePrueba, emitirCertificado } from '../arca/simulador/certificado';
import { iniciarSimuladorArca, type SimuladorArca } from '../arca/simulador/servidor';
import { crearServicioArca, simuladorDesdeEntorno, type DepsArca } from './arca';

const CUIT = '30711111111';
const NEGOCIO = ['arca_condicion_iva', 'arca_cuit', 'arca_domicilio_comercial', 'arca_ingresos_brutos', 'arca_inicio_actividades', 'arca_monto_identificar_centavos', 'arca_razon_social'];
const emisor = {
  cuit: '30-71111111-1', razon_social: 'Kiosco SRL', domicilio_comercial: 'Mitre 100, Rosario', condicion_iva: 'Responsable Inscripto',
  ingresos_brutos: '', inicio_actividades: '2020-03-01', monto_identificar_centavos: null,
};
let db: ReturnType<typeof setupCoreDb>;
let deps: DepsArca;
let sim: SimuladorArca;
const servicio = () => crearServicioArca(db, deps);

beforeEach(async () => {
  db = setupCoreDb();
  invalidateCachedParametro();
  db.insert(schema.configuracion_negocio).values(NEGOCIO.map((id) => ({ id, valor: '', tipo: 'string' as const, ...syncConfiguracion() }))).run();
  db.insert(schema.parametros_sistema).values([
    { clave: 'facturacion_arca_habilitada', valor: 'false', tipo: 'bool' }, { clave: 'arca_punto_venta', valor: '', tipo: 'number' },
    { clave: 'arca_ambiente', valor: 'homologacion', tipo: 'string' }]).run();
  sim = await iniciarSimuladorArca({ puntosVenta: [1, 4] });
  deps = {
    carpeta: fs.mkdtempSync(path.join(os.tmpdir(), 'arca-ipc-')), simulador: sim.urls,
    safeStorage: { isEncryptionAvailable: () => true, encryptString: (s) => Buffer.from(s).reverse(), decryptString: (b) => Buffer.from(b).reverse().toString() },
  };
  loginAsAdmin(db);
});
afterEach(async () => { clearSession(); await sim.cerrar(); fs.rmSync(deps.carpeta, { recursive: true, force: true }); });

/** Emisor, punto de venta, pedido y certificado: la caja lista. */
async function configurar(pv = 4) {
  const s = servicio();
  s.guardarEmisor(emisor);
  s.guardarCaja({ punto_venta: pv });
  const { pedido } = await s.generarPedido({ nombre: 'caja1' });
  s.cargarCertificado({ certPem: emitirCertificado(pedido!.csrPem) });
  return s;
}

describe('datos del emisor y punto de venta', () => {
  it('guarda normalizado y lo devuelve', () => {
    const e = servicio().guardarEmisor(emisor);
    expect(e.emisor).toEqual({ ...emisor, cuit: CUIT });
    expect(leerParametro(db, 'arca_cuit')).toBe(CUIT);
  });

  it('solo sube a las demás cajas lo que cambió', () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    s.guardarEmisor({ ...emisor, razon_social: 'Kiosco SA', monto_identificar_centavos: 1_000_000 });
    const v = (id: string) => db.select().from(schema.configuracion_negocio).where(eq(schema.configuracion_negocio.id, id)).get()!.version;
    expect([v('arca_cuit'), v('arca_razon_social'), v('arca_monto_identificar_centavos'), v('arca_ingresos_brutos')]).toEqual([2, 3, 2, 1]);
  });

  it.each([
    ['cuit', { cuit: '30-71111111-8' }], ['razon_social', { razon_social: ' ' }], ['condicion_iva', { condicion_iva: 'Consumidor Final' }],
    ['inicio_actividades', { inicio_actividades: '2020-02-31' }], ['monto_identificar_centavos', { monto_identificar_centavos: -1 }],
  ])('rechaza %s y no guarda nada', (campo, mal) => {
    expect(() => servicio().guardarEmisor({ ...emisor, ...mal })).toThrow(`VALIDATION:${campo}:`);
    expect(leerParametro(db, 'arca_razon_social')).toBe('');
  });

  it.each([0, 1.5, 100_000, 'uno'])('punto de venta %s: rechazado', (punto_venta) => {
    expect(() => servicio().guardarCaja({ punto_venta })).toThrow('VALIDATION:punto_venta:');
  });

  it('un operador no puede ver ni cambiar nada, pero sí el aviso', () => {
    loginAsOperador(db);
    const s = servicio();
    expect(() => s.estado()).toThrow('FORBIDDEN');
    expect(() => s.guardarEmisor(emisor)).toThrow('FORBIDDEN');
    expect(() => s.cargarCertificado({ certPem: 'x' })).toThrow('FORBIDDEN');
    expect(s.aviso()).toBeNull();
  });
});

describe('certificado', () => {
  it('pedido → certificado: queda en uso, y la clave no sale por ningún lado', async () => {
    const s = await configurar();
    const e = s.estado();
    expect(e).toMatchObject({ pedido: null, certificado: { cuit: CUIT, nombre: 'caja1', dias: 729 }, certificado_ilegible: false });
    expect(JSON.stringify(e)).not.toMatch(/PRIVATE|keyPem/);
    const base = db.select().from(schema.parametros_sistema).all().map((r) => r.valor).join();
    expect(base).not.toMatch(/BEGIN/);
  });

  it('sin datos del emisor no hay pedido', async () => {
    await expect(servicio().generarPedido({ nombre: 'caja1' })).rejects.toThrow('ARCA_EMISOR_INCOMPLETO');
  });

  it('el nombre del pedido lleva solo letras y números', async () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    await expect(s.generarPedido({ nombre: 'caja 1' })).rejects.toThrow('VALIDATION:nombre:');
  });

  it('un segundo pedido no pisa al que espera su certificado, salvo que se confirme', async () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    const uno = await s.generarPedido({ nombre: 'caja1' });
    await expect(s.generarPedido({ nombre: 'caja1' })).rejects.toThrow('ARCA_PEDIDO_PENDIENTE');
    expect(s.estado().pedido).toEqual(uno.pedido);
    const dos = await s.generarPedido({ nombre: 'caja1', reemplazar: true });
    expect(dos.pedido!.csrPem).not.toBe(uno.pedido!.csrPem);
    expect(() => s.cargarCertificado({ certPem: emitirCertificado(uno.pedido!.csrPem) })).toThrow('CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE');
  });

  it('dos pedidos a la vez: queda uno solo', async () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    const r = await Promise.allSettled([s.generarPedido({ nombre: 'a' }), s.generarPedido({ nombre: 'b' })]);
    expect(r.map((x) => x.status).sort()).toEqual(['fulfilled', 'rejected']);
  });

  it('renovar: el certificado viejo sigue en uso hasta cargar el nuevo', async () => {
    const s = await configurar();
    const antes = s.estado().certificado!.huella;
    const { pedido, certificado } = await s.generarPedido({ nombre: 'caja1' });
    expect(certificado!.huella).toBe(antes);
    expect(s.cargarCertificado({ certPem: emitirCertificado(pedido!.csrPem) }).certificado!.huella).not.toBe(antes);
  });

  it('rechaza vencido, todavía no vigente, ilegible o sin pedido', async () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    expect(() => s.cargarCertificado({ certPem: certificadoDePrueba().certPem })).toThrow('ARCA_SIN_PEDIDO');
    const { pedido } = await s.generarPedido({ nombre: 'caja1' });
    const dia = 86_400_000;
    expect(() => s.cargarCertificado({ certPem: emitirCertificado(pedido!.csrPem, { desde: new Date(Date.now() - 9 * dia), dias: 1 }) })).toThrow('CERTIFICADO_VENCIDO');
    expect(() => s.cargarCertificado({ certPem: emitirCertificado(pedido!.csrPem, { desde: new Date(Date.now() + 9 * dia), dias: 1 }) })).toThrow('CERTIFICADO_AUN_NO_VIGENTE');
    expect(() => s.cargarCertificado({ certPem: 'hola' })).toThrow('CERTIFICADO_ILEGIBLE');
    expect(s.estado().certificado).toBeNull();
  });

  it('importa un par existente; si es de otro CUIT pide confirmarlo', () => {
    const s = servicio();
    s.guardarEmisor(emisor);
    const par = certificadoDePrueba({ cuit: '20111111112' });
    expect(() => s.cargarCertificado(par)).toThrow('CERTIFICADO_DE_OTRO_CUIT:20111111112');
    expect(s.estado().certificado).toBeNull();
    expect(s.cargarCertificado({ ...par, aceptarOtroCuit: true }).certificado).toMatchObject({ cuit: '20111111112' });
    expect(() => s.cargarCertificado({ certPem: par.certPem, keyPem: certificadoDePrueba().keyPem })).toThrow('CERTIFICADO_NO_CORRESPONDE_A_LA_CLAVE');
  });

  it('un certificado guardado que no se puede leer se informa, y se puede cargar otro', async () => {
    const s = await configurar();
    for (const f of fs.readdirSync(deps.carpeta)) fs.writeFileSync(path.join(deps.carpeta, f), 'basura');
    expect(s.estado()).toMatchObject({ certificado: null, certificado_ilegible: true });
    expect(s.cargarCertificado(certificadoDePrueba({ cuit: CUIT }))).toMatchObject({ certificado_ilegible: false, certificado: { cuit: CUIT } });
  });
});

describe('probar la conexión', () => {
  const pasos = (r: { pasos: { paso: string; estado: string }[] }) => r.pasos.map((p) => `${p.paso}:${p.estado}`);

  it('sin certificado prueba solo el servidor', async () => {
    const r = await servicio().probar();
    expect(pasos(r)).toEqual(['servidor:ok', 'ticket:falta', 'punto_venta:falta']);
    expect(sim.operaciones).toEqual(['FEDummy']);
  });

  it('todo configurado: ticket, punto de venta y último número; otra prueba reusa el ticket', async () => {
    const s = await configurar();
    const r = await s.probar();
    expect(pasos(r)).toEqual(['servidor:ok', 'ticket:ok', 'punto_venta:ok']);
    expect(r.puntos_venta).toEqual([1, 4]);
    await s.probar();
    await servicio().probar(); // como después de reiniciar
    expect(sim.operaciones.filter((o) => o === 'loginCms')).toHaveLength(1);
  });

  it('punto de venta no habilitado: muestra lo que dice ARCA y cuáles hay', async () => {
    const r = await (await configurar(9)).probar();
    expect(r.pasos[2]).toMatchObject({ paso: 'punto_venta', estado: 'error', mensaje: expect.stringContaining('no se encuentra habilitado') });
    expect(r.puntos_venta).toEqual([1, 4]);
  });

  it('ARCA rechaza el ticket: queda en ese paso, con su categoría', async () => {
    const s = await configurar();
    sim.fallar('ticket_vigente');
    const r = await s.probar();
    expect(r.pasos[1]).toMatchObject({ estado: 'error', categoria: 'ticket_vigente' });
    expect(pasos(r)[2]).toBe('punto_venta:falta');
  });

  it('sin conexión', async () => {
    const s = await configurar();
    await sim.cerrar();
    expect((await s.probar()).pasos[0]).toMatchObject({ estado: 'error', categoria: 'sin_conexion' });
  });
});

describe('aviso de vencimiento', () => {
  it('solo con la facturación encendida', async () => {
    const s = await configurar();
    expect(s.aviso()).toBeNull();
    db.update(schema.parametros_sistema).set({ valor: 'true' }).where(eq(schema.parametros_sistema.clave, 'facturacion_arca_habilitada')).run();
    expect(s.aviso()).toEqual({ dias: 729 });
    fs.rmSync(deps.carpeta, { recursive: true });
    fs.mkdirSync(deps.carpeta);
    expect(s.aviso()).toEqual({ dias: null });
  });
});

describe('simuladorDesdeEntorno', () => {
  const env = { GESTION_ARCA_SIMULADOR: 'http://127.0.0.1:9100' };
  it('solo en desarrollo y solo en esta PC', () => {
    expect(simuladorDesdeEntorno(env, true)).toBeUndefined();
    expect(simuladorDesdeEntorno({}, false)).toBeUndefined();
    expect(simuladorDesdeEntorno(env, false)).toEqual({ wsaa: 'http://127.0.0.1:9100/ws/services/LoginCms', wsfe: 'http://127.0.0.1:9100/wsfev1/service.asmx' });
    expect(() => simuladorDesdeEntorno({ GESTION_ARCA_SIMULADOR: 'http://otro.com' }, false)).toThrow('ARCA_URL_INSEGURA');
  });
});
