import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { ServiciosEmpleadoModal } from '../equipo/ServiciosEmpleadoModal';
import { CategoriasView } from './CategoriasView';
import { ServiciosView } from './ServiciosView';

const T = (minutos: number, ocupa_empleado = true, ocupa_recurso = false) => ({ minutos, ocupa_empleado, ocupa_recurso });
const LIMPIEZA = {
  id: 's1', nombre: 'Limpieza facial', categoria_id: 'c1', categoria_nombre: 'Depilación', precio_centavos: 2_500_000, precio_a_confirmar: false,
  impuesto_id: 'i2', tipo_recurso: null, activo: true, tramos: [T(60)], duracion_min: 60, empleados: ['Ana Ruiz'],
};
const LASER = { ...LIMPIEZA, id: 's2', nombre: 'Láser', categoria_id: null, categoria_nombre: null, precio_centavos: 0, precio_a_confirmar: true, empleados: [] };
const GENERAL = { precio_centavos: null, duracion_pct: null, comision_pct: null };
const ANA = { id: 'e1', nombre: 'Ana', apellido: 'Ruiz', telefono: null, color: '#2f6fde', usuario_id: null, usuario_nombre: null, comision_pct: 40, activo: true };

const servicio = { list: vi.fn(), impuestos: vi.fn(), guardar: vi.fn(), activar: vi.fn() };
const categoriaServicio = { list: vi.fn(), guardar: vi.fn(), activar: vi.fn() };
const empleado = { servicios: vi.fn(), guardarServicios: vi.fn() };
vi.stubGlobal('servicios', { servicio, categoriaServicio, empleado });

const poner = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
const clic = (nombre: string) => fireEvent.click(screen.getByRole('button', { name: nombre }));

beforeEach(() => {
  vi.resetAllMocks();
  servicio.list.mockResolvedValue([LIMPIEZA, LASER]);
  servicio.impuestos.mockResolvedValue([{ id: 'i1', nombre: 'Exento', predeterminado: false }, { id: 'i2', nombre: 'IVA 21%', predeterminado: true }]);
  categoriaServicio.list.mockResolvedValue([{ id: 'c1', nombre: 'Depilación', orden: 1, activo: true }]);
});

describe('ServiciosView', () => {
  it('muestra precio, «a confirmar» y si nadie lo hace; busca sin acentos', async () => {
    render(<ServiciosView />);
    expect(await screen.findByText('$ 25.000,00')).toBeInTheDocument();
    expect(screen.getByText('A confirmar')).toBeInTheDocument();
    expect(screen.getByText('Nadie todavía')).toBeInTheDocument();
    poner(screen.getByLabelText('Buscar servicio'), 'depilacion');
    expect(screen.queryByText('Láser')).not.toBeInTheDocument();
    expect(screen.getByText('Limpieza facial')).toBeInTheDocument();
  });

  const nuevo = async () => {
    render(<ServiciosView />);
    await screen.findByText('Láser');
    clic('+ Nuevo servicio');
    await screen.findByRole('option', { name: 'IVA 21%' });
    poner(screen.getByLabelText('Nombre *'), 'Peeling');
  };

  it('alta simple: propone el impuesto predeterminado y una sola parte ocupa todo', async () => {
    await nuevo();
    poner(screen.getByLabelText(/^Precio/, { selector: '#ser-precio' }), '18.500,50');
    poner(screen.getByLabelText('Qué ocupa'), 'cabina');
    clic('Guardar');
    await waitFor(() => expect(servicio.guardar).toHaveBeenCalledWith({
      nombre: 'Peeling', categoria_id: null, precio_centavos: 1_850_050, precio_a_confirmar: false, impuesto_id: 'i2', tipo_recurso: 'cabina', tramos: [T(60, true, true)],
    }));
  });

  it('con espera: la segunda parte deja libre al empleado', async () => {
    await nuevo();
    fireEvent.click(screen.getByLabelText('Precio a confirmar'));
    clic('+ Agregar una parte');
    fireEvent.click(within(screen.getByRole('group', { name: 'Parte 2' })).getByLabelText('Atiende el empleado'));
    expect(screen.getByText('Duración: 1 h 15 min en total')).toBeInTheDocument();
    clic('Guardar');
    await waitFor(() => expect(servicio.guardar).toHaveBeenCalledWith(expect.objectContaining({ precio_a_confirmar: true, precio_centavos: 0, tramos: [T(60), T(15, false)] })));
  });

  it('un precio mal escrito avisa y no guarda', async () => {
    await nuevo();
    poner(screen.getByLabelText(/^Precio/, { selector: '#ser-precio' }), '18.5');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Escribí el precio como');
    expect(servicio.guardar).not.toHaveBeenCalled();
  });
});

it('CategoriasView propone el orden siguiente y muestra por qué no se puede dar de baja', async () => {
  vi.stubGlobal('confirm', () => true);
  categoriaServicio.activar.mockRejectedValue(new Error('CATEGORIA_CON_SERVICIOS:2'));
  render(<CategoriasView />);
  await screen.findByText('Depilación');
  clic('Dar de baja');
  expect(await screen.findByRole('alert')).toHaveTextContent('tiene 2 servicios activos');
  clic('+ Nueva categoría');
  poner(screen.getByLabelText('Nombre *'), 'Facial');
  clic('Guardar');
  await waitFor(() => expect(categoriaServicio.guardar).toHaveBeenCalledWith({ nombre: 'Facial', orden: 2 }));
});

describe('ServiciosEmpleadoModal', () => {
  beforeEach(() => {
    empleado.servicios.mockResolvedValue([
      { ...LIMPIEZA, hace: true, excepcion: { ...GENERAL, precio_centavos: 3_000_000 } }, { ...LASER, hace: false, excepcion: GENERAL },
    ]);
  });

  it('manda solo los marcados; vacío = general y cero = cero', async () => {
    render(<ServiciosEmpleadoModal empleado={ANA} onClose={vi.fn()} />);
    expect(await screen.findByLabelText('Precio de Limpieza facial')).toHaveValue('30.000,00');
    poner(screen.getByLabelText('Precio de Limpieza facial'), '');
    poner(screen.getByLabelText('Duración de Limpieza facial'), '150');
    expect(screen.getByText('1 h 30 min')).toBeInTheDocument();
    poner(screen.getByLabelText('Comisión de Limpieza facial'), '0');
    clic('Guardar');
    await waitFor(() => expect(empleado.guardarServicios).toHaveBeenCalledWith({
      empleado_id: 'e1', servicios: [{ servicio_id: 's1', precio_centavos: null, duracion_pct: 150, comision_pct: 0 }],
    }));
  });

  it('marcar todos', async () => {
    render(<ServiciosEmpleadoModal empleado={ANA} onClose={vi.fn()} />);
    await screen.findByLabelText('Precio de Láser');
    clic('Marcar todos');
    clic('Guardar');
    await waitFor(() => expect(empleado.guardarServicios.mock.calls[0]![0].servicios).toHaveLength(2));
  });
});
