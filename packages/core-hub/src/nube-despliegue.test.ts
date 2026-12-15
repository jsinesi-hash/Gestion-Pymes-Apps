import { describe, it, expect } from 'vitest';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { archivosDespliegueNube } from './nube-despliegue';

// F4 PR4 (ADR-161 §1): los archivos de systemd y la copia de seguridad del hub en la nube. No se instalan acá (eso lo
// hace el operador con la guía); se verifica lo que contienen y que el script de copia sea bash válido.
describe('archivos de despliegue del hub en la nube', () => {
  const archivos = archivosDespliegueNube({ app: 'retail', puerto: 7443 });
  const de = (sufijo: string) => archivos.find((a) => a.nombre.endsWith(sufijo))!;

  it('un servicio de systemd que arranca el hub con su archivo de entorno, sin privilegios de más', () => {
    const unidad = de('.service').contenido;
    expect(de('.service').nombre).toBe('gestion-retail-hub-nube.service');
    expect(unidad).toContain('ExecStart=/usr/bin/node /opt/gestion-retail-hub-nube/hub-nube.cjs iniciar');
    expect(unidad).toContain('EnvironmentFile=/etc/gestion-retail-hub-nube.env');
    expect(unidad).toContain('User=gestion-retail-hub-nube');
    expect(unidad).toContain('NoNewPrivileges=true');
    expect(unidad).toContain('Restart=on-failure');
  });

  it('el archivo de entorno de ejemplo trae todo lo que lee el hub, sin contraseñas reales', () => {
    const env = de('.env.ejemplo').contenido;
    for (const clave of ['DATABASE_URL=', 'GESTION_HUB_DIR=/var/lib/gestion-retail-hub-nube', 'GESTION_HUB_PUERTO=7443', 'GESTION_HUB_URL_PUBLICA=']) {
      expect(env).toContain(clave);
    }
    expect(env).toMatch(/CAMBIAR/);
  });

  it('la copia diaria: un pg_dump por negocio con rotación, y el script es bash válido', () => {
    const script = de('-backup.sh');
    expect(script.ejecutable).toBe(true);
    expect(script.contenido).toContain('pg_dump --format=custom');
    expect(script.contenido).toContain('SELECT esquema FROM public.hub_negocio WHERE baja_en IS NULL');
    expect(script.contenido).toContain('nueva-epoca');
    expect(de('-backup.timer').contenido).toContain('OnCalendar=*-*-* 03:30:00');
    const tmp = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'backup-nube-')), 'backup.sh');
    fs.writeFileSync(tmp, script.contenido.replace(/\r\n/g, '\n'));
    const r = spawnSync('bash', ['-n', tmp], { encoding: 'utf8' });
    fs.rmSync(path.dirname(tmp), { recursive: true, force: true });
    expect(r.status, r.stderr).toBe(0);
  });
});
