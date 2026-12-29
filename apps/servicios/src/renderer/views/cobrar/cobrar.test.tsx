import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { CobrarView } from './CobrarView';

let caja: { id: string } | null = { id: 'caja1' };
vi.mock('@core/ui', async (original) => ({
  ...(await original<typeof import('@core/ui')>()),
  useAuth: () => ({ can: () => true }),
  useCajaActiva: () => ({ caja, isLoading: false, refetch: vi.fn() }),
}));
const venta = { opciones: vi.fn(), turno: vi.fn(), confirmar: vi.fn(), get: vi.fn(), anular: vi.fn() };
vi.stubGlobal('servicios', { venta, turno: { clientes: vi.fn(async () => []) }, print: { html: vi.fn() } });

const TURNO = {
  id: 't1', cliente_id: 'c1', cliente_nombre: 'Luz Paz', fecha: '2027-03-08', inicio_min: 600, sena_centavos: 0,
  servicios: [
    { turno_servicio_id: 'ts1', descripcion: 'Limpieza', empleado_id: 'e1', empleado_nombre: 'Ana Ruiz', precio_centavos: 2_500_000 },
    { turno_servicio_id: 'ts2', descripcion: 'Láser', empleado_id: 'e1', empleado_nombre: 'Ana Ruiz', precio_centavos: null },
  ],
};
const VENTA = {
  id: 'v1', numero_interno: 'V-C1-000001', fecha: new Date(), estado: 'confirmada', cliente_nombre: 'Luz Paz', subtotal_centavos: 3_500_000, descuento_global_pct: 0,
  ajuste_redondeo_centavos: 0, total_centavos: 3_500_000, pagos: [{ medio: 'efectivo', monto_centavos: 3_500_000 }],
  lineas: [{ descripcion: 'Limpieza', empleado: 'Ana', cantidad: 1, precio_unitario_centavos: 3_500_000, alicuota_iva: 21, subtotal_centavos: 3_500_000 }],
};
const poner = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
const clic = (nombre: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }));
const abrir = (ruta = '/cobrar') => render(
  <MemoryRouter initialEntries={[ruta]}><Routes><Route path="/cobrar" element={<CobrarView />} /><Route path="/agenda" element={<p>La agenda</p>} /></Routes></MemoryRouter>,
);
const pagar = (monto: string) => {
  clic('Cobrar');
  poner(screen.getByLabelText('Monto'), monto);
  clic('Confirmar');
};

beforeEach(() => {
  vi.clearAllMocks();
  caja = { id: 'caja1' };
  venta.opciones.mockResolvedValue({
    empleados: [{ id: 'e1', nombre: 'Ana', apellido: 'Ruiz', color: '#000' }],
    servicios: [{ id: 's1', nombre: 'Limpieza', categoria_nombre: null, tipo_recurso: null, hacen: [{ empleado_id: 'e1', precio_centavos: 2_500_000, duracion_min: 60 }] }],
    articulos: [{ id: 'a1', nombre: 'Sérum', unidad: 'u', stock: 3, precio_centavos: 1_500_000 }, { id: 'a2', nombre: 'Tónico', unidad: 'u', stock: 0, precio_centavos: 900_000 }],
    con_cuenta_corriente: ['c1'], a_favor: [], por_cobrar: [{ id: 't1', cliente_nombre: 'Luz Paz', fecha: '2027-03-08', inicio_min: 600 }],
    ultimas: [{ id: 'v1', numero_interno: 'V-C1-000001', fecha: new Date(), cliente_nombre: 'Luz Paz', total_centavos: 3_500_000, anulada: false }],
  });
  venta.turno.mockResolvedValue(TURNO);
  venta.confirmar.mockResolvedValue({ id: 'v1', sin_stock: [] });
  venta.get.mockResolvedValue(VENTA);
});

describe('cobrar', () => {
  it('un turno: pide el precio que falta, cobra y vuelve a la agenda', async () => {
    abrir('/cobrar?turno=t1');
    expect(await screen.findByText('Luz Paz')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
    expect(screen.queryByRole('button', { name: 'Quitar Limpieza' })).not.toBeInTheDocument();
    poner(screen.getByLabelText('Precio de Láser'), 'diez');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
    poner(screen.getByLabelText('Precio de Láser'), '10.000');
    expect(screen.getByText('Total $ 35.000,00')).toBeInTheDocument();
    clic('Cobrar');
    expect(screen.getByRole('option', { name: 'Cta. Corriente' })).toBeInTheDocument();
    poner(screen.getByLabelText('Monto'), '35000');
    clic('Confirmar');
    fireEvent.click(await screen.findByRole('button', { name: 'Volver a la agenda' }));
    expect(venta.confirmar).toHaveBeenCalledWith(expect.objectContaining({
      caja_id: 'caja1', cliente_id: 'c1', turno_id: 't1', total_centavos: 3_500_000, descuento_global_pct: 0,
      lineas: [
        { tipo: 'servicio', turno_servicio_id: 'ts1', descuento_pct: 0 },
        { tipo: 'servicio', turno_servicio_id: 'ts2', descuento_pct: 0, precio_centavos: 1_000_000 },
      ],
    }));
    expect(screen.getByText('La agenda')).toBeInTheDocument();
  });

  it('desde la lista de atendidos sin cobrar', async () => {
    abrir();
    fireEvent.click(await screen.findByRole('button', { name: /Luz Paz/ }));
    await waitFor(() => expect(venta.turno).toHaveBeenCalledWith({ turno_id: 't1' }));
    expect(await screen.findByLabelText('Precio de Láser')).toBeInTheDocument();
  });

  it('venta directa a consumidor final: producto con descuento y servicio con quién lo hizo', async () => {
    abrir();
    const producto = await screen.findByLabelText('Agregar producto');
    expect(within(producto).getByRole('option', { name: /Tónico/ })).toBeDisabled();
    poner(producto, 'a1');
    poner(screen.getByLabelText('Cantidad de Sérum'), '2');
    poner(screen.getByLabelText('Descuento de Sérum'), '50');
    poner(screen.getByLabelText('Agregar servicio'), 's1');
    poner(screen.getByLabelText('¿Quién lo hizo?'), 'e1');
    poner(screen.getByLabelText('Descuento general %'), '10');
    pagar('36000');
    expect(await screen.findByRole('button', { name: 'Nueva venta' })).toBeInTheDocument();
    const p = venta.confirmar.mock.calls[0]![0];
    expect(p).toMatchObject({ total_centavos: 3_600_000, descuento_global_pct: 10, lineas: [
      { tipo: 'articulo', articulo_id: 'a1', cantidad: 2, descuento_pct: 50 }, { tipo: 'servicio', servicio_id: 's1', empleado_id: 'e1', descuento_pct: 0 },
    ] });
    expect(p).not.toHaveProperty('turno_id');
    clic('Nueva venta');
    expect(screen.queryByLabelText('Cantidad de Sérum')).not.toBeInTheDocument();
    expect(venta.opciones).toHaveBeenCalledTimes(2);
  });

  it('no deja cobrar con una cantidad o un descuento inválidos', async () => {
    abrir();
    poner(await screen.findByLabelText('Agregar producto'), 'a1');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeEnabled();
    poner(screen.getByLabelText('Cantidad de Sérum'), '');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
    poner(screen.getByLabelText('Cantidad de Sérum'), '1');
    poner(screen.getByLabelText('Descuento general %'), '120');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
  });

  it('si el main rechaza, muestra por qué y conserva lo cargado', async () => {
    venta.confirmar.mockRejectedValue(new Error('STOCK_INSUFICIENTE:Sérum'));
    abrir();
    poner(await screen.findByLabelText('Agregar producto'), 'a1');
    pagar('15000');
    expect(await screen.findByRole('alert')).toHaveTextContent('Sérum');
    expect(screen.getByLabelText('Cantidad de Sérum')).toHaveValue('1');
  });

  it('pasado el límite de crédito, pide a quien autorice', async () => {
    venta.confirmar.mockRejectedValueOnce(new Error('LIMITE_CREDITO_EXCEDIDO'));
    abrir();
    poner(await screen.findByLabelText('Agregar producto'), 'a1');
    pagar('15000');
    poner(await screen.findByLabelText(/Usuario/), 'jefa');
    poner(screen.getByLabelText(/Contraseña/), 'x');
    fireEvent.submit(screen.getByLabelText(/Usuario/).closest('form')!);
    await waitFor(() => expect(venta.confirmar).toHaveBeenLastCalledWith(expect.objectContaining({ supervisor_credenciales: { nombre_usuario: 'jefa', password: 'x' } }))); // NOSONAR
  });

  it('una venta anterior se abre para imprimirla o anularla, y al cerrar se actualiza la lista', async () => {
    abrir();
    fireEvent.click(await screen.findByText('Últimas ventas (1)'));
    clic('Ver V-C1-000001');
    expect(await screen.findByRole('button', { name: 'Anular venta' })).toBeInTheDocument();
    clic('Cerrar');
    expect(venta.get).toHaveBeenCalledWith({ id: 'v1' });
    await waitFor(() => expect(venta.opciones).toHaveBeenCalledTimes(2));
  });

  it('descuenta la seña y lo que tiene a favor, y cobra solo lo que falta', async () => {
    venta.turno.mockResolvedValue({ ...TURNO, sena_centavos: 1_000_000, servicios: TURNO.servicios.slice(0, 1) });
    venta.opciones.mockResolvedValue({ empleados: [], servicios: [], articulos: [], con_cuenta_corriente: [], por_cobrar: [], ultimas: [], a_favor: [{ cliente_id: 'c1', monto_centavos: 500_000 }] });
    abrir('/cobrar?turno=t1');
    expect(await screen.findByText('Seña $ 15.000,00 · Falta cobrar $ 10.000,00')).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Usar $ 5.000,00 a favor'));
    expect(screen.getByText('Seña $ 10.000,00 · Falta cobrar $ 15.000,00')).toBeInTheDocument();
    pagar('15000');
    await waitFor(() => expect(venta.confirmar).toHaveBeenCalledWith(expect.objectContaining({ total_centavos: 2_500_000, sena_centavos: 1_000_000, usar_a_favor: false })));
  });

  it('si la seña cubre todo, no pide otro pago', async () => {
    venta.turno.mockResolvedValue({ ...TURNO, sena_centavos: 3_000_000, servicios: TURNO.servicios.slice(0, 1) });
    abrir('/cobrar?turno=t1');
    await screen.findByText('Seña $ 25.000,00 · Falta cobrar $ 0,00');
    clic('Cobrar');
    await waitFor(() => expect(venta.confirmar).toHaveBeenCalledWith(expect.objectContaining({ sena_centavos: 2_500_000, pagos: [] })));
  });

  it('la propina va aparte, propone a quien atendió y pide importe', async () => {
    venta.turno.mockResolvedValue({ ...TURNO, servicios: TURNO.servicios.slice(0, 1) });
    abrir('/cobrar?turno=t1');
    fireEvent.click(await screen.findByRole('button', { name: '+ Propina' }));
    expect(screen.getByLabelText('Para quién es la propina')).toHaveValue('e1');
    expect(screen.getByRole('button', { name: 'Cobrar' })).toBeDisabled();
    poner(screen.getByLabelText('Importe de la propina'), '2.000');
    poner(screen.getByLabelText('Medio de la propina'), 'tarjeta');
    expect(screen.getByText('Aparte, propina $ 2.000,00')).toBeInTheDocument();
    pagar('25000');
    await waitFor(() => expect(venta.confirmar).toHaveBeenCalledWith(expect.objectContaining({ total_centavos: 2_500_000, propinas: [{ empleado_id: 'e1', monto_centavos: 200_000, medio: 'tarjeta' }] })));
  });

  it('sin caja abierta manda a abrirla', () => {
    caja = null;
    abrir();
    expect(screen.getByRole('link', { name: 'Abrir caja' })).toBeInTheDocument();
  });
});
