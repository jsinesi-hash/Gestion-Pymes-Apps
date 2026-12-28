import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { InsumosModal } from '../servicios/InsumosModal';
import type { Servicio } from '../servicios/api';
import { StockView } from './StockView';

let permisos: string[];
vi.mock('@core/ui', async (original) => ({ ...(await original<object>()), useAuth: () => ({ can: (p: string) => permisos.includes(p) }) }));

const CREMA = {
  id: 'a1', nombre: 'Crema hidratante', unidad: 'ml', stock: 50.0000001, stock_minimo: 100, falta: true, costo_promedio_centavos: 8000, activo: true, venta: null,
};
const SERUM = { ...CREMA, id: 'a2', nombre: 'Sérum', unidad: 'u', stock: 8, stock_minimo: null, falta: false, venta: { precio_centavos: 1_500_000, impuesto_id: 'i1' } };

const articulo = { list: vi.fn(), impuestos: vi.fn(), guardar: vi.fn(), activar: vi.fn(), movimientos: vi.fn(), mover: vi.fn() };
const servicio = { insumos: vi.fn(), guardarInsumos: vi.fn() };
vi.stubGlobal('servicios', { articulo, servicio });

const poner = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
const clic = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }));
const fila = (nombre: string) => within(screen.getByText(nombre).closest('tr')!);
const abrir = async () => { render(<StockView />); await screen.findByText('Sérum'); };

beforeEach(() => {
  vi.resetAllMocks();
  permisos = ['articulo.gestionar', 'stock.ajustar'];
  articulo.list.mockResolvedValue([CREMA, SERUM]);
  articulo.impuestos.mockResolvedValue([{ id: 'i1', nombre: 'IVA 21%', predeterminado: true }]);
});

describe('StockView', () => {
  it('muestra stock, costo y precio; filtra lo que hay que reponer y busca sin acentos', async () => {
    await abrir();
    expect(fila('Crema hidratante').getByText('50 ml · Reponer')).toBeInTheDocument();
    expect(fila('Crema hidratante').getByText('$ 80,00 por ml')).toBeInTheDocument();
    expect(fila('Crema hidratante').getByText('No se vende')).toBeInTheDocument();
    expect(fila('Sérum').getByText('$ 15.000,00')).toBeInTheDocument();
    poner(screen.getByLabelText('Buscar artículo'), 'serum');
    expect(screen.queryByText('Crema hidratante')).not.toBeInTheDocument();
    poner(screen.getByLabelText('Buscar artículo'), '');
    fireEvent.click(screen.getByLabelText('Para reponer (1)'));
    expect(screen.queryByText('Sérum')).not.toBeInTheDocument();
  });

  it('un insumo se crea sin precio; si se vende, pide precio y propone el impuesto', async () => {
    await abrir();
    clic('+ Nuevo artículo');
    poner(screen.getByLabelText('Nombre *'), 'Gasa');
    clic('Guardar');
    await waitFor(() => expect(articulo.guardar).toHaveBeenCalledWith({ nombre: 'Gasa', unidad: 'u', stock_minimo: null, venta: null }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    fireEvent.click(fila('Crema hidratante').getByRole('button', { name: 'Editar' }));
    expect(screen.getByLabelText('Se mide en')).toBeDisabled();
    fireEvent.click(screen.getByLabelText('También se vende'));
    expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
    await screen.findByRole('option', { name: 'IVA 21%' });
    poner(screen.getByLabelText('Precio por ml, IVA incluido *'), '150,50');
    clic('Guardar');
    await waitFor(() => expect(articulo.guardar).toHaveBeenLastCalledWith({
      id: 'a1', nombre: 'Crema hidratante', stock_minimo: 100, venta: { precio_centavos: 15_050, impuesto_id: 'i1' },
    }));
  });

  it('la entrada manda cantidad y total pagado, y anticipa cuánto queda', async () => {
    await abrir();
    fireEvent.click(fila('Sérum').getByRole('button', { name: 'Mover stock' }));
    poner(screen.getByLabelText('Cuánto entró, en u *'), '4');
    expect(screen.getByText('Ahora hay 8 u. Van a quedar 12.')).toBeInTheDocument();
    poner(screen.getByLabelText('Cuánto pagaste en total'), '20.000');
    clic('Guardar');
    await waitFor(() => expect(articulo.mover).toHaveBeenCalledWith({ articulo_id: 'a2', motivo: 'compra', cantidad: 4, costo_total_centavos: 2_000_000, observaciones: '' }));
  });

  it('un conteo puede dar cero y no pregunta el costo; el error queda en la ventana', async () => {
    articulo.mover.mockRejectedValue(new Error('STOCK_INSUFICIENTE:Sérum'));
    await abrir();
    fireEvent.click(fila('Sérum').getByRole('button', { name: 'Mover stock' }));
    poner(screen.getByLabelText('Qué pasó'), 'conteo');
    expect(screen.queryByLabelText('Cuánto pagaste en total')).not.toBeInTheDocument();
    poner(screen.getByLabelText('Cuánto hay, en u *'), '0');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('No hay stock suficiente de Sérum');
    expect(articulo.mover).toHaveBeenCalledWith(expect.objectContaining({ motivo: 'conteo', cantidad: 0, costo_total_centavos: null }));
  });

  it('historial con el nombre de cada movimiento; sin permiso no se puede mover', async () => {
    permisos = ['articulo.gestionar'];
    articulo.movimientos.mockResolvedValue([
      { id: 'm1', fecha: new Date(2027, 0, 5), motivo: 'merma', cantidad: -2, stock_resultante: 8, costo_unitario_centavos: null, observaciones: 'Se cayó' },
    ]);
    await abrir();
    expect(screen.queryByRole('button', { name: 'Mover stock' })).not.toBeInTheDocument();
    fireEvent.click(fila('Sérum').getByRole('button', { name: 'Historial' }));
    expect(await screen.findByText('Pérdida')).toBeInTheDocument();
    expect(screen.getByText('-2')).toBeInTheDocument();
  });

  it('no se da de baja lo que usa un servicio, y dice cuál', async () => {
    vi.stubGlobal('confirm', () => true);
    articulo.activar.mockRejectedValue(new Error('ARTICULO_EN_USO:Limpieza facial, Láser'));
    await abrir();
    fireEvent.click(fila('Crema hidratante').getByRole('button', { name: 'Dar de baja' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Limpieza facial, Láser');
  });
});

it('InsumosModal agrega, quita y no deja guardar una cantidad vacía', async () => {
  servicio.insumos.mockResolvedValue({ insumos: [{ articulo_id: 'a1', cantidad: 5 }], articulos: [{ id: 'a1', nombre: 'Crema', unidad: 'ml' }, { id: 'a3', nombre: 'Gasa', unidad: 'u' }] });
  const onClose = vi.fn();
  render(<InsumosModal servicio={{ id: 's1', nombre: 'Limpieza facial' } as Servicio} onClose={onClose} />);
  expect(await screen.findByLabelText('Cantidad de Crema')).toHaveValue(5);
  poner(screen.getByLabelText('Agregar insumo'), 'a3');
  expect(screen.getByRole('button', { name: 'Guardar' })).toBeDisabled();
  poner(screen.getByLabelText('Cantidad de Gasa'), '2');
  clic('Quitar Crema');
  clic('Guardar');
  await waitFor(() => expect(servicio.guardarInsumos).toHaveBeenCalledWith({ servicio_id: 's1', insumos: [{ articulo_id: 'a3', cantidad: 2 }] }));
  await waitFor(() => expect(onClose).toHaveBeenCalled());
});
