import { describe, it, expect } from 'vitest';
import crypto from 'node:crypto';
import {
  cifrarBackup, crearLlaves, descifrarBackup, descifrarFormatoAnterior, generarCodigoRescate, verificarSecreto,
} from './cifrado';

const CODIGO = generarCodigoRescate();
const llaves = crearLlaves('Clave-2026', CODIGO, 1000);
const datos = Buffer.from('ficha de Ana: alergia al látex');
const { cabecera, cifrado } = cifrarBackup(datos, llaves, 'manifest');

describe('cifrado de backups (ADR-168)', () => {
  it('el código de rescate son 25 caracteres sin letras que se confundan, y no se repite', () => {
    expect(CODIGO).toMatch(/^([0-9A-HJKMNP-TV-Z]{5}-){4}[0-9A-HJKMNP-TV-Z]{5}$/);
    expect(generarCodigoRescate()).not.toBe(CODIGO);
  });

  it('abre con la contraseña y con el código, también tipeado en minúsculas y sin guiones', () => {
    expect(descifrarBackup(cifrado, cabecera, 'Clave-2026', 'manifest')).toEqual(datos);
    const aMano = CODIGO.toLowerCase().replaceAll('-', ' ').replaceAll('0', 'o').replaceAll('1', 'l');
    expect(descifrarBackup(cifrado, cabecera, aMano, 'manifest')).toEqual(datos);
  });

  it('no abre con otra contraseña ni con otro código', () => {
    expect(() => descifrarBackup(cifrado, cabecera, 'clave-2026', 'manifest')).toThrow('CLAVE_BACKUP_INCORRECTA');
    expect(() => descifrarBackup(cifrado, cabecera, generarCodigoRescate(), 'manifest')).toThrow('CLAVE_BACKUP_INCORRECTA');
  });

  it('no abre si cambió el contenido o el manifest', () => {
    const tocado = Buffer.from(cifrado);
    tocado[tocado.length - 1]! ^= 1;
    expect(() => descifrarBackup(tocado, cabecera, 'Clave-2026', 'manifest')).toThrow();
    expect(() => descifrarBackup(cifrado, cabecera, 'Clave-2026', 'otro manifest')).toThrow();
  });

  it('ni el archivo ni lo que guarda la PC tienen la contraseña, el código o los datos a la vista', () => {
    const todo = JSON.stringify(cabecera) + JSON.stringify(llaves) + cifrado.toString('latin1');
    for (const secreto of ['Clave-2026', CODIGO, CODIGO.replaceAll('-', ''), 'alergia']) expect(todo).not.toContain(secreto);
    // La clave que guarda la PC tampoco viaja en la copia.
    expect(JSON.stringify(cabecera)).not.toContain(llaves.password.clave);
  });

  it('cada copia usa su propia clave', () => {
    expect(cifrarBackup(datos, llaves, 'manifest').cifrado.equals(cifrado)).toBe(false);
  });

  it('rechaza un costo fuera de rango en vez de agotar la memoria', () => {
    expect(() => descifrarBackup(cifrado, { ...cabecera, costo: 2 ** 30 }, 'Clave-2026', 'manifest')).toThrow('CIFRADO_NO_SOPORTADO');
  });

  it('verificarSecreto acepta la contraseña o el código', () => {
    expect(verificarSecreto(llaves, 'Clave-2026')).toBe(true);
    expect(verificarSecreto(llaves, CODIGO)).toBe(true);
    expect(verificarSecreto(llaves, '')).toBe(false);
    expect(verificarSecreto(llaves, 'otra')).toBe(false);
  });

  it('sigue abriendo el formato anterior', () => {
    const sal = crypto.randomBytes(32);
    const iv = crypto.randomBytes(12);
    const c = crypto.createCipheriv('aes-256-gcm', crypto.scryptSync('vieja', sal, 32), iv);
    const cuerpo = Buffer.concat([c.update(datos), c.final()]);
    const viejo = Buffer.concat([sal, iv, c.getAuthTag(), cuerpo]);
    expect(descifrarFormatoAnterior(viejo, 'vieja')).toEqual(datos);
    expect(() => descifrarFormatoAnterior(viejo, 'otra')).toThrow();
  });
});
