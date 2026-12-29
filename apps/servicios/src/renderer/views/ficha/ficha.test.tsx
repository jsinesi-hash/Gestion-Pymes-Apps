import { describe, it, expect, beforeEach, vi } from 'vitest';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { ClientePestanas } from './ClientePestanas';
import { conVersiones, type Evolucion } from './api';

const permisos = new Set<string>();
const toast = { success: vi.fn(), info: vi.fn() };
vi.mock('@core/ui', async (original) => ({
  ...(await original<typeof import('@core/ui')>()),
  useAuth: () => ({ can: (p: string) => permisos.has(p) }),
  useToast: () => toast,
}));

const ficha = { get: vi.fn(), guardar: vi.fn(), evolucion: vi.fn(), empleados: vi.fn(), accesos: vi.fn() };
const turno = { historial: vi.fn() };
vi.stubGlobal('servicios', { ficha, turno });

const EVO: Evolucion = {
  id: 'e1', fecha: '2026-12-20', turno_id: null, empleado_id: 'ana', empleado_nombre: 'Ana Ruiz', zona: 'Rostro', tratamiento: 'Peeling', productos: null, observaciones: null,
  corrige_id: null, usuario_nombre: 'Ana Ruiz', registrada_en: new Date(2026, 11, 20, 10),
};
const DATOS = { alergias: 'Látex', medicacion: '', antecedentes: '', contraindicaciones: '', notas: '' };
const FICHA = { cliente_nombre: 'Luz Paz', datos: DATOS, evoluciones: [EVO] };
const montar = (props: Partial<Parameters<typeof ClientePestanas>[0]> = {}) => render(<MemoryRouter><ClientePestanas clienteId="c1" {...props} /></MemoryRouter>);
const clic = (name: string) => fireEvent.click(screen.getByRole('button', { name }));
const poner = (label: string, value: string) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

beforeEach(() => {
  vi.resetAllMocks();
  permisos.clear();
  for (const p of ['turno.gestionar', 'ficha.ver', 'ficha.editar']) permisos.add(p);
  ficha.get.mockResolvedValue(FICHA);
  ficha.empleados.mockResolvedValue([{ id: 'ana', nombre: 'Ana Ruiz' }]);
  turno.historial.mockResolvedValue([{ id: 'v1', fecha: '2026-12-20', inicio_min: 600, estado: 'finalizado', cobrado: true, servicio: 'Limpieza', empleado_nombre: 'Ana Ruiz' }]);
});

describe('pestañas del cliente', () => {
  it('entra por el historial y no abre la ficha hasta que se pide', async () => {
    montar();
    expect(await screen.findByText('Finalizado · Cobrado')).toBeInTheDocument();
    expect(ficha.get).not.toHaveBeenCalled();
    fireEvent.click(screen.getByRole('tab', { name: 'Ficha' }));
    expect(await screen.findByText('Látex')).toBeInTheDocument();
    expect(ficha.get).toHaveBeenCalledOnce();
  });

  it('sin permiso no ofrece la ficha, aunque se pida entrar por ahí', async () => {
    permisos.delete('ficha.ver');
    montar({ inicial: 'ficha' });
    expect(await screen.findByText('Limpieza')).toBeInTheDocument();
    expect(screen.queryByRole('tab', { name: 'Ficha' })).not.toBeInTheDocument();
    expect(ficha.get).not.toHaveBeenCalled();
  });
});

describe('ficha', () => {
  const abrir = async (props = {}) => { montar({ inicial: 'ficha', ...props }); await screen.findByText('Látex'); };

  it('edita los datos', async () => {
    ficha.guardar.mockResolvedValue({ ...FICHA, datos: { ...DATOS, alergias: 'Yodo' } });
    await abrir();
    clic('Editar ficha');
    poner('Alergias', 'Yodo');
    clic('Guardar ficha');
    await screen.findByRole('button', { name: 'Editar ficha' });
    expect(screen.getByText('Yodo')).toBeInTheDocument();
    expect(ficha.guardar).toHaveBeenCalledWith({ cliente_id: 'c1', ...DATOS, alergias: 'Yodo' });
    expect(ficha.get).toHaveBeenCalledOnce();
  });

  it('si no se pudo guardar, avisa y no pierde lo escrito', async () => {
    ficha.guardar.mockRejectedValue(new Error('x'));
    await abrir();
    clic('Editar ficha');
    poner('Notas', 'Piel sensible');
    clic('Guardar ficha');
    expect(await screen.findByRole('alert')).toBeInTheDocument();
    expect(screen.getByLabelText('Notas')).toHaveValue('Piel sensible');
  });

  it('anota una evolución del turno desde el que se entró', async () => {
    ficha.evolucion.mockResolvedValue(FICHA);
    await abrir({ turnoId: 't1' });
    clic('+ Evolución');
    clic('Guardar');
    expect(screen.getByRole('alert')).toHaveTextContent('Tratamiento');
    poner('Tratamiento', 'Máscara');
    clic('Guardar');
    await waitFor(() => expect(screen.queryByRole('dialog')).not.toBeInTheDocument());
    expect(ficha.evolucion).toHaveBeenCalledWith(expect.objectContaining({ cliente_id: 'c1', turno_id: 't1', corrige_id: null, tratamiento: 'Máscara' }));
  });

  it('corregir manda la referencia y la versión anterior se sigue viendo', async () => {
    ficha.evolucion.mockResolvedValue({ ...FICHA, evoluciones: [{ ...EVO, id: 'e2', tratamiento: 'Peeling suave', corrige_id: 'e1' }, EVO] });
    await abrir();
    clic('Corregir la del 20/12/2026');
    await within(screen.getByRole('dialog')).findByRole('option', { name: 'Ana Ruiz' });
    poner('Tratamiento', 'Peeling suave');
    clic('Guardar');
    expect(await screen.findByText('Corregida: ver la versión anterior')).toBeInTheDocument();
    expect(ficha.evolucion).toHaveBeenCalledWith(expect.objectContaining({ corrige_id: 'e1', empleado_id: 'ana', zona: 'Rostro' }));
    expect(screen.getAllByRole('button', { name: /^Corregir la/ })).toHaveLength(1);
  });

  it('solo quien administra ve los accesos; sin permiso de editar, se lee', async () => {
    permisos.delete('ficha.editar');
    await abrir();
    for (const name of ['Quién la abrió', 'Editar ficha', '+ Evolución', 'Corregir la del 20/12/2026']) expect(screen.queryByRole('button', { name })).not.toBeInTheDocument();
  });

  it('muestra por qué no se pudo abrir', async () => {
    ficha.get.mockRejectedValue(new Error('FICHA_AJENA'));
    montar({ inicial: 'ficha' });
    expect(await screen.findByRole('alert')).toHaveTextContent('clientes que atendés');
  });
});

it('encadena las versiones de una evolución', () => {
  const e = (id: string, corrige_id: string | null): Evolucion => ({ ...EVO, id, corrige_id });
  expect(conVersiones([e('c', 'b'), e('x', null), e('b', 'a'), e('a', null)]).map((v) => [v.vigente.id, v.anteriores.map((a) => a.id)])).toEqual([['c', ['b', 'a']], ['x', []]]);
});
