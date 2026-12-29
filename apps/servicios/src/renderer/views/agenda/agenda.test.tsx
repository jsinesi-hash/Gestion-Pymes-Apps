import { describe, it, expect, beforeEach, vi } from 'vitest';
import { cleanup, createEvent, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { fechaDe, sumarDias } from '../../../common/horarios';
import { AgendaView } from './AgendaView';

const permisos = new Set<string>();
vi.mock('@core/ui', async (original) => ({
  ...(await original<typeof import('@core/ui')>()),
  useAuth: () => ({ can: (p: string) => permisos.has(p) }),
}));

const HOY = fechaDe(new Date());
const turno = { list: vi.fn(), opciones: vi.fn(), jornada: vi.fn(), clientes: vi.fn(), clienteNuevo: vi.fn(), huecos: vi.fn(), guardar: vi.fn(), estado: vi.fn() };
const sena = { cobrar: vi.fn(), devolver: vi.fn() };
const caja = { getActiva: vi.fn() };
const recordatorio = { whatsapp: vi.fn(), turno: vi.fn() };
vi.stubGlobal('servicios', { sena, caja, turno, recordatorio });
const confirmar = vi.fn();
vi.stubGlobal('confirm', confirmar);

const LINEA = {
  id: 'l1', servicio_id: 's1', descripcion: 'Limpieza', empleado_id: 'e1', empleado_nombre: 'Ana Ruiz', empleado_color: '#2f6fde',
  recurso_id: null, recurso_nombre: null, inicio_min: 600, duracion_min: 60, precio_centavos: 2_500_000, tramos: [{ minutos: 60, ocupa_empleado: true, ocupa_recurso: false }],
};
const TURNO = {
  id: 't1', cliente_id: 'c1', cliente_nombre: 'Luz Paz', cliente_telefono: '341', fecha: HOY, inicio_min: 600, fin_min: 660, estado: 'reservado', origen: 'agenda',
  cobrado: false, observaciones: null, motivo_cancelacion: null, senas: [], servicios: [LINEA], servicios_ajenos: 0,
};
const HACEN = [{ empleado_id: 'e1', precio_centavos: 2_500_000, duracion_min: 60 }, { empleado_id: 'e2', precio_centavos: null, duracion_min: 30 }];

const poner = (campo: HTMLElement, value: string) => fireEvent.change(campo, { target: { value } });
const clic = (nombre: string | RegExp) => fireEvent.click(screen.getByRole('button', { name: nombre }));
const abrir = async () => {
  render(<MemoryRouter><AgendaView /></MemoryRouter>);
  return screen.findByRole('group', { name: 'Eva Paz, agenda' });
};
/** jsdom no trae las coordenadas en los eventos de arrastre. */
const arrastrar = (tipo: 'dragStart' | 'dragOver' | 'drop', el: HTMLElement, clientY: number) => {
  const e = createEvent[tipo](el, { dataTransfer: { setData: vi.fn() } });
  Object.defineProperty(e, 'clientY', { value: clientY });
  fireEvent(el, e);
};

beforeEach(() => {
  vi.resetAllMocks();
  permisos.clear();
  permisos.add('turno.gestionar').add('turno.ver_todos');
  const FRANJAS = { franjas: [{ desde_min: 540, hasta_min: 1080 }], ausencias: [] };
  turno.jornada.mockImplementation(async ({ desde }: { desde: string }) => Array.from({ length: 7 }, (_, i) => ({ fecha: sumarDias(desde, i), feriado: null, empleados: { e1: FRANJAS, e2: FRANJAS } })));
  turno.list.mockResolvedValue([TURNO]);
  turno.opciones.mockResolvedValue({
    empleados: [{ id: 'e1', nombre: 'Ana', apellido: 'Ruiz', color: '#2f6fde' }, { id: 'e2', nombre: 'Eva', apellido: 'Paz', color: '#cc3366' }],
    servicios: [{ id: 's1', nombre: 'Limpieza', categoria_nombre: null, tipo_recurso: null, hacen: HACEN }],
    recursos: [],
  });
  turno.clientes.mockResolvedValue([{ id: 'c1', nombre: 'Luz Paz', telefono: '3415551234' }, { id: 'c2', nombre: 'María Gómez', telefono: null }]);
  turno.huecos.mockResolvedValue([540, 660]);
  turno.guardar.mockResolvedValue({ id: 't9' });
  turno.estado.mockResolvedValue({ sin_stock: [] });
  caja.getActiva.mockResolvedValue({ id: 'caja1' });
  recordatorio.turno.mockResolvedValue([]);
});

describe('agenda', () => {
  it('muestra una columna por empleado y esconde los cancelados hasta que se piden', async () => {
    turno.list.mockResolvedValue([TURNO, { ...TURNO, id: 't2', cliente_nombre: 'María Gómez', estado: 'cancelado', servicios: [{ ...LINEA, id: 'l2' }] }]);
    await abrir();
    expect(within(screen.getByRole('group', { name: 'Ana Ruiz, agenda' })).getByRole('button', { name: '10:00 Luz Paz, Limpieza, Reservado' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /María/ })).not.toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Ver cancelados'));
    expect(screen.getByRole('button', { name: /María/ })).toBeInTheDocument();
  });

  it('la semana es de un empleado y pide de lunes a domingo', async () => {
    await abrir();
    poner(screen.getByLabelText('Fecha'), '2027-01-03');
    clic('Semana');
    await waitFor(() => expect(turno.list).toHaveBeenLastCalledWith({ desde: '2026-12-28', hasta: '2027-01-03' }));
    expect(screen.getAllByRole('group', { name: /, agenda$/ })).toHaveLength(7);
    clic('Semana siguiente');
    await waitFor(() => expect(turno.list).toHaveBeenLastCalledWith({ desde: '2027-01-04', hasta: '2027-01-10' }));
  });

  it('un usuario sin empleado entiende por qué no ve nada', async () => {
    permisos.delete('turno.ver_todos');
    turno.opciones.mockResolvedValue({ empleados: [], servicios: [], recursos: [] });
    turno.list.mockResolvedValue([]);
    render(<MemoryRouter><AgendaView /></MemoryRouter>);
    expect(await screen.findByText(/Tu usuario no está unido a ningún empleado/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: '+ Nuevo turno' })).toBeDisabled();
  });

  it('sin permiso para turnos no pide nada', () => {
    permisos.clear();
    render(<MemoryRouter><AgendaView /></MemoryRouter>);
    expect(turno.list).not.toHaveBeenCalled();
  });
});

describe('turno nuevo', () => {
  it('desde un hueco: trae hora y empleado, muestra las horas libres y guarda', async () => {
    const eva = await abrir();
    fireEvent.click(eva, { clientY: 81 }); // 60 minutos después de las 9.
    expect(screen.getByLabelText('Hora *')).toHaveValue('10:00');
    poner(await screen.findByLabelText('Cliente *'), 'gomez');
    fireEvent.click(await screen.findByRole('button', { name: /María Gómez/ }));
    poner(screen.getByLabelText('Servicio'), 's1');
    expect(screen.getByLabelText('Atiende')).toHaveValue('e2');
    expect(screen.getByText(/Dura 30 min, termina a las 10:30.*a confirmar/)).toBeInTheDocument();
    fireEvent.click(await screen.findByRole('button', { name: '11:00' }));
    clic('Guardar');
    await waitFor(() => expect(turno.guardar).toHaveBeenCalledWith({
      origen: 'agenda', cliente_id: 'c2', observaciones: '', fecha: HOY, inicio_min: 660, servicios: [{ servicio_id: 's1', empleado_id: 'e2', recurso_id: null }],
    }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
  });

  it('crea el cliente ahí mismo y registra al que llegó sin turno', async () => {
    turno.clienteNuevo.mockResolvedValue({ id: 'c9' });
    await abrir();
    clic('+ Nuevo turno');
    poner(screen.getByLabelText('Cliente *'), 'Zoe');
    clic('+ Cliente nuevo');
    expect(screen.getByLabelText('Nombre *')).toHaveValue('Zoe');
    poner(screen.getByLabelText('Apellido *'), 'Gil');
    poner(screen.getByLabelText('Teléfono'), '341 555');
    clic('Crear cliente');
    await screen.findByText('Zoe Gil');
    poner(screen.getByLabelText('Servicio'), 's1');
    poner(screen.getByLabelText('Atiende'), 'e1');
    fireEvent.click(screen.getByLabelText(/Llegó sin turno/));
    clic('Guardar');
    await waitFor(() => expect(turno.guardar).toHaveBeenCalledWith(expect.objectContaining({ origen: 'sin_turno', cliente_id: 'c9', fecha: HOY })));
  });

  it('si no entra, pregunta: decir que no deja el formulario, decir que sí lo confirma', async () => {
    turno.guardar.mockRejectedValue(new Error('TURNO_SUPERPUESTO:empleado_ocupado'));
    await abrir();
    clic(/10:00 Luz Paz/);
    clic('Editar');
    confirmar.mockReturnValue(false);
    clic('Guardar');
    await waitFor(() => expect(confirmar).toHaveBeenCalledWith(expect.stringContaining('ya tiene otro turno a esa hora')));
    expect(turno.guardar).toHaveBeenCalledTimes(1);
    await waitFor(() => expect(screen.getByRole('button', { name: 'Guardar' })).toBeEnabled());
    confirmar.mockReturnValue(true);
    turno.guardar.mockRejectedValueOnce(new Error('TURNO_SUPERPUESTO:empleado_ocupado')).mockResolvedValueOnce({ id: 't1' });
    clic('Guardar');
    await waitFor(() => expect(turno.guardar).toHaveBeenLastCalledWith(expect.objectContaining({ id: 't1', confirmar_superposicion: true })));
  });
});

describe('mover arrastrando', () => {
  it('suelta en otro empleado y otra hora, contando de dónde se lo agarró', async () => {
    // Se arrastra el segundo servicio: el turno se corre entero y solo ese cambia de empleado.
    turno.list.mockResolvedValue([{ ...TURNO, fin_min: 720, servicios: [LINEA, { ...LINEA, id: 'l2', descripcion: 'Láser', inicio_min: 660 }] }]);
    const eva = await abrir();
    arrastrar('dragStart', screen.getByRole('button', { name: /Láser/ }), 20); // Agarrado a los 15 minutos.
    arrastrar('dragOver', eva, 260);
    expect(within(eva).getByText('12:00')).toBeInTheDocument();
    arrastrar('drop', eva, 260);
    await waitFor(() => expect(turno.guardar).toHaveBeenCalledWith({
      id: 't1', cliente_id: 'c1', fecha: HOY, inicio_min: 660, observaciones: '',
      servicios: [{ id: 'l1', servicio_id: 's1', empleado_id: 'e1', recurso_id: null }, { id: 'l2', servicio_id: 's1', empleado_id: 'e2', recurso_id: null }],
    }));
  });

  it('soltarlo donde estaba no hace nada; uno cobrado o compartido no se arrastra', async () => {
    turno.list.mockResolvedValue([TURNO, { ...TURNO, id: 't2', cobrado: true, servicios: [{ ...LINEA, id: 'l2', descripcion: 'Cobrado' }] }, { ...TURNO, id: 't3', servicios_ajenos: 1, servicios: [{ ...LINEA, id: 'l3', descripcion: 'Compartido' }] }]);
    await abrir();
    const ana = screen.getByRole('group', { name: 'Ana Ruiz, agenda' });
    arrastrar('dragStart', screen.getByRole('button', { name: /Limpieza/ }), 0);
    arrastrar('drop', ana, 80);
    expect(turno.guardar).not.toHaveBeenCalled();
    expect(screen.getByRole('button', { name: /, Cobrado,/ })).toHaveAttribute('draggable', 'false');
    expect(screen.getByRole('button', { name: /, Compartido,/ })).toHaveAttribute('draggable', 'false');
  });

  it('un rechazo se muestra y vuelve a traer la agenda', async () => {
    turno.guardar.mockRejectedValue(new Error('EMPLEADO_NO_HACE_SERVICIO:Limpieza'));
    const eva = await abrir();
    arrastrar('dragStart', screen.getByRole('button', { name: /Limpieza/ }), 0);
    arrastrar('drop', eva, 80);
    expect(await screen.findByRole('alert')).toHaveTextContent('Ese empleado no hace Limpieza');
  });
});

describe('estados', () => {
  it('confirma con un click; cancelar pide confirmación y acepta un motivo', async () => {
    await abrir();
    clic(/10:00 Luz Paz/);
    clic('Confirmar');
    await waitFor(() => expect(turno.estado).toHaveBeenCalledWith({ id: 't1', estado: 'confirmado' }));
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    clic(/10:00 Luz Paz/);
    clic('Cancelar turno');
    expect(turno.estado).toHaveBeenCalledTimes(1);
    poner(screen.getByLabelText('Motivo (opcional)'), 'Avisó');
    clic('Sí, cancelar el turno');
    await waitFor(() => expect(turno.estado).toHaveBeenLastCalledWith({ id: 't1', estado: 'cancelado', motivo: 'Avisó' }));
  });

  it('uno cobrado no ofrece cancelar ni editar', async () => {
    turno.list.mockResolvedValue([{ ...TURNO, cobrado: true }]);
    await abrir();
    clic(/10:00 Luz Paz/);
    expect(screen.queryByRole('button', { name: 'Cancelar turno' })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Editar' })).not.toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Empezar la atención' })).toBeInTheDocument();
  });
});

describe('seña del turno', () => {
  const VIGENTE = { id: 'sn1', monto_centavos: 1_000_000, medio: 'transferencia', estado: 'vigente' };
  const verTurno = async (mas: Record<string, unknown> = {}) => {
    turno.list.mockResolvedValue([{ ...TURNO, ...mas }]);
    await abrir();
    fireEvent.click(screen.getByRole('button', { name: /Luz Paz/ }));
  };

  it('se toma con importe y medio', async () => {
    permisos.add('venta.crear');
    await verTurno();
    clic('Tomar seña');
    clic('Guardar seña');
    expect(screen.getByRole('alert')).toHaveTextContent('importe');
    poner(screen.getByLabelText('Importe de la seña'), '10.000');
    poner(screen.getByLabelText('Medio de pago'), 'tarjeta');
    clic('Guardar seña');
    await waitFor(() => expect(sena.cobrar).toHaveBeenCalledWith({ turno_id: 't1', caja_id: 'caja1', monto_centavos: 1_000_000, medio: 'tarjeta' }));
  });

  it('al cancelar obliga a decidir y, si se devuelve, propone el mismo medio', async () => {
    permisos.add('venta.crear');
    await verTurno({ senas: [VIGENTE] });
    clic('Cancelar turno');
    expect(screen.getByRole('button', { name: 'Sí, cancelar el turno' })).toBeDisabled();
    fireEvent.click(screen.getByLabelText('Se la devolvemos ahora'));
    expect(screen.getByLabelText('Se devuelve en')).toHaveValue('transferencia');
    clic('Sí, cancelar el turno');
    await waitFor(() => expect(turno.estado).toHaveBeenCalledWith({ id: 't1', estado: 'cancelado', sena_destino: 'devuelta', caja_id: 'caja1', medio: 'transferencia' }));
  });

  it('devolver sin tocar el turno', async () => {
    permisos.add('venta.crear');
    await verTurno({ senas: [VIGENTE] });
    clic('Devolver');
    clic('Devolver la plata');
    await waitFor(() => expect(sena.devolver).toHaveBeenCalledWith({ id: 'sn1', caja_id: 'caja1', medio: 'transferencia' }));
  });

  it('sin caja abierta manda a abrirla; quien no cobra no ve las señas', async () => {
    permisos.add('venta.crear');
    caja.getActiva.mockResolvedValue(null);
    await verTurno({ senas: [VIGENTE] });
    clic('Devolver');
    expect(await screen.findByRole('link', { name: 'Abrir caja' })).toBeInTheDocument();
    cleanup();
    permisos.delete('venta.crear');
    await verTurno({ senas: [VIGENTE] });
    expect(screen.queryByText(/Seña de/)).not.toBeInTheDocument();
  });
});

describe('ficha y recordatorio del turno', () => {
  const ver = async (cambio: object = {}) => {
    turno.list.mockResolvedValue([{ ...TURNO, ...cambio }]);
    await abrir();
    fireEvent.click(screen.getByLabelText('Ver cancelados'));
    fireEvent.click(await screen.findByRole('button', { name: /Luz Paz, Limpieza/ }));
    return screen.findByRole('dialog');
  };

  it('abre WhatsApp y muestra cuándo se abrió', async () => {
    recordatorio.turno.mockResolvedValueOnce([]).mockResolvedValue([{ canal: 'whatsapp', estado: 'abierto', fecha: new Date(2026, 11, 29, 9, 5) }]);
    // La grilla muestra el día de hoy; la fecha que decide es la del turno.
    await ver({ inicio_min: 1439, fin_min: 1440 });
    clic('Recordar por WhatsApp');
    expect(await screen.findByText(/^Recordatorio: WhatsApp abierto el 29\/12/)).toBeInTheDocument();
    expect(recordatorio.whatsapp).toHaveBeenCalledWith({ turno_id: 't1' });
  });

  it.each([
    ['sin teléfono', { inicio_min: 1439, cliente_telefono: null }], ['si ya empezó', { inicio_min: 0 }], ['si se canceló', { inicio_min: 1439, estado: 'cancelado' }],
  ])('no ofrece WhatsApp %s', async (_, cambio) => {
    await ver(cambio);
    expect(screen.queryByRole('button', { name: 'Recordar por WhatsApp' })).not.toBeInTheDocument();
  });

  it('la ficha se ofrece solo a quien puede verla', async () => {
    await ver();
    expect(screen.queryByRole('button', { name: 'Ficha' })).not.toBeInTheDocument();
    cleanup();
    permisos.add('ficha.ver');
    await ver();
    expect(screen.getByRole('button', { name: 'Ficha' })).toBeInTheDocument();
  });
});
