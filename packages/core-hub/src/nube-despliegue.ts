// F4 PR4 (ADR-161 §1): los archivos para instalar el hub en la nube en un servidor Linux con systemd. Los genera el
// build de cada app junto al `hub-nube.cjs`; la guía `docs/hub-nube-linux.md` explica dónde va cada uno.

export interface DatosDespliegueNube {
  /** Nombre corto de la app, p. ej. `retail` o `elaborados` (nombra el servicio, las carpetas y el usuario). */
  readonly app: string;
  readonly puerto: number;
  readonly retenerCopias?: number;
}

export interface ArchivoDespliegue { readonly nombre: string; readonly contenido: string; readonly ejecutable?: boolean }

export function archivosDespliegueNube(d: DatosDespliegueNube): ArchivoDespliegue[] {
  const id = `gestion-${d.app}-hub-nube`;
  const programa = `/opt/${id}`;
  const datos = `/var/lib/${id}`;
  const entorno = `/etc/${id}.env`;
  const retener = d.retenerCopias ?? 14;
  return [
    {
      nombre: `${id}.service`,
      contenido: `[Unit]
Description=Hub en la nube de Gestión Pymes (${d.app})
After=network-online.target postgresql.service
Wants=network-online.target

[Service]
Type=simple
User=${id}
Group=${id}
WorkingDirectory=${programa}
EnvironmentFile=${entorno}
ExecStart=/usr/bin/node ${programa}/hub-nube.cjs iniciar
Restart=on-failure
RestartSec=5
NoNewPrivileges=true
ProtectSystem=full
ProtectHome=true
ReadWritePaths=${datos}

[Install]
WantedBy=multi-user.target
`,
    },
    {
      nombre: `${id}.env.ejemplo`,
      contenido: `# Copiar a ${entorno} (chmod 600, dueño root) y completar.
# Conexión a Postgres del usuario que creó la guía (no el superusuario).
DATABASE_URL=postgres://${id.replace(/-/g, '_')}:CAMBIAR@localhost:5432/${id.replace(/-/g, '_')}
# Certificado del hub y copias de seguridad.
GESTION_HUB_DIR=${datos}
GESTION_HUB_PUERTO=${d.puerto}
# La dirección que ven las cajas (se muestra al dar de alta un negocio).
GESTION_HUB_URL_PUBLICA=https://CAMBIAR:${d.puerto}
`,
    },
    {
      nombre: `${id}-backup.sh`,
      ejecutable: true,
      contenido: `#!/usr/bin/env bash
# Copia de seguridad diaria del hub en la nube: un pg_dump por negocio (su esquema) y uno del registro de negocios.
# Guarda las últimas ${retener} de cada uno. Para restaurar un negocio: pg_restore de su copia y después
# \`node ${programa}/hub-nube.cjs nueva-epoca <negocio>\`, para que sus cajas reenvíen lo suyo (ADR-160).
set -euo pipefail
set -a; . ${entorno}; set +a
DESTINO="\${GESTION_HUB_DIR}/backups"
RETENER=${retener}
SELLO="$(date +%Y%m%d-%H%M%S)"
mkdir -p "\${DESTINO}"
copiar() {
  local nombre="$1"; shift
  pg_dump --format=custom --file="\${DESTINO}/\${nombre}-\${SELLO}.dump" "$@" "\${DATABASE_URL}"
  ls -1t "\${DESTINO}/\${nombre}-"*.dump | tail -n +$((RETENER + 1)) | xargs -r rm -f
}
copiar registro --table=public.hub_negocio
for esquema in $(psql "\${DATABASE_URL}" --no-align --tuples-only --command "SELECT esquema FROM public.hub_negocio WHERE baja_en IS NULL"); do
  copiar "\${esquema}" --schema="\${esquema}"
done
echo "Copias en \${DESTINO}"
`,
    },
    {
      nombre: `${id}-backup.service`,
      contenido: `[Unit]
Description=Copia de seguridad del hub en la nube (${d.app})

[Service]
Type=oneshot
User=${id}
ExecStart=${programa}/${id}-backup.sh
`,
    },
    {
      nombre: `${id}-backup.timer`,
      contenido: `[Unit]
Description=Copia de seguridad diaria del hub en la nube (${d.app})

[Timer]
OnCalendar=*-*-* 03:30:00
Persistent=true

[Install]
WantedBy=timers.target
`,
    },
  ];
}
