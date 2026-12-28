import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { EmpleadosView } from './EmpleadosView';
import { FeriadosView } from './FeriadosView';
import { RecursosView } from './RecursosView';

const ANA = { id: 'e1', nombre: 'Ana', apellido: 'Ruiz', telefono: null, color: '#2f6fde', usuario_id: 'u1', usuario_nombre: 'ana', comision_pct: 40, activo: true };
const EVA = { ...ANA, id: 'e2', nombre: 'Eva', usuario_id: null, usuario_nombre: null, activo: false };
const empleado = {
  list: vi.fn(), usuarios: vi.fn(), guardar: vi.fn(), activar: vi.fn(), horario: vi.fn(), guardarHorario: vi.fn(),
  ausencias: vi.fn(), guardarAusencia: vi.fn(), eliminarAusencia: vi.fn(),
};
const feriado = { list: vi.fn(), guardar: vi.fn(), eliminar: vi.fn() };
const recurso = { list: vi.fn(), guardar: vi.fn(), activar: vi.fn() };
vi.stubGlobal('servicios', { empleado, feriado, recurso });

const poner = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
const clic = (nombre: string | RegExp, en: ReturnType<typeof within> | typeof screen = screen) => fireEvent.click(en.getByRole('button', { name: nombre }));

beforeEach(() => {
  vi.resetAllMocks();
  empleado.list.mockResolvedValue([ANA, EVA]);
  empleado.usuarios.mockResolvedValue([
    { id: 'u1', nombre_completo: 'Ana Ruiz', nombre_usuario: 'ana' }, { id: 'u2', nombre_completo: 'Luz Paz', nombre_usuario: 'luz' },
  ]);
  empleado.horario.mockResolvedValue([{ dia_semana: 1, desde_min: 540, hasta_min: 780 }]);
  empleado.ausencias.mockResolvedValue([]);
  empleado.guardarHorario.mockResolvedValue({ turnos_afuera: [] });
  empleado.guardarAusencia.mockResolvedValue({ id: 'a1', turnos_afuera: [] });
  feriado.list.mockResolvedValue([]);
  recurso.list.mockResolvedValue([]);
});

describe('EmpleadosView', () => {
  it('oculta los dados de baja hasta que se piden', async () => {
    render(<EmpleadosView />);
    await screen.findByText(/Ana Ruiz/);
    expect(screen.queryByText(/Eva Ruiz/)).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Ver dados de baja'));
    expect(screen.getByText(/Eva Ruiz/)).toBeInTheDocument();
  });

  it('alta: no ofrece un usuario ya asignado y muestra el error sin cerrar', async () => {
    empleado.guardar.mockRejectedValueOnce(new Error('USUARIO_DE_OTRO_EMPLEADO:Ana Ruiz')).mockResolvedValueOnce({ id: 'e3' });
    render(<EmpleadosView />);
    await screen.findByText(/Ana Ruiz/);
    clic('+ Nuevo empleado');
    await screen.findByRole('option', { name: 'Luz Paz (luz)' });
    expect(screen.queryByRole('option', { name: 'Ana Ruiz (ana)' })).not.toBeInTheDocument();
    poner(screen.getByLabelText('Nombre *'), 'Luz');
    poner(screen.getByLabelText('Apellido *'), 'Paz');
    poner(screen.getByLabelText('Comisión (%)'), '35.5');
    poner(screen.getByLabelText('Usuario del sistema'), 'u2');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese usuario ya es de Ana Ruiz.');
    clic('Guardar');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(empleado.guardar).toHaveBeenLastCalledWith(expect.objectContaining({ nombre: 'Luz', usuario_id: 'u2', comision_pct: 35.5 }));
  });

  it('al editar, el usuario propio sigue elegido', async () => {
    render(<EmpleadosView />);
    clic('Editar', within((await screen.findByText(/Ana Ruiz/)).closest('tr')!));
    await screen.findByRole('option', { name: 'Ana Ruiz (ana)' });
    expect(screen.getByLabelText('Usuario del sistema')).toHaveValue('u1');
  });
});

describe('horario', () => {
  const abrir = async () => {
    render(<EmpleadosView />);
    clic('Horario', within((await screen.findByText(/Ana Ruiz/)).closest('tr')!));
    return within(await screen.findByRole('group', { name: 'Lunes' }));
  };

  it('horario cortado y copia hasta el viernes', async () => {
    const lunes = await abrir();
    clic('+ Franja', lunes);
    clic('Copiar el lunes hasta el viernes');
    clic('Guardar');
    await waitFor(() => expect(empleado.guardarHorario).toHaveBeenCalled());
    const { franjas } = empleado.guardarHorario.mock.calls[0]![0];
    expect(franjas).toHaveLength(10);
    expect(franjas).toContainEqual({ dia_semana: 5, desde_min: 960, hasta_min: 1200 });
  });

  it('franjas que se pisan: avisa el día y no guarda', async () => {
    const lunes = await abrir();
    clic('+ Franja', lunes);
    poner(lunes.getAllByLabelText('Desde')[1]!, '12:00');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Las franjas del lunes se pisan.');
    expect(empleado.guardarHorario).not.toHaveBeenCalled();
  });
});

describe('ausencias', () => {
  it('por horas manda un solo día', async () => {
    render(<EmpleadosView />);
    clic('Ausencias', within((await screen.findByText(/Ana Ruiz/)).closest('tr')!));
    await screen.findByText('Sin ausencias');
    fireEvent.click(screen.getByLabelText('Falta solo unas horas'));
    poner(screen.getByLabelText('Día'), '2027-01-04');
    poner(screen.getByLabelText('Desde las'), '09:00');
    poner(screen.getByLabelText('Hasta las'), '11:00');
    clic('Agregar ausencia');
    await waitFor(() => expect(empleado.guardarAusencia).toHaveBeenCalledWith({
      empleado_id: 'e1', fecha_desde: '2027-01-04', fecha_hasta: '2027-01-04', desde_min: 540, hasta_min: 660, tipo: 'franco', nota: '',
    }));
  });
});

describe('feriados y recursos', () => {
  it('muestra el día de la semana y avisa la fecha repetida', async () => {
    feriado.list.mockResolvedValue([{ id: 'f1', fecha: '2027-12-25', descripcion: 'Navidad', atiende: false }]);
    feriado.guardar.mockRejectedValue(new Error('FERIADO_REPETIDO'));
    render(<FeriadosView />);
    expect(await screen.findByText('Sábado 25/12/2027')).toBeInTheDocument();
    clic('+ Nuevo feriado');
    poner(screen.getByLabelText('Fecha *'), '2027-12-25');
    poner(screen.getByLabelText('Motivo *'), 'Navidad');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('Ya hay un feriado cargado en esa fecha.');
  });

  it('alta de un recurso', async () => {
    render(<RecursosView />);
    await screen.findByText('Sin recursos');
    clic('+ Nuevo recurso');
    poner(screen.getByLabelText('Nombre *'), 'Láser');
    poner(screen.getByLabelText('Tipo'), 'equipo');
    clic('Guardar');
    await waitFor(() => expect(recurso.guardar).toHaveBeenCalledWith({ nombre: 'Láser', tipo: 'equipo' }));
  });

  it('un error al cargar se ve', async () => {
    recurso.list.mockRejectedValue(new Error('FORBIDDEN:empleado.gestionar'));
    render(<RecursosView />);
    expect(await screen.findByRole('alert')).toHaveTextContent('No tenés permiso');
  });
});

describe('turnos que quedan afuera', () => {
  it('un horario nuevo avisa cuáles y deja el modal abierto', async () => {
    empleado.guardarHorario.mockResolvedValue({ turnos_afuera: [{ fecha: '2027-01-05', inicio_min: 600 }] });
    render(<EmpleadosView />);
    clic('Horario', within((await screen.findByText(/Ana Ruiz/)).closest('tr')!));
    await screen.findByRole('group', { name: 'Lunes' });
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('un turno ya dado quedó afuera: 05/01/2027 10:00');
    clic(/^Cerrar$/, within(screen.getByRole('dialog').querySelector('.modal-footer') as HTMLElement));
    expect(screen.queryByRole('dialog')).not.toBeInTheDocument();
  });

  it('un feriado nuevo también', async () => {
    feriado.guardar.mockResolvedValue({ id: 'f1', turnos_afuera: [{ fecha: '2027-01-05', inicio_min: 600 }, { fecha: '2027-01-05', inicio_min: 660 }] });
    render(<FeriadosView />);
    await screen.findByText('Sin feriados cargados');
    clic('+ Nuevo feriado');
    poner(screen.getByLabelText('Fecha *'), '2027-01-05');
    poner(screen.getByLabelText('Motivo *'), 'Local cerrado');
    clic('Guardar');
    expect(await screen.findByRole('alert')).toHaveTextContent('2 turnos ya dados quedaron afuera');
  });
});
