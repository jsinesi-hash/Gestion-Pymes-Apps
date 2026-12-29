# RUNBOOK — Servicios 1.0.0: instalador, primera instalación y verificación

> App `servicios-client`, Windows 10/11, una sola PC. Decisiones: ADR-163.
> Instalación manual: sin actualización automática, sin publicación y sin firma de código, igual que Elaborados.

## 1. Datos

- Base: `%APPDATA%\servicios-client\servicios.db`. Desinstalar o reinstalar **no** la borra.
- **Los backups guardan las fichas de los clientes, que son datos de salud.** Definir la contraseña con el negocio en Sistema → Backup/Restore (ADR-168) y dejar anotado el código de rescate fuera de la PC: sin ninguno de los dos, un backup no se puede abrir. Acordar también en qué carpeta quedan.

## 2. Construir el instalador

```bash
pnpm dist:servicios                  # con las ventanas de Electron cerradas
cd apps/servicios && pnpm smoke      # abre el instalador en una carpeta temporal y arranca la app
```

Queda en `apps/servicios/dist/Servicios-Setup-<versión>.exe`. No entregar uno que no pasó `pnpm smoke`.

## 3. Primera instalación

1. Ejecutar el instalador. Windows puede avisar que no está firmado: «Más información → Ejecutar de todas formas».
2. Entrar con `admin`; pide cambiar la contraseña y cargar un email.
3. Cargar, en este orden: Equipo → Recursos, Servicios → Categorías y Catálogo, Equipo → Empleados (horarios, servicios que hace y comisión), Feriados, Stock.
4. Crear un usuario por persona en Sistema → Usuarios. Rol Operador para la recepción y Profesional para quien atiende; a este último, asignarle su empleado en Equipo → Empleados.
5. Elegir **y guardar** la carpeta de Backup/Restore. Sin guardarla no hay copia al cerrar la caja.
6. Si van a usar recordatorios por email: Sistema → Email / SMTP y después Recordatorios.
7. Facturación ARCA queda apagada. Antes de encenderla: homologación con conceptos 2 y 3 y el visto bueno del contador (ADR-163, PR10).

## 4. Antes de entregar, en una PC limpia

- [ ] Instala, crea el acceso directo y abre sin internet.
- [ ] Reservar un turno, atenderlo, cobrarlo con seña y propina, y cerrar la caja.
- [ ] La profesional ve solo su agenda y las fichas de sus clientes; la recepción no ve fichas.
- [ ] El botón de WhatsApp abre el chat con el texto. Se manda un email de prueba.
- [ ] Imprimir un ticket.
- [ ] Crear un backup y restaurarlo.
- [ ] Desinstalar y volver a instalar conserva los datos.

## 5. Datos de demo

`pnpm seed:dev:servicios`, con la app cerrada, carga un centro de estética de ejemplo en la base de esa PC. Solo escribe si no hay empleados. Para probar sin tocar la base real, indicar otra con `DB_PATH`.
