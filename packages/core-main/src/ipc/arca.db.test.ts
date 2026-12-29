import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { eq } from 'drizzle-orm';
import type { LineaFiscal } from '@ferreteria/shared';
import * as schema from '@core/db';
import { setupCoreDb, loginAsAdmin, loginAsOperador, clearSession } from '../testing/helpers';
import { invalidateCachedParametro } from './parametros-cache';
import { leerParametro, syncConfiguracion } from '../configuracion';
import { certificadoDePrueba, emitirCertificado } from '../arca/simulador/certificado';
import { iniciarSimuladorArca, type SimuladorArca } from '../arca/simulador/servidor';
import { confirmarVenta } from '../venta/confirmar-venta';
import { anularVenta } from '../venta/anular-venta';
import { getSession } from '../auth/session';
import { texto, todos } from '../arca/xml';
import { crearExportarEjecutar, EXPORTADORES_CORE } from './exportar';
import { crearServicioArca, simuladorDesdeEntorno, type DepsArca } from './arca';

const CUIT = '30711111111';
const NEGOCIO = ['arca_condicion_iva', 'arca_cuit', 'arca_domicilio_comercial', 'arca_ingresos_brutos', 'arca_inicio_actividades', 'arca_monto_identificar_centavos', 'arca_razon_social'];
const emisor = {
  cuit: '30-71111111-1', razon_social: 'Kiosco SRL', domicilio_comercial: 'Mitre 100, Rosario', condicion_iva: 'Responsable Inscripto',
  ingresos_brutos: '901-123456-7', inicio_actividades: '2020-03-01', monto_identificar_centavos: null,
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
    expect([v('arca_cuit'), v('arca_razon_social'), v('arca_monto_identificar_centavos'), v('arca_ingresos_brutos')]).toEqual([2, 3, 2, 2]);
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

describe('formato de la factura impresa', () => {
  it('rollo de fábrica; se puede pasar a A4 y no se pierde al cambiar el punto de venta', () => {
    const s = servicio();
    expect(s.estado().formato).toBe('rollo');
    expect(s.guardarCaja({ punto_venta: 4, formato: 'a4' }).formato).toBe('a4');
    expect(s.guardarCaja({ punto_venta: 5 }).formato).toBe('a4');
    expect(() => s.guardarCaja({ punto_venta: 5, formato: 'a5' })).toThrow('VALIDATION:formato:');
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
    expect(s.aviso()).toEqual({ dias: 729, pendientes: 0, desde: null, rechazados: 0 });
    fs.rmSync(deps.carpeta, { recursive: true });
    fs.mkdirSync(deps.carpeta);
    expect(s.aviso()).toEqual({ dias: null, pendientes: 0, desde: null, rechazados: 0 });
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

describe('facturar al vender', () => {
  const completo = { ...emisor, monto_identificar_centavos: 1_000_000 };
  const COBRO = { subtotal_centavos: 12_100, descuento_global: 0, importe_iva_centavos: 2_100, total_centavos: 12_100, ajuste_redondeo_centavos: 0 };

  function preparar() {
    const now = new Date();
    const sync = { origin_id: 'C1', updated_at: now };
    db.insert(schema.cliente).values([
      { id: 'cf', tipo_documento: 'CUIT' as const, numero_documento: '00000000000', nombre: 'Consumidor', apellido: 'Final', condicion_fiscal: 'Consumidor Final' as const, usuario_creacion_id: 'u', fecha_creacion: now, ...sync },
      { id: 'ri', tipo_documento: 'CUIT' as const, numero_documento: '20-11111111-2', nombre: 'Ana', apellido: 'Paz', condicion_fiscal: 'Responsable Inscripto' as const, usuario_creacion_id: 'u', fecha_creacion: now, ...sync },
      { id: 'ri-dni', tipo_documento: 'DNI' as const, numero_documento: '11111111', nombre: 'Leo', apellido: 'Sosa', condicion_fiscal: 'Responsable Inscripto' as const, usuario_creacion_id: 'u', fecha_creacion: now, ...sync },
    ]).run();
    db.insert(schema.caja).values({ id: 'caja', usuario_id: getSession()!.userId, fecha_apertura: now, ...sync }).run();
  }
  async function lista() {
    preparar();
    const s = await configurar();
    s.guardarEmisor(completo);
    s.encender({ encendida: true });
    return s;
  }
  const vender = (cliente_id = 'cf', cobro = COBRO, lineas?: LineaFiscal[]) => confirmarVenta(db, {
    caja_id: 'caja', cliente_id, ...cobro, pagos: [{ medio_pago: 'efectivo', monto_centavos: cobro.total_centavos }],
  }, { aplicarLineas: () => lineas ?? [{ subtotalCentavos: cobro.subtotal_centavos, alicuotaIva: 21, impuestoTipo: 'iva' }] }).venta.id;
  const anular = (venta_id: string) => anularVenta(db, { venta_id, motivo: 'error', supervisor_credenciales: { nombre_usuario: 'admin', password: 'admin1234' } }, { revertirLineas: () => undefined });
  const facturas = () => db.select().from(schema.comprobante).all().filter((c) => c.tipo !== 'ticket_interno');

  it('apagada: la venta sale solo con su ticket interno', async () => {
    preparar();
    const s = await configurar();
    const id = vender();
    expect(facturas()).toEqual([]);
    expect(await s.factura({ venta_id: id, esperar: true })).toBeNull();
    await s.procesar();
    expect(sim.operaciones).toEqual([]);
  });

  it('para encenderla tiene que estar todo cargado', async () => {
    expect(servicio().estado().falta).toEqual(['cuit', 'razon_social', 'domicilio_comercial', 'condicion_iva', 'ingresos_brutos', 'inicio_actividades', 'monto_identificar_centavos', 'punto_venta', 'certificado']);
    const s = await configurar();
    expect(s.estado().falta).toEqual(['monto_identificar_centavos']);
    expect(() => s.encender({ encendida: true })).toThrow('ARCA_CONFIGURACION_INCOMPLETA');
    s.guardarEmisor(completo);
    expect(s.encender({ encendida: true })).toMatchObject({ habilitada: true, falta: [], pendientes: 0 });
    expect(s.encender({ encendida: false }).habilitada).toBe(false);
    loginAsOperador(db);
    expect(() => s.encender({ encendida: true })).toThrow('FORBIDDEN');
  });

  it('el mostrador espera el CAE; un operador puede ver la factura', async () => {
    const s = await lista();
    loginAsOperador(db);
    const id = vender();
    expect(await s.factura({ venta_id: id })).toMatchObject({ estado: 'pendiente_cae', error: null });
    expect(await s.factura({ venta_id: id, esperar: true })).toMatchObject({
      estado: 'autorizado', cbte_tipo: 6, punto_venta: 4, numero: 1, cae: sim.comprobantes[0]!.cae, de_prueba: true, error: null });
    expect(s.aviso()).toMatchObject({ pendientes: 0 });
  });

  it('la factura impresa sale con los datos con que se emitió, aunque después cambien', async () => {
    const s = await lista();
    s.guardarCaja({ punto_venta: 4, formato: 'a4' });
    const venta_id = vender();
    expect(s.facturaImpresa({ venta_id })).toBeNull(); // todavía sin CAE
    const f = (await s.factura({ venta_id, esperar: true }))!;
    s.guardarEmisor({ ...emisor, cuit: '20-11111111-2', razon_social: 'Otro SA', domicilio_comercial: 'Otro 1', ingresos_brutos: 'x', inicio_actividades: '2021-01-01', monto_identificar_centavos: 1 });
    loginAsOperador(db);
    const i = s.facturaImpresa({ venta_id })!;
    expect(i).toMatchObject({
      formato: 'a4', cbte_tipo: 6, punto_venta: 4, numero: 1, cae: f.cae, de_prueba: true, medios_pago: ['efectivo'],
      emisor: { cuit: CUIT, razon_social: 'Kiosco SRL', domicilio_comercial: 'Mitre 100, Rosario', condicion_iva: 'Responsable Inscripto', ingresos_brutos: '901-123456-7', inicio_actividades: '2020-03-01' },
      receptor: { condicion_iva: 'Consumidor Final', doc_tipo: 99 },
    });
    expect(i.importes.alicuotas).toMatchObject([{ alicuota: 21 }]);
    expect(i.importes.netoCentavos + i.importes.ivaCentavos).toBe(i.importes.totalCentavos);
    expect(i.fecha).toMatch(/^\d{4}-\d{2}-\d{2}$/);
    expect(JSON.parse(atob(i.qr.split('?p=')[1]!))).toMatchObject({ cuit: Number(CUIT), nroCmp: 1, fecha: i.fecha, codAut: Number(f.cae) });
  });

  it('si ARCA no contesta a tiempo, el mostrador sigue y el CAE llega después', async () => {
    deps = { ...deps, esperaMs: 1 };
    const s = await lista();
    const id = vender();
    expect((await s.factura({ venta_id: id, esperar: true }))!.estado).toBe('pendiente_cae');
    await s.procesar();
    expect((await s.factura({ venta_id: id }))!.estado).toBe('autorizado');
  });

  it('ARCA caída: queda pendiente con el motivo, se cuenta y sale sola al volver', async () => {
    const s = await lista();
    const id = vender();
    sim.fallar('error_500');
    expect(await s.factura({ venta_id: id, esperar: true })).toMatchObject({ estado: 'pendiente_cae', error: { categoria: 'transitorio' } });
    expect(s.aviso()).toMatchObject({ pendientes: 1 });
    await s.probar();
    await s.procesar();
    expect(await s.factura({ venta_id: id })).toMatchObject({ estado: 'autorizado', numero: 1 });
  });

  it('factura A a un responsable inscripto; sin CUIT queda rechazada y la venta sale igual', async () => {
    const s = await lista();
    expect(await s.factura({ venta_id: vender('ri'), esperar: true })).toMatchObject({ estado: 'autorizado', cbte_tipo: 1 });
    expect(await s.factura({ venta_id: vender('ri-dni'), esperar: true })).toMatchObject({ estado: 'rechazado', observaciones: 'RECEPTOR_SIN_CUIT' });
    expect(await s.factura({ venta_id: vender('cf', { ...COBRO, subtotal_centavos: 1_000_000, total_centavos: 1_000_000 }), esperar: true }))
      .toMatchObject({ estado: 'rechazado', observaciones: 'RECEPTOR_SIN_IDENTIFICAR' });
  });

  it('monotributo: factura C, sin discriminar IVA', async () => {
    const s = await lista();
    s.guardarEmisor({ ...completo, condicion_iva: 'Monotributo' });
    expect(await s.factura({ venta_id: vender(), esperar: true })).toMatchObject({ estado: 'autorizado', cbte_tipo: 11 });
    expect(facturas()[0]).toMatchObject({ importe_neto_centavos: 12_100, importe_iva_centavos: 0 });
    expect(db.select().from(schema.comprobante_iva).all()).toEqual([]);
  });

  it('anular: se puede si ARCA nunca la recibió, y ya no se pide', async () => {
    const s = await lista();
    const id = vender();
    anular(id);
    await s.procesar();
    expect(facturas()[0]).toMatchObject({ estado: 'anulado' });
    expect(sim.comprobantes).toEqual([]);
    expect(s.aviso()).toMatchObject({ pendientes: 0 });
  });

  describe('servicios', () => {
    const linea = (subtotalCentavos: number, extra: Partial<LineaFiscal> = {}): LineaFiscal => ({ subtotalCentavos, alicuotaIva: 21, impuestoTipo: 'iva', ...extra });
    const servicio = (n: number) => linea(n, { concepto: 'servicio', fechaServicio: '2026-12-01' });
    const CAMPOS = ['Concepto', 'FchServDesde', 'FchServHasta', 'FchVtoPago'];
    const mandado = (n: number) => CAMPOS.map((c) => texto(sim.comprobantes[n]!.detalle, c));

    it('solo productos: concepto 1, sin fechas, y nada nuevo en la base', async () => {
      const s = await lista();
      const id = vender();
      await s.procesar();
      expect(mandado(0)).toEqual(['1', undefined, undefined, undefined]);
      expect(facturas()).toMatchObject([{ concepto: null, servicio_desde: null, servicio_hasta: null, vencimiento_pago: null }]);
      expect(s.facturaImpresa({ venta_id: id })).toMatchObject({ servicio: null });
    });

    it.each([['2', [servicio(12_100)]], ['3', [servicio(6_050), linea(6_050)]]])('concepto %s: fechas en la factura, en la impresa y en sus notas', async (concepto, lineas) => {
      const s = await lista();
      const id = vender('cf', COBRO, lineas);
      await s.procesar();
      const emitida = texto(sim.comprobantes[0]!.detalle, 'CbteFch');
      expect(mandado(0)).toEqual([concepto, '20261201', '20261201', emitida]);
      const impresa = { desde: '2026-12-01', hasta: '2026-12-01', vencimiento_pago: emitida!.replace(/(....)(..)(..)/, '$1-$2-$3') };
      expect(s.facturaImpresa({ venta_id: id })).toMatchObject({ servicio: impresa });
      s.notaDebito({ venta_id: id, importe_centavos: 1_210, alicuota: 21, motivo: 'Recargo', medio_pago: 'efectivo', supervisor_credenciales: { nombre_usuario: 'admin', password: 'admin1234' } });
      await s.procesar();
      anular(id);
      const f = (await s.factura({ venta_id: id, esperar: true }))!;
      await s.procesar();
      expect(sim.comprobantes.map((c) => c.cbteTipo)).toEqual([6, 7, 8, 8]);
      for (const n of [1, 2, 3]) expect(mandado(n).slice(0, 3)).toEqual([concepto, '20261201', '20261201']);
      expect(s.facturaImpresa({ venta_id: id, comprobante_id: f.notas[0]!.id })).toMatchObject({ servicio: impresa });
    });
  });

  describe('notas', () => {
    const CREDENCIALES = { nombre_usuario: 'admin', password: 'admin1234' };
    const notas = () => facturas().filter((c) => c.tipo === 'nota_credito' || c.tipo === 'nota_debito');
    const asociado = (n: number) => {
      const a = todos(sim.comprobantes[n]!.detalle, 'CbtesAsoc', 'CbteAsoc')[0]!;
      return ['Tipo', 'PtoVta', 'Nro'].map((k) => Number(texto(a, k)));
    };
    const debito = (venta_id: string, extra = {}) => ({ venta_id, importe_centavos: 1_210, alicuota: 21, motivo: 'Flete', medio_pago: 'efectivo', supervisor_credenciales: CREDENCIALES, ...extra });
    const movimientos = (tipo: string) => db.select().from(schema.movimiento_caja).where(eq(schema.movimiento_caja.referencia_tipo, tipo)).all().map((m) => [m.tipo, m.forma_pago, m.monto_centavos]);

    it('anular una facturada: sale la nota de crédito por el total, asociada, una sola vez', async () => {
      const s = await lista();
      const id = vender();
      await s.procesar();
      anular(id);
      expect(notas()).toMatchObject([{ tipo: 'nota_credito', cbte_tipo: 8, estado: 'pendiente_cae', numero: null, cae: null, motivo: 'error' }]);
      const f = (await s.factura({ venta_id: id, esperar: true }))!;
      expect(f).toMatchObject({ estado: 'autorizado', venta_anulada: true, notas: [{ estado: 'autorizado', cbte_tipo: 8, numero: 1, importe_total_centavos: 12_100 }] });
      await s.procesar();
      await s.procesar();
      expect(sim.comprobantes).toHaveLength(2);
      expect(asociado(1)).toEqual([6, 4, 1]);
      const iva = db.select().from(schema.comprobante_iva).where(eq(schema.comprobante_iva.comprobante_id, notas()[0]!.id)).all();
      expect(iva).toMatchObject([{ alicuota_id: 5, base_centavos: 10_000, importe_centavos: 2_100 }]);
    });

    it('en duda y había quedado autorizada: primero se resuelve y después sale la nota', async () => {
      const s = await lista();
      const id = vender();
      sim.fallar('corte_despues');
      await s.procesar();
      expect(() => s.guardarEmisor({ ...completo, cuit: '20-11111111-2' })).toThrow('ARCA_ENVIO_EN_CURSO');
      anular(id);
      expect(notas()).toEqual([]);
      await s.probar(); // saltea la espera
      await s.procesar();
      expect(facturas().map((c) => [c.cbte_tipo, c.estado])).toEqual([[6, 'autorizado'], [8, 'autorizado']]);
      expect(sim.comprobantes).toHaveLength(2);
    });

    it('en duda y ARCA nunca la otorgó: queda anulada, sin pedirla de nuevo', async () => {
      const s = await lista();
      const id = vender();
      sim.fallar('corte_antes');
      await s.procesar();
      anular(id);
      await s.probar();
      await s.procesar();
      expect(facturas().map((c) => c.estado)).toEqual(['anulado']);
      expect(sim.comprobantes).toEqual([]);
    });

    it('anulada desde otra caja: la nota la pide la que facturó, cuando se entera; las demás no hacen nada', async () => {
      const s = await lista();
      const id = vender();
      await s.procesar();
      const marca = db.select().from(schema.comprobante_envio).get()!;
      db.delete(schema.comprobante_envio).run(); // esta caja no facturó
      anular(id);
      await s.procesar();
      expect(notas()).toEqual([]);
      expect(await s.factura({ venta_id: id })).toMatchObject({ estado: 'autorizado', venta_anulada: true, notas: [] });
      db.insert(schema.comprobante_envio).values(marca).run(); // la que facturó
      await s.procesar();
      expect(notas()).toMatchObject([{ estado: 'autorizado' }]);
    });

    it('la nota de crédito impresa: comprobante asociado y las líneas de la venta', async () => {
      const s = await lista();
      const id = vender();
      await s.procesar();
      anular(id);
      const f = (await s.factura({ venta_id: id, esperar: true }))!;
      expect(s.facturaImpresa({ venta_id: id, comprobante_id: f.notas[0]!.id })).toMatchObject({ cbte_tipo: 8, numero: 1, concepto: null, asociado: { cbte_tipo: 6, punto_venta: 4, numero: 1 } });
      expect(s.facturaImpresa({ venta_id: id })).toMatchObject({ cbte_tipo: 6, asociado: null });
      expect(s.facturaImpresa({ venta_id: 'otra', comprobante_id: f.notas[0]!.id })).toBeNull();
    });

    it('nota de débito al contado: sale asociada y suma un ingreso de caja', async () => {
      const s = await lista();
      const id = vender();
      await s.procesar();
      s.notaDebito(debito(id));
      const f = (await s.factura({ venta_id: id, esperar: true }))!;
      expect(f.notas).toMatchObject([{ estado: 'autorizado', cbte_tipo: 7, importe_total_centavos: 1_210, motivo: 'Flete' }]);
      expect(asociado(1)).toEqual([6, 4, 1]);
      expect(movimientos('nota_debito')).toEqual([['ingreso', 'efectivo', 1_210]]);
      expect(s.facturaImpresa({ venta_id: id, comprobante_id: f.notas[0]!.id })).toMatchObject({ concepto: 'Flete', medios_pago: ['efectivo'], importes: { netoCentavos: 1_000, ivaCentavos: 210 } });
    });

    it('nota de débito en cuenta corriente: suma un cargo; sobre el límite, no', async () => {
      const s = await lista();
      const id = vender('ri');
      await s.procesar();
      expect(() => s.notaDebito(debito(id, { medio_pago: 'cuenta_corriente' }))).toThrow('CCC_NO_DISPONIBLE');
      const now = new Date();
      db.insert(schema.cuenta_corriente_cliente).values({ id: 'cc', cliente_id: 'ri', saldo_centavos: 100, limite_credito_centavos: 0, origin_id: 'C1', updated_at: now }).run();
      s.notaDebito(debito(id, { medio_pago: 'cuenta_corriente' }));
      expect(db.select().from(schema.movimiento_cuenta_corriente).all()).toMatchObject([{ tipo: 'cargo', motivo: 'nota_debito', monto_centavos: 1_210, saldo_resultante_centavos: 1_310 }]);
      expect(movimientos('nota_debito')).toEqual([]);
    });

    it('anular una venta con nota de débito: acredita las dos y devuelve también lo cobrado por la nota', async () => {
      const s = await lista();
      const id = vender('ri');
      await s.procesar();
      const now = new Date();
      db.insert(schema.cuenta_corriente_cliente).values({ id: 'cc', cliente_id: 'ri', saldo_centavos: 0, limite_credito_centavos: 0, origin_id: 'C1', updated_at: now }).run();
      s.notaDebito(debito(id));
      s.notaDebito(debito(id, { medio_pago: 'cuenta_corriente' }));
      await s.procesar();
      anular(id);
      await s.procesar();
      expect(notas().filter((c) => c.tipo === 'nota_credito').map((c) => [c.cbte_tipo, c.estado, c.importe_total_centavos]).sort()).toEqual([[3, 'autorizado', 1_210], [3, 'autorizado', 1_210], [3, 'autorizado', 12_100]]);
      expect(movimientos('anulacion_venta')).toEqual([['egreso', 'efectivo', 12_100], ['egreso', 'efectivo', 1_210]]);
      expect(db.select().from(schema.cuenta_corriente_cliente).get()!.saldo_centavos).toBe(0);
    });

    it('nota de débito: qué se controla antes de hacer nada', async () => {
      const s = await lista();
      const id = vender();
      expect(() => s.notaDebito(debito(id))).toThrow('FACTURA_SIN_CAE');
      await s.procesar();
      expect(() => s.notaDebito(debito(id, { importe_centavos: 0 }))).toThrow('VALIDATION:importe_centavos');
      expect(() => s.notaDebito(debito(id, { alicuota: 19 }))).toThrow('VALIDATION:alicuota');
      expect(() => s.notaDebito(debito(id, { motivo: ' ' }))).toThrow('VALIDATION:motivo');
      expect(() => s.notaDebito(debito(id, { importe_centavos: 1_000_000 }))).toThrow('RECEPTOR_SIN_IDENTIFICAR');
      expect(() => s.notaDebito(debito(id, { supervisor_credenciales: { nombre_usuario: 'admin', password: 'x' } }))).toThrow('SUPERVISOR_INVALIDO');
      db.update(schema.caja).set({ estado: 'cerrada' }).run();
      expect(() => s.notaDebito(debito(id))).toThrow('CAJA_REQUERIDA');
      loginAsOperador(db);
      expect(() => s.notaDebito(debito(id))).toThrow('FORBIDDEN');
      expect(notas()).toEqual([]);
      expect(movimientos('nota_debito')).toEqual([]);
    });
  });

  describe('comprobantes', () => {
    const lineas = () => [{ subtotalCentavos: 12_100, alicuotaIva: 21, impuestoTipo: 'iva' as const }];
    const CREDENCIALES = { nombre_usuario: 'admin', password: 'admin1234' };
    const cliente = (id: string, campos: object) => db.update(schema.cliente).set(campos).where(eq(schema.cliente.id, id)).run();
    const apagar = (s: ReturnType<typeof servicio>, encendida: boolean) => s.encender({ encendida });

    it('rechazada por falta de datos: se corrige el cliente y sale; la rechazada queda anulada', async () => {
      const s = await lista();
      const venta_id = vender('ri-dni');
      expect(s.aviso()).toMatchObject({ pendientes: 0, rechazados: 1 });
      expect(() => s.emitir({ venta_id }, lineas)).toThrow('RECEPTOR_SIN_CUIT');
      expect(facturas().map((c) => c.estado)).toEqual(['rechazado']); // no quedó nada a medias
      cliente('ri-dni', { tipo_documento: 'CUIT', numero_documento: '20-11111111-2' });
      loginAsOperador(db);
      s.emitir({ venta_id }, lineas);
      expect(await s.factura({ venta_id, esperar: true })).toMatchObject({ estado: 'autorizado', cbte_tipo: 1, numero: 1 });
      expect(facturas().map((c) => c.estado).sort()).toEqual(['anulado', 'autorizado']);
      expect(() => s.emitir({ venta_id }, lineas)).toThrow('VENTA_YA_FACTURADA');
      expect(s.aviso()).toMatchObject({ pendientes: 0, rechazados: 0 });
    });

    it('una venta hecha con la facturación apagada se puede facturar, una sola vez', async () => {
      const s = await lista();
      apagar(s, false);
      const venta_id = vender();
      expect(() => s.emitir({ venta_id }, lineas)).toThrow('FACTURACION_APAGADA');
      apagar(s, true);
      expect(s.comprobantes({}).filas).toEqual([]);
      expect(s.comprobantes({ estado: 'sin_factura' })).toMatchObject({ hay_mas: false, filas: [{ id: null, venta_id, estado: 'sin_factura', receptor_nombre: 'Consumidor Final', importe_total_centavos: 12_100, propio: true }] });
      s.emitir({ venta_id }, lineas);
      expect(() => s.emitir({ venta_id }, lineas)).toThrow('VENTA_YA_FACTURADA');
      expect(s.aviso()!.desde).toBe(db.select().from(schema.venta).get()!.fecha.getTime());
      await s.procesar();
      expect(sim.comprobantes).toHaveLength(1);
      expect(s.comprobantes({ estado: 'sin_factura' }).filas).toEqual([]);
      const iva = db.select().from(schema.comprobante_iva).all();
      expect(iva).toMatchObject([{ base_centavos: 10_000, importe_centavos: 2_100 }]);
    });

    it('la venta de otra caja, anulada o de otra factura en curso: no', async () => {
      const s = await lista();
      const pendiente = vender();
      expect(() => s.emitir({ venta_id: pendiente }, lineas)).toThrow('VENTA_YA_FACTURADA');
      apagar(s, false);
      const [ajena, anulada] = [vender(), vender()];
      anular(anulada);
      apagar(s, true);
      db.update(schema.venta).set({ origin_id: 'C2' }).where(eq(schema.venta.id, ajena)).run();
      expect(() => s.emitir({ venta_id: ajena }, lineas)).toThrow('COMPROBANTE_DE_OTRA_CAJA');
      expect(s.comprobantes({ estado: 'sin_factura' }).filas).toMatchObject([{ venta_id: ajena, propio: false }]);
      expect(() => s.emitir({ venta_id: anulada }, lineas)).toThrow('VENTA_NO_CONFIRMADA');
      expect(() => s.emitir({ venta_id: 'x' }, undefined)).toThrow('FACTURAR_NO_CONFIGURADO');
    });

    it('una nota de débito rechazada se repite: la misma, con su cobro', async () => {
      const s = await lista();
      const venta_id = vender();
      await s.procesar();
      s.notaDebito({ venta_id, importe_centavos: 1_210, alicuota: 21, motivo: 'Flete', medio_pago: 'efectivo', supervisor_credenciales: CREDENCIALES });
      const nota = facturas().find((c) => c.tipo === 'nota_debito')!;
      expect(() => s.emitir({ venta_id, comprobante_id: nota.id }, lineas)).toThrow('COMPROBANTE_NO_RECHAZADO');
      db.update(schema.comprobante).set({ estado: 'rechazado', observaciones_arca: '10016: x' }).where(eq(schema.comprobante.id, nota.id)).run();
      s.emitir({ venta_id, comprobante_id: nota.id }, undefined);
      const f = (await s.factura({ venta_id, esperar: true }))!;
      expect(f.notas).toMatchObject([{ id: nota.id, estado: 'autorizado', observaciones: null }]);
      expect(s.facturaImpresa({ venta_id, comprobante_id: nota.id })!.medios_pago).toEqual(['efectivo']);
    });

    it('listado: filtros, búsqueda y páginas', async () => {
      const s = await lista();
      const [cf, ri] = [vender(), vender('ri')];
      await s.procesar();
      anular(cf);
      await s.procesar();
      vender('ri-dni');
      const ver = (f: object) => s.comprobantes(f).filas.map((c) => [c.cbte_tipo, c.estado]);
      expect(ver({})).toHaveLength(4);
      expect(ver({ estado: 'rechazado' })).toEqual([[1, 'rechazado']]);
      expect(ver({ clase: 'nota_credito' })).toEqual([[8, 'autorizado']]);
      expect(ver({ clase: 'factura', estado: 'autorizado' }).sort()).toEqual([[1, 'autorizado'], [6, 'autorizado']]);
      expect(s.comprobantes({ texto: 'paz' }).filas).toMatchObject([{ venta_id: ri, receptor_documento: '20111111112', propio: true, de_prueba: true }]);
      expect(s.comprobantes({ texto: '%' }).filas).toHaveLength(4);
      const hoy = new Date();
      const dia = (n: number) => { const d = new Date(hoy.getFullYear(), hoy.getMonth(), hoy.getDate() + n); return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`; };
      expect(ver({ desde: dia(0), hasta: dia(0) })).toHaveLength(4);
      expect(ver({ hasta: dia(-1) })).toEqual([]);
      expect(ver({ pagina: 1 })).toEqual([]);
      expect(() => s.comprobantes({ desde: 'ayer' })).toThrow('VALIDATION:desde:');
      expect(() => s.comprobantes({ estado: 'otro' })).toThrow('VALIDATION:estado:');
    });

    it('exportar: respeta los filtros', async () => {
      const s = await lista();
      vender();
      await s.procesar();
      vender('ri-dni');
      const archivo = path.join(deps.carpeta, 'c.csv');
      await crearExportarEjecutar(EXPORTADORES_CORE)(db, { entidad: 'comprobantes', perfilId: 'comprobantes', formato: 'csv', alcance: 'filtrado', filtros: { estado: 'autorizado' } }, archivo);
      const csv = fs.readFileSync(archivo, 'utf8').trim().split(/\r?\n/);
      expect(csv).toHaveLength(2);
      expect(csv[1]).toMatch(/Factura B.*Consumidor Final.*100,00.*21,00.*121,00.*Autorizado/);
    });
  });

  describe('pasar a producción', () => {
    /** La caja sin el simulador: con él no se puede pasar a producción. */
    const real = () => { const { simulador: _, ...sin } = deps; return crearServicioArca(db, sin); };

    it('apaga la facturación, pide otro certificado y no pierde el de pruebas', async () => {
      await lista();
      const s = real();
      const e = s.cambiarAmbiente({ ambiente: 'produccion' });
      expect(e).toMatchObject({ ambiente: 'produccion', habilitada: false, certificado: null, falta: ['certificado'] });
      expect(() => s.encender({ encendida: true })).toThrow('ARCA_CONFIGURACION_INCOMPLETA');
      s.cargarCertificado(certificadoDePrueba({ cuit: CUIT }));
      expect(s.encender({ encendida: true })).toMatchObject({ habilitada: true, falta: [] });
      vender();
      expect(facturas()).toMatchObject([{ ambiente: 'produccion' }]);
      await expect(s.probar()).rejects.toThrow('TEST_SIN_RED: servicios1.afip.gov.ar');
    });

    it('vuelve a pruebas con su certificado', async () => {
      await lista();
      const s = real();
      s.cambiarAmbiente({ ambiente: 'produccion' });
      expect(s.cambiarAmbiente({ ambiente: 'homologacion' })).toMatchObject({ ambiente: 'homologacion', habilitada: false, falta: [], certificado: { nombre: 'caja1' } });
    });

    it('con algo pendiente, con el simulador, sin permiso o a otro ambiente: no', async () => {
      const s = await lista();
      expect(() => s.cambiarAmbiente({ ambiente: 'produccion' })).toThrow('ARCA_SIMULADOR_EN_PRODUCCION');
      vender();
      expect(() => real().cambiarAmbiente({ ambiente: 'produccion' })).toThrow('ARCA_CAMBIO_CON_PENDIENTES');
      expect(() => real().cambiarAmbiente({ ambiente: 'otro' })).toThrow('VALIDATION:ambiente:');
      loginAsOperador(db);
      expect(() => real().cambiarAmbiente({ ambiente: 'produccion' })).toThrow('FORBIDDEN');
      expect(leerParametro(db, 'arca_ambiente')).toBe('homologacion');
    });

    it('lo facturado de prueba no sigue en producción: ni nota de débito, ni de crédito al anular', async () => {
      const prueba = await lista();
      const id = vender();
      await prueba.procesar();
      const s = real();
      s.cambiarAmbiente({ ambiente: 'produccion' });
      s.cargarCertificado(certificadoDePrueba({ cuit: CUIT }));
      s.encender({ encendida: true });
      expect(() => s.notaDebito({ venta_id: id, importe_centavos: 1_210, alicuota: 21, motivo: 'Flete', medio_pago: 'efectivo', supervisor_credenciales: { nombre_usuario: 'admin', password: 'admin1234' } })).toThrow('COMPROBANTE_DE_OTRO_AMBIENTE');
      expect(db.select().from(schema.movimiento_caja).all().filter((m) => m.referencia_tipo === 'nota_debito')).toEqual([]);
      anular(id);
      expect(facturas()).toHaveLength(1);
      expect(s.aviso()).toMatchObject({ pendientes: 0 });
      s.cambiarAmbiente({ ambiente: 'homologacion' });
      await prueba.procesar(); // de vuelta en pruebas, la nota sale
      expect(facturas()).toMatchObject([{ cbte_tipo: 6 }, { cbte_tipo: 8, ambiente: 'homologacion', estado: 'autorizado' }]);
    });

    it('una nota de prueba rechazada no se vuelve a pedir en producción', async () => {
      const prueba = await lista();
      const venta_id = vender();
      await prueba.procesar();
      anular(venta_id);
      const nota = facturas().find((c) => c.tipo === 'nota_credito')!;
      db.update(schema.comprobante).set({ estado: 'rechazado' }).where(eq(schema.comprobante.id, nota.id)).run();
      const s = real();
      s.cambiarAmbiente({ ambiente: 'produccion' });
      expect(() => s.emitir({ venta_id, comprobante_id: nota.id }, undefined)).toThrow('COMPROBANTE_DE_OTRO_AMBIENTE');
    });
  });

  it('apagarla no abandona lo pendiente', async () => {
    const s = await lista();
    const id = vender();
    s.encender({ encendida: false });
    expect(s.aviso()).toMatchObject({ pendientes: 1 });
    await s.procesar();
    expect((await s.factura({ venta_id: id }))!.estado).toBe('autorizado');
    vender();
    expect(facturas()).toHaveLength(1);
  });
});
