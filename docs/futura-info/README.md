# Wheelby
<img width="2400" height="813" alt="wheelby-logo-sobre-ambar" src="https://github.com/user-attachments/assets/216c3a90-8087-47a5-b5a1-3b851f93391e" />

Marketplace de alquiler de vehículos entre particulares (autos, motos y vehículos ligeros sin motor). Proyecto de **Programación III · ITLA · 2026-C-3**.

Dueños de vehículos ("anfitriones") los publican con calendario y precio por día; otros usuarios los rentan por rango de fechas. Un Administrador de la plataforma verifica las cuentas y a los anfitriones, y resuelve excepciones, sin participar en las reservas del día a día.

Construido sobre la especificación del Core del curso, la misma base técnica para los 25 proyectos, con este dominio encima. Este documento es la visión general; **la guía para ejecutar y verificar todo es el [README principal](../../README.md)**.

## Componentes del Core

Todas las piezas están terminadas. Cada una tiene su documento con el detalle y cómo verificar cada requisito:

- [x] **1. Control de acceso**: [docs/control-acceso/README.md](../control-acceso/README.md)
- [x] **2. Gestión de permisos**, con requisitos y adjuntos por permiso: [docs/gestion-permisos/README.md](../gestion-permisos/README.md)
- [x] **3. Manejador de documentos**: sección 5 del [README principal](../../README.md#5-manejador-de-documentos)
- [x] **4. Notificaciones y cola de correos**: [docs/notificaciones/README.md](../notificaciones/README.md)
- [x] **5. Reportes**: sección 13 del [README principal](../../README.md#13-reportes)
- [x] **6. Auditoría**: [docs/auditoria/README.md](../auditoria/README.md)

El negocio (vehículos, reservas, municipios, verificación de cuenta y anfitriones) está en [docs/wheelby/README.md](../wheelby/README.md) y su máquina de estados en [docs/maquina-de-estados.md](../maquina-de-estados.md).

## Stack

- **Backend:** C# .NET 10, monolito modular con Clean Architecture, CQRS (MediatR), DDD y FluentValidation, sobre PostgreSQL 17 con EF Core 10.
- **Frontend:** React 19 + Vite + TypeScript, con Tailwind 4, TanStack Query, Zustand, React Router y Zod.
- **Ejecución:** Docker Compose (PostgreSQL, API, Worker y la app web).

## Cómo ejecutar

```bash
git clone https://github.com/apiolli/vehicle-marketplace.git
cd vehicle-marketplace
cp .env.example .env            # PowerShell: Copy-Item .env.example .env
docker compose up --build
```

- La API queda en `http://localhost:8080` (Scalar en `/scalar/v1`).
- La app web queda en `http://localhost:5173`.
- Pruebas, sin instalar .NET: `docker build --target test .`

Variables, frentes, pruebas y problemas frecuentes: [README principal](../../README.md).

## Estructura del proyecto

```
docs/            detalle de cada pieza, máquina de estados, planes y bitácoras
src/backend/     API, Worker, Core (AccessControl, Audit, Documents, Notifications, Permissions) y Wheelby
src/frontend/    app web (React + Vite), servida por nginx en el compose
```

Estructura completa en la sección 11 del [README principal](../../README.md#11-estructura-del-repositorio).

## Convención de commits y pull requests

Cada commit referencia el identificador del requisito que resuelve, en español, en minúsculas y sin tildes:

```
RF-CA-01: rechaza registro con correo duplicado
RF-CAT-01: agrega catalogo de municipios
```

Cada funcionalidad se construye en su propia rama y se fusiona a `main` por PR con cuatro secciones: **Qué cambia**, **Por qué**, **Cómo probarlo** y **Qué NO incluye** (`.github/PULL_REQUEST_TEMPLATE.md`).

## Licencia

MIT, ver [LICENSE](../../LICENSE).
