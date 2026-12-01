# Hub en Linux y macOS: checklist de verificación

> **Estado: sin verificar.** El hub corre en Windows, Linux y macOS (ADR-156 §1, ADR-158 §2), pero solo se probó
> en Windows (F2 PR6, F2 PR7 y F3 PR7). Este checklist es lo que hay que recorrer la primera vez que se instale
> en una PC con Linux o con macOS. Anotar al final la fecha, la versión del sistema y lo que falló.

## Qué hace la app en cada sistema (referencia: `packages/core-hub/src/servicio.ts`)

| | Linux | macOS |
|---|---|---|
| Registro | unidad de systemd `/etc/systemd/system/<id>-hub.service` (`Restart=always`) | LaunchDaemon `/Library/LaunchDaemons/com.gestionpymes.<id>-hub.plist` (`RunAtLoad`, `KeepAlive`) |
| Usuario | el que instala (`User=`) | el que instala (`UserName`) |
| Permiso de administrador | `pkexec /bin/sh <script>` | `osascript … with administrator privileges` |
| Carpeta de datos | `~/.config/<id>-hub` (o `$XDG_CONFIG_HOME`) | `~/Library/Application Support/<id>-hub` |
| Log | journal de systemd (`journalctl -u <id>-hub`) | `<carpeta>/hub.log` |
| Firewall | no lo configura | no lo configura |

`<id>` es `ferreteria-client` (Retail) o `elaborados-client` (Elaborados). El puerto por defecto es
el 7443 (`PUERTO_POR_DEFECTO` en `arranque.ts`).

## 1. Instalar la app

- [ ] Descomprimir el zip de la plataforma (`pnpm make` genera uno para `linux` y otro para `darwin`).
- [ ] La app abre y se puede entrar con el usuario inicial.
- [ ] macOS: si Gatekeeper bloquea la app sin firmar, anotar qué hubo que hacer para abrirla (clic derecho → Abrir, o `xattr -dr com.apple.quarantine`).
- [ ] Linux: anotar la distribución, y si `pkexec` está instalado (sin él no se puede instalar el servicio desde la app).

## 2. Instalar el servidor y que arranque con el equipo

- [ ] Configuración → Sincronización → «Servidor en esta PC» → instalar. Pide la contraseña de administrador.
- [ ] La pantalla muestra el servidor en marcha, las direcciones de la red y la huella del certificado.
- [ ] Linux: `systemctl is-enabled ferreteria-client-hub` responde `enabled`, y `systemctl status` lo muestra activo.
- [ ] macOS: `launchctl list com.gestionpymes.ferreteria-client-hub` lo muestra cargado.
- [ ] La carpeta de datos tiene `hub.db`, `hub-cert.pem` y, después del primer arranque, `backups/hub-*.db`.
- [ ] Reiniciar el equipo **sin entrar a la app**: el servidor arranca solo (desde otra caja, el indicador pasa a «al día»).
- [ ] Matar el proceso del hub: vuelve a arrancar solo en unos segundos.
- [ ] Firewall: si está activo (`ufw`, `firewalld` o el de macOS), anotar qué hubo que abrir para que lleguen las cajas.

## 3. Emparejar una caja

- [ ] En el servidor, generar un código de emparejamiento.
- [ ] Desde una caja en otra PC (Windows sirve), emparejar con la dirección del servidor, el código y la huella que se ve en el servidor.
- [ ] La caja baja los datos y una venta hecha en ella aparece en el servidor (y en otra caja, si hay).
- [ ] Cortar la red de la caja: sigue vendiendo; al volver, se pone al día sola.

## 4. Backup del servidor

- [ ] Desde una consola, con la carpeta de la app: `ELECTRON_RUN_AS_NODE=1 <ejecutable de la app> <carpeta del build>/cli.js backups` (con `GESTION_HUB_DIR` apuntando a la carpeta de datos si no es la de siempre) lista las copias.
- [ ] `restaurar-backup <archivo>` con el servicio en marcha se niega (`HUB_EN_MARCHA`).
- [ ] Con el servicio detenido (`systemctl stop` / `launchctl unload`), restaura y deja `backups/hub-antes-de-restaurar-*.db`.
- [ ] Al volver a iniciar el servicio, el log dice «base restaurada: época nueva» (ADR-160).
- [ ] Cada caja, al conectarse, muestra un momento «Recuperando el servidor…» y después «Sincronizada»; lo que tenía y la
      copia no, vuelve al hub (en Configuración → Sincronización aparece «Hub restaurado»).

## 5. Desinstalar

- [ ] Configuración → Sincronización → «Servidor en esta PC» → desinstalar. Pide la contraseña de administrador.
- [ ] Linux: la unidad ya no existe en `/etc/systemd/system` y `systemctl is-enabled` falla.
- [ ] macOS: el plist ya no está en `/Library/LaunchDaemons` y `launchctl list` no lo encuentra.
- [ ] No queda ningún proceso del hub corriendo.
- [ ] La carpeta de datos **sigue ahí** (desinstalar el servicio no borra los datos del negocio).

## Resultado

| Fecha | Sistema y versión | App y versión | Resultado | Notas |
|---|---|---|---|---|
| | | | | |
