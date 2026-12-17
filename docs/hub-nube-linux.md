# Hub en la nube — instalación en un servidor Linux

Guía para instalar el hub en la nube de una app (Retail o Elaborados) en un VPS Linux con Postgres (ADR-161).

**Estado:** escrita y probada en este equipo con PGlite; **sin verificar todavía en un servidor real**.

- **Un proceso por app:** Retail escucha en el puerto 7443 y Elaborados en el 7444.
- **Varios negocios por proceso:** cada proceso atiende a todos los negocios de su app, cada uno en su propio esquema.
- **Para un negocio chico alcanza un VPS chico:** 1 núcleo, 1–2 GB de RAM y Ubuntu 24.04 o Debian 12.

## 1. Armar el paquete (en la PC de desarrollo)

```bash
cd apps/retail && pnpm nube:build      # deja apps/retail/dist-nube/
cd apps/elaborados && pnpm nube:build  # deja apps/elaborados/dist-nube/
```

`dist-nube/` contiene:
- `hub-nube.cjs`: todo el código en un archivo;
- `migrations/`;
- `package.json`: solo instala `pg` y `better-sqlite3`;
- `sistema/`: el servicio de systemd, el archivo de entorno de ejemplo y la copia diaria.

El build comprueba que el paquete arranca.

## 2. Preparar el servidor (una vez)

```bash
sudo apt update && sudo apt install -y nodejs npm postgresql   # Node 20 o más nuevo
APP=retail                                                     # o elaborados
ID=gestion-$APP-hub-nube
sudo useradd --system --home /var/lib/$ID --create-home --shell /usr/sbin/nologin $ID
sudo -u postgres createuser ${ID//-/_} --pwprompt              # usuario de Postgres sin privilegios
sudo -u postgres createdb ${ID//-/_} --owner ${ID//-/_}
```

**Firewall:**
- dejar entrar solo SSH y el puerto del hub, por ejemplo `sudo ufw allow 22/tcp && sudo ufw allow 7443/tcp && sudo ufw enable`;
- Postgres no se expone: escucha en `localhost`.

## 3. Instalar el hub

```bash
sudo mkdir -p /opt/$ID && sudo cp -r dist-nube/* /opt/$ID/      # copiado con scp o rsync desde la PC
cd /opt/$ID && sudo npm install --omit=dev
sudo cp sistema/$ID.env.ejemplo /etc/$ID.env && sudo chmod 600 /etc/$ID.env && sudo nano /etc/$ID.env
sudo cp sistema/$ID.service sistema/$ID-backup.service sistema/$ID-backup.timer /etc/systemd/system/
sudo chmod +x sistema/$ID-backup.sh && sudo cp sistema/$ID-backup.sh /opt/$ID/
sudo systemctl daemon-reload && sudo systemctl enable --now $ID $ID-backup.timer
journalctl -u $ID -f                                           # debe decir «escuchando en https://...» y la huella
```

En `/etc/$ID.env`:
- `DATABASE_URL`: la contraseña del usuario de Postgres;
- `GESTION_HUB_URL_PUBLICA`: la dirección con la que lo ven las cajas, por ejemplo `https://203.0.113.10:7443`.

**Monitor externo:** `https://<servidor>:7443/v1/salud` responde sin credencial, con la versión y si Postgres responde (503 si no).

## 4. Dar de alta un negocio

```bash
cd /opt/$ID && sudo -u $ID env $(sudo cat /etc/$ID.env | xargs) node hub-nube.cjs alta-negocio ferreteria-lopez "Ferretería López"
```

El comando muestra la URL del negocio (`https://<servidor>:7443/n/ferreteria-lopez`) y el código de la primera caja. Para ver la huella del certificado: `node hub-nube.cjs huella`. La caja la muestra al buscar el hub, y hay que confirmar que coincidan.

Otros comandos, todos por negocio:
- `negocios`;
- `codigo <negocio>`: un código para otra caja;
- `terminales <negocio>`;
- `revocar <negocio> <caja>`;
- `baja-negocio <negocio>`: deja de atenderlo y no borra sus datos.

## 5. Pasar un negocio de la red local a la nube

1. **En cada caja:** Configuración → Sincronización. Esperar que no queden cambios sin subir y desemparejar.
2. **En la caja más al día:** emparejar con la URL del negocio en la nube y su código. Sube su base como semilla.
3. **En las demás cajas:** emparejar con un código nuevo cada una (`codigo <negocio>`). Bajan la base de la nube.
4. **El hub de la red local:** se puede desinstalar desde «Servidor en esta PC».

## 6. Acceso remoto

Una PC fuera del local (por ejemplo, en la casa del dueño) se empareja igual que una caja más: con la URL del negocio y un código (ADR-156 §2).

## 7. Copias de seguridad y restauración

**La copia diaria:** el timer corre a las 03:30. Deja en `/var/lib/$ID/backups` un `pg_dump` por negocio más el registro de negocios, y guarda las últimas 14 copias de cada uno.

**Para restaurar un negocio:**
1. Restaurar su copia: `pg_restore --clean --schema=n_<negocio> -d "$DATABASE_URL" <copia>`.
2. Correr `node hub-nube.cjs nueva-epoca <negocio>`. Sus cajas detectan la restauración al conectarse, reenvían lo que tienen y siguen trabajando (ADR-160).

## 8. Actualizar

1. Armar el paquete nuevo y copiarlo sobre `/opt/$ID`.
2. Correr `npm install --omit=dev`.
3. Reiniciar con `systemctl restart $ID`.

Al arrancar, el hub agrega a cada negocio las tablas, columnas e índices nuevos (las migraciones son aditivas). **Primero se actualiza el hub y después las cajas:** el hub acepta cajas de su versión y de la anterior.

## Lo verificado en la PC de desarrollo (F4 PR5, 2026-12-15)

El paquete instalado como en el servidor, contra un Postgres servido por la red (PGlite con `pglite-socket`) y con cajas reales de Retail:

- `iniciar`, `/v1/salud`, `alta-negocio` y `codigo`.
- Emparejar dos cajas (semilla y snapshot) y sincronizar entre ellas.
- La sección 5 de esta guía: las dos cajas pasan a otro negocio con los mismos productos y el mismo stock.
- Un negocio inexistente y una credencial mala responden 401.
- `nueva-epoca` con el servicio andando: las cajas se recuperan solas en unos segundos.
- Elaborados: el paquete, `/v1/salud` y el alta de un negocio.

No se probó: systemd, el firewall, `pg_dump`/`pg_restore` y el acceso desde otra red.

## Resultado de la verificación en un servidor real

| Paso | Resultado | Fecha |
|---|---|---|
| Instalar y arrancar el servicio | sin verificar | — |
| `/v1/salud` desde afuera | sin verificar | — |
| Alta de negocio y emparejar una caja | sin verificar | — |
| Copia diaria y restauración con `nueva-epoca` | sin verificar | — |
