import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, within } from '@testing-library/react';
import type { EstadoArca } from '@core/preload';
import { AuthContext } from '../../auth/AuthContext';
import { configurarBridge } from '../../bridge';
import { ConfigFacturacion } from './ConfigFacturacion';

configurarBridge('appDePrueba');

const vacio: EstadoArca = {
  habilitada: false, falta: ['cuit', 'certificado'], pendientes: 0,
  emisor: { cuit: '', razon_social: '', domicilio_comercial: '', condicion_iva: '', ingresos_brutos: '', inicio_actividades: '', monto_identificar_centavos: null },
  punto_venta: null, formato: 'rollo', ambiente: 'homologacion', simulador: false, certificado: null, certificado_ilegible: false, pedido: null,
};
const emisor = { cuit: '30711111111', razon_social: 'Kiosco SRL', domicilio_comercial: 'Mitre 100', condicion_iva: 'Monotributo', ingresos_brutos: '', inicio_actividades: '2020-03-01', monto_identificar_centavos: 1_000_050 };
const conPedido: EstadoArca = { ...vacio, emisor, pedido: { csrPem: '-----BEGIN CERTIFICATE REQUEST-----\nAAA', creado: 1 } };
const certificado = { cuit: '30711111111', nombre: 'caja1', desde: 1, vence: Date.parse('2028-01-15T12:00:00Z'), huella: 'AA:BB', dias: 400 };

function montar(estado: EstadoArca, metodos: Record<string, unknown> = {}, permisos = ['config.fiscal']) {
  const arca = { estado: vi.fn().mockResolvedValue(estado), ...metodos };
  (globalThis as any).appDePrueba = { arca };
  render(<AuthContext.Provider value={{ can: (c: string) => permisos.includes(c) } as any}><ConfigFacturacion /></AuthContext.Provider>);
  return arca;
}
const escribir = (etiqueta: string, value: string) => fireEvent.change(screen.getByLabelText(etiqueta), { target: { value } });
const clic = (nombre: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }));
afterEach(() => { delete (globalThis as any).appDePrueba; vi.restoreAllMocks(); });

describe('ConfigFacturacion', () => {
  it('sin permiso no pide nada', () => {
    const arca = montar(vacio, {}, []);
    expect(screen.getByText('Sin acceso.')).toBeInTheDocument();
    expect(arca.estado).not.toHaveBeenCalled();
  });

  it('avisa que es el ambiente de pruebas y que las facturas no valen', async () => {
    montar(vacio);
    expect(await screen.findByText(/ambiente de pruebas de ARCA.*no tienen validez fiscal/)).toBeInTheDocument();
  });

  it('pasa a producción solo si se confirma, y lo dice', async () => {
    const cambiarAmbiente = vi.fn(async ({ ambiente }: { ambiente: EstadoArca['ambiente'] }) => ({ ...vacio, emisor, ambiente }));
    montar({ ...vacio, emisor }, { cambiarAmbiente });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValueOnce(false).mockReturnValue(true);
    fireEvent.click(await screen.findByRole('button', { name: 'Pasar a producción' }));
    expect(cambiarAmbiente).not.toHaveBeenCalled();
    clic('Pasar a producción');
    expect(await screen.findByText(/tienen validez fiscal/)).toHaveTextContent('Conectada a ARCA en producción');
    expect(confirmar.mock.calls[0]![0]).toContain('validez fiscal');
    expect(screen.queryByText(/ambiente de pruebas/)).toBeNull();
    clic('Volver a pruebas');
    await waitFor(() => expect(cambiarAmbiente).toHaveBeenLastCalledWith({ ambiente: 'homologacion' }));
  });

  it('con el simulador no ofrece producción', async () => {
    montar({ ...vacio, simulador: true });
    await screen.findByText(/simulador local/);
    expect(screen.queryByRole('button', { name: 'Pasar a producción' })).toBeNull();
  });

  it('con un pedido hecho acá, no ofrece importar una clave', async () => {
    montar(conPedido);
    await screen.findByLabelText('Certificado');
    expect(screen.getByText(/La clave privada ya está guardada en esta PC/)).toBeInTheDocument();
    expect(screen.queryByLabelText(/con su clave privada/)).toBeNull();
  });

  it('dice qué falta para encender y no deja', async () => {
    montar(vacio);
    expect(await screen.findByText('Para encenderlo falta: CUIT, certificado vigente.')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Empezar a facturar' })).toBeDisabled();
  });

  it('enciende y apaga, y avisa que lo pendiente se sigue pidiendo', async () => {
    const encender = vi.fn(async ({ encendida }: { encendida: boolean }) => ({ ...vacio, falta: [], habilitada: encendida, pendientes: encendida ? 2 : 0 }));
    montar({ ...vacio, falta: [] }, { encender });
    fireEvent.click(await screen.findByRole('button', { name: 'Empezar a facturar' }));
    expect(await screen.findByText(/Facturas pendientes: 2/)).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent('Esta caja factura desde la próxima venta.');
    clic('Dejar de facturar');
    await waitFor(() => expect(encender).toHaveBeenLastCalledWith({ encendida: false }));
  });

  it('guarda los datos del negocio con el importe en centavos', async () => {
    const guardarEmisor = vi.fn().mockResolvedValue({ ...vacio, emisor });
    montar(vacio, { guardarEmisor });
    await screen.findByLabelText('CUIT');
    escribir('CUIT', '30-71111111-1'); escribir('Razón social', 'Kiosco SRL'); escribir('Domicilio comercial', 'Mitre 100');
    escribir('Condición frente al IVA', 'Monotributo'); escribir('Inicio de actividades', '2020-03-01');
    escribir('Identificar al comprador desde ($)', '10.000,50');
    clic('Guardar datos del negocio');
    await waitFor(() => expect(guardarEmisor).toHaveBeenCalledWith({ ...emisor, cuit: '30-71111111-1' }));
    expect(await screen.findByRole('status')).toHaveTextContent('Datos del negocio guardados.');
  });

  it('un rechazo del main queda junto al campo', async () => {
    montar({ ...vacio, emisor }, { guardarEmisor: vi.fn().mockRejectedValue(new Error("Error invoking remote method 'arca:guardarEmisor': Error: VALIDATION:cuit:CUIT")) });
    await screen.findByLabelText('CUIT');
    clic('Guardar datos del negocio');
    expect(await screen.findByText('Ese CUIT no es válido. Revisá los números.')).toBeInTheDocument();
    expect(screen.getByLabelText('CUIT')).toHaveAttribute('aria-invalid', 'true');
  });

  it('un importe mal escrito no se manda', async () => {
    const guardarEmisor = vi.fn();
    montar({ ...vacio, emisor }, { guardarEmisor });
    await screen.findByLabelText('CUIT');
    escribir('Identificar al comprador desde ($)', 'diez mil');
    clic('Guardar datos del negocio');
    expect(await screen.findByText('El valor tiene un formato inválido.')).toBeInTheDocument();
    expect(guardarEmisor).not.toHaveBeenCalled();
  });

  it('sin los datos del negocio no deja generar el pedido', async () => {
    montar(vacio);
    expect(await screen.findByRole('button', { name: 'Generar pedido' })).toBeDisabled();
    expect(screen.getByText(/Primero guardá el CUIT/)).toBeInTheDocument();
  });

  it('genera el pedido y lo muestra para copiar; otro pide confirmar', async () => {
    const generarPedido = vi.fn().mockResolvedValue(conPedido);
    montar({ ...vacio, emisor }, { generarPedido });
    await screen.findByLabelText('Nombre de esta caja en ARCA');
    escribir('Nombre de esta caja en ARCA', 'caja1');
    clic('Generar pedido');
    expect(await screen.findByLabelText('Pedido de certificado')).toHaveValue(conPedido.pedido!.csrPem);
    expect(generarPedido).toHaveBeenLastCalledWith({ nombre: 'caja1' });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(false);
    clic('Generar otro pedido');
    expect(confirmar).toHaveBeenCalled();
    expect(generarPedido).toHaveBeenCalledTimes(1);
    confirmar.mockReturnValue(true);
    clic('Generar otro pedido');
    await waitFor(() => expect(generarPedido).toHaveBeenLastCalledWith({ nombre: 'caja1', reemplazar: true }));
  });

  it('carga el certificado; si es de otro CUIT, pregunta antes', async () => {
    const cargarCertificado = vi.fn().mockRejectedValueOnce(new Error('Error: CERTIFICADO_DE_OTRO_CUIT:20111111112')).mockResolvedValue({ ...vacio, emisor, certificado });
    montar(conPedido, { cargarCertificado });
    const confirmar = vi.spyOn(window, 'confirm').mockReturnValue(true);
    await screen.findByLabelText('Certificado');
    escribir('Certificado', 'PEM');
    clic('Cargar certificado');
    await waitFor(() => expect(cargarCertificado).toHaveBeenLastCalledWith({ certPem: 'PEM', aceptarOtroCuit: true }));
    expect(confirmar.mock.calls[0]![0]).toContain('20111111112');
    expect(await screen.findByText(/15\/1\/2028/)).toBeInTheDocument();
  });

  it('importa un par con su clave, y la clave no queda en pantalla', async () => {
    const cargarCertificado = vi.fn().mockResolvedValue({ ...vacio, emisor, certificado });
    montar({ ...vacio, emisor }, { cargarCertificado });
    fireEvent.click(await screen.findByLabelText(/Ya tengo un certificado con su clave privada/));
    escribir('Certificado', 'PEM'); escribir('Clave privada', 'CLAVE');
    clic('Cargar certificado');
    await waitFor(() => expect(cargarCertificado).toHaveBeenCalledWith({ certPem: 'PEM', keyPem: 'CLAVE' }));
    // El resultado va en su sección, no arriba de la pantalla: ahí no se ve al cargar el certificado.
    const seccion = screen.getByRole('region', { name: 'Certificado de esta caja' });
    expect(await within(seccion).findByRole('status')).toHaveTextContent('Certificado cargado');
    expect(screen.queryByDisplayValue('CLAVE')).toBeNull();
  });

  it.each([[400, null], [12, 'vence en 12 días'], [1, 'vence en 1 día'], [0, 'está vencido']])('con %i días por delante avisa: %s', async (dias, texto) => {
    montar({ ...vacio, emisor, certificado: { ...certificado, dias } });
    await screen.findByText('caja1');
    if (texto) expect(screen.getByRole('alert')).toHaveTextContent(texto);
    else expect(screen.queryByRole('alert')).toBeNull();
  });

  it('un certificado que esta PC no puede leer', async () => {
    montar({ ...vacio, emisor, certificado_ilegible: true });
    expect(await screen.findByRole('alert')).toHaveTextContent('no se puede leer');
  });

  it('prueba la conexión y explica cada paso', async () => {
    const probar = vi.fn().mockResolvedValue({
      pasos: [{ paso: 'servidor', estado: 'ok', mensaje: 'OK, OK, OK' },
        { paso: 'ticket', estado: 'error', categoria: 'configuracion', mensaje: 'ARCA_cms.cert.untrusted: Certificado no emitido por AC de confianza' },
        { paso: 'punto_venta', estado: 'falta' }], puntos_venta: null });
    montar({ ...vacio, emisor, certificado }, { probar });
    fireEvent.click(await screen.findByRole('button', { name: 'Probar conexión' }));
    const lista = await screen.findByRole('list', { name: 'Resultado de la prueba' });
    const [servidor, ticket, pv] = within(lista).getAllByRole('listitem');
    expect(servidor).toHaveTextContent('ARCA responde');
    expect(ticket).toHaveTextContent('Certificado no emitido por AC de confianza');
    expect(ticket).toHaveTextContent(/autorizado para usar/);
    expect(pv).toHaveTextContent('Sin probar');
  });

  it('si el punto de venta falla, dice cuáles informa ARCA', async () => {
    const probar = vi.fn().mockResolvedValue({ pasos: [{ paso: 'servidor', estado: 'ok' }, { paso: 'ticket', estado: 'ok', mensaje: '2026-12-23T03:00:00.000Z' },
      { paso: 'punto_venta', estado: 'error', categoria: 'rechazo', mensaje: 'ARCA_11002: no habilitado' }], puntos_venta: [1, 4] });
    montar({ ...vacio, emisor, certificado, punto_venta: 9 }, { probar });
    fireEvent.click(await screen.findByRole('button', { name: 'Probar conexión' }));
    expect(await screen.findByText(/Puntos de venta que informa ARCA: 1, 4/)).toBeInTheDocument();
  });

  it('guarda el punto de venta y el papel de esta caja', async () => {
    const guardarCaja = vi.fn(async (p: { punto_venta: number; formato: 'a4' }) => ({ ...vacio, ...p }));
    montar({ ...vacio, punto_venta: 4 }, { guardarCaja });
    fireEvent.change(await screen.findByLabelText('Papel de las facturas'), { target: { value: 'a4' } });
    clic('Guardar datos de esta caja');
    expect(await screen.findByText('Datos de esta caja guardados.')).toBeInTheDocument();
    expect(guardarCaja).toHaveBeenCalledWith({ punto_venta: 4, formato: 'a4' });
  });
});
