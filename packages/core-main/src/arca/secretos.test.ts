import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { afterEach, beforeEach, describe, it, expect } from 'vitest';
import { crearSecretosArca } from './secretos';

let carpeta: string;
let disponible: boolean;
const safeStorage = {
  isEncryptionAvailable: () => disponible,
  encryptString: (s: string) => Buffer.from(s, 'utf8').map((b) => b ^ 0x5a) as Buffer,
  decryptString: (b: Buffer) => { const t = Buffer.from(b.map((x) => x ^ 0x5a)).toString('utf8'); if (!t.startsWith('{')) throw new Error('de otra PC'); return t; },
};
const abrir = () => crearSecretosArca({ safeStorage, carpeta });
const par = { certPem: 'CERT-A', keyPem: 'CLAVE-A' };
beforeEach(() => { disponible = true; carpeta = fs.mkdtempSync(path.join(os.tmpdir(), 'arca-')); });
afterEach(() => fs.rmSync(carpeta, { recursive: true, force: true }));

describe('secretos de ARCA', () => {
  it('sin nada guardado devuelve null', () => {
    const s = abrir();
    expect([s.par.leer(), s.pedido.leer(), s.ticket.leer()]).toEqual([null, null, null]);
  });

  it('guarda cifrado y se lee después de reiniciar', () => {
    abrir().par.guardar(par);
    expect(abrir().par.leer()).toEqual(par);
    const archivos = fs.readdirSync(carpeta);
    expect(archivos).toHaveLength(1);
    expect(fs.readFileSync(path.join(carpeta, archivos[0]!)).toString('latin1')).not.toContain('CLAVE-A');
  });

  it('un pedido nuevo no toca el certificado que está en uso', () => {
    const s = abrir();
    s.par.guardar(par);
    s.pedido.guardar({ keyPem: 'CLAVE-B', csrPem: 'CSR-B', creado: 1 });
    expect(s.par.leer()).toEqual(par);
    s.pedido.borrar();
    expect(s.pedido.leer()).toBeNull();
    expect(s.par.leer()).toEqual(par);
  });

  it('un archivo de otra PC o dañado no se confunde con «no hay nada»', () => {
    abrir().par.guardar(par);
    fs.writeFileSync(path.join(carpeta, fs.readdirSync(carpeta)[0]!), 'basura');
    expect(() => abrir().par.leer()).toThrow('ARCA_SECRETO_ILEGIBLE');
  });

  it('sin cifrado del sistema no escribe nada', () => {
    disponible = false;
    expect(() => abrir().par.guardar(par)).toThrow('SAFE_STORAGE_NO_DISPONIBLE');
    expect(fs.readdirSync(carpeta)).toEqual([]);
  });
});
