import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import { MOTORES, type HubDePrueba } from './__fixtures__/motores';

// ADR-150 §2: un administrador genera en el hub un código de un solo uso; la terminal lo canjea y
// recibe su origin_id (asignado por el hub) y una credencial propia y revocable.
// F4 PR2 (ADR-161): tests de contrato, contra SQLite y contra Postgres (PGlite).
describe.each(MOTORES)('emparejamiento de terminales ($nombre)', (motor) => {
  let h: HubDePrueba;
  let term: HubDePrueba['terminales'];
  const T0 = 1_800_000_000;

  beforeEach(async () => {
    h = await motor.abrir();
    term = h.terminales;
  });
  afterEach(() => h.cerrar());

  it('el código se canjea una sola vez y da un origin_id y una credencial', async () => {
    const { codigo, vence_en } = (await term.generarCodigo(T0));
    expect(codigo).toMatch(/^[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(vence_en).toBe(T0 + 15 * 60);
    const r = (await term.emparejar(codigo, { nombre: 'Caja 1' }, T0 + 10));
    expect(r.origin_id).toBe('C1');
    expect(r.credencial).toMatch(/^[A-Za-z0-9_-]{43}$/);
    await expect(term.emparejar(codigo, { nombre: 'Otra' }, T0 + 20)).rejects.toThrow('CODIGO_USADO');
  });

  it('acepta el código sin guion y en minúsculas; rechaza uno inexistente o vencido', async () => {
    const { codigo } = (await term.generarCodigo(T0));
    await expect(term.emparejar('ZZZZ-ZZZZ', { nombre: 'x' }, T0)).rejects.toThrow('CODIGO_INVALIDO');
    expect((await term.emparejar(codigo.replace('-', '').toLowerCase(), { nombre: 'x' }, T0)).origin_id).toBe('C1');
    const viejo = (await term.generarCodigo(T0)).codigo;
    await expect(term.emparejar(viejo, { nombre: 'x' }, T0 + 16 * 60)).rejects.toThrow('CODIGO_VENCIDO');
  });

  it('asigna el siguiente origin_id libre, o el propuesto si está libre y es válido', async () => {
    const e = async (prop?: string) => (await term.emparejar((await term.generarCodigo(T0)).codigo, { nombre: 'x', ...(prop ? { origin_id_propuesto: prop } : {}) }, T0));
    expect((await e('C3')).origin_id).toBe('C3');           // la primera terminal conserva el suyo (semilla, PR4)
    expect((await e()).origin_id).toBe('C1');
    expect((await e('C3')).origin_id).toBe('C2');           // tomado: le da otro
    expect((await e('no válido!')).origin_id).toBe('C4');   // inválido: le da otro
  });

  it('autentica por credencial, registra el contacto y deja de hacerlo al revocar', async () => {
    const { credencial, origin_id } = (await term.emparejar((await term.generarCodigo(T0)).codigo, { nombre: 'Caja 1' }, T0));
    expect((await term.autenticar(credencial, T0 + 5))).toEqual({ origin_id });
    expect((await term.autenticar('otra-credencial', T0 + 5))).toBeNull();
    expect((await term.listar())).toMatchObject([{ origin_id: 'C1', nombre: 'Caja 1', ultimo_contacto: T0 + 5, revocada_en: null }]);
    (await term.revocar('C1', T0 + 9));
    expect((await term.autenticar(credencial, T0 + 10))).toBeNull();
    await expect(term.revocar('C9', T0)).rejects.toThrow('TERMINAL_INEXISTENTE');
  });

  it('no guarda códigos ni credenciales en claro', async () => {
    const { codigo } = (await term.generarCodigo(T0));
    const { credencial } = (await term.emparejar(codigo, { nombre: 'x' }, T0));
    const volcado = JSON.stringify([await h.todas('select * from hub_codigo'), await h.todas('select * from hub_terminal')]);
    expect(volcado).not.toContain(codigo.replace('-', ''));
    expect(volcado).not.toContain(credencial);
  });
});
