// Las respuestas reales de homologación (2026-12-23) leídas por el cliente: son lo que dice ARCA, no nuestra lectura del manual.
import fs from 'node:fs';
import http from 'node:http';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { cbteTipo, condicionIvaReceptorId, importesFiscales, type Letra } from '@ferreteria/shared';
import { certificadoDePrueba } from './simulador/certificado';
import type { PedidoCae } from './tipos';
import { crearAutenticador } from './wsaa';
import { crearClienteWsfe } from './wsfe';
import { buscar, leerXml, texto, todos } from './xml';

const fx = (n: string) => fs.readFileSync(path.join(__dirname, '__fixtures__/grabado', `${n}.xml`), 'utf8');
let respuestas: string[];
let server: http.Server;
let url: string;
beforeEach(async () => {
  respuestas = [];
  server = http.createServer((req, res) => { req.resume().on('end', () => res.end(respuestas.shift())); });
  await new Promise<void>((r) => server.listen(0, '127.0.0.1', r));
  url = `http://127.0.0.1:${(server.address() as AddressInfo).port}/`;
});
afterEach(() => { server.closeAllConnections(); server.close(); });

const ticket = async () => ({ clave: 'c', token: 't', sign: 's', expira: Infinity, obtenido: 0 });
const cliente = () => crearClienteWsfe({ url, cuit: '20111111112', autenticador: { ticket, renovar: async () => null, olvidarError: () => undefined }, timeoutMs: 2000 });
const pedido = (cbte: number, extra: Partial<PedidoCae> = {}): PedidoCae => ({
  puntoVenta: 1, cbteTipo: cbte, numero: 1, fecha: '20261223', docTipo: 99, docNumero: '0', condicionIvaReceptorId: 5,
  importes: importesFiscales({ letra: 'B', totalCentavos: 12_100, lineas: [{ subtotalCentavos: 12_100, alicuotaIva: 21, impuestoTipo: 'iva' }] }), ...extra,
});

describe('respuestas reales de homologación', () => {
  it('ticket de acceso', async () => {
    respuestas.push(fx('login'));
    const a = crearAutenticador({ url, par: certificadoDePrueba(), almacen: { leer: () => null, guardar: () => undefined }, ventanaMs: 0, ahora: () => Date.parse('2026-12-23T17:00:00Z') });
    await expect(a.ticket()).resolves.toMatchObject({ token: 'TOKEN', sign: 'FIRMA', expira: Date.parse('2026-12-24T01:42:30.236-03:00') });
  });

  it('factura aprobada, con observación y nota de crédito', async () => {
    respuestas.push(fx('ultimo-autorizado'), fx('cae-aprobado-b'), fx('cae-observado-a'), fx('nota-credito-a'));
    await expect(cliente().ultimoAutorizado(1, 6)).resolves.toBe(0);
    await expect(cliente().solicitarCae(pedido(6))).resolves.toMatchObject({ resultado: 'aprobado', numero: 1, fecha: '20261223', cae: '86511248441614', caeVencimiento: '20270102', observaciones: [] });
    await expect(cliente().solicitarCae(pedido(1))).resolves.toMatchObject({ resultado: 'aprobado', observaciones: [{ codigo: 10217 }] });
    await expect(cliente().solicitarCae(pedido(3, { asociados: [{ cbteTipo: 1, puntoVenta: 1, numero: 1, fecha: '20261223' }] }))).resolves.toMatchObject({ resultado: 'aprobado', cae: '86511248441761' });
  });

  it.each([['cae-rechazado-a', [10013, 10015, 10243]], ['cae-numero-incorrecto', [10016]], ['cae-sin-identificar', [10015]]])('%s: rechazada, con sus motivos', async (n, codigos) => {
    respuestas.push(fx(n));
    const r = await cliente().solicitarCae(pedido(n === 'cae-rechazado-a' ? 1 : 6));
    expect(r.resultado === 'rechazado' && r.motivos.map((m) => m.codigo)).toEqual(codigos);
  });

  it('consulta una nota, una que no existe y los puntos de venta (homologación no informa ninguno)', async () => {
    respuestas.push(fx('consultar-nota'), fx('consultar-inexistente'), fx('puntos-venta-sin-datos'));
    await expect(cliente().consultar(1, 3, 1)).resolves.toMatchObject({ numero: 1, totalCentavos: 19_125, cae: '86511248441761', resultado: 'A' });
    await expect(cliente().consultar(1, 6, 900)).resolves.toBeNull();
    await expect(cliente().puntosVenta()).resolves.toEqual([]);
  });
});

describe('nuestros códigos contra las tablas de ARCA', () => {
  const filas = (n: string, op: string, fila: string) => todos(leerXml(fx(n)), 'Body', `${op}Response`, `${op}Result`, 'ResultGet', fila);

  it('comprobantes', () => {
    const tabla = new Map(filas('tipos-comprobante', 'FEParamGetTiposCbte', 'CbteTipo').map((f) => [Number(texto(f, 'Id')), texto(f, 'Desc')]));
    const nombre = { factura: 'Factura', nota_debito: 'Nota de Débito', nota_credito: 'Nota de Crédito' };
    for (const letra of ['A', 'B', 'C'] as Letra[]) {
      for (const clase of ['factura', 'nota_debito', 'nota_credito'] as const) expect(tabla.get(cbteTipo(letra, clase))).toBe(`${nombre[clase]} ${letra}`);
    }
  });

  it('alícuotas', () => {
    const tabla = filas('tipos-iva', 'FEParamGetTiposIva', 'IvaTipo').map((f) => [Number(texto(f, 'Id')), parseFloat(texto(f, 'Desc')!)] as const);
    expect(tabla).toHaveLength(6);
    for (const [id, alicuota] of tabla) {
      expect(importesFiscales({ letra: 'B', totalCentavos: 10_000, lineas: [{ subtotalCentavos: 10_000, alicuotaIva: alicuota, impuestoTipo: 'iva' }] }).alicuotas[0]!.alicuotaId).toBe(id);
    }
  });

  it('condición del receptor', () => {
    const tabla = new Map(filas('condiciones-iva', 'FEParamGetCondicionIvaReceptor', 'CondicionIvaReceptor').map((f) => [Number(texto(f, 'Id')), texto(f, 'Desc')]));
    expect((['Responsable Inscripto', 'Monotributo', 'Exento', 'Consumidor Final'] as const).map((c) => tabla.get(condicionIvaReceptorId(c))))
      .toEqual(['IVA Responsable Inscripto', 'Responsable Monotributo', 'IVA Sujeto Exento', 'Consumidor Final']);
  });

  it('las grabaciones no traen credenciales', () => {
    const dir = path.join(__dirname, '__fixtures__/grabado');
    for (const f of fs.readdirSync(dir)) {
      const x = fs.readFileSync(path.join(dir, f), 'utf8');
      expect([f, /BEGIN |PD94bWwg/.test(x)]).toEqual([f, false]);
      expect([f, [...x.matchAll(/\b\d{11}\b/g)].map((m) => m[0]).filter((n) => !['20111111112', '33693450239', '0'.repeat(11)].includes(n))]).toEqual([f, []]);
    }
    expect(buscar(leerXml(fx('login')), 'Body')).toBeDefined();
  });
});
