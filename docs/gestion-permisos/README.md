# Gestión de permisos

Asignación 2 (RF-GP-01 a RF-GP-07, RD-03, RD-04, RD-06, RD-07, RD-09, RD-11, RD-12).

Solicitud de permisos, aprobación o rechazo por parte de un Administrador, concesión aplicada y comprobación de permisos en el servidor.

**Estado por pull request**

| PR                                  | Requisitos                 | Estado       |
| ----------------------------------- | -------------------------- | ------------ |
| Solicitud y consulta de permisos    | RF-GP-01, RF-GP-02         | Implementado |
| Aprobación y rechazo                | RF-GP-03, RF-GP-04         | Implementado |
| Concesión aplicada y comprobación   | RF-GP-05                   | Implementado |
| Transiciones prohibidas             | RF-GP-06                   | Implementado |
| Nadie resuelve la propia solicitud | RF-GP-07                   | Implementado |
| Persistencia en PostgreSQL          | RD-09                      | Implementado |

## Requisitos previos

- Docker Desktop. El proyecto se levanta con `docker compose up --build` desde la raíz del repositorio, siguiendo la sección «Contenedor» del README principal; la API queda en `http://localhost:8080` (Scalar en `/scalar/v1`).
- Toda la configuración va en el archivo `.env` de la raíz (copia de `.env.example`). Las consultas SQL se ejecutan con `docker compose exec postgres psql -U wheelby -d wheelby` (sección «Ver los datos en PostgreSQL» del README principal).
- Al arrancar, la API aplica también las migraciones del módulo Permissions (esquema `permissions`).

## Personas de la prueba

| Persona | Cómo obtenerla |
| ------- | -------------- |
| **Administrador** | `POST /auth/login` con `Admin__Email` y `Admin__Password` (los secretos de la API). Su token se llama **token de Administrador**. |
| **Usuario Estándar** | Registrarse en `POST /auth/register`, activar la cuenta con el enlace del correo (o leerlo sin esperar el correo con `SELECT "Body" FROM notifications."QueuedEmails" ORDER BY "CreatedAt" DESC;`) y hacer `POST /auth/login`. Su token se llama **token de Estándar**. |

Un Administrador **no** tiene concesiones automáticas: para usar `POST /permissions/demo-action` necesita que le aprueben el permiso.

## Catálogo de permisos

El catálogo se arma en DI con los `IPermissionDefinition` que registra cada módulo. Cada definición puede declarar, además, un nombre visible, permisos previos, documentos que hay que adjuntar y una versión de términos (ajustes de diciembre T4). El Core no conoce a quien los declara: Wheelby registra los suyos.

| Código | Módulo | Nombre visible | Requisitos |
| ------ | ------ | -------------- | ---------- |
| `core.demo-action` | Permissions | — | Ninguno. Acción de demostración del Core. |
| `wheelby.reserve-vehicle` | Wheelby | Verificación de cuenta | Adjuntar `identity-card` y `driver-license` (PDF, JPG o PNG, del propio usuario). Hace falta para reservar. |
| `wheelby.publish-vehicle` | Wheelby | Anfitrión | Tener `wheelby.reserve-vehicle`, adjuntar `vehicle-registration` y aceptar los términos `anfitrion-2026-12`. Hace falta para publicar. |

`GET /permissions/catalog` devuelve el catálogo con sus requisitos.

Un código que no esté en el catálogo se rechaza con **400** al solicitarlo. El código se valida por forma: minúsculas, dígitos, puntos y guiones, máximo 100 caracteres (`^[a-z0-9]+([.-][a-z0-9]+)*$`).

## Rutas

| Ruta | Sesión | Cuerpo | Qué hace |
| ---- | ------ | ------ | -------- |
| `POST /permissions/requests` | Autenticado | `{ "permissionCode": "core.demo-action" }`; si el permiso tiene requisitos, además `attachments: [{ key, documentId }]` y `acceptTerms` | Crea la solicitud. Responde **201** con el `id`. Sin el permiso previo → **403** `permission.prerequisite-missing`; adjuntos incompletos, desconocidos, repetidos, inexistentes o de otro tipo → **400** en `attachments`; un documento de otra persona → **403** `permission.attachment-not-owner`; sin aceptar los términos → **400** en `acceptTerms`. |
| `GET /permissions/requests/mine` | Autenticado | — | Lista paginada de las solicitudes del usuario actual, con `displayName`, `attachments` (`missing` si el documento ya no existe), `termsVersion` y `termsAcceptedAt`. |
| `GET /permissions/catalog` | Autenticado | — | Las definiciones del catálogo con sus requisitos. |
| `GET /permissions/mine` | Autenticado | — | `{ "codes": [...] }`: los permisos concedidos del usuario actual. |
| `POST /permissions/demo-action` | Autenticado **con la concesión** | — | **200** si el usuario tiene el permiso, **403** si no. |
| `GET /admin/permissions/requests?page=1&pageSize=20` | Administrador | — | Lista paginada de las solicitudes pendientes de todos. |
| `POST /admin/permissions/requests/{id}/approve` | Administrador | — | Aprueba y aplica. Responde **204**. Si un documento adjunto fue eliminado → **409** `permission.attachment-missing` y la solicitud sigue `Pending`. |
| `POST /admin/permissions/requests/{id}/reject` | Administrador | `{ "reason": "..." }` | Rechaza. Responde **204**. |

Sin sesión → **401**. Con sesión pero sin rol de Administrador en las rutas `/admin/permissions` → **403** ("No tienes permiso para realizar esta operación.").

Las rutas de administración cuelgan de un único grupo, `/admin/permissions`, protegido por la política `RequireAdministrator` (el mismo patrón que `/admin/users`). Ningún handler vuelve a comprobar el rol.

## Cómo provocar cada criterio de aceptación

Las pruebas se hacen desde Scalar (`/scalar/v1`) y con consultas SQL en la consola de PostgreSQL del contenedor (`docker compose exec postgres psql -U wheelby -d wheelby`; la base no publica su puerto). PostgreSQL distingue mayúsculas en los nombres con comillas, así que las consultas llevan comillas dobles.

Para autenticarte en Scalar: ejecuta `POST /auth/login`, copia el `accessToken` de la respuesta y pégalo en el botón de autorización (esquema Bearer) de Scalar. Para probar las rutas de administración, pega el token del Administrador.

### Solicitud de permiso

- [x] **RF-GP-01** — Con el **token de Estándar**, crea una solicitud y comprueba que nace `Pending`:

  ```
  POST /permissions/requests
  { "permissionCode": "core.demo-action" }
  ```

  Responde **201** con el `id` de la solicitud. En la base:

  ```sql
  SELECT "Id", "RequesterId", "PermissionCode", "Status", "CreatedAt"
  FROM permissions."PermissionRequests"
  ORDER BY "CreatedAt" DESC;
  ```

  La fila recién creada tiene `"Status" = 'Pending'`.

  - Un código inexistente en el catálogo, por ejemplo `{ "permissionCode": "otro.permiso" }` → **400**.
  - Un código mal formado, por ejemplo `{ "permissionCode": "Core Demo" }` → **400** con el error en el campo `PermissionCode`.
  - Repetir la misma solicitud mientras la anterior siga `Pending` → **409**.

### Consulta de solicitudes

- [x] **RF-GP-02** — Con el **token de Administrador**:

  ```
  GET /admin/permissions/requests?page=1&pageSize=20
  ```

  Responde **200** con `items`, `page`, `pageSize`, `totalItems`, `totalPages`, `hasPreviousPage` y `hasNextPage`. Cada item trae `id`, `requesterId`, `permissionCode`, `status`, `approverId`, `createdAt`, `resolvedAt` y `rejectionReason` (sin nombres de usuario: basta el `id`).

  Con el **token de Estándar**, la misma ruta responde **403**:

  ```powershell
  Invoke-RestMethod -Method Get -Uri "http://localhost:8080/admin/permissions/requests?page=1&pageSize=20" `
    -Headers @{ Authorization = "Bearer <token de un usuario Estándar>" }
  ```

  Y con ese mismo token de Estándar:

  ```
  GET /permissions/requests/mine
  ```

  Responde **200** con **solo** sus solicitudes (las del `requesterId` de su token). Para verlo mejor, crea antes una solicitud con otro usuario: la de ese otro usuario no aparece en esta lista.

### Aprobación

- [x] **RF-GP-03** — Con el **token de Administrador**, aprueba la solicitud pendiente:

  ```
  POST /admin/permissions/requests/{id}/approve
  ```

  Responde **204**. En la base, la solicitud queda `Applied`, con el aprobador y la fecha:

  ```sql
  SELECT "Id", "Status", "ApproverId", "ResolvedAt"
  FROM permissions."PermissionRequests"
  WHERE "Id" = '<id de la solicitud>';
  ```

  `"Status" = 'Applied'`, `"ApproverId"` con el `id` del Administrador y `"ResolvedAt"` con valor.

  Un `id` inexistente → **404**.

### Rechazo

- [x] **RF-GP-04** — Rechazar **sin motivo** deja la solicitud como estaba:

  ```
  POST /admin/permissions/requests/{id}/reject
  { "reason": "" }
  ```

  Responde **400** ("El motivo del rechazo es obligatorio.") y la solicitud **sigue `Pending`**:

  ```sql
  SELECT "Status", "ApproverId", "ResolvedAt", "RejectionReason"
  FROM permissions."PermissionRequests"
  WHERE "Id" = '<id de la solicitud>';
  ```

  Con un motivo:

  ```
  POST /admin/permissions/requests/{id}/reject
  { "reason": "No corresponde al perfil del usuario" }
  ```

  Responde **204** y en la base queda `"Status" = 'Rejected'`, `"RejectionReason"` con el motivo, `"ApproverId"` y `"ResolvedAt"` con valor.

  Un `id` inexistente → **404**.

### Concesión aplicada

- [x] **RF-GP-05** — Con el **token de Estándar** que creó la solicitud, antes de que el Administrador la apruebe:

  ```
  POST /permissions/demo-action
  ```

  Responde **403** ("No tienes el permiso requerido para esta operación.").

  El Administrador aprueba la solicitud (RF-GP-03) y, **con el mismo token de Estándar**, la misma ruta responde **200**:

  ```json
  { "message": "Acción de demostración ejecutada." }
  ```

  En la base existe la fila de la concesión:

  ```sql
  SELECT "UserId", "PermissionCode", "GrantedAt", "RequestId"
  FROM permissions."PermissionGrants"
  ORDER BY "GrantedAt" DESC;
  ```

  Una fila con el `UserId` del Estándar, el `PermissionCode` `core.demo-action` y el `RequestId` de la solicitud aprobada.

  Un Administrador **sin** la concesión también recibe **403** en esa ruta.

### Transiciones prohibidas

- [x] **RF-GP-06** — Aprobar **dos veces** la misma solicitud:

  ```
  POST /admin/permissions/requests/{id}/approve
  ```

  La segunda vez responde **409** y el estado **no cambia**:

  ```sql
  SELECT "Status" FROM permissions."PermissionRequests" WHERE "Id" = '<id>';
  ```

  Rechazar y luego intentar aprobar la misma solicitud → **409**, y el estado sigue siendo `Rejected`.

  **Aclaración:** la transición `Rejected → Applied` **no se puede provocar por HTTP**. La aplicación es automática y ocurre dentro de la misma operación que aprueba (no hay ruta que la aplique por separado), y una solicitud rechazada ni siquiera llega a `Approved`. Esa transición exacta —y el hecho de que el estado no cambie— la cubre la prueba unitaria `RF_GP_06_Aplicar_una_rechazada_es_rechazado_y_conserva_Rejected` del proyecto `Permissions.Test`.

### Resolver la propia solicitud

- [x] **RF-GP-07** — Con el **token de Administrador**, crea una solicitud (el Administrador es un usuario más):

  ```
  POST /permissions/requests
  { "permissionCode": "core.demo-action" }
  ```

  Responde **201**. Ahora, con **ese mismo token**, intenta resolverla:

  ```
  POST /admin/permissions/requests/{id}/approve
  ```

  Responde **403** ("No puedes resolver tu propia solicitud de permiso."). Lo mismo con `POST /admin/permissions/requests/{id}/reject` → **403**.

  En la base, la solicitud sigue `Pending`:

  ```sql
  SELECT "Status", "ApproverId", "ResolvedAt" FROM permissions."PermissionRequests"
  WHERE "Id" = '<id de la solicitud>';
  ```

### Persistencia

- [x] **RD-09** — Reiniciar la API (Ctrl+C y volver a ejecutarla) y comprobar que las solicitudes siguen ahí:

  ```sql
  SELECT "Id", "PermissionCode", "Status" FROM permissions."PermissionRequests" ORDER BY "CreatedAt" DESC;
  ```

  Las solicitudes y las concesiones siguen existiendo: viven en PostgreSQL, esquema `permissions`.

## Pruebas automáticas

Las 119 pruebas de `Permissions.Test` están en `src/backend/src/Core/Permissions/Permissions.Test/` y se ejecutan sin levantar la API ni PostgreSQL, junto con las del resto del proyecto, desde la raíz del repositorio y sin instalar .NET:

```bash
docker build --target test .
```

Con el SDK de .NET 10 instalado, el equivalente es `cd src/backend` y `dotnet test`. Ver la sección «Pruebas» del README principal.

Cubren el dominio (reglas y matriz completa de transiciones), los casos de uso (handlers con dobles de sus puertos) e infraestructura (`PermissionRequestReadStore` y `PermissionChecker` sobre EF InMemory). Cada prueba lleva el ID del requisito en el nombre (`RF_GP_0X_...`) y el README principal enumera los defectos que la suite detecta.

## Notas de diseño que afectan a la verificación

- **Un solo lugar para los estados (RD-04):** los estados están en `PermissionRequestStatus` y la tabla de transiciones en `PermissionRequestStateMachine.AllowedTransitions`. `PermissionRequest.TransitionTo` es el único código que cambia `Status`; los métodos `Approve`, `Reject` y `MarkApplied` solo lo llaman.
- **El dominio no lee el reloj (RD-11):** las fechas llegan como parámetro `utcNow`; el handler lo obtiene del `IClock` inyectado.
- **Aplicación automática:** al aprobar se hace `Pending → Approved → Applied` y se crea el `PermissionGrant` **en la misma transacción**. Si algo falla, se revierte todo y la solicitud sigue `Pending`.
- **Carreras entre peticiones simultáneas:** un índice único parcial sobre `PermissionRequests (RequesterId, PermissionCode)` con filtro `"Status" = 'Pending'` impide dos solicitudes pendientes del mismo permiso, y un índice único sobre `PermissionGrants (UserId, PermissionCode)` impide dos concesiones del mismo permiso. La tabla `PermissionRequests` usa la columna de sistema `xmin` de PostgreSQL como token de concurrencia: una actualización simultánea se rechaza con **409**.
- **Errores por código HTTP:** 400 (datos inválidos, código fuera del catálogo, adjuntos o términos), 403 (sin rol, sin concesión, la propia solicitud, sin el permiso previo o un documento ajeno), 404 (la solicitud no existe), 409 (estado que no admite la transición, solicitud o concesión duplicada, adjunto eliminado al aprobar). Nunca un 500 por estos casos.
- **Notificaciones y auditoría:** desde la Práctica 5, crear una solicitud avisa a los Administradores activos y resolverla avisa al solicitante (bandeja y correo; los títulos usan el nombre visible del permiso). Desde la Asignación 4, aprobar y rechazar dejan un registro en el historial de auditoría.
- **Referencia lógica, no clave foránea:** `RequesterId`, `ApproverId` y `UserId` apuntan a usuarios del módulo de Control de acceso sin clave foránea entre esquemas.

## Pull requests de esta pieza

- [x] Solicitud y consulta de permisos (RF-GP-01, RF-GP-02)
- [x] Aprobación y rechazo (RF-GP-03, RF-GP-04)
- [x] Concesión aplicada y comprobación de permisos (RF-GP-05)
- [x] Transiciones prohibidas y estados terminales (RF-GP-06)
- [x] Nadie resuelve la propia solicitud (RF-GP-07)
- [x] Persistencia en PostgreSQL (RD-09)
