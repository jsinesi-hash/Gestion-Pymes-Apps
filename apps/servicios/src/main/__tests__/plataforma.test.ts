import { describe, it, expect, beforeEach } from 'vitest';
import { setupDb, loginAsAdmin, clearSession } from './helpers';
import {
  clienteUpsertHandler,
  clienteListHandler,
  cajaAbrirHandler,
  cajaCerrarHandler,
  preferenciasGuardarHandler,
  PERMISOS_CORE,
} from '@core/main';
import { PERMISOS_SERVICIOS } from '../auth/seed';
import { navegacionServicios } from '../../common/navegacion';

describe('Servicios — plataforma del core sobre su propia BD', () => {
  beforeEach(() => clearSession());

  it('seed: admin Supervisor con los permisos del core + los propios de Servicios', () => {
    const db = setupDb();
    const s = loginAsAdmin(db);
    const esperados = [...PERMISOS_CORE, ...PERMISOS_SERVICIOS].map((p) => p.codigo).sort();
    expect([...s.permisos].sort()).toEqual(esperados);
  });

  it('clientes: alta y listado', () => {
    const db = setupDb();
    loginAsAdmin(db);
    clienteUpsertHandler(db, {
      tipo_documento: 'DNI',
      numero_documento: '12345678',
      nombre: 'Ana',
      apellido: 'García',
      condicion_fiscal: 'Consumidor Final',
    });
    expect(clienteListHandler(db).length).toBeGreaterThanOrEqual(1);
  });

  it('clientes: se cargan sin documento, solo con nombre y teléfono', () => {
    const db = setupDb();
    loginAsAdmin(db);
    clienteUpsertHandler(db, {
      tipo_documento: 'DNI', nombre: 'Luz', apellido: 'Paz', telefono: '2615550000', condicion_fiscal: 'Consumidor Final',
    });
    clienteUpsertHandler(db, {
      tipo_documento: 'DNI', nombre: 'Sol', apellido: 'Paz', telefono: '2615550001', condicion_fiscal: 'Consumidor Final',
    });
    expect(clienteListHandler(db).filter((x) => x.apellido === 'Paz').map((x) => x.numero_documento)).toEqual(['', '']);
  });

  it('caja: abrir y cerrar sin hooks', () => {
    const db = setupDb();
    loginAsAdmin(db);
    const c = cajaAbrirHandler(db, { monto_inicial_centavos: 0 });
    expect(cajaCerrarHandler(db, { caja_id: c.id, monto_contado_centavos: 0 }).estado).toBe('cerrada');
  });

  it('preferencias valida contra la navegación de Servicios', () => {
    const db = setupDb();
    const s = loginAsAdmin(db);
    expect(() =>
      preferenciasGuardarHandler(db, { usuario_id: s.id, pantalla_inicio: '/inexistente' }, navegacionServicios)
    ).toThrow('PANTALLA_INICIO_INVALIDA');
    expect(() =>
      preferenciasGuardarHandler(db, { usuario_id: s.id, pantalla_inicio: '/clientes' }, navegacionServicios)
    ).not.toThrow();
  });
});
