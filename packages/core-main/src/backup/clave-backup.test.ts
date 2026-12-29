import { describe, it, expect, beforeEach, afterEach } from 'vitest';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { crearAlmacenClaveBackup } from './clave-backup';
import type { LlavesBackup } from './cifrado';

const LLAVES: LlavesBackup = { v: 1, password: { sal: 'aa', clave: 'secreta-1' }, rescate: { sal: 'bb', clave: 'secreta-2' }, creada: 5 };
const reversa = (s: string) => s.split('').reverse().join('');

let carpeta: string;
let filePath: string;
beforeEach(() => {
  carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'clave-backup-'));
  filePath = path.join(carpeta, 'backup-clave.bin');
});
afterEach(() => { fs.rmSync(carpeta, { recursive: true, force: true }); });

const almacen = ({ disponible = true, falla = false } = {}) => crearAlmacenClaveBackup(() => ({
  filePath,
  safeStorage: {
    isEncryptionAvailable: () => disponible,
    encryptString: (s: string) => Buffer.from(reversa(s)),
    decryptString: (b: Buffer) => { if (falla) throw new Error('otro usuario'); return reversa(b.toString()); },
  },
}));

describe('almacén de la clave de los backups', () => {
  it('sin archivo no hay clave', () => expect(almacen().leer()).toBeNull());

  it('guarda cifrado, relee y borra', () => {
    almacen().guardar(LLAVES);
    expect(fs.readdirSync(carpeta)).toEqual(['backup-clave.bin']);
    expect(fs.readFileSync(filePath, 'utf8')).not.toContain('secreta-1');
    expect(almacen().leer()).toEqual(LLAVES);
    almacen().borrar();
    expect(almacen().leer()).toBeNull();
  });

  it('un archivo que no se puede abrir o está dañado lanza: no es lo mismo que no tener contraseña', () => {
    almacen().guardar(LLAVES);
    expect(() => almacen({ falla: true }).leer()).toThrow();
    fs.writeFileSync(filePath, reversa('{"v":1}'));
    expect(() => almacen().leer()).toThrow('CLAVE_BACKUP_ILEGIBLE');
  });

  it('sin safeStorage no guarda nada', () => {
    expect(() => almacen({ disponible: false }).guardar(LLAVES)).toThrow('SAFE_STORAGE_NO_DISPONIBLE');
    expect(fs.readdirSync(carpeta)).toEqual([]);
  });
});
