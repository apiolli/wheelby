# Wheelby

Marketplace de alquiler de vehículos entre particulares. Backend en C# (.NET 10), monolito modular con Clean Architecture, CQRS y DDD, sobre PostgreSQL.

Programación III · ITLA · 2026-C-3 · Asignación 4

**Todo el proyecto corre en contenedores**: PostgreSQL, la API y el Worker de correos se levantan con un solo comando, `docker compose up --build`, desde la raíz del repositorio. No hace falta instalar .NET ni PostgreSQL. Para comprobar cada criterio de aceptación, ver [Cómo verificar los criterios](#7-cómo-verificar-los-criterios).

**Práctica 5:** notificaciones con bandeja interna y correo, cola de correos con reintentos y estado fallido, y reportes con agregación. Pasos en las secciones [12. Notificaciones](#12-notificaciones) y [13. Reportes](#13-reportes); diseño y criterios en [docs/notificaciones/README.md](docs/notificaciones/README.md).

**Asignación 4:** historial de auditoría de los cambios sensibles del Core, inmutable y consultable solo por el Administrador. Pasos en la sección [14. Auditoría](#14-auditoría); diseño y criterios en [docs/auditoria/README.md](docs/auditoria/README.md).

---

## Índice

1. [Requisitos](#1-requisitos)
2. [Contenedor](#2-contenedor)
   - [Frontend](#frontend)
3. [Correos de activación y recuperación](#3-correos-de-activación-y-recuperación)
4. [Los seis frentes](#4-los-seis-frentes)
5. [Manejador de documentos](#5-manejador-de-documentos)
6. [API externa](#6-api-externa)
7. [Cómo verificar los criterios](#7-cómo-verificar-los-criterios)
   - [Pruebas](#pruebas)
   - [Defectos](#defectos)
8. [Variables de configuración](#8-variables-de-configuración)
9. [Ver los datos en PostgreSQL](#9-ver-los-datos-en-postgresql)
10. [Problemas frecuentes](#10-problemas-frecuentes)
11. [Estructura del repositorio](#11-estructura-del-repositorio)
12. [Notificaciones](#12-notificaciones)
13. [Reportes](#13-reportes)
14. [Auditoría](#14-auditoría)
15. [Verificación y anfitriones](#15-verificación-y-anfitriones)

---

## 1. Requisitos

| Herramienta    | Versión               | Cómo comprobarla                            |
| -------------- | --------------------- | ------------------------------------------- |
| Git            | cualquiera reciente   | `git --version`                             |
| Docker Desktop | con Docker Compose v2 | `docker version` y `docker compose version` |

- **Solo Docker.** No hace falta instalar .NET, PostgreSQL ni `dotnet-ef`: la API y el Worker se compilan dentro de la imagen y la API crea las tablas sola al arrancar.
- **Docker Desktop debe estar abierto y en estado "running"** antes de los pasos siguientes.
- Opcional: credenciales SMTP para que los correos lleguen de verdad (sección 2.3) y una clave de ExchangeRate-API para convertir precios (sección 6).

Los comandos se muestran para **PowerShell (Windows)** y, donde cambian, para **bash** (Git Bash, macOS o Linux).

---

## 2. Contenedor

### 2.1 Obtener el código

```bash
git clone <URL del repositorio>
cd <carpeta del repositorio>
git checkout asignacion-4
```

**Todos los comandos de este documento se ejecutan desde la raíz del repositorio**, donde están `docker-compose.yml`, `Dockerfile` y `.env.example`.

### 2.2 Crear el archivo `.env`

`.env` es la **única fuente de configuración**: Docker Compose lo lee y se lo entrega a la API y al Worker. Se crea copiando la plantilla:

```powershell
Copy-Item .env.example .env
```

```bash
cp .env.example .env
```

Con los valores de ejemplo **la aplicación arranca**. `.env` está en `.gitignore` y en `.dockerignore`: nunca se sube al repositorio ni entra en la imagen.

### 2.3 Credenciales SMTP (opcional)

Para que los correos de activación y de recuperación lleguen de verdad, abre `.env` y reemplaza las líneas `Smtp__*` por las credenciales que van **en el comentario de la entrega en Moodle**. Sin ellas todo funciona igual y los correos se leen de la base (sección 3).

### 2.4 Levantar el proyecto

```bash
docker compose up --build
```

La primera vez descarga las imágenes y compila (unos minutos). Arrancan cuatro servicios:

| Servicio   | Qué hace                                                                 | Puerto publicado |
| ---------- | ------------------------------------------------------------------------ | ---------------- |
| `postgres` | PostgreSQL 17. Queda `healthy` antes de que arranque la API              | ninguno          |
| `api`      | La API. Aplica las migraciones de todos los módulos y crea el Administrador | **8080**         |
| `worker`   | Envía los correos pendientes de la cola cada 10 segundos, sin parar, y expira solicitudes de reserva vencidas | ninguno          |
| `web`      | La app web (frontend), compilada y servida con nginx (sección [Frontend](#frontend)) | **5173**         |

**Solo la API y la app web publican un puerto.** Compruébalo en otra terminal con `docker compose ps`.

- App web: **`http://localhost:5173`**
- API: `http://localhost:8080`
- Documentación interactiva (Scalar): **`http://localhost:8080/scalar/v1`**

Si falta una variable obligatoria en `.env`, `docker compose up` se detiene antes de crear los contenedores y dice cuál falta (por ejemplo `Falta Admin__Email en .env`).

### 2.5 Detener el proyecto

- `Ctrl+C` en la terminal donde corre, o `docker compose down` desde otra. Los datos **se conservan**.
- `docker compose down -v` **borra también los datos** (la base y los documentos subidos). Úsalo solo para empezar de cero.

### 2.6 Comprobar la persistencia

Los datos viven en dos volúmenes con nombre: `wheelby-pgdata` (la base) y `wheelby-documents` (los archivos subidos).

1. Regístrate e inicia sesión (frentes 1 y 2 de la sección 4), y sube un documento (sección 5).
2. Detén todo con `docker compose down` (**sin** `-v`).
3. Vuelve a levantarlo con `docker compose up`.
4. Inicia sesión con el mismo usuario → **200**.
5. `GET /documents` lista el documento y `GET /documents/{id}/content` lo descarga con el mismo contenido.

---

## Frontend

La app web (React + Vite, en `src/frontend`) se levanta con el mismo comando que el resto: **`docker compose up --build`** construye la imagen del servicio `web` y la sirve con nginx en **`http://localhost:5173`**. No hace falta instalar Node.

- **Origen y puerto.** Se publica en 5173 porque es el origen que la API ya permite por CORS (`Cors__AllowedOrigins__0`, sección 8). Si cambias `WEB_PORT`, agrega ese origen a la API.
- **URL de la API.** El navegador la llama en `http://localhost:8080`. Si cambias `API_PORT`, pon la misma URL en `VITE_API_URL` y reconstruye (`docker compose up --build`): Vite la fija al compilar. No es un secreto.
- **Enlace del correo de activación.** Para que el enlace del correo abra la app en lugar de la API, pon en `.env`:

  ```
  App__ActivationUrl=http://localhost:5173/auth/activar
  ```

  La página llama a `POST /auth/activate` y lleva al inicio de sesión. Con el valor de ejemplo (`http://localhost:8080/auth/activate`) el enlace apunta a la API, como en la sección 3.
- **Rutas al recargar.** nginx devuelve `index.html` para cualquier ruta de la app, así que recargar en `/vehiculos/<id>` o `/admin/auditoria` funciona.
- **Verificación y anfitriones.** Para reservar, cada Estándar verifica su cuenta en `/perfil/verificacion`; para ser anfitrión, la solicitud de `/perfil/anfitrion` pide además la matrícula y aceptar los términos. Las políticas están en `/politicas`, sin sesión (sección 15).
- **La imagen solo lleva el build.** El `.env` del frontend no entra en ella (`src/frontend/.dockerignore`). Compruébalo con `docker compose run --rm web ls -a /usr/share/nginx/html`, que lista solo los archivos compilados.

### Modo desarrollo, sin Docker

Con la API corriendo (`docker compose up --build`), detén el servicio `web` para liberar el puerto 5173 (`docker compose stop web`) y, desde `src/frontend`:

```bash
npm install
npm run dev      # http://localhost:5173, con recarga en caliente
```

Requiere Node `^20.19.0 || >=22.12.0`. Rutas, estructura y decisiones del frontend: [src/frontend/README.md](src/frontend/README.md).

---

## 3. Correos de activación y recuperación

Los correos no se envían dentro de la petición: quedan en una cola de la base con estado `Pending` y el servicio `worker` los envía en su siguiente vuelta (cada `Worker__IntervalSeconds`, 10 segundos por defecto). Ya no hace falta ejecutar nada a mano.

- **Vía principal:** con las credenciales SMTP reales en `.env` (sección 2.3), el correo llega en unos segundos. Revisa la carpeta de spam.
- **Respaldo sin SMTP:** con los valores de ejemplo el envío falla y el Worker lo reintenta en cada vuelta; **tras 5 intentos fallidos el correo queda `Failed`** (unos 50 segundos) y ya no se reintenta (sección 12.6). Su cuerpo **sigue legible en la cola**, así que el enlace de activación y el código de recuperación se leen directamente de la base, esté `Pending` o `Failed`:

  En bash (Git Bash, macOS o Linux):

  ```bash
  docker compose exec postgres psql -U wheelby -d wheelby -c "SELECT \"To\", \"Status\", \"Body\" FROM notifications.\"QueuedEmails\" ORDER BY \"CreatedAt\" DESC LIMIT 5;"
  ```

  En PowerShell, abre la consola de PostgreSQL y escribe la consulta:

  ```powershell
  docker compose exec postgres psql -U wheelby -d wheelby
  ```

  ```sql
  SELECT "To", "Status", "Body" FROM notifications."QueuedEmails" ORDER BY "CreatedAt" DESC LIMIT 5;
  ```

  Sal con `\q`. Si cambiaste `POSTGRES_USER` o `POSTGRES_DB` en `.env`, usa esos valores en `-U` y `-d`.

- Para ver lo que hace el Worker: `docker compose logs -f worker`. Cada vez que envía algo escribe `Pending emails processed. Sent: N. Failed: M.`
- Un correo de recuperación **reciente** sigue sirviendo aunque esté `Failed`: el código vale 30 minutos desde que se pidió.

---

## 4. Los seis frentes

Con el proyecto corriendo (sección 2), en Scalar (`http://localhost:8080/scalar/v1`). Para usar un token en Scalar: copia el `accessToken` de la respuesta de `POST /auth/login` y pégalo en el botón de autorización (esquema Bearer).

Los frentes 1 a 4 son de Control de acceso, el 5 de Gestión de permisos y el 6 del negocio Wheelby. El detalle de cada funcionalidad del negocio está en [docs/wheelby/README.md](docs/wheelby/README.md).

### Roles

Cada usuario tiene **exactamente un rol**. En las peticiones, en las respuestas y en la base de datos los roles se escriben así, en inglés:

| Rol | Valor exacto | Quién lo tiene |
|---|---|---|
| Estándar | `Standard` | Todo usuario que se registra con `POST /auth/register` |
| Administrador | `Administrator` | El Administrador fijo (`Admin__Email` / `Admin__Password` del `.env`), que la API crea al arrancar, y quien reciba ese rol con `PATCH /admin/users/{id}/role` |

### Rutas y formato de los cuerpos

Todos los cuerpos son JSON (`Content-Type: application/json`) y los nombres de los campos van en camelCase. Los errores se devuelven como `application/problem+json`: **400** datos inválidos, **401** sin sesión, **403** sin permiso, **404** no existe, **409** estado que no admite la operación y **503** un servicio externo no está disponible. Cada error trae `traceId` y un `code` estable (por ejemplo `vehicle.overlap`); el cliente decide con `code`, no con el texto. Los enums viajan como texto (`"Confirmed"`, no `1`). Una ruta con sesión exige la cabecera `Authorization: Bearer <accessToken>`.

| Ruta | Sesión | Cuerpo de la petición | Respuesta correcta |
|---|---|---|---|
| `POST /auth/register` | No | `{ "fullName": "Ana Pérez", "email": "ana@correo.com", "password": "Clave1234" }` | 201 `{ "message": "..." }` |
| `GET /auth/activate?userId=<id>&token=<token>` | No | — (es el enlace del correo) | 200 `{ "message": "Cuenta activada..." }` |
| `POST /auth/activate` | No | `{ "userId": "<id>", "token": "<token>" }` | 200 `{ "message": "Cuenta activada..." }` |
| `POST /auth/resend-activation` | No | `{ "email": "ana@correo.com" }` | 200 `{ "message": "..." }` |
| `POST /auth/login` | No | `{ "email": "ana@correo.com", "password": "Clave1234" }` | 200 `{ "accessToken": "...", "expiresAt": "..." }` |
| `GET /auth/me` | Sí | — | 200 `{ "id": "...", "fullName": "...", "email": "...", "role": "Standard" }` |
| `POST /auth/logout` | Sí | — | 204 |
| `POST /auth/refresh` | Sí | — | 200 `{ "accessToken": "...", "expiresAt": "..." }` |
| `POST /auth/forgot-password` | No | `{ "email": "ana@correo.com" }` | 200 `{ "message": "..." }` |
| `POST /auth/reset-password` | No | `{ "email": "ana@correo.com", "code": "<código del correo>", "newPassword": "Nueva1234" }` | 200 `{ "message": "Contraseña restablecida..." }` |
| `POST /auth/change-password` | Sí | `{ "currentPassword": "Clave1234", "newPassword": "Nueva1234" }` | 200 `{ "accessToken": "...", "expiresAt": "..." }` |
| `GET /admin/users?page=1&pageSize=20` | `Administrator` | — | 200, lista paginada |
| `PATCH /admin/users/{id}/role` | `Administrator` | `{ "role": "Administrator" }` o `{ "role": "Standard" }` | 204 |
| `POST /admin/users/{id}/disable` | `Administrator` | — | 204 |
| `POST /admin/users/{id}/enable` | `Administrator` | — | 204 |
| `POST /admin/users/{id}/force-password-reset` | `Administrator` | — | 204 |

Contraseñas: al menos 8 caracteres, con letras y números. En las rutas `/admin/...`: sin sesión, **401**; con sesión pero sin el rol `Administrator`, **403**.

Si no quieres esperar el correo, el enlace de activación y el código de recuperación también se leen de la cola (sección 3).

### Frente 1: registro con activación por correo

1. `POST /auth/register` con un correo real:

   ```json
   {
     "fullName": "Tu Nombre",
     "email": "<tu correo real>",
     "password": "Clave1234"
   }
   ```

   → **201**.
2. `POST /auth/login` con ese correo y esa contraseña, **antes** de activar → **403** "La cuenta no está activa…".
3. En unos segundos el Worker envía el correo «Activa tu cuenta de Wheelby» (revisa spam). Sin SMTP real, lee el enlace de la cola (sección 3).
4. Abrir el enlace del correo → **200** "Cuenta activada. Ya puedes iniciar sesión."
5. Abrir el mismo enlace otra vez → **400** (el enlace es de un solo uso).

### Frente 2: inicio y cierre de sesión

1. `POST /auth/login` con el usuario activado:

   ```json
   { "email": "<tu correo>", "password": "Clave1234" }
   ```

   → **200** con `accessToken`. Pega el token en Scalar.
2. `GET /auth/me` → **200** con `id`, `fullName`, `email` y `role` = `Standard`.
3. `POST /auth/logout` → **204**.
4. `GET /auth/me` con el **mismo token** → **401**: la sesión quedó cerrada.

### Frente 3: rechazo a un Estándar en una operación de Administrador

1. Inicia sesión otra vez con el usuario Estándar y pega su token.
2. `GET /admin/users` → **403** "No tienes permiso para realizar esta operación."

   La misma petición construida a mano, fuera de Scalar:

   ```powershell
   Invoke-RestMethod -Method Get -Uri "http://localhost:8080/admin/users" `
     -Headers @{ Authorization = "Bearer <token del usuario Estándar>" }
   ```

   `Invoke-RestMethod` lanza una excepción con el 403: es el resultado esperado.
3. Sin token → **401**.
4. Comparación: `POST /auth/login` con `Admin__Email` y `Admin__Password` del `.env` (rol `Administrator`), pega ese token y repite `GET /admin/users` → **200**.

### Frente 4: recuperación de contraseña

1. `POST /auth/forgot-password`:

   ```json
   { "email": "<tu correo>" }
   ```

   → **200**.
2. En unos segundos el Worker envía el correo «Recupera tu contraseña de Wheelby» con un código. Sin SMTP real, lee el código de la cola (sección 3).
3. `POST /auth/reset-password`:

   ```json
   { "email": "<tu correo>", "code": "<código del correo>", "newPassword": "Nueva1234" }
   ```

   → **200** "Contraseña restablecida. Ya puedes iniciar sesión."
4. `POST /auth/login` con la contraseña **anterior** (`Clave1234`) → **401**. Con la **nueva** (`Nueva1234`) → **200**.
5. Repetir el paso 3 con el mismo código → **400** (el código es de un solo uso).

### Frente 5: Gestión de permisos

Se necesitan dos tokens: el **token de Estándar** (`POST /auth/login` con el usuario de los frentes 1 a 4) y el **token de Administrador** (`POST /auth/login` con `Admin__Email` y `Admin__Password` del `.env`). En cada paso se indica cuál pegar en Scalar. Detalle de cada criterio y consultas SQL en [docs/gestion-permisos/README.md](docs/gestion-permisos/README.md).

| Ruta | Sesión | Cuerpo de la petición | Respuesta correcta |
|---|---|---|---|
| `POST /permissions/requests` | Sí | `{ "permissionCode": "core.demo-action" }` | 201 con el `id` de la solicitud |
| `GET /permissions/requests/mine` | Sí | — | 200, solo las solicitudes del usuario |
| `POST /permissions/demo-action` | Sí, con la concesión | — | 200 con permiso, 403 sin permiso |
| `GET /admin/permissions/requests?page=1&pageSize=20` | `Administrator` | — | 200, solicitudes pendientes de todos |
| `POST /admin/permissions/requests/{id}/approve` | `Administrator` | — | 204 |
| `POST /admin/permissions/requests/{id}/reject` | `Administrator` | `{ "reason": "..." }` (obligatorio, máximo 500 caracteres) | 204 |

**Crear y aprobar una solicitud**

1. Con el **token de Estándar**, `POST /permissions/demo-action` → **403**: todavía no tiene el permiso.
2. Con el **token de Estándar**, `POST /permissions/requests`:

   ```json
   { "permissionCode": "core.demo-action" }
   ```

   → **201** con el `id` de la solicitud (anótalo como `<id 1>`). `GET /permissions/requests/mine` la muestra en estado `Pending`.
3. Con el **token de Administrador**, `GET /admin/permissions/requests?page=1&pageSize=20` → **200**, aparece `<id 1>`.
4. Con el **token de Administrador**, `POST /admin/permissions/requests/<id 1>/approve` → **204**. La solicitud queda `Applied` con el aprobador y la fecha.
5. Con el **token de Estándar**, `POST /permissions/demo-action` → **200** `{ "message": "Acción de demostración ejecutada." }`.

**Aprobar dos veces da 409 y el estado no cambia**

6. Con el **token de Administrador**, repetir `POST /admin/permissions/requests/<id 1>/approve` → **409**. Con el **token de Estándar**, `GET /permissions/requests/mine` sigue mostrando `<id 1>` en `Applied`.

**Rechazar otra solicitud con motivo**

7. Con el **token de Estándar**, sube dos archivos (PDF, JPG o PNG) con `POST /documents` (campo `file`) y anota sus `id`. Después, `POST /permissions/requests`:

   ```json
   {
     "permissionCode": "wheelby.reserve-vehicle",
     "attachments": [
       { "key": "identity-card", "documentId": "<id del primer archivo>" },
       { "key": "driver-license", "documentId": "<id del segundo archivo>" }
     ]
   }
   ```

   → **201** (anótalo como `<id 2>`). Es la verificación de cuenta: lleva los dos documentos que pide (sección 15).
8. Con el **token de Administrador**, `POST /admin/permissions/requests/<id 2>/reject` **sin motivo**:

   ```json
   { "reason": "" }
   ```

   → **400** "El motivo del rechazo es obligatorio." y la solicitud **sigue `Pending`**.
9. Con el **token de Administrador**, `POST /admin/permissions/requests/<id 2>/reject` con motivo:

   ```json
   { "reason": "No corresponde al perfil del usuario" }
   ```

   → **204**. `GET /permissions/requests/mine` (token de Estándar) muestra `<id 2>` en `Rejected`.

**Transición fuera de la tabla: aprobar una rechazada da 409 y el estado no cambia**

10. Con el **token de Administrador**, `POST /admin/permissions/requests/<id 2>/approve` → **409**. `<id 2>` sigue en `Rejected`.

Comprobación en la base (opcional):

```sql
SELECT "Id", "PermissionCode", "Status", "ApproverId", "ResolvedAt", "RejectionReason"
FROM permissions."PermissionRequests"
ORDER BY "CreatedAt" DESC;
```

### Frente 6: el negocio, una operación válida y la transición prohibida

Hacen falta tres tokens: **anfitrión** (un Estándar), **inquilino** (otro Estándar, registrado y activado como en el frente 1) y **Administrador**.

**Verificar las cuentas** (reservar y pedir ser anfitrión exigen la cuenta verificada; ningún usuario queda verificado solo, ni siquiera los existentes)

0. Con el **token de anfitrión** y con el **token de inquilino**, cada uno por su lado:
   1. `POST /documents` dos veces (la cédula y la licencia) y anota los `id`.
   2. `POST /permissions/requests`:

      ```json
      {
        "permissionCode": "wheelby.reserve-vehicle",
        "attachments": [
          { "key": "identity-card", "documentId": "<id de la cédula>" },
          { "key": "driver-license", "documentId": "<id de la licencia>" }
        ]
      }
      ```

      → **201** con el `id`. Con un solo adjunto → **400** `errors.Attachments`: "Falta adjuntar: Licencia de conducir vigente.".
   3. Con el **token de Administrador**, `POST /admin/permissions/requests/<id>/approve` → **204**. `GET /permissions/mine` (con el token del usuario) devuelve `{ "codes": ["wheelby.reserve-vehicle"] }`.

   Sin este paso, `POST /reservations` → **403** `reservation.account-not-verified` ("Verifica tu cuenta para reservar."), y pedir ser anfitrión → **403** `permission.prerequisite-missing` ("Primero debes completar: Verificación de cuenta.").

**Operación válida: publicar, reservar y confirmar**

1. Con el **token de anfitrión**, sube la matrícula del vehículo con `POST /documents` y después `POST /permissions/requests`:

   ```json
   {
     "permissionCode": "wheelby.publish-vehicle",
     "attachments": [{ "key": "vehicle-registration", "documentId": "<id de la matrícula>" }],
     "acceptTerms": true
   }
   ```

   → **201** con el `id` de la solicitud. Con `"acceptTerms": false` → **400** `errors.AcceptTerms`: "Debes aceptar los términos de anfitrión.". Con el **token de Administrador**, `POST /admin/permissions/requests/<id>/approve` → **204**.
2. Con el **token de anfitrión**, `POST /vehicles`:

   ```json
   { "brand": "Toyota", "model": "Corolla", "year": 2020, "plate": "ABC-123", "pricePerDay": 2500, "city": "Santiago de los Caballeros" }
   ```

   → **201** con el `id` del vehículo (`<vehículo>`). El precio está en pesos dominicanos (DOP). La ciudad es obligatoria y debe ser un municipio (ver "Ciudad del vehículo" al final de esta sección).
3. Con el **token de inquilino**, `POST /reservations`:

   ```json
   { "vehicleId": "<vehículo>", "start": "2030-01-10T10:00:00Z", "end": "2030-01-12T10:00:00Z" }
   ```

   → **201** con el `id` de la reserva (`<reserva>`), en estado `Pending`.
4. Con el **token de anfitrión**, `POST /reservations/<reserva>/confirm` → **204**. La reserva pasa a `Confirmed`.

**Transición prohibida: cancelar un alquiler en curso (`InProgress → Cancelled`)**

5. Para iniciar el alquiler sin esperar a 2030, mueve las fechas de la reserva alrededor del momento actual (en bash; en PowerShell abre `psql` como en la sección 3 y escribe la consulta):

   ```bash
   docker compose exec postgres psql -U wheelby -d wheelby -c "UPDATE wheelby.\"Reservations\" SET \"StartDate\" = now() - interval '1 hour', \"EndDate\" = now() + interval '1 day' WHERE \"Id\" = '<reserva>';"
   ```

6. Con el **token de anfitrión**, `POST /reservations/<reserva>/start` → **204**. La reserva pasa a `InProgress`.
7. Con el **token de inquilino**, `POST /reservations/<reserva>/cancel`:

   ```json
   { "reason": "Cambio de planes" }
   ```

   → **409** "Transición InProgress → Cancelled prohibida: Un alquiler en curso no se cancela; debe completarse."
8. El estado no cambió: la reserva sigue en `InProgress`.

   ```bash
   docker compose exec postgres psql -U wheelby -d wheelby -c "SELECT \"Status\" FROM wheelby.\"Reservations\" WHERE \"Id\" = '<reserva>';"
   ```

### Ciudad del vehículo: los 158 municipios

La ciudad de un vehículo es uno de los **158 municipios** de la República Dominicana (31 provincias y el Distrito Nacional). Fuente: [List of municipalities of the Dominican Republic](https://en.wikipedia.org/wiki/List_of_municipalities_of_the_Dominican_Republic), datos al 1 de junio de 2021.

| Ruta | Sesión | Respuesta correcta |
|---|---|---|
| `GET /cities` | No | 200 `[{ "name": "Higüey", "province": "La Altagracia" }, …]`, ordenada por nombre, con `Cache-Control: public, max-age=86400` |

- **Publicar y editar** (`POST /vehicles`, `PUT /vehicles/{id}`): `city` es **obligatoria**. Sin ella → **400** "La ciudad es obligatoria."; con una que no es municipio → **400** "La ciudad debe ser un municipio de la República Dominicana.". Se acepta sin tildes ni mayúsculas (`"higuey"`) y se guarda el **nombre oficial** (`"Higüey"`).
- **Alias aceptados:** `santiago` → Santiago de los Caballeros; `distrito nacional` → Santo Domingo de Guzmán; `punta cana`, `verón` y `verón punta cana` → Higüey. "Santo Domingo" **no** es alias: es ambiguo entre el Distrito Nacional y Santo Domingo Este, Norte y Oeste.
- **Buscar** (`GET /vehicles/available?city=`): acepta lo mismo y busca por el nombre oficial. Una ciudad desconocida → **400** en `city` ("No conocemos ese municipio."), nunca una lista vacía en silencio.
- **Vehículos ya publicados:** al arrancar, la API lleva su ciudad al nombre oficial (sin migración de esquema). Los que no se pueden resolver quedan como están y aparecen en el log (sección 10).

Para comprobarlo:

1. `GET /cities` sin token → **200** con 158 elementos.
2. Con el **token de anfitrión**, `POST /vehicles` con `"city": "Narnia"` → **400** en `city`; con `"city": "santiago"` → **201**, y `GET /vehicles/<id>` devuelve `"city": "Santiago de los Caballeros"`.
3. Con el **token de inquilino**, `GET /vehicles/available?from=…&to=…&city=SANTIAGO` encuentra ese vehículo; con `city=Narnia` → **400**.

---

## 5. Manejador de documentos

Cualquier usuario con sesión (Estándar o Administrador) sube, lista, descarga y elimina documentos. Un Estándar solo ve y maneja **los suyos**; el Administrador, los de todos. Los archivos se guardan en el volumen `wheelby-documents` y sus datos (nombre, tipo, tamaño, fecha y quién lo subió) en la tabla `documents."Documents"`.

| Ruta | Respuesta correcta |
|---|---|
| `POST /documents` (formulario con el campo `file`) | **201** `{ "id": "..." }` |
| `GET /documents?page=1&pageSize=20` | **200**, lista paginada sin los eliminados |
| `GET /documents/{id}/content` | **200**, el archivo como adjunto (`Content-Disposition: attachment`) |
| `DELETE /documents/{id}` | **204** |

### 5.1 Subir

- **Desde Scalar:** abre `POST /documents`, pega tu token, elige un archivo en el campo `file` y envía → **201** con el `id`.
- **Con curl** (en PowerShell usa `curl.exe` para no llamar al alias de `Invoke-WebRequest`):

  ```bash
  curl -X POST http://localhost:8080/documents -H "Authorization: Bearer <token>" -F "file=@contrato.pdf"
  ```

Rechazos:

- Sin el campo `file` → **400** "Debes adjuntar un archivo en el campo file."
- Archivo vacío → **400** "El archivo está vacío."
- Más grande que `Documents__MaxFileSizeBytes` (10 MB por defecto) → **400** con el límite en MB.

### 5.2 Listar, descargar y eliminar

1. `GET /documents?page=1&pageSize=20` → **200**. Cada elemento trae `id`, `ownerId`, `fileName`, `contentType`, `sizeBytes` y `uploadedAt`.
2. `GET /documents/<id>/content` → **200** y se descarga el archivo con su nombre original. Con curl: `curl -OJ -H "Authorization: Bearer <token>" http://localhost:8080/documents/<id>/content`.
3. `DELETE /documents/<id>` → **204**. El documento ya no se lista y descargarlo da **404**. Eliminarlo otra vez → **404**.

### 5.3 Otro usuario no puede descargar ni eliminar

1. El usuario A sube un documento (`<id>`).
2. El usuario B (otro Estándar) pide `GET /documents/<id>/content` → **403** "No tienes permiso para acceder a este documento."
3. El usuario B pide `DELETE /documents/<id>` → **403**, y el documento sigue intacto.
4. El Administrador sí puede descargarlo → **200**.

### 5.4 La eliminación es lógica

Después de eliminar, la fila **sigue** en la base, con quién y cuándo la eliminó, y el archivo sigue en el volumen:

```sql
SELECT "Id", "FileName", "OwnerId", "UploadedAt", "DeletedAt", "DeletedBy" FROM documents."Documents" ORDER BY "UploadedAt" DESC;
```

`DeletedAt` y `DeletedBy` tienen valor. (Cómo abrir `psql`: sección 3.)

---

## 6. API externa

| | |
|---|---|
| **API** | [ExchangeRate-API](https://www.exchangerate-api.com), endpoint de par: `GET https://v6.exchangerate-api.com/v6/pair/DOP/<moneda>` |
| **Operación que la usa** | `GET /vehicles/available?...&currency=USD` (búsqueda de vehículos) |
| **Variable** | `ExchangeRate__ApiKey` en `.env` |

Los precios publicados están en **pesos dominicanos (DOP)**. Si la búsqueda trae `currency` (3 letras, por ejemplo `USD` o `EUR`), cada vehículo agrega `convertedPricePerDay` (redondeado a 2 decimales), `convertedCurrency` y `exchangeRate`. Sin `currency`, o con `DOP`, la búsqueda no llama a la API externa.

**Cómo obtener una clave gratis:** regístrate en [exchangerate-api.com](https://www.exchangerate-api.com) con tu correo; el panel muestra la clave (plan gratis: 1500 llamadas al mes). Pégala en `.env` como `ExchangeRate__ApiKey=<tu clave>` y reinicia con `docker compose up`. La clave viaja en la cabecera `Authorization: Bearer` y nunca aparece en la URL ni en el log. Cada tasa se guarda en memoria 60 minutos para no gastar la cuota.

### 6.1 Sin clave o con la API caída

El resto del proyecto funciona igual: solo la búsqueda **con** `currency` depende del servicio externo.

- **Sin clave, o con una clave que el servicio rechaza: rechazo controlado.** Es un problema de configuración y repetir no lo arregla, así que la búsqueda responde **503** `problem+json` con un `code` estable, el mensaje en `detail` y su `traceId`. La clave nunca aparece en la respuesta ni en el log.
- **Servicio caído, lento o sin cuota: no se rechaza.** Es pasajero, así que la búsqueda responde **200** con los precios en DOP y `convertedPricePerDay`, `convertedCurrency` y `exchangeRate` en `null`. El motivo queda en el log de la API.

| Situación | Respuesta |
|---|---|
| `ExchangeRate__ApiKey` vacía | **503**, `code` = `exchange-rate.missing-key`, "La conversión de moneda no está disponible: falta configurar ExchangeRate__ApiKey." |
| Clave de ejemplo o inválida (el servicio responde `invalid-key` o `inactive-account`) | **503**, `code` = `exchange-rate.rejected-key`, "El servicio de tasas de cambio rechazó la clave configurada." |
| La API no responde o responde algo inválido | **200** en DOP, sin conversión |
| Se agotó la cuota | **200** en DOP, sin conversión |
| Moneda que el proveedor no conoce (por ejemplo `XYZ`) | **400** "La moneda XYZ no está soportada." |
| `currency` que no son 3 letras (`US`, `12$`) | **400** |

Para comprobarlo con la clave de ejemplo de `.env.example`, con el token de un Estándar:

```
GET /vehicles/available?from=2030-01-10T10:00:00Z&to=2030-01-12T10:00:00Z&currency=USD
```

→ **503** con `code` = `exchange-rate.rejected-key`. Con `ExchangeRate__ApiKey=` vacía en `.env` (y `docker compose up` para recargarla) → **503** con `code` = `exchange-rate.missing-key`. La misma búsqueda **sin** `currency` → **200**: el resto no depende de la clave.

La app web no muestra un error en ese caso: avisa con el mensaje del servidor y vuelve a mostrar los precios en DOP.

### 6.2 Formato de la respuesta

Con una clave real en `.env`, cada vehículo de la búsqueda trae, además de sus datos, los campos de la conversión:

```
GET /vehicles/available?from=2030-01-10T10:00:00Z&to=2030-01-12T10:00:00Z&currency=USD
```

| Campo | Contenido |
|---|---|
| `pricePerDay` | Precio publicado, en DOP |
| `currency` | Siempre `"DOP"` |
| `convertedPricePerDay` | `pricePerDay × exchangeRate`, redondeado a 2 decimales |
| `convertedCurrency` | La moneda pedida, por ejemplo `"USD"` |
| `exchangeRate` | La tasa DOP → moneda que devolvió ExchangeRate-API |

---

## 7. Cómo verificar los criterios

- **Control de acceso y correo por cola** (RF-CA-01 a 22, RF-NOT-08, 09, 12, 13): pasos exactos, cuerpos de petición y consultas SQL para cada criterio en [docs/control-acceso/README.md](docs/control-acceso/README.md).
- **Máquina de estados del negocio** (RF-NEG-03, 04, 05, RD-04): tabla de transiciones y ubicación en el código en [docs/maquina-de-estados.md](docs/maquina-de-estados.md).
- **Gestión de permisos** (RF-GP-01 a 07, RD-09): pasos exactos, cuerpos de petición y consultas SQL para cada criterio en [docs/gestion-permisos/README.md](docs/gestion-permisos/README.md).
- **Módulo de negocio Wheelby** (RF-NEG-01 a 06, RD-03, RD-07, RD-08, RD-09): pasos exactos, cuerpos de petición y consultas SQL para cada criterio en [docs/wheelby/README.md](docs/wheelby/README.md).
- **Manejador de documentos** (RF-DOC-01 a 05): sección 5 de este documento.
- **API externa** (RD-07, RD-08, RD-10): sección 6 de este documento.
- **Notificaciones y cola de correos** (RF-NOT-01 a 13): sección 12 de este documento; cada criterio `CA-NOT-*` con su prueba en [docs/notificaciones/README.md](docs/notificaciones/README.md).
- **Reportes** (RF-REP-01 a 05): sección 13 de este documento.
- **Historial de auditoría** (RF-AUD-01 a 07): sección 14 de este documento; diseño y cada criterio con su prueba en [docs/auditoria/README.md](docs/auditoria/README.md).
- **Ajustes de diciembre:** catálogo de municipios (sección 4, "Ciudad del vehículo"), eliminar notificaciones leídas (RF-NOT-14, sección 12.4) y verificación y anfitriones (sección 15). Bitácora en [docs/bitacora-ajustes-diciembre.md](docs/bitacora-ajustes-diciembre.md).

Atajos útiles:

- **Simular SMTP caído (RF-NOT-08 y 10):** pon `Smtp__Port=9999` en `.env` y recrea el Worker con `docker compose up -d worker`. Registra un usuario: la API responde 201 y el correo queda `Pending` con `Attempts = 0`; `docker compose logs worker` muestra `Failed: 1` en cada vuelta y, al quinto intento, el correo queda `Failed`. Restaura el puerto y repite `docker compose up -d worker`: los correos nuevos salen (`Sent: 1`) y no se duplican. Paso a paso en la sección 12.6.
- **Peticiones construidas a mano (RF-CA-06),** fuera de Scalar:

  ```powershell
  Invoke-RestMethod -Method Get -Uri "http://localhost:8080/admin/users" `
    -Headers @{ Authorization = "Bearer <token de un usuario Estándar>" }
  ```

  Un 403 hace que `Invoke-RestMethod` lance una excepción con el código de estado: es el resultado esperado.

- **Persistencia (RD-09):** sección 2.6.
- **Credenciales fuera del repositorio (RD-10, RF-NOT-13):** desde la raíz del repositorio,

  ```bash
  git grep -n -i "password" -- ':!*.md'
  git log --all --oneline -- .env '**/.env'
  ```

  El primero solo muestra nombres de variables y valores de ejemplo (`change_me`, `wheelby_local_123`). El segundo no devuelve nada: `.env` nunca se subió.

---

## Pruebas

Las pruebas no levantan la aplicación ni necesitan PostgreSQL: la base se sustituye por EF InMemory y los servicios externos por dobles. Se ejecutan con **un solo comando**, desde la raíz del repositorio, **sin instalar .NET**:

```bash
docker build --target test .
```

Compila la solución dentro de la imagen del SDK y ejecuta `dotnet test`. Para ver el resultado de cada proyecto, agrega `--progress=plain`; para repetirlas sin caché, `--no-cache`. Si tienes el SDK de .NET 10, el comando equivalente es `cd src/backend` y `dotnet test`.

Son **560 pruebas** en seis proyectos (una prueba con varios casos cuenta una vez por caso). Antes de la Práctica 5 eran 278, al cerrar la Práctica 5 387, la Asignación 3 agregó 14 (401), la Asignación 4 agregó 99 con dos proyectos nuevos (ver abajo), el rechazo controlado de la API externa sin clave agregó 9 (`ExchangeRateKeyRejectionTests`), eliminar notificaciones leídas agregó 8 (`DeleteNotificationsHandlerTests` y `DeleteNotificationRouteTests`), el catálogo de municipios agregó 20 (`DominicanMunicipalitiesTests`, `VehicleCityCatalogTests`, `NormalizeVehicleCitiesHandlerTests` y `CitiesEndpointRouteTests`) y la verificación y los anfitriones agregaron 23 (sección 15):

| Proyecto | Carpeta | Pruebas | Resultado esperado |
|---|---|---|---|
| `AccessControl.Test` | `src/backend/src/Core/AccessControl/AccessControl.Test/` | 17 | `Failed: 0, Passed: 17` |
| `Audit.Test` | `src/backend/src/Core/Audit/Audit.Test/` | 74 | `Failed: 0, Passed: 74` |
| `Documents.Test` | `src/backend/src/Core/Documents/Documents.Test/` | 48 | `Failed: 0, Passed: 48` |
| `Notifications.Test` | `src/backend/src/Core/Notifications/Notifications.Test/` | 74 | `Failed: 0, Passed: 74` |
| `Permissions.Test` | `src/backend/src/Core/Permissions/Permissions.Test/` | 119 | `Failed: 0, Passed: 119` |
| `Wheelby.Test` | `src/backend/src/Domain/Wheelby/Wheelby.Test/` | 228 | `Failed: 0, Passed: 228` |

Todas usan fechas y reloj fijos, siguen Arrange/Act/Assert, verifican un solo comportamiento, son independientes entre sí (cada una crea sus dobles y, con EF InMemory, una base con nombre único) y llevan el ID del requisito al inicio del nombre (`RF_DOC_0X_...`, `RF_GP_0X_...`, `RF_NEG_0X_...`, `RF_NOT_XX_...`, `RF_REP_0X_...`, `RF_AUD_0X_...`, `RD_XX_...`).

### Pruebas de la Asignación 4 (historial de auditoría)

Abreviaturas: **AC** = `AccessControl.Test`, **AU** = `Audit.Test`, **D** = `Documents.Test`, **P** = `Permissions.Test`. Cada prueba de evento ejecuta el **handler real** con su `DbContext` InMemory y el `IAuditTrail` real, y compara **todos los campos** de la única `AuditEntry` guardada: `action`, `entityType`, `entityId`, `actorId`, `actorEmail`, `actorRole`, `occurredAt` (el del reloj fijo, en UTC) y los valores anterior y nuevo **clave por clave**, escritos a mano. Detalle por criterio en [docs/auditoria/README.md](docs/auditoria/README.md#5-verificación-de-cada-criterio).

| Requisito | Lo que se verifica |
|---|---|
| RF-AUD-01 (AU) | `AuditEntry.Create` rechaza cada campo vacío (fecha, actor, correo, rol, acción, entidad, id, valor anterior y nuevo), una fecha no UTC, un valor que no es objeto JSON y una acción de 101 caracteres; acepta el actor `sistema` |
| RF-AUD-02 (P) | Aprobar y rechazar registran actor, `Pending` → `Applied`/`Rejected` y el motivo; resolver la propia solicitud o rechazar sin motivo no deja registro |
| RF-AUD-03 (D) | Subir (`absent` → `active`) y eliminar (`active` → `deleted`); si el guardado falla no queda ni registro ni archivo; eliminar uno ajeno no deja registro |
| RF-AUD-04 (AC) | Cambiar rol, desactivar y reactivar (también a `PendingActivation`); mismo rol, ya desactivado, ya activo o desactivarse a sí mismo no dejan registro; restaurar al Administrador del `.env` registra al actor `sistema` |
| RF-AUD-05 (AC, AU) | Restablecer con código (actor el propio usuario), forzado (actor el Administrador), el flujo forzado completo deja dos registros que no se contradicen (el del usuario no afirma `credential` ni `initiatedBy`), y cambiar la contraseña; ningún campo contiene la contraseña, el código, el hash ni el hash del código; un código o una contraseña actual incorrectos no dejan registro. Las claves prohibidas se rechazan en mayúsculas, minúsculas y anidadas |
| RF-AUD-06 (AU) | Con **todos** los módulos mapeados, las únicas rutas de `/admin/audit` son los dos `GET`, y ninguna ruta con `audit` usa `POST`, `PUT`, `PATCH` ni `DELETE`. Por reflexión: `IAuditTrail` e `IAuditReadStore` no tienen métodos de edición ni de borrado, y `AuditEntry` no tiene setters, constructores ni métodos públicos que la modifiquen |
| RF-AUD-07 (AU) | `/admin/audit` exige `RequireAdministrator`, y esa política real (la que registra `AddAccessControl`) rechaza a un usuario `Standard` y admite a un `Administrator`; filtros por usuario, entidad e id, acción y combinados con paginación; el rango incluye el último día completo, un solo día funciona y un tick después del último día no entra; los valores salen como objetos JSON; id inexistente da 404 |
| RD-07 (AU) | `entityType` desconocido, `userId` y `entityId` que no son Guid, fechas mal formadas, `from > to`, `page=0`, `pageSize=0` y `101` y `action` de 101 caracteres dan error en su campo (400) |

**Pruebas previas editadas** (única excepción permitida: pasar `IAuditTrail` al construir el handler, sin cambiar ninguna aserción): `Permissions.Test/Application/ApprovePermissionRequestHandlerTests.cs`, `RejectPermissionRequestHandlerTests.cs` y `PermissionRequestResolvedNotificationTests.cs`; `Documents.Test/Application/UploadDocumentHandlerTests.cs` y `DeleteDocumentHandlerTests.cs`.

**Lo que InMemory no prueba** y se verificó contra PostgreSQL (sección 14): el trigger, la migración de cada módulo y el SQL de los filtros.

### Notifications.Test y pruebas de la Práctica 5

Abreviaturas: **N** = `Notifications.Test`, **P** = `Permissions.Test`, **W** = `Wheelby.Test`. La lista completa, criterio por criterio, está en [docs/notificaciones/README.md](docs/notificaciones/README.md#6-verificación-de-cada-criterio).

| Requisito | Lo que se verifica |
|---|---|
| RF-NOT-01 y 02 (P) | Con el motor real (publicador, `PublishNotification` y el directorio de usuarios de AccessControl) sobre EF InMemory: crear avisa a cada Administrador activo y a nadie más (ni al Estándar, ni al deshabilitado, ni al no activado, ni al solicitante); aprobar y rechazar avisan solo al solicitante, con el motivo; una resolución rechazada (400 o 409) no notifica; si el motor falla, la solicitud se crea igual |
| RF-NOT-03 (W) | Una prueba por fila de la tabla de transiciones; quien actúa no recibe el aviso; `/reject` marca el evento como rechazo y `/cancel` no; el handler ya no depende de `IEmailQueue` |
| RF-NOT-04 a 07 (N) | Bandeja propia, filtros `read` y `unreadCount`; marcar como leída idempotente y 404 para la de otro; preferencia por defecto, cambio y efecto sobre el correo; los correos de cuenta ignoran la preferencia; notificación y correo enlazados por `EmailId` |
| RF-NOT-08 a 12 (N) | La operación no llama al servidor de correo; reintentos hasta 5 y `Failed`; un `Failed` no se reintenta; un fallo no corta la pasada; dos pasadas no duplican; cada correo en su transacción; la cola del Administrador no expone el cuerpo; rutas con su política |
| RF-NOT-14 (N) | Eliminar una leída la borra; una no leída da 409 `notification.unread` y sigue; una ajena o inexistente da 404 y la ajena sigue; "eliminar leídas" borra solo las leídas del usuario (2 de 4) y devuelve 0 si no hay; el correo encolado de la notificación borrada sigue; las dos rutas `DELETE` existen, exigen sesión y `{id}` lleva `:guid` |
| RF-REP-01 a 05 (P y W) | Agrupación por mes y estado, y por vehículo; varios registros dan una sola fila; el Estándar solo ve lo suyo y el Administrador todo; dos rangos dan resultados distintos; `to` es exclusivo; rango inválido da 400 por campo; excluye `Pending` y `Cancelled` y usa el monto congelado |

**Pruebas previas adaptadas** (única excepción permitida): en `Wheelby.Test/Application/Priority3Tests.cs`, `El_handler_encola_el_correo_del_anfitrion_al_solicitar` y `Si_la_cola_falla_el_handler_no_propaga_la_excepcion` comprobaban que el aviso de reserva usaba `IEmailQueue`; ahora comprueban `INotificationPublisher`. Ninguna otra prueba previa cambió.

**Prueba previa editada en los ajustes de diciembre (T5, autorizada por el estudiante):** `Notifications.Test/Infrastructure/NotificationEndpointRouteTests.cs`, `RF_NOT_04_rutas_de_notificaciones_exigen_sesion`, exige la lista exacta de rutas de `/notifications`; se le agregaron `DELETE /notifications/read` y `DELETE /notifications/{id:guid}`, sin cambiar ninguna aserción.

### Pruebas de la Asignación 3 (auditoría)

Las pruebas de regresión llevan el hallazgo en el nombre (`_H1_`, `_H2_`, `_H3_`, `_H5_`): todas fallan en el commit anterior a su corrección y pasan con ella. Las de borde (500 caracteres aceptados, 4000 sin recorte, 409 antes que 400, `EndDate == from`) pasan en las dos versiones por diseño, así que no llevan `H#` en el nombre (salidas en [docs/bitacora-asignacion-3.md](docs/bitacora-asignacion-3.md)). Se ejecutan solas con `dotnet test --filter "FullyQualifiedName~H1"`. Ninguna prueba previa cambió.

| Hallazgo | Proyecto | Pruebas |
|---|---|---|
| H1 | P, N | Motivo de rechazo de 501 caracteres da 400 y sigue `Pending`; 500 se acepta; una resuelta prioriza 409. El motor recorta título y mensaje largos con `…` y no pierde la notificación ni el correo |
| H2 | N | Inserción concurrente de la preferencia: relee y actualiza; si el reintento también choca, 409 controlado |
| H3 | W | Una reserva que cruza de mes reparte días y monto por solape; la que empieza antes del rango cuenta por su parte; la que termina justo en `from` no cuenta |
| H5 | W | Motivo de cancelación de 501 caracteres da 400 y no cambia el estado; 500 se acepta; una terminal prioriza 409 |

### Documents.Test (Práctica 4)

Abreviaturas: **D** = `Domain/`, **A** = `Application/`, **I** = `Infrastructure/`.

| Requisito | Lo que se verifica |
|---|---|
| Dominio (D) | `Document.Create` rechaza tamaño 0, nombre vacío, nombre de más de 255 caracteres y fecha que no está en UTC; usa `application/octet-stream` si no hay tipo; quita la ruta y los caracteres de control del nombre; `StoredFileName` sale del `Id` y no contiene el nombre original; `MarkDeleted` dos veces da 404 |
| RF-DOC-01 (A) | Subir guarda los seis datos (dueño = usuario actual, fecha = reloj fijo) y el archivo queda en el almacenamiento |
| RD-07 (A) | Archivo vacío y archivo mayor que el límite dan `ValidationException`; si falla `SaveChanges`, el archivo se borra |
| RF-DOC-02 (A, con `DocumentReadStore` real) | Un Estándar no ve eliminados ni ajenos; el Administrador ve los de todos sin los eliminados, del más reciente al más antiguo |
| RF-DOC-03 (A) | El dueño descarga; el Administrador descarga uno ajeno; otro Estándar recibe 403; eliminado, id inexistente o archivo ausente en disco dan 404; ajeno **y** eliminado da 404, no 403 |
| RF-DOC-04 (A) | Eliminar deja `DeletedAt` y `DeletedBy` y no llama a `IFileStorage.DeleteAsync`; otro Estándar recibe 403 y el documento queda intacto; eliminar uno ya eliminado da 404 |
| RD-06 (I) | Los cuatro endpoints de `/documents` existen y exigen sesión |
| RF-DOC-05 (I) | `LocalFileStorage` sobre una carpeta temporal: guardar y leer devuelve los mismos bytes, no deja temporales, leer uno inexistente da `null` y un nombre que no es GUID se rechaza |

### Wheelby.Test

Práctica 4, API externa (RD-07, RD-08, RD-10):

- **Búsqueda con moneda (A, `SearchAvailableVehiclesCurrencyTests.cs`):** sin `currency` o con `DOP` no llama al proveedor; con `USD` convierte con la tasa y redondea a 2 decimales, y llama una sola vez aunque haya varios vehículos; si el proveedor está caído responde en DOP sin conversión; el validador rechaza `US`, `USDX`, `12$` y `usd` y acepta `USD` y `null`.
- **`ExchangeRateApiProvider` (I, `ExchangeRateApiProviderTests.cs`)**, con un `HttpMessageHandler` falso y sin red: sin clave responde 503 sin hacer peticiones; la clave va en la cabecera y no en la URL; `success` devuelve la tasa; `invalid-key`, `inactive-account` y `quota-reached` dan 503; timeout, error de red y JSON inválido dan 503; `unsupported-code` da 400; el segundo pedido del mismo par usa la caché; la clave no aparece en ningún mensaje de excepción.
- **Rechazo controlado sin clave (RD-08, `ExchangeRateKeyRejectionTests.cs`):** sin clave (`null`, vacía o en blanco) el proveedor lanza 503 con `code` = `exchange-rate.missing-key`; con `invalid-key` o `inactive-account`, `exchange-rate.rejected-key`; la cuota agotada no lleva `code` de clave; la búsqueda con `currency` se rechaza con 503 y ese `code` en los dos casos, y sin `currency` no se rechaza aunque falte la clave.

Práctica 3:

Abreviaturas: **D** = `Domain/`, **A** = `Application/`, **I** = `Infrastructure/`.

- **Máquina de estados de la reserva (D, `ReservationStateMachineTests.cs`)**, con `Reservation` y `ReservationStateMachine` reales:
  - una prueba por cada una de las **5 filas permitidas** de [docs/maquina-de-estados.md](docs/maquina-de-estados.md) (estado resultante y, al cancelar el anfitrión, el motivo guardado);
  - cada fila con **actor incorrecto** y con **guarda no cumplida** (por ejemplo `RF_NEG_03_Pending_a_Confirmed_despues_de_StartDate_guarda_no_cumplida_se_rechaza`): rechazo y el estado no cambia;
  - la **prohibida explícita** `InProgress → Cancelled` con cada actor (`RF_NEG_04_InProgress_a_Cancelled_con_Host_es_prohibida_explicitamente`, `..._con_Renter_...`);
  - los **terminales** `Completed` y `Cancelled` hacia cada estado y con cada actor (`RF_NEG_05_desde_estado_terminal_cualquier_transicion_se_rechaza`);
  - la **matriz de pares fuera de la tabla**, escrita a mano en la prueba y nunca leída de `AllowedTransitions` (`RF_NEG_04_par_fuera_de_la_tabla_se_rechaza_y_estado_no_cambia`);
  - la **prueba estructural de la tabla** (`RF_NEG_03_AllowedTransitions_contiene_exactamente_las_cinco_filas_de_la_tabla`, `RF_NEG_05_TerminalStates_es_exactamente_Completed_y_Cancelled`);
  - la creación de la reserva (RD-07).
- **Casos de uso (A)**, handlers reales con dobles hechos a mano de sus puertos (reloj fijo, usuario actual mutable, repositorios en memoria, unidad de trabajo que cuenta los guardados y un `IPermissionChecker` falso solo para estas pruebas): publicar (F1, incluido `RF_NEG_02_F1_sin_permiso_lanza_403_y_no_guarda_nada`), buscar (F2), solicitar (F3), confirmar y rechazar (F4), el ciclo del alquiler con su precedencia de errores (F5) y los listados (F6).
- **Rutas (I, `EndpointRouteTests.cs`)**: construye la aplicación **sin arrancarla** y comprueba que las rutas de `/vehicles` y `/reservations` exigen `RequireStandard`, las de `/admin/reservations` exigen `RequireAdministrator` y ninguna queda sin autorización (RF-NEG-06).
- **Integración con Gestión de permisos (I, `PermissionsIntegrationTests.cs`)**: usa los módulos Permissions y Wheelby **reales** con su cableado de producción (`AddPermissions` y `AddWheelby`, MediatR, validadores, repositorios y el catálogo). Solo se sustituyen la base (EF InMemory), el usuario actual y el reloj; **no** hay `IPermissionChecker` falso. Escenarios:
  - `RF_NEG_06_integracion_publicar_sin_aprobacion_es_rechazado_y_despues_de_aprobar_se_permite`: un Estándar no puede publicar (403), tampoco tras solicitar el permiso; un Administrador aprueba y entonces publica, queda un vehículo suyo y la solicitud queda `Applied`.
  - `RF_NEG_06_integracion_si_el_administrador_rechaza_publicar_sigue_rechazado`.
  - Catálogo: solicitar `wheelby.publish-vehicle` es aceptado.

### Permissions.Test (Práctica 2)

- **Dominio:** reglas de `PermissionRequest` y la matriz completa de transiciones de `PermissionRequestStateMachine` (32 combinaciones de origen, destino y actor, más la tabla declarada exacta).
- **Casos de uso:** los handlers de crear, listar, aprobar y rechazar se prueban con dobles de sus puertos: reloj fijo, usuario actual fijo, catálogo fijo, repositorios en memoria y unidad de trabajo que cuenta los guardados.
- **Infraestructura:** `PermissionRequestReadStore` y `PermissionChecker` se prueban sobre `PermissionsDbContext` con EF InMemory, con un nombre de base único por prueba.

#### Pruebas por requisito de Gestión de permisos

Carpeta: `src/backend/src/Core/Permissions/Permissions.Test/`. Abreviaturas: **D** = `Domain/`, **A** = `Application/`, **I** = `Infrastructure/`.

| Requisito | Lo que se verifica | Pruebas |
|---|---|---|
| **RF-GP-01** | La solicitud nace en estado Pendiente | `RF_GP_01_Crear_solicitud_nace_en_Pending` (D); `RF_GP_01_Crear_guarda_una_vez_y_devuelve_el_id`, `RF_GP_01_Crear_con_codigo_inexistente_es_rechazado`, `RF_GP_01_Crear_con_solicitud_pendiente_duplicada_es_rechazado`, `RF_GP_01_Crear_con_concesion_existente_es_rechazado`, `RF_GP_01_Crear_tras_una_rechazada_es_permitido` (A) |
| **RF-GP-02** | Un Estándar no ve las solicitudes de otros usuarios | `RF_GP_02_Listar_mis_solicitudes_usa_el_usuario_actual` (A); `RF_GP_02_Las_solicitudes_de_una_persona_excluyen_a_los_demas`, `RF_GP_02_Las_pendientes_excluyen_las_resueltas` (I) |
| **RF-GP-03** | Queda registrado quién aprobó y cuándo | `RF_GP_03_Aprobar_registra_el_aprobador_y_la_fecha_del_reloj` (D y A) |
| **RF-GP-04** | Sin motivo, ausente o vacío, el rechazo no se completa y el estado no cambia | `RF_GP_04_Rechazar_con_motivo_ausente_no_cambia_la_solicitud` (D), `RF_GP_04_Deja_la_solicitud_y_los_datos_sin_cambios_sin_motivo` (A), ambas con los casos `null`, `""` y `"   "`; `RF_GP_04_Rechazar_con_motivo_guarda_motivo_recortado` (D), `RF_GP_04_Rechazar_guarda_un_motivo_recortado` (A) |
| **RF-GP-05** | Tras aprobar, la solicitud llega a Aplicada y el permiso queda efectivo | `RF_GP_05_Aplicar_aprobada_deja_Applied` (D); `RF_GP_05_Aprobar_deja_la_solicitud_en_Applied`, `RF_GP_05_Aprobar_crea_la_concesion_del_solicitante` (A); `RF_GP_05_Checker_devuelve_true_solo_para_usuario_y_codigo` (I) |
| **RF-GP-06** | Aprobar dos veces, Rechazada → Aplicada y cualquier otra transición fuera de la tabla se rechazan y el estado no cambia | `RF_GP_06_Aprobar_dos_veces_es_rechazado_y_el_estado_no_cambia`, `RF_GP_06_Aplicar_una_rechazada_es_rechazado_y_conserva_Rejected` (D); `RF_GP_06_Todas_las_transiciones_fuera_de_la_tabla_son_rechazadas` (32 casos), `RF_GP_06_Tabla_de_transiciones_declarada_es_exacta`, `RF_GP_06_Aprobar_una_solicitud_Applied_es_rechazado`, `RF_GP_06_Aprobar_una_rechazada_es_rechazado` (D, máquina de estados); `RF_GP_06_Aprobar_dos_veces_no_crea_segunda_concesion`, `RF_GP_06_Aprobar_una_solicitud_Applied_es_rechazado`, `RF_GP_06_Rechazar_una_aprobada_es_rechazado`, `RF_GP_06_Rechazar_una_aplicada_es_rechazado`, `RF_GP_06_Rechazar_una_rechazada_es_rechazado` (A) |
| **RF-GP-07** | Un Administrador que aprueba o rechaza su propia solicitud recibe un rechazo | `RF_GP_07_Aprobar_la_propia_solicitud_es_rechazado`, `RF_GP_07_Rechazar_la_propia_solicitud_es_rechazado` (D y A); `RF_GP_07_Aprobar_la_propia_resuelta_prioriza_403`, `RF_GP_07_Rechazar_la_propia_resuelta_prioriza_403` (A) |

---

## Defectos

### Práctica 3

Cada etiqueta `practica-3-defecto-N` es **un solo commit cuyo padre es `practica-3`**. Modifica únicamente código de producción de Wheelby, nunca archivos de pruebas, y compila. Su mensaje indica el archivo y la línea. Las líneas son las de `practica-3`.

Para comprobar un defecto:

```bash
git checkout practica-3-defecto-1   # cambiar el número
cd src/backend
dotnet test                         # debe reportar las pruebas fallidas de la tabla
```

En `practica-3` pasan todas (165).

Ruta común: `src/backend/src/Domain/Wheelby/`.

| Etiqueta | Requisito | Archivo y línea | Defecto sembrado | Pruebas que fallan (lo que comprueban) |
|---|---|---|---|---|
| `practica-3-defecto-1` | RF-NEG-04 | `Wheelby.Domain/Reservations/ReservationStateMachine.cs`, línea 58 (fila nueva) y líneas 89 a 91 | La primera transición prohibida, `InProgress → Cancelled`, pasa a permitida: se agrega la fila (Renter y Host, sin guarda) y se elimina el bloque de `Validate` que rechaza la prohibida explícita, porque sin ese segundo cambio la fila nueva queda enmascarada. Un alquiler en curso se puede cancelar | **6:** `RF_NEG_04_InProgress_a_Cancelled_con_Host_es_prohibida_explicitamente` y `RF_NEG_04_InProgress_a_Cancelled_con_Renter_es_prohibida_explicitamente` (D), `RF_NEG_04_par_fuera_de_la_tabla_se_rechaza_y_estado_no_cambia` en los casos InProgress → Cancelled con Host y con Renter (D), `RF_NEG_03_AllowedTransitions_contiene_exactamente_las_cinco_filas_de_la_tabla` (D) y `RF_NEG_02_F5_cancelar_alquiler_en_curso_lanza_409` (A). Comprueban que cancelar un alquiler en curso se rechaza, que el estado no cambia y que la tabla tiene exactamente cinco filas |
| `practica-3-defecto-2` | RF-NEG-05 | `Wheelby.Domain/Reservations/ReservationStateMachine.cs`, línea 58 (fila nueva) y línea 70 | El terminal `Completed` deja de serlo: se agrega la fila `Completed → InProgress` (Host, sin guarda) y se quita `Completed` de `TerminalStates`, porque sin ese segundo cambio el chequeo terminal (línea 85) rechaza antes. Un alquiler completado se puede reabrir | **4:** `RF_NEG_05_desde_estado_terminal_cualquier_transicion_se_rechaza` en los casos Completed → InProgress con Host y con Renter, `RF_NEG_05_TerminalStates_es_exactamente_Completed_y_Cancelled` y `RF_NEG_03_AllowedTransitions_contiene_exactamente_las_cinco_filas_de_la_tabla` (D). Comprueban que del terminal no se sale y que la tabla y los terminales declarados son exactamente los del documento |
| `practica-3-defecto-3` | RF-NEG-03 | `Wheelby.Domain/Reservations/ReservationStateMachine.cs`, línea 25 | Se elimina la condición de la primera transición con condición, `Pending → Confirmed`: `static (r, _, utcNow, _) => utcNow <= r.StartDate` pasa a `null`. Se puede confirmar después de la fecha de inicio | **1:** `RF_NEG_03_Pending_a_Confirmed_despues_de_StartDate_guarda_no_cumplida_se_rechaza` (D). Comprueba que confirmar después de `StartDate` se rechaza y el estado sigue `Pending` |
| `practica-3-defecto-4` | RF-NEG-06 | `Wheelby.Application/Features/Commands/PublishVehicle/PublishVehicleCommandHandler.cs`, líneas 23 a 30 | Se elimina la consulta a Gestión de permisos (`IPermissionChecker.HasPermissionAsync`) y su `ForbiddenException`: cualquier Estándar publica sin que le aprueben `wheelby.publish-vehicle` | **3:** la prueba de integración `RF_NEG_06_integracion_publicar_sin_aprobacion_es_rechazado_y_despues_de_aprobar_se_permite` (I), que comprueba que publicar se rechaza mientras la solicitud no está aprobada; también `RF_NEG_06_integracion_si_el_administrador_rechaza_publicar_sigue_rechazado` (I) y `RF_NEG_02_F1_sin_permiso_lanza_403_y_no_guarda_nada` (A) |

### Práctica 2

Variante A. Cada etiqueta `practica-2-defecto-N` es un solo commit cuyo padre es `practica-2`. Modifica únicamente código de producción de Gestión de permisos, nunca archivos de pruebas, y su mensaje indica el archivo y la línea. Las líneas son las de `practica-2`.

Para comprobar un defecto:

```bash
git checkout practica-2-defecto-1   # cambiar el número
cd src/backend
dotnet test                         # debe reportar las pruebas fallidas de la tabla
```

| Etiqueta | Requisito | Archivo y línea | Comportamiento con el defecto | Pruebas que fallan (lo que comprueban) |
|---|---|---|---|---|
| `practica-2-defecto-1` | RF-GP-06 | `PermissionRequestStateMachine.cs`, `Validate`, líneas 69 y 77 | Al aprobar, la condición «el estado es Pendiente» pasa a «el estado no es Rechazada»: una solicitud ya aprobada o aplicada puede volver a aprobarse | **6:** `RF_GP_06_Aprobar_dos_veces_es_rechazado_y_el_estado_no_cambia` (D), `RF_GP_06_Aprobar_una_solicitud_Applied_es_rechazado` (D y A), `RF_GP_06_Aprobar_dos_veces_no_crea_segunda_concesion` (A) y `RF_GP_06_Todas_las_transiciones_fuera_de_la_tabla_son_rechazadas` en los casos Approved → Approved y Applied → Approved. Comprueban que aprobar dos veces se rechaza y que el estado no cambia |
| `practica-2-defecto-2` | RF-GP-06 | `PermissionRequestStateMachine.cs`, `AllowedTransitions` (fila nueva) y `Validate`, líneas 69 y 73-75 | Se declara Rechazada → Aplicada. Los dos cambios de `Validate` son los necesarios para que esa fila se alcance, porque Rejected es terminal y Rejected → Applied está prohibida de forma explícita: una solicitud rechazada puede llegar a Aplicada | **3:** `RF_GP_06_Aplicar_una_rechazada_es_rechazado_y_conserva_Rejected` (D), `RF_GP_06_Tabla_de_transiciones_declarada_es_exacta` y `RF_GP_06_Todas_las_transiciones_fuera_de_la_tabla_son_rechazadas` en el caso Rejected → Applied. Comprueban que Rechazada → Aplicada se rechaza y que la tabla declarada es exactamente la permitida |
| `practica-2-defecto-3` | RF-GP-07 | `ApprovePermissionRequestCommandHandler.cs`, línea 26; `RejectPermissionRequestCommandHandler.cs`, línea 24; `PermissionRequestStateMachine.cs`, líneas 25 y 39-40 | Se elimina la verificación de autorresolución en los cuatro lugares donde se aplica: un Administrador puede aprobar o rechazar su propia solicitud | **6:** `RF_GP_07_Aprobar_la_propia_solicitud_es_rechazado` (D y A), `RF_GP_07_Rechazar_la_propia_solicitud_es_rechazado` (D y A), `RF_GP_07_Aprobar_la_propia_resuelta_prioriza_403` y `RF_GP_07_Rechazar_la_propia_resuelta_prioriza_403` (A). Comprueban que resolver la propia solicitud se rechaza |
| `practica-2-defecto-4` | RF-GP-02 | `PermissionRequestReadStore.cs`, línea 31 | `RequesterId == requesterId` pasa a `!=`: un Estándar ve las solicitudes de otros y no las suyas | **1:** `RF_GP_02_Las_solicitudes_de_una_persona_excluyen_a_los_demas` (I). Comprueba que la consulta de un usuario devuelve solo sus solicitudes |
| `practica-2-defecto-5` | RF-GP-06 | `PermissionRequestStateMachine.cs`, `AllowedTransitions` (fila nueva después de Approved → Applied) | Se declara Aprobada → Pendiente: una solicitud aprobada puede volver a Pendiente | **2:** `RF_GP_06_Tabla_de_transiciones_declarada_es_exacta` y `RF_GP_06_Todas_las_transiciones_fuera_de_la_tabla_son_rechazadas` en el caso Approved → Pending. Comprueban que ninguna transición fuera de la tabla se acepta |
| `practica-2-defecto-6` | RF-GP-04 | `PermissionRequest.cs`, línea 67 | Se elimina `RejectionReason = rejectionReason?.Trim();`: una solicitud rechazada queda sin su motivo | **13:** `RF_GP_04_Rechazar_con_motivo_guarda_motivo_recortado` (D) y `RF_GP_04_Rechazar_guarda_un_motivo_recortado` (A), que comprueban que se guarda el motivo. También fallan las pruebas de RF-GP-06 que parten de una solicitud rechazada y comprueban que su motivo no cambia: `RF_GP_06_Aplicar_una_rechazada_es_rechazado_y_conserva_Rejected` (D), `RF_GP_06_Aprobar_una_rechazada_es_rechazado` (D), `RF_GP_06_Rechazar_una_rechazada_es_rechazado` (A) y 8 casos de `RF_GP_06_Todas_las_transiciones_fuera_de_la_tabla_son_rechazadas` con origen Rejected |

---

---

## 8. Variables de configuración

Todas se definen en **`.env`** (copia de `.env.example`). Ningún valor real está en el repositorio: `.env.example` solo trae valores de ejemplo, con los que la aplicación arranca. Las que van con `__` son la forma de entorno de las claves de .NET (`Jwt__Key` = `Jwt:Key`).

| Variable | ¿Obligatoria? | Para qué sirve | Quién la lee |
|---|---|---|---|
| `API_PORT` | No (8080) | Puerto de la API en tu máquina. Si lo cambias, cambia también el puerto de `App__ActivationUrl` | Docker Compose |
| `POSTGRES_USER`, `POSTGRES_PASSWORD`, `POSTGRES_DB` | **Sí** | Crear la base del contenedor. Compose arma con ellas `ConnectionStrings__Postgres` para la API y el Worker | Docker Compose |
| `App__ActivationUrl` | **Sí** | Dirección del enlace del correo de activación (`http://localhost:8080/auth/activate`) | API |
| `Jwt__Key` | **Sí** | Clave secreta que firma la credencial de sesión (mínimo 32 caracteres) | API |
| `Jwt__Issuer`, `Jwt__Audience` | **Sí** | Emisor y destinatario de la credencial | API |
| `Jwt__ExpirationMinutes` | No (60) | Vigencia de la sesión, en minutos | API |
| `Admin__Email`, `Admin__Password` | **Sí** | Administrador fijo (rol `Administrator`), que la API crea al arrancar. Contraseña de 8+ caracteres, con letras y números | API |
| `Smtp__Host`, `Smtp__Port`, `Smtp__User`, `Smtp__Password`, `Smtp__From` | Para que lleguen los correos | Servidor de correo saliente (587, STARTTLS). Las credenciales reales van en el comentario de Moodle | Worker |
| `Worker__IntervalSeconds` | No (10, mínimo 1) | Segundos entre vueltas del Worker | Worker |
| `Worker__ReservationExpiryIntervalSeconds` | No (300, mínimo 10) | Segundos entre pasadas que expiran solicitudes `Pending` vencidas | Worker |
| `Notifications__MaxEmailAttempts` | No (5, mínimo 1) | Intentos de envío de cada correo antes de dejarlo `Failed` (RF-NOT-10). Con 0 o menos, la API y el Worker no arrancan y el log dice por qué | API y Worker |
| `Documents__MaxFileSizeBytes` | No (10485760 = 10 MB) | Tamaño máximo de cada documento | API |
| `Documents__StoragePath` | No (la imagen usa `/app/data/documents`) | Carpeta de los documentos, dentro del volumen `wheelby-documents` | API |
| `ExchangeRate__ApiKey` | No | Clave de ExchangeRate-API. Sin ella, o si el servicio la rechaza, la búsqueda con `currency` responde 503 con `code` (sección 6.1); sin `currency`, todo funciona igual | API |
| `ExchangeRate__BaseUrl` | No (`https://v6.exchangerate-api.com/v6/`) | Dirección del proveedor | API |
| `ExchangeRate__TimeoutSeconds` | No (5) | Tiempo máximo de espera de la API externa | API |
| `ExchangeRate__CacheMinutes` | No (60) | Minutos que se guarda cada tasa en memoria | API |
| `OpenApi__Enabled` | No (el compose la pone en `true`) | Publica Scalar y OpenAPI fuera de `Development` | API |
| `Cors__AllowedOrigins__0` | No (`http://localhost:5173`) | Origen permitido para el frontend | API |
| `WEB_PORT` | No (5173) | Puerto de la app web en tu máquina. Debe coincidir con el origen permitido por CORS y con `App__ActivationUrl` | Docker Compose |
| `VITE_API_URL` | No (`http://localhost:8080`) | URL de la API que usa el navegador. Se fija al construir la imagen `web`; no es un secreto | Docker Compose (build de `web`) |

Si falta una obligatoria, `docker compose up` se detiene y dice cuál. Si la clave JWT es corta o la contraseña del Administrador no cumple la política, la API no arranca y el log (`docker compose logs api`) dice el motivo, sin mostrar el valor.

Valores fijados en el código (no son variables): vigencia del enlace de activación, 24 horas; vigencia del código de recuperación, 30 minutos; bloqueo tras 5 intentos fallidos, durante 15 minutos.

---

## 9. Ver los datos en PostgreSQL

La base no publica su puerto: se consulta desde el propio contenedor, sin instalar nada.

```bash
docker compose exec postgres psql -U wheelby -d wheelby
```

Cada módulo tiene su propio esquema. Los nombres de tabla llevan **comillas dobles** porque tienen mayúsculas:

```sql
SELECT * FROM access_control."Users";
SELECT * FROM access_control."Sessions";
SELECT * FROM notifications."QueuedEmails";
SELECT * FROM notifications."Notifications";
SELECT * FROM notifications."NotificationPreferences";
SELECT * FROM permissions."PermissionRequests";
SELECT * FROM permissions."PermissionGrants";
SELECT * FROM wheelby."Vehicles";
SELECT * FROM wheelby."Reservations";
SELECT * FROM documents."Documents";
SELECT * FROM audit."AuditEntries" ORDER BY "OccurredAt" DESC;
```

Solicitudes de permiso con sus adjuntos y los términos aceptados (sección 15):

```sql
SELECT r."Id", r."PermissionCode", r."Status", r."TermsVersion", r."TermsAcceptedAt",
       a."Key", a."DocumentId", d."FileName", d."DeletedAt"
FROM permissions."PermissionRequests" r
LEFT JOIN permissions."PermissionRequestAttachments" a ON a."PermissionRequestId" = r."Id"
LEFT JOIN documents."Documents" d ON d."Id" = a."DocumentId"
ORDER BY r."CreatedAt" DESC, a."Key";
```

`audit."AuditEntries"` solo admite `SELECT` e `INSERT`: un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE` (sección 14.6).

Sal con `\q`.

---

## 10. Problemas frecuentes

| Síntoma | Causa | Solución |
|---|---|---|
| `no configuration file provided: not found` | Comando ejecutado fuera de la raíz del repositorio | Ir a la carpeta donde están `docker-compose.yml` y `.env.example` |
| `docker version` muestra error del servidor | Docker Desktop no está abierto | Abrirlo y esperar a que diga "running" |
| `env file .../.env not found` | No se creó `.env` | Sección 2.2 |
| `required variable ... is missing a value: Falta ... en .env` | Esa línea no está en `.env` o está vacía | Agregarla con el valor de `.env.example`, o volver a copiar la plantilla |
| `Bind for 0.0.0.0:8080 failed: port is already allocated` | Otro programa usa el puerto 8080 | Poner `API_PORT=8081` y `App__ActivationUrl=http://localhost:8081/auth/activate` en `.env`, y usar `http://localhost:8081` en todo el documento |
| `docker compose logs api` dice `Jwt:Key debe tener al menos 32 caracteres` o que la contraseña del Administrador no es válida | Valores de `.env` que no cumplen las reglas | Corregirlos y repetir `docker compose up` |
| `password authentication failed for user "wheelby"` | Cambiaste `POSTGRES_PASSWORD` después del primer arranque: la base conserva la anterior | `docker compose down -v` y `docker compose up --build` (borra los datos) |
| Los correos quedan `Pending` y el Worker dice `Failed: 1` | SMTP de ejemplo, o credenciales o puerto incorrectos | Sección 2.3; con Gmail, usar la contraseña de aplicación. Mientras tanto, leer el enlace de la cola (sección 3) |
| El enlace de activación no abre | `App__ActivationUrl` no tiene el puerto real de la API | Que coincida con `API_PORT` |
| `GET /auth/me` u otras rutas responden 401 en Scalar | Falta pegar el token, o ya venció (60 min), o se cerró la sesión | Volver a iniciar sesión y pegar el nuevo `accessToken` |
| Un vehículo publicado antes muestra una ciudad que no es municipio, o no aparece al buscar por ciudad | Su ciudad no se pudo llevar a un municipio del catálogo al arrancar | `docker compose logs api \| grep "fuera del catálogo"` lista los ids (`Vehículo <id>: ciudad fuera del catálogo…`). El anfitrión edita el vehículo y elige un municipio |
| Empezar de cero | — | `docker compose down -v` y `docker compose up --build` |

---

## 11. Estructura del repositorio

```
<raíz del repositorio>/
├─ Dockerfile                        Imagen de la API y del Worker (y etapa de pruebas)
├─ .dockerignore
├─ docker-compose.yml                postgres, api, worker y web con un solo comando
├─ .env.example                      Plantilla del .env (solo valores de ejemplo)
├─ docs/
│  ├─ maquina-de-estados.md          Máquinas de estados de la Reserva y de los Permisos
│  ├─ wheelby/README.md              Cómo probar el módulo de negocio Wheelby
│  ├─ wheelby/pendientes-backend.md  Lista de ajustes del backend del negocio y su estado
│  ├─ control-acceso/README.md       Cómo verificar cada criterio de Control de acceso
│  ├─ gestion-permisos/README.md     Cómo verificar cada criterio de Gestión de permisos
│  ├─ notificaciones/README.md       Motor de notificaciones, cola de correos y cada criterio CA-NOT-*
│  ├─ auditoria/README.md            Historial de auditoría y cada criterio RF-AUD-*
│  ├─ criterios-notificaciones-reportes.md  Criterios de aceptación de la Práctica 5
│  ├─ practica-5/tarea-agente.md     Diseño y orden de trabajo de la Práctica 5
│  ├─ ajustes-diciembre/             Planes de los ajustes de diciembre (T2 a T5)
│  ├─ bitacora-asignacion-2.md       Bitácoras de las sesiones con el agente (también 3, 4,
│  │                                 bitacora/ y bitacora-ajustes-diciembre.md)
│  └─ futura-info/README.md          Visión general del proyecto
└─ src/
   ├─ frontend/                      App web (React + Vite), servicio web del compose: Dockerfile, nginx.conf y su README
   └─ backend/
      ├─ Wheelby.slnx
      └─ src/
         ├─ Host/
         │  ├─ Host.WebAPI/          API (Minimal APIs, Scalar)
         │  └─ Host.Worker/          Envío de los correos pendientes (continuo o --once) y expiración de reservas
         ├─ Shared/                  SharedKernel y Shared.Application
         ├─ Core/
         │  ├─ AccessControl/        Control de acceso (incluye AccessControl.Test)
         │  ├─ Audit/                Historial de auditoría: tabla, trigger y consulta (incluye Audit.Test)
         │  ├─ Documents/            Manejador de documentos (incluye Documents.Test)
         │  ├─ Notifications/        Bandeja de notificaciones, preferencias y cola de correos (incluye Notifications.Test)
         │  └─ Permissions/          Gestión de permisos, con requisitos y adjuntos por permiso (incluye Permissions.Test)
         └─ Domain/
            └─ Wheelby/              Módulo de negocio: vehículos, reservas y su máquina de estados, municipios
                                     y los permisos de verificación y anfitrión
               └─ Wheelby.Test/      Pruebas del negocio, de rutas y de integración con permisos
```

---

## 12. Notificaciones

Cada aviso llega por **dos canales**: la **bandeja interna** del destinatario (`GET /notifications`) y un **correo** encolado con el mismo título como asunto, salvo que el destinatario haya desactivado el correo. La notificación y su correo se guardan en la misma transacción. Diseño, tabla de tipos y cada criterio `CA-NOT-*` con su prueba en [docs/notificaciones/README.md](docs/notificaciones/README.md).

Los **correos de cuenta** (activación, reenvío, recuperación y restablecimiento forzado) **no son notificaciones**: entran directo a la cola, no aparecen en la bandeja y no respetan la preferencia, para que desactivar el correo nunca impida activar una cuenta ni recuperar la contraseña.

### 12.1 Rutas

| Ruta | Sesión | Cuerpo de la petición | Respuesta correcta |
|---|---|---|---|
| `GET /notifications?read=&page=1&pageSize=20` | Sí (los dos roles) | — | 200 `{ items, page, pageSize, totalItems, totalPages, hasPreviousPage, hasNextPage, unreadCount }`. Cada item: `id`, `recipientId`, `type`, `title`, `message`, `referenceId`, `isRead`, `readAt`, `createdAt`, `emailSent` |
| `POST /notifications/{id}/read` | Sí | — | 204; 404 `notification.not-found` si no es suya o no existe |
| `DELETE /notifications/{id}` | Sí | — | 204 (borrado físico); 404 `notification.not-found` si no es suya o no existe; 409 `notification.unread` si no está leída |
| `DELETE /notifications/read` | Sí | — | 200 `{ "deleted": n }`: borra **solo las leídas** del usuario de la sesión (0 si no había) |
| `GET /notifications/preferences` | Sí | — | 200 `{ "emailEnabled": true }` |
| `PUT /notifications/preferences` | Sí | `{ "emailEnabled": false }` | 204 |
| `GET /admin/notifications/emails?status=&page=1&pageSize=20` | `Administrator` | — | 200 paginada, **sin el cuerpo** del correo. `status` = `Pending`, `Sent` o `Failed` |
| `GET /admin/notifications/emails/{id}` | `Administrator` | — | 200; 404 si no existe |

`read=false` filtra las no leídas y `read=true` las leídas; sin `read`, todas. Ordenadas de la más nueva a la más vieja. Ninguna ruta recibe un `userId`: cada usuario ve y cambia solo lo suyo. Sin sesión, o con el token de una sesión cerrada con `POST /auth/logout`, **401**.

| Tipo | Cuándo | Destinatario |
|---|---|---|
| `permission.request-created` | Se crea una solicitud de permiso | Cada Administrador activo, menos el solicitante |
| `permission.request-approved` | Se aprueba | Solicitante |
| `permission.request-rejected` | Se rechaza (lleva el motivo) | Solicitante |
| `reservation.requested` | **Se solicita una reserva** (el evento del negocio) | Anfitrión |
| `reservation.confirmed`, `reservation.rejected`, `reservation.started`, `reservation.completed` | El anfitrión confirma, rechaza con `/reject`, inicia o completa | Inquilino |
| `reservation.cancelled` | Cancela el inquilino o el anfitrión (con `/cancel`) | La otra parte |
| `reservation.expired` | El Worker expira una solicitud vencida | Anfitrión e inquilino |

### 12.2 Gestión de permisos: crear, aprobar y rechazar

Hacen falta: el **token de Admin A** (`Admin__Email` y `Admin__Password` del `.env`), el **token de Admin B** (un Estándar registrado y activado al que Admin A le dio el rol con `PATCH /admin/users/{id}/role` y `{ "role": "Administrator" }`; inicia sesión **después** del cambio) y el **token de Ana** (una Estándar activa).

1. Con el **token de Ana**, `POST /permissions/requests`:

   ```json
   { "permissionCode": "core.demo-action" }
   ```

   → **201** con el `id` (`<id 1>`).
2. Con el **token de Admin A**, `GET /notifications?read=false` → **200**: hay **una** notificación nueva de tipo `permission.request-created`, con `referenceId` = `<id 1>`, que menciona `core.demo-action` y el nombre de Ana. Lo mismo con el **token de Admin B**. Con el **token de Ana**, `GET /notifications` no la muestra.
3. Con el **token de Admin A**, `POST /admin/permissions/requests/<id 1>/approve` → **204**. Con el **token de Ana**, `GET /notifications?read=false` muestra **una** de tipo `permission.request-approved` que dice que fue **aprobada** y nombra el permiso. Repetir la aprobación → **409** y no aparece ninguna notificación nueva.
4. Con el **token de Ana**, `POST /permissions/requests` con `{ "permissionCode": "wheelby.publish-vehicle" }` → **201** (`<id 2>`). Con el **token de Admin A**, `POST /admin/permissions/requests/<id 2>/reject`:

   ```json
   { "reason": "No corresponde al perfil del usuario" }
   ```

   → **204**. Con el **token de Ana**, `GET /notifications` muestra **una** de tipo `permission.request-rejected` con el motivo exacto en `message`. El correo a Ana también lo trae:

   ```sql
   SELECT "Subject", "Body" FROM notifications."QueuedEmails" WHERE "To" = '<correo de Ana>' ORDER BY "CreatedAt" DESC LIMIT 1;
   ```

5. **Motivo largo** (hallazgo H1 de la Asignación 3): el motivo tiene como máximo **500 caracteres**. Con otra solicitud `Pending` de Ana, un `reason` de 501 caracteres → **400** y la solicitud sigue `Pending`; con 500 → **204** y Ana recibe la notificación con el motivo completo. Ningún texto largo hace perder un aviso: el motor recorta el título a 200 y el mensaje a 4000 caracteres, terminando en `…`.

Comprobación en la base (cómo abrir `psql`: sección 3):

```sql
SELECT "RecipientId", "Type", "Title", "ReadAt", "EmailId", "CreatedAt"
FROM notifications."Notifications" ORDER BY "CreatedAt" DESC;

-- Una por Administrador activo: un Administrador deshabilitado no la recibe
SELECT count(*) FROM notifications."Notifications" WHERE "Type" = 'permission.request-created' AND "ReferenceId" = '<id 1>';
```

### 12.3 El evento del negocio: solicitar una reserva notifica al anfitrión

Con el **token de anfitrión** (Ana, con el permiso `wheelby.publish-vehicle` aprobado y un vehículo publicado, pasos 1 y 2 del frente 6) y el **token de inquilino** (Beto):

1. Con el **token de inquilino**, `POST /reservations`:

   ```json
   { "vehicleId": "<vehículo>", "start": "2030-01-10T10:00:00Z", "end": "2030-01-12T10:00:00Z" }
   ```

   → **201** (`<reserva>`).
2. Con el **token de anfitrión**, `GET /notifications?read=false` → **una** notificación de tipo `reservation.requested`, con `referenceId` = `<reserva>`, cuyo `message` trae la marca, el modelo, las fechas (`10/01/2030` al `12/01/2030`) y el nombre del inquilino. `emailSent` es `true`: su correo está en la cola. El inquilino no recibe aviso por su propia solicitud.
3. Con el **token de anfitrión**, `POST /reservations/<reserva>/confirm` → **204**. Con el **token de inquilino**, `GET /notifications` muestra `reservation.confirmed`. Las demás transiciones (rechazar, cancelar, iniciar, completar, expirar) avisan según la tabla de la sección 12.1.

Comprobación de que la bandeja y el correo van juntos (RF-NOT-06):

```sql
SELECT n."Title", q."Subject", q."To"
FROM notifications."Notifications" n
JOIN notifications."QueuedEmails" q ON q."Id" = n."EmailId"
ORDER BY n."CreatedAt" DESC;
```

### 12.4 Consultar y marcar como leída

1. Con el **token de anfitrión**, `GET /notifications` → cada elemento trae `isRead` y `readAt` (`null` si no está leída), y la respuesta trae `unreadCount`. Todos tienen `recipientId` igual al `id` de `GET /auth/me`.
2. `POST /notifications/<id de una suya>/read` → **204**. La notificación queda con `isRead = true` y `readAt` con fecha, y `unreadCount` baja en 1. Repetir la llamada → **204** y `readAt` no cambia.
3. `GET /notifications?read=true` y `GET /notifications?read=false` devuelven solo las leídas y solo las no leídas.
4. **Marcar la de otro:** toma el `id` de una notificación de Admin A (con su token, `GET /notifications`) y, con el **token de anfitrión**, `POST /notifications/<id de Admin A>/read` → **404** con `code` `notification.not-found`. Con el **token de Admin A**, `GET /notifications?read=false` todavía la muestra sin leer. Un `id` que no existe da la misma respuesta.
5. **Eliminar leídas (RF-NOT-14).** El borrado es físico, solo de las propias y solo de las leídas; el correo encolado no se toca.
   1. Marca una como leída con `POST /notifications/<id>/read` → **204**.
   2. `DELETE /notifications/<id>` → **204**. `GET /notifications` ya no la muestra.
   3. Con una **no leída**, `DELETE /notifications/<id no leída>` → **409** con `code` `notification.unread`, y sigue en la bandeja. Con la de otro usuario → **404** `notification.not-found`.
   4. Marca otras como leídas y `DELETE /notifications/read` → **200** `{ "deleted": n }`, con `n` = las leídas que tenías. `GET /notifications?read=true` queda vacío y `unreadCount` no cambia. Otra vez → `{ "deleted": 0 }`.
   5. El correo de la notificación borrada sigue en la cola. Antes del paso 2, anota su correo con `SELECT "EmailId" FROM notifications."Notifications" WHERE "Id" = '<id>';`; después, `SELECT "Id", "Status" FROM notifications."QueuedEmails" WHERE "Id" = '<EmailId>';` todavía devuelve la fila.

### 12.5 Desactivar el correo

1. Con el **token de anfitrión**, `GET /notifications/preferences` → **200** `{ "emailEnabled": true }`.
2. `PUT /notifications/preferences` con `{ "emailEnabled": false }` → **204**. `GET /notifications/preferences` → `{ "emailEnabled": false }`. Varias peticiones simultáneas del mismo usuario responden **204** (o **409** controlado), nunca 500, y queda una sola fila (hallazgo H2 de la Asignación 3).
3. Cuenta los correos del anfitrión:

   ```sql
   SELECT count(*) FROM notifications."QueuedEmails" WHERE "To" = '<correo del anfitrión>';
   ```

4. Con el **token de inquilino**, solicita otra reserva del mismo vehículo (por ejemplo del `2030-05-10T10:00:00Z` al `2030-05-11T10:00:00Z`) → **201**.
5. Con el **token de anfitrión**, `GET /notifications` muestra la nueva `reservation.requested` con `emailSent: false`, y la consulta del paso 3 da **el mismo número**: no se encoló correo.
6. Los correos de cuenta no dependen de la preferencia: `POST /auth/forgot-password` con el correo del anfitrión → la consulta del paso 3 suma **uno**.
7. Vuelve a activarlo con `PUT /notifications/preferences` y `{ "emailEnabled": true }`.

### 12.6 El procesador de la cola: ejecución manual y fallos de envío

El servicio `worker` procesa la cola **solo, cada 10 segundos** (`Worker__IntervalSeconds`). Para ejecutar **una sola pasada** a mano y salir:

```bash
docker compose run --rm worker --once
```

Escribe `Pending emails processed. Sent: N. Failed: M.` (también con 0 y 0), no expira reservas, no se queda corriendo y termina con código 0 (`echo $?` en bash, `$LASTEXITCODE` en PowerShell).

**Máximo de intentos: 5**, configurable con `Notifications__MaxEmailAttempts` (mínimo 1). Cada fallo suma un intento y guarda `LastAttemptAt` y `LastError` (tipo y mensaje del error, máximo 500 caracteres, nunca las credenciales SMTP); al quinto, el correo queda `Failed` con `FailedAt` y no se vuelve a intentar. No se borra. No hay espera entre reintentos: con el intervalo de 10 s, un correo imposible queda `Failed` en unos 50 s.

**Cómo provocar un fallo de envío:**

- Con los **valores de ejemplo** de `.env.example`, el servidor `smtp.example.com` no existe: todo envío falla.
- Con **credenciales reales**, pon `Smtp__Port=9999` en `.env` y recrea el Worker con `docker compose up -d worker`.

Para contar los intentos uno por uno, detén primero el Worker continuo con `docker compose stop worker`, y luego:

1. Provoca un correo, por ejemplo `POST /auth/forgot-password` con el correo de un usuario. Queda `Pending` con `Attempts = 0`: la API respondió sin esperar al servidor de correo.
2. Ejecuta `docker compose run --rm worker --once` → `Sent: 0. Failed: 1.`. En la base el correo sigue `Pending`, con `Attempts = 1`, `LastAttemptAt` y `LastError`:

   ```sql
   SELECT "Id", "To", "Subject", "Status", "Attempts", "LastAttemptAt", "SentAt", "FailedAt", "LastError"
   FROM notifications."QueuedEmails" ORDER BY "CreatedAt" DESC;
   ```

3. Ejecútalo 4 veces más: el correo queda `Failed` con `Attempts = 5` y `FailedAt`. Una sexta pasada no lo intenta: `Attempts` sigue en 5.
4. Con el **token de Admin A**, `GET /admin/notifications/emails?status=Failed&page=1&pageSize=20` → **200** con `id`, `to`, `subject`, `status`, `attempts`, `createdAt`, `lastAttemptAt`, `sentAt`, `failedAt` y `lastError` de cada correo, **sin `body`**. `GET /admin/notifications/emails/<id>` devuelve uno.
5. Con el **token de un Estándar**, las dos rutas → **403**; sin token → **401**.
6. Si cambiaste el puerto, restáuralo en `.env` y repite `docker compose up -d worker`. Si lo detuviste, `docker compose start worker`.

**Un correo enviado no se vuelve a enviar:** con un SMTP que funcione, ejecuta `docker compose run --rm worker --once` dos veces seguidas. La primera envía (`Sent`, `SentAt` con fecha, `Attempts = 1`) y la segunda dice `Sent: 0` y no cambia nada. Si el Worker continuo y un `--once` corren a la vez, cada correo lo toma uno solo: la selección usa `FOR UPDATE SKIP LOCKED` (detalle en [docs/notificaciones/README.md](docs/notificaciones/README.md#4-el-procesador-de-la-cola-y-cómo-se-evita-la-duplicación)).

### 12.7 Limitaciones declaradas

- **No es outbox.** Notificar es un efecto secundario posterior al guardado de la operación: si el motor falla, se registra en el log y la operación no se revierte ni cambia su respuesta. Si el proceso cae entre los dos guardados, ese aviso se pierde.
- **Posible duplicado.** Si el proceso cae justo después de que el servidor SMTP aceptó un correo y antes de guardar `Sent`, ese correo puede salir dos veces. Cada correo va en su propia transacción, así que el caso afecta como mucho a un correo.

---

## 13. Reportes

Dos reportes con **agregación en PostgreSQL** (`GROUP BY` con `COUNT` y `SUM` traducidos por EF Core): ninguno carga los registros a memoria para resumirlos. Los dos exigen sesión (**401** sin ella), aceptan los dos roles y piden `from` y `to` en formato `yyyy-MM-dd`, en UTC, con `from` inclusivo y `to` exclusivo: `[from, to)`. Si falta alguno, no tiene ese formato o `from >= to` → **400** `problem+json` con el error por campo. No existe ningún parámetro para pedir los datos de otro usuario.

| Ruta | Módulo | Qué responde |
|---|---|---|
| `GET /reports/permission-requests?from=&to=` | Gestión de permisos (Core) | `{ from, to, scope, total, rows: [{ period, status, count }] }`: solicitudes por mes UTC (`yyyy-MM`) y estado, solo combinaciones con `count > 0`, ordenadas por `period` y `status` |
| `GET /reports/vehicle-revenue?from=&to=` | Wheelby (negocio) | `{ from, to, scope, currency: "DOP", totals, rows }`: una fila por vehículo con `vehicleId`, `brand`, `model`, `plate`, `reservations`, `days` (decimal), `totalAmount` y `averageAmount`. Cada reserva cuenta por la parte que se solapa con el rango |

`scope` es `"all"` para el Administrador y `"own"` para el Estándar: en el de permisos cuenta solo sus solicitudes, y en el de ingresos solo sus vehículos.

### 13.1 Solicitudes de permiso por mes y estado

Con los datos de la sección 12.2:

1. Con el **token de Admin A**, `GET /reports/permission-requests?from=2026-01-01&to=2027-01-01` → **200** con `scope = "all"`. Cada fila es un grupo, no una solicitud (no trae `id`, `requesterId` ni `permissionCode`), y `total` es la suma de los `count`. Compáralo con:

   ```sql
   SELECT to_char("CreatedAt",'YYYY-MM'), "Status", count(*) FROM permissions."PermissionRequests"
   WHERE "CreatedAt" >= '2026-01-01' AND "CreatedAt" < '2027-01-01' GROUP BY 1,2 ORDER BY 1,2;
   ```

2. Con el **token de Ana**, la misma ruta → `scope = "own"` y solo sus solicitudes. El `total` de Admin A es mayor o igual que la suma de los de Ana y Beto.
3. **Dos rangos distintos:** `from=2026-01-01&to=2027-01-01` incluye las solicitudes de hoy; un rango del mes anterior al de hoy (por ejemplo `from=2026-10-01&to=2026-11-01` si las creaste en noviembre de 2026) no las incluye: los resultados son distintos.
4. `GET /reports/permission-requests?from=2026-02-01&to=2026-01-01` → **400** con el error en `to`; sin `from` → **400** con el error en `from`.

### 13.2 Ingresos por vehículo

**Pregunta que responde:** *¿cuánto generó cada vehículo y cuántos días estuvo alquilado en un período?* Le sirve al anfitrión para saber qué vehículo le rinde más, y al Administrador para ver el movimiento de toda la plataforma.

Cuentan las reservas `Confirmed`, `InProgress` o `Completed` que **se solapan** con el rango (`StartDate < to` y `EndDate > from`); `Pending` y `Cancelled` no generan ingreso. Cada reserva aporta **la parte proporcional al solape** (hallazgo H3 de la Asignación 3; antes toda la reserva caía en el mes de su `StartDate`):

- `solape = min(EndDate, to) − max(StartDate, from)` y `duración = EndDate − StartDate`;
- `days` = suma de las horas de solape / 24, en **decimales**;
- `totalAmount` = suma de `TotalAmount × solape / duración`;
- `reservations` = cuántas reservas se solapan con el rango.

`days` y `totalAmount` se redondean a 2 decimales al final. Los montos son los **congelados en la reserva**, no el precio actual del vehículo. Las filas van de mayor a menor `totalAmount`; `averageAmount = totalAmount / reservations`, redondeado a 2 decimales, y `totals` suma `reservations`, `days` y `totalAmount`. La agregación (`GROUP BY`, `SUM` y el mínimo y máximo con `CASE`) la hace PostgreSQL.

Con los datos del frente 6 y de la sección 12.3 (vehículo de 2500 DOP por día):

1. Con el **token de anfitrión**, confirma una segunda reserva en otro mes: el inquilino hace `POST /reservations` con `{ "vehicleId": "<vehículo>", "start": "2030-02-10T10:00:00Z", "end": "2030-02-13T10:00:00Z" }` y el anfitrión `POST /reservations/<reserva 2>/confirm` → **204**.
2. Con el **token de anfitrión**, `GET /reports/vehicle-revenue?from=2030-01-01&to=2030-02-01` → **200**, `scope = "own"`: una fila para el vehículo con las reservas de enero que estén `Confirmed`, `InProgress` o `Completed` (la del frente 6, si no la iniciaste: `reservations = 1`, `days = 2`, `totalAmount = 5000`).
3. `GET /reports/vehicle-revenue?from=2030-02-01&to=2030-03-01` → la reserva de febrero (`reservations = 1`, `days = 3`, `totalAmount = 7500`): **dos rangos, dos resultados distintos**. Una reserva con `StartDate` exactamente igual a `to`, o con `EndDate` exactamente igual a `from`, no se incluye.
   **Reserva que cruza de mes:** el inquilino reserva del `2030-03-30T10:00:00Z` al `2030-04-04T10:00:00Z` (5 días, 12 500 DOP) y el anfitrión la confirma. `from=2030-03-01&to=2030-04-01` → `days = 1.58` y `totalAmount = 3958.33` (38 h); `from=2030-04-01&to=2030-05-01` → `days = 3.42` y `totalAmount = 8541.67` (82 h). Entre los dos suman 5 días y 12 500.
4. Con el **token de inquilino** (no tiene vehículos), `GET /reports/vehicle-revenue?from=2030-01-01&to=2031-01-01` → **200** con `rows` vacío y totales en 0.
5. Con el **token de Admin A**, la misma ruta → `scope = "all"` con los vehículos de todos los anfitriones. El Administrador puede consultarlo aunque reciba 403 en `/vehicles` y `/reservations`.
6. Compáralo con:

   ```sql
   SELECT "VehicleId", count(*),
          round((sum(extract(epoch FROM least("EndDate", '2031-01-01') - greatest("StartDate", '2030-01-01'))) / 86400)::numeric, 2) AS days,
          round(sum("TotalAmount" * extract(epoch FROM least("EndDate", '2031-01-01') - greatest("StartDate", '2030-01-01'))
                    / extract(epoch FROM "EndDate" - "StartDate")), 2) AS total
   FROM wheelby."Reservations"
   WHERE "Status" IN ('Confirmed','InProgress','Completed') AND "StartDate" < '2031-01-01' AND "EndDate" > '2030-01-01'
   GROUP BY 1;
   ```

Si en el frente 6 moviste las fechas de la reserva a hoy, esa reserva cae en el mes actual: usa ese mes como rango para verla.

---

## 14. Auditoría

Historial de los cambios sensibles del Core (Asignación 4, Pieza 6): **quién** hizo **qué**, sobre **qué entidad**, **cuándo** y con qué **valor anterior y nuevo**. Lo consulta **solo el Administrador** y **nadie puede modificarlo ni borrarlo**, ni por la API ni desde la base. Diseño y verificación de cada RF-AUD en [docs/auditoria/README.md](docs/auditoria/README.md).

### 14.1 Qué guarda cada registro

Una fila de `audit."AuditEntries"` por cambio:

| Campo | Qué es |
|---|---|
| `id` | Guid del registro |
| `occurredAt` | Fecha y hora **UTC** del cambio: el mismo instante que se guardó en la entidad |
| `actorId`, `actorEmail`, `actorRole` | Quién actuó, como **instantánea**: si después cambia su correo o su rol, el registro no cambia. El sistema actúa con `00000000-0000-0000-0000-000000000000`, `sistema` y `System` |
| `action` | Qué hizo (tabla siguiente) |
| `entityType`, `entityId` | Sobre qué: `User`, `PermissionRequest` o `Document`, y su id |
| `oldValues`, `newValues` | El estado relevante **antes y después**, siempre como objetos JSON. Una creación tiene `{ "state": "absent" }` como valor anterior |

**Nunca** se guarda una contraseña, un hash, un código ni un token: los valores describen el estado de la credencial (`"credential": "reset"`), no la credencial.

Solo se registra **un cambio real**: un 400, 403, 404 o 409 no deja registro, y tampoco cambiar a alguien al rol que ya tiene ni reactivar a alguien que ya está activo.

| Evento | `action` | `entityType` | `oldValues` → `newValues` |
|---|---|---|---|
| Aprobar solicitud de permiso | `permission.request-approved` | `PermissionRequest` | `{ status: "Pending", permissionCode, requesterId }` → `{ status: "Applied", permissionCode, requesterId, resolvedBy, resolvedAt }` |
| Rechazar solicitud | `permission.request-rejected` | `PermissionRequest` | `{ status: "Pending", … }` → `{ status: "Rejected", …, resolvedBy, resolvedAt, rejectionReason }` |
| Subir documento | `document.uploaded` | `Document` | `{ state: "absent" }` → `{ state: "active", ownerId, fileName, contentType, sizeBytes, uploadedAt }` |
| Eliminar documento | `document.deleted` | `Document` | `{ state: "active", ownerId, fileName, contentType, sizeBytes }` → `{ state: "deleted", …, deletedAt, deletedBy }` |
| Cambiar rol | `user.role-changed` | `User` | `{ role: "Standard" }` → `{ role: "Administrator" }` |
| Desactivar | `user.disabled` | `User` | `{ status: "Active", disabledAt: null }` → `{ status: "Disabled", disabledAt }` |
| Reactivar | `user.enabled` | `User` | `{ status: "Disabled", disabledAt }` → `{ status: "Active" o "PendingActivation", disabledAt: null }` |
| Restablecer con código (`reset-password`) | `user.password-reset` | `User` | `{ resetCodePending: true }` → `{ credential: "reset", completedBy: "self", sessionsRevoked: true }`. No dice quién inició el flujo ni si la contraseña anterior servía, porque este paso no lo sabe: quién lo inició está en su propio registro (abajo) |
| Restablecimiento forzado | `user.password-reset-forced` | `User` | `{ credential: "set" }` → `{ credential: "blocked-until-reset", initiatedBy: "administrator", sessionsRevoked: true }` |
| Cambiar la propia contraseña (`change-password`) | `user.password-changed` | `User` | `{ credential: "set" }` → `{ credential: "changed", initiatedBy: "self", sessionsRevoked: true }` |
| Restaurar al Administrador del `.env` al arrancar | `user.role-changed` y/o `user.enabled` | `User` | como arriba, con el actor `sistema` |

Ejemplos reales, tomados de `GET /admin/audit` contra PostgreSQL (los ids cambian en cada instalación):

```json
{
  "action": "permission.request-approved", "actorEmail": "admin.a4@wheelby.test", "actorRole": "Administrator",
  "entityType": "PermissionRequest", "entityId": "4bb95234-3c31-4851-95d0-dc2d8beea49e",
  "occurredAt": "2026-11-30T02:46:35.142916Z",
  "oldValues": { "status": "Pending", "requesterId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "permissionCode": "core.demo-action" },
  "newValues": { "status": "Applied", "resolvedAt": "2026-11-30T02:46:35.142916Z", "resolvedBy": "16157c33-4c4e-41d8-bb9e-4186e19baa67",
                 "requesterId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "permissionCode": "core.demo-action" }
}
```

```json
{
  "action": "permission.request-rejected", "actorRole": "Administrator", "entityType": "PermissionRequest",
  "oldValues": { "status": "Pending", "requesterId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "permissionCode": "wheelby.publish-vehicle" },
  "newValues": { "status": "Rejected", "resolvedAt": "2026-11-30T02:46:35.2249129Z", "resolvedBy": "16157c33-4c4e-41d8-bb9e-4186e19baa67",
                 "requesterId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "permissionCode": "wheelby.publish-vehicle",
                 "rejectionReason": "Falta la licencia" }
}
```

```json
{
  "action": "document.uploaded", "actorEmail": "ana.a4@wheelby.test", "actorRole": "Standard", "entityType": "Document",
  "oldValues": { "state": "absent" },
  "newValues": { "state": "active", "ownerId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "fileName": "contrato.pdf",
                 "sizeBytes": 19, "uploadedAt": "2026-11-30T02:46:35.3660016Z", "contentType": "application/pdf" }
}
```

```json
{
  "action": "document.deleted", "actorEmail": "ana.a4@wheelby.test", "actorRole": "Standard", "entityType": "Document",
  "oldValues": { "state": "active", "ownerId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "fileName": "contrato.pdf",
                 "sizeBytes": 19, "contentType": "application/pdf" },
  "newValues": { "state": "deleted", "ownerId": "58614fdc-963d-45ec-a0f4-3939c9b01729", "fileName": "contrato.pdf",
                 "deletedAt": "2026-11-30T02:46:35.4334741Z", "deletedBy": "58614fdc-963d-45ec-a0f4-3939c9b01729",
                 "sizeBytes": 19, "contentType": "application/pdf" }
}
```

```json
{ "action": "user.role-changed", "actorRole": "Administrator", "entityType": "User",
  "oldValues": { "role": "Standard" }, "newValues": { "role": "Administrator" } }
```

```json
{ "action": "user.disabled", "actorRole": "Administrator", "entityType": "User",
  "oldValues": { "status": "Active", "disabledAt": null },
  "newValues": { "status": "Disabled", "disabledAt": "2026-11-30T02:47:11.6522218Z" } }
```

```json
{ "action": "user.enabled", "actorRole": "Administrator", "entityType": "User",
  "oldValues": { "status": "Disabled", "disabledAt": "2026-11-30T02:47:11.652221Z" },
  "newValues": { "status": "Active", "disabledAt": null } }
```

```json
{ "action": "user.password-reset", "actorEmail": "ana.despues@wheelby.test", "actorRole": "Standard", "entityType": "User",
  "oldValues": { "resetCodePending": true },
  "newValues": { "credential": "reset", "completedBy": "self", "sessionsRevoked": true } }
```

```json
{ "action": "user.password-reset-forced", "actorEmail": "admin.a4@wheelby.test", "actorRole": "Administrator", "entityType": "User",
  "oldValues": { "credential": "set" },
  "newValues": { "credential": "blocked-until-reset", "initiatedBy": "administrator", "sessionsRevoked": true } }
```

```json
{ "action": "user.password-changed", "actorEmail": "ana.a4@wheelby.test", "actorRole": "Standard", "entityType": "User",
  "oldValues": { "credential": "set" },
  "newValues": { "credential": "changed", "initiatedBy": "self", "sessionsRevoked": true } }
```

```json
{ "action": "user.role-changed", "actorId": "00000000-0000-0000-0000-000000000000", "actorEmail": "sistema", "actorRole": "System",
  "entityType": "User", "oldValues": { "role": "Standard" }, "newValues": { "role": "Administrator" } }
```

### 14.2 Rutas

| Ruta | Sesión | Respuesta correcta |
|---|---|---|
| `GET /admin/audit?userId=&entityType=&entityId=&action=&from=&to=&page=1&pageSize=20` | `Administrator` | 200 `{ items, page, pageSize, totalItems, totalPages, hasPreviousPage, hasNextPage }`. Cada item: `id`, `occurredAt`, `actorId`, `actorEmail`, `actorRole`, `action`, `entityType`, `entityId`, `oldValues`, `newValues` (los valores, como **objetos JSON**) |
| `GET /admin/audit/{id}` | `Administrator` | 200 con un registro; 404 si no existe |

No hay ninguna otra ruta: ni `POST`, ni `PUT`, ni `PATCH`, ni `DELETE` (responden **405**). Ordenado del más nuevo al más viejo. Todos los filtros son **opcionales y se combinan**:

| Filtro | Qué filtra | Formato (si no lo cumple, **400** con el error en ese campo) |
|---|---|---|
| `userId` | **Quien actuó** (`actorId`), como `git log --author` | Guid |
| `entityType` | Tipo de entidad | `User`, `PermissionRequest` o `Document` (sin distinguir mayúsculas) |
| `entityId` | Una entidad concreta. Lo que **le pasó** a un usuario: `entityType=User&entityId=<id>` | Guid |
| `action` | Una acción de la tabla 14.1 | Texto, máximo 100 caracteres |
| `from`, `to` | Rango de días UTC **inclusivo en los dos extremos**: `from=2026-12-01&to=2026-12-03` incluye todo el día 3. `from = to` es un solo día | `yyyy-MM-dd`, con `from <= to` |
| `page`, `pageSize` | Paginación | `page` ≥ 1; `pageSize` entre 1 y 100 (por defecto 20) |

**Ojo: `to` es inclusivo aquí y exclusivo en `/reports`** (sección 13). En el historial se piensa en días («del 1 al 3»); en los reportes, en períodos que se encadenan (`[ene, feb)`, `[feb, mar)`). Internamente, `to` se convierte en `[from 00:00, to + 1 día 00:00)` UTC.

**Las fechas de los filtros son días UTC, no de la hora local.** República Dominicana está en UTC−4: desde las **20:00 hora local** ya es el día siguiente en UTC. Ejemplo:

| Cuándo ocurre el cambio | `occurredAt` (UTC) | `from=2026-11-29&to=2026-11-29` | `from=2026-11-30&to=2026-11-30` |
|---|---|---|---|
| 29/11/2026, 19:59 hora local | `2026-11-29T23:59:00Z` | **Sí** aparece | No aparece |
| 29/11/2026, 22:47 hora local | `2026-11-30T02:47:00Z` | No aparece | **Sí** aparece |

El segundo cambio ocurrió el 29 en hora local, pero en UTC es del 30: por eso sale con `to=2026-11-30` y no con `to=2026-11-29`. No es que el último día se excluya; es que el filtro cuenta en UTC, igual que `occurredAt` y que el resto del sistema (RD-11). Para saber la fecha UTC actual, mira el `occurredAt` del registro más reciente de `GET /admin/audit`, o ejecuta:

```powershell
(Get-Date).ToUniversalTime().ToString("yyyy-MM-dd")
```

```bash
date -u +%F
```

### 14.3 Cómo provocar cada evento

Hacen falta el **token de Administrador** (`Admin__Email` y `Admin__Password` del `.env`), el **token de Ana** (Estándar activa, frentes 1 y 2) y el **id de Beto** (otro Estándar activo; lo ves en `GET /admin/users`). Después de cada paso, con el **token de Administrador**, consulta el historial de esa entidad:

```
GET /admin/audit?entityType=<tipo>&entityId=<id>
```

1. **Aprobar y rechazar** (las mismas peticiones de la sección 12.2). Con el token de Ana, `POST /permissions/requests` con `{ "permissionCode": "core.demo-action" }` → **201** (`<id 1>`), y otra con `{ "permissionCode": "wheelby.publish-vehicle" }` (`<id 2>`). Con el token de Administrador:
   - `POST /admin/permissions/requests/<id 1>/approve` → **204**. `GET /admin/audit?entityType=PermissionRequest&entityId=<id 1>` → **un** registro `permission.request-approved`, con el Administrador como actor, `status` `Pending` → `Applied` y `resolvedBy` = su id. Repetir la aprobación → **409** y siguen siendo uno.
   - `POST /admin/permissions/requests/<id 2>/reject` con `{ "reason": "Falta la licencia" }` → **204**. El historial de `<id 2>` muestra `permission.request-rejected` con `rejectionReason` = `Falta la licencia` en `newValues`.
2. **Subir y eliminar un documento** (sección 5). Con el token de Ana, `POST /documents` con un archivo → **201** (`<doc>`), y `DELETE /documents/<doc>` → **204**. `GET /admin/audit?entityType=Document&entityId=<doc>` → **dos** registros con Ana como actor: `document.deleted` (`active` → `deleted`, con `deletedAt` y `deletedBy`) y `document.uploaded` (`absent` → `active`).
3. **Cambiar un rol.** `PATCH /admin/users/<id de Beto>/role` con `{ "role": "Administrator" }` → **204**. `GET /admin/audit?entityType=User&entityId=<id de Beto>` → `user.role-changed`, `Standard` → `Administrator`. Repetirlo con el mismo rol → **204** y no aparece un segundo registro.
4. **Desactivar y reactivar.** `POST /admin/users/<id de Ana>/disable` → **204** y `POST /admin/users/<id de Ana>/enable` → **204**. `GET /admin/audit?entityType=User&entityId=<id de Ana>` → `user.enabled` (`Disabled` → `Active`) y `user.disabled` (`Active` → `Disabled`). Reactivarla otra vez → **204** sin registro nuevo.
5. **Restablecer como el propio usuario.** Sin token, `POST /auth/forgot-password` con `{ "email": "<correo de Ana>" }` → **200** (este paso **no** se audita: no cambia la credencial). Lee el código de la cola (sección 3) y `POST /auth/reset-password` con `{ "email": "<correo de Ana>", "code": "<código>", "newPassword": "Nueva1234" }` → **200**. El historial de Ana suma `user.password-reset` con **Ana como actor**, `resetCodePending` = `true` como valor anterior y `completedBy` = `self` en el nuevo. Como `forgot-password` no se audita, no hay un registro de inicio: lo inició y lo completó la propia Ana.
6. **Forzarlo como Administrador y completarlo.** `POST /admin/users/<id de Ana>/force-password-reset` → **204**: aparece `user.password-reset-forced` con el **Administrador** como actor e `initiatedBy` = `administrator`. Ana lee el nuevo código de la cola y hace `POST /auth/reset-password` → **200**: aparece **otro** `user.password-reset`, con **Ana** como actor, `completedBy` = `self` y sin `initiatedBy`. Los dos registros no se contradicen: el primero dice que lo **inició** el Administrador y el segundo que lo **completó** Ana. Ninguno afirma que la contraseña anterior de Ana seguía puesta.
7. **Cambiar la contraseña con sesión.** Ana inicia sesión con la contraseña nueva y, con su token, `POST /auth/change-password` con `{ "currentPassword": "<actual>", "newPassword": "Otra1234" }` → **200**. El historial de Ana suma `user.password-changed` con `initiatedBy` = `self`.
8. **Actor sistema (opcional).** Con el token de Beto (ya Administrador; inicia sesión después del paso 3), `PATCH /admin/users/<id del Administrador del .env>/role` con `{ "role": "Standard" }` → **204**. Reinicia la API con `docker compose restart api`: al arrancar, la API le devuelve el rol y queda `user.role-changed` con `actorEmail` = `sistema` y `actorRole` = `System`.

### 14.4 Consultar con cada filtro

Con el **token de Administrador** y los datos de 14.3 (`<hoy>` es la fecha **UTC** de hoy, `yyyy-MM-dd`; después de las 20:00 en República Dominicana ya es el día siguiente, ver 14.2):

| Petición | Qué debe verse |
|---|---|
| `GET /admin/audit` | Todo, del más nuevo al más viejo, con `totalItems` y la paginación |
| `GET /admin/audit?userId=<id de Ana>` | Solo lo que **hizo** Ana: `user.password-changed`, `user.password-reset` (dos), `document.deleted` y `document.uploaded`. **No** sale lo que el Administrador le hizo a ella |
| `GET /admin/audit?entityType=User&entityId=<id de Ana>` | Lo que **le pasó** a Ana, lo hiciera quien lo hiciera |
| `GET /admin/audit?entityType=Document` | Solo documentos |
| `GET /admin/audit?action=user.disabled` | Solo desactivaciones |
| `GET /admin/audit?from=<hoy>&to=<hoy>` | **Un solo día**: todo lo de hoy, incluido lo de las 23:59 UTC |
| `GET /admin/audit?from=2026-01-01&to=<hoy>` | **Varios días**: el resultado incluye lo de hoy, porque el último día entra completo |
| `GET /admin/audit?from=<mañana>&to=<mañana>` | `items` vacío y `totalItems` = 0 |
| `GET /admin/audit?entityType=User&action=user.enabled&from=2026-01-01&to=<hoy>&page=1&pageSize=2` | Filtros combinados y paginados |
| `GET /admin/audit/<id de un registro>` | Ese registro; con un id que no existe, **404** |

- Con el **token de Ana** (Estándar), `GET /admin/audit` → **403**. Sin token → **401**.
- Filtros inválidos → **400** `problem+json` con `code` = `validation` y el error en el campo: `?entityType=Vehicle` (en `entityType`), `?userId=abc` (`userId`), `?from=01-12-2026` (`from`), `?from=2026-12-05&to=2026-12-01` (`from`), `?page=0` (`page`) y `?pageSize=101` (`pageSize`).

### 14.5 Comprobar que no hay contraseñas ni códigos

En `psql` (cómo abrirlo: sección 3):

```sql
SELECT count(*) FROM audit."AuditEntries"
WHERE "OldValues"::text ~* '(password|hash|token|"code")' OR "NewValues"::text ~* '(password|hash|token|"code")';
```

Debe dar **0**. Además, `AuditEntry.Create` rechaza cualquier valor con las claves `password`, `passwordHash`, `newPassword`, `currentPassword`, `code`, `token`, `tokenHash`, `hash` o `secret` (sin distinguir mayúsculas): la operación falla entera antes de guardar.

### 14.6 Inmutabilidad

No hay rutas de edición ni de borrado (`POST`, `PUT`, `PATCH` o `DELETE` sobre `/admin/audit` → **405**). Y la base lo impide aunque alguien escriba código nuevo: un trigger rechaza `UPDATE`, `DELETE` y `TRUNCATE`. En `psql`:

```sql
UPDATE audit."AuditEntries" SET "Action" = 'x';
DELETE FROM audit."AuditEntries";
TRUNCATE audit."AuditEntries";
```

Las tres fallan con:

```
ERROR:  El historial de auditoría no se modifica ni se elimina.
CONTEXT:  PL/pgSQL function audit.reject_change() line 1 at RAISE
```

y `SELECT count(*) FROM audit."AuditEntries";` da el mismo número que antes.

### 14.7 Persistencia

1. `SELECT count(*) FROM audit."AuditEntries";` y anota el número.
2. `docker compose down` (**sin** `-v`) y `docker compose up`.
3. La misma consulta da el mismo número, y `GET /admin/audit` muestra los mismos registros.

### 14.8 Decisiones

- **Misma transacción.** Cada módulo agrega el registro en **el mismo `SaveChanges`** que el cambio, en su propio `DbContext`: si falla uno, no se guarda ninguno. No puede quedar un cambio sin su registro ni un registro sin su cambio. Al subir un documento, si el guardado falla se borra el archivo y no queda ni fila ni registro.
- **`to` inclusivo**, distinto de `/reports` (14.2).
- **`userId` es quien actuó.** Lo que le pasó a alguien se consulta con `entityType=User&entityId=<id>`.
- **`forgot-password` no se audita**: pedir el código no cambia la credencial. Sí se audita usarlo (`reset-password`).
- **El flujo forzado deja dos registros**: `user.password-reset-forced` del Administrador y, cuando el usuario usa el código, `user.password-reset` suyo, que dice que lo **completó** (`completedBy: "self"`) sin afirmar quién lo inició.
- **Actor `sistema`**: los cambios automáticos (restaurar al Administrador del `.env`) también dejan registro.
- **Solo el Core se audita** en esta asignación: Control de acceso, Gestión de permisos y Documentos. Wheelby no.

---

## 15. Verificación y anfitriones

Ajustes de diciembre (T4). Para **reservar** hace falta la cuenta verificada, y para **pedir ser anfitrión** hacen falta la verificación, la matrícula y aceptar los términos. Los requisitos los declara cada permiso en su definición (`IPermissionDefinition`), así que Gestión de permisos (Core) no conoce Wheelby.

**Ningún usuario existente queda verificado**: no hay migración ni seed que conceda el permiso. También los anfitriones actuales deben verificarse para reservar; quien ya tenía `wheelby.publish-vehicle` lo conserva.

### 15.1 Reglas

| Permiso | Nombre visible | Requisito previo | Documentos (`key`) | Términos |
|---|---|---|---|---|
| `wheelby.reserve-vehicle` | Verificación de cuenta | — | `identity-card` (cédula por ambas caras) y `driver-license` (licencia vigente) | — |
| `wheelby.publish-vehicle` | Anfitrión | `wheelby.reserve-vehicle` | `vehicle-registration` (matrícula a nombre del solicitante) | `anfitrion-2026-12` |

- Cada documento es **del propio usuario** (subido antes con `POST /documents`) y es PDF, JPG o PNG.
- Se envían **exactamente** las claves que pide el permiso: sin faltantes, sin claves desconocidas ni repetidas, y sin un mismo documento en dos claves.
- El Administrador aprueba si los documentos están completos y correctos, o rechaza con un motivo. Tras un rechazo se puede volver a solicitar.
- Si el usuario **elimina** un documento adjunto mientras la solicitud está pendiente, aprobarla responde **409** y el estado no cambia: hay que rechazarla.
- Las notificaciones usan el nombre visible ("Nueva solicitud: Verificación de cuenta", "Solicitud rechazada: Anfitrión").

### 15.2 Rutas nuevas y las que cambian

| Ruta | Sesión | Respuesta correcta |
|---|---|---|
| `POST /permissions/requests` | Sí | Acepta además `attachments: [{ key, documentId }]` y `acceptTerms` (opcionales). 201; los errores, en 15.3 |
| `GET /permissions/requests/mine` y `GET /admin/permissions/requests` | Sí / `Administrator` | Cada solicitud agrega `displayName`, `attachments: [{ key, label, documentId, fileName, contentType, missing }]`, `termsVersion` y `termsAcceptedAt`. `missing: true` si el documento ya no existe |
| `GET /permissions/catalog` | Sí | 200 `[{ code, displayName, description, prerequisiteCodes, requiredAttachments: [{ key, label, allowedContentTypes }], termsVersion }]` |
| `GET /permissions/mine` | Sí | 200 `{ "codes": ["wheelby.reserve-vehicle"] }`: los permisos concedidos del usuario de la sesión |
| `POST /admin/permissions/requests/{id}/approve` | `Administrator` | 204; **409** `permission.attachment-missing` si falta un adjunto |
| `POST /reservations` | Sí | **403** `reservation.account-not-verified` sin la verificación (después del 404 del vehículo, antes de las demás reglas) |

El Administrador abre cada adjunto con `GET /documents/{documentId}/content`, que ya existía.

### 15.3 Códigos de error

| Situación | Respuesta |
|---|---|
| Reservar sin la cuenta verificada | 403 `reservation.account-not-verified` "Verifica tu cuenta para reservar." |
| Pedir ser anfitrión sin la verificación | 403 `permission.prerequisite-missing` "Primero debes completar: Verificación de cuenta." |
| Falta un documento, sobra uno, una clave repetida o el mismo documento dos veces | 400 `validation`, `errors.Attachments` (p. ej. "Falta adjuntar: Licencia de conducir vigente.") |
| Un documento que no existe o de otro tipo | 400 `errors.Attachments` ("El documento de … no existe.", "… debe ser PDF, JPG o PNG.") |
| Un documento de otra persona | 403 `permission.attachment-not-owner` "Solo puedes adjuntar tus propios documentos." |
| Pedir ser anfitrión sin aceptar los términos | 400 `errors.AcceptTerms` "Debes aceptar los términos de anfitrión." |
| Aprobar con un adjunto eliminado | 409 `permission.attachment-missing` "Un documento adjunto fue eliminado. Rechaza la solicitud." |

### 15.4 En la aplicación

- `/perfil/verificacion`: sube o elige la cédula y la licencia, y muestra el estado (en revisión, rechazada con el motivo o verificada). Con `?volver=<ruta>` ofrece volver a la reserva.
- Al reservar sin verificar, en lugar del formulario aparece "Verifica tu cuenta para reservar", con el enlace a la verificación.
- "Conviértete en anfitrión" abre la solicitud con los tres requisitos (cada uno dice "Cumplido" o "Falta"), la matrícula y los términos.
- `/admin/verificaciones`: el tipo de solicitud, los adjuntos con "Ver" (o "Eliminado por el usuario"), los términos aceptados y motivos rápidos al rechazar.
- `/politicas` (pública): `#reservas` y `#anfitriones`.

### 15.5 Cambiar los términos de anfitrión

La versión vive en dos lugares que deben coincidir:

1. `PublishVehiclePermissionDefinition.HostTermsVersion` (`src/backend/src/Domain/Wheelby/Wheelby.Infrastructure/Permissions/`);
2. `HOST_TERMS_VERSION` y el texto `HOST_TERMS` en `src/frontend/src/features/profile/host-terms.ts`.

Al cambiar el texto se sube la versión en los dos. Si no coinciden, la solicitud de anfitrión de la aplicación muestra "Los términos cambiaron; recarga la página" y no deja enviar. Cada solicitud guarda la versión que se aceptó y la fecha (`TermsVersion` y `TermsAcceptedAt`).

### 15.6 Pruebas

| Requisito | Lo que se verifica |
|---|---|
| RF-VER-01 (P) | Sin un adjunto requerido, con una clave desconocida, una clave repetida, el mismo documento en dos claves, un documento inexistente o de otro tipo → 400 en `Attachments`; un documento ajeno → 403 `permission.attachment-not-owner`; una solicitud válida guarda las claves y los ids; `core.demo-action` sigue sin requisitos |
| RF-ANF-01 (P) | Sin el requisito previo → 403 `permission.prerequisite-missing` y no se crea; sin aceptar los términos → 400 en `AcceptTerms`; con todo, guarda la versión y la fecha de los términos |
| RF-VER-02 (P) | Aprobar con un adjunto eliminado → 409, sigue `Pending`, sin concesión ni registro de auditoría; con los adjuntos, concede el permiso |
| RF-VER-03 y 04 (P) | El DTO marca `missing` si el documento ya no existe; el catálogo expone los requisitos; `/permissions/mine` devuelve solo lo del usuario; las rutas existen y exigen sesión |
| RF-VER-05 (W) | Reservar sin verificar → 403 y no se crea; verificado se crea; un vehículo inexistente sigue en 404; las definiciones de Wheelby se registran con sus requisitos |
| RF-VER-06 (P) | La notificación usa el nombre visible y no el código |

**Pruebas previas editadas** (autorizadas): `Wheelby.Test/Application/RequestReservationHandlerTests.cs` y `Priority4Tests.cs` (solo un argumento más al constructor: un `IPermissionChecker` que concede) y `Wheelby.Test/Infrastructure/PermissionsIntegrationTests.cs` (solo la preparación: un `IDocumentAccess` de prueba, la verificación concedida y la solicitud de anfitrión con matrícula y términos). Ninguna aserción cambió.
