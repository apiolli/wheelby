# Bitácora — Asignación 4: historial de auditoría

## 1. Qué le pedí al agente

Le pasé completo el plan de la Asignación 4 (`tarea-agente.md`), pegado en el chat. El archivo `docs/asignacion-4/tarea-agente.md` que cita `AGENTS.md` no está en el repositorio. El plan pide:

- **Fase A, backend:** el módulo `Core/Audit` con su tabla, sus índices y el trigger; auditar los diez eventos de AccessControl, Permissions y Documents en el mismo `SaveChanges` que el cambio; la consulta `GET /admin/audit` solo para el Administrador; las pruebas, la sección «Auditoría» del README y `docs/auditoria/README.md`.
- **Fase B, frontend:** la página `/admin/auditoria`, solo después de fusionar la fase A.
- No tocar las máquinas de estados, las migraciones existentes ni las pruebas existentes, salvo para pasar `IAuditTrail` a los handlers.
- Detenerse y preguntar si algo no está claro, y anotar cada desviación.

Correcciones que le pedí durante la fase A: ninguna. Al terminar, le autoricé a editar esta bitácora.

## 2. Qué me devolvió

### Fase A

Rama `feature/asignacion-4`, desde `main` en `2bf1e99` (`git log --oneline feature/asignacion-4 ^main`):

| Commit | Mensaje | Qué hizo |
|---|---|---|
| `6c95432` | RF-AUD-01: agrega modulo de auditoria | Crea `Audit.Contracts` (`AuditEntry` inmutable con su fábrica validada, `IAuditTrail`, `AuditRecord`, `AuditActor.System`, el mapeo común y `DbContextAuditTrail`) y `Audit.Infrastructure` (`AuditDbContext`, la fábrica de diseño y la migración `AuditEntries` con la tabla y los tres índices). Crea `Audit.Test` con las pruebas de RF-AUD-01 y de claves prohibidas. La API aplica la migración de Audit antes que las demás |
| `06e225f` | RF-AUD-06: protege el historial con un trigger | Agrega a la migración `audit.reject_change()` y los triggers contra `UPDATE`, `DELETE` y `TRUNCATE`, y su `Down` en orden inverso. Pruebas por reflexión: ni setters, ni constructores públicos, ni métodos de edición |
| `d20052c` | RF-AUD-02: audita resolucion de solicitudes | Aprobar y rechazar registran en el `SaveChanges` de `PermissionsDbContext`. Migración `AuditEntriesMapping` vacía. Edita tres pruebas existentes solo para pasar `IAuditTrail` |
| `830a160` | RF-AUD-03: audita subida y borrado de documentos | Subir (dentro del `try` que compensa el archivo) y eliminar. Migración vacía. Edita dos pruebas existentes solo para pasar `IAuditTrail` |
| `bc0b48f` | RF-AUD-04: audita rol y estado de usuarios | Cambiar rol, desactivar, reactivar y la restauración del Administrador del `.env` (actor `sistema`). Sin cambio real no hay registro. Crea `AccessControl.Test` y la migración vacía de AccessControl |
| `6d0e7f6` | RF-AUD-05: audita restablecimiento de clave | Restablecer con código (actor el propio usuario), forzado (actor el Administrador) y cambio de contraseña, sin ningún secreto en los valores |
| `39c3886` | RF-AUD-07: agrega consulta del historial | Crea `Audit.Application`, el read store y `GET /admin/audit` y `GET /admin/audit/{id}` con filtros combinables, `to` inclusivo y validación por campo. Pruebas de filtros, rango, validación y rutas |
| `800f22b` | RF-AUD-01: documenta auditoria en el readme | Sección 14 del README, actualización de las secciones Pruebas, 7, 9 y 11, y `docs/auditoria/README.md` |

Al final: **497 pruebas** en verde (antes 401) y 0 warnings en Debug y en Release. Después de revisar la rúbrica se agregaron dos commits: `RF-AUD-01: apunta el readme a asignacion-4` (la sección 2.1 mandaba a `git checkout practica-5`) y `RF-AUD-07: prueba rechazo real al estandar` (la prueba del Estándar solo leía la política de las rutas; ahora además evalúa esa política con un usuario `Standard` y uno `Administrator`). Total: **499 pruebas** (`Audit.Test` 74).

**Desviaciones del plan que anotó el agente:**

1. `AuditRecord` tiene un séptimo campo, `OccurredAt`: así el registro usa el mismo `utcNow` del cambio y no una segunda lectura del reloj (RD-11).
2. `IAuditTrail` se registra **con clave por módulo** (`AddKeyedScoped` y `[FromKeyedServices]`). Los tres módulos comparten el contenedor: sin clave, el último registrado ganaría y el registro de un módulo iría al `DbContext` de otro, que no se guarda. Se perdería sin error.
3. `ForcePasswordResetCommandHandler` también recibe `ICurrentUser` (el plan solo lo pedía en ChangeUserRole y EnableUser): sin eso no se sabe qué Administrador forzó el restablecimiento.
4. No hay `Audit.Domain`: `AuditEntry` vive en `Audit.Contracts` porque los módulos la agregan a su propio `DbContext` y solo pueden depender de Contracts.
5. `ActorId = Guid.Empty` solo se acepta si `ActorRole = "System"`. Resuelve el choque entre «ningún campo vacío» y el actor del sistema.
6. `AccessControl.Test` no lee `User` desde EF InMemory (ver la incidencia 1). Los usuarios viven en un repositorio en memoria cuyo `SaveChangesAsync` es el del `AccessControlDbContext` real. Las sesiones y los `AuditEntry` sí pasan por ese `DbContext`.
7. Todos los parámetros de `/admin/audit` llegan como texto, incluidos `page` y `pageSize`, para que `page=abc` responda 400 por campo con `code = validation`.
8. `EnsureAdministrator` también registra `user.enabled` cuando el Administrador estaba `PendingActivation`, no solo `Disabled`. Crear al Administrador por primera vez no se audita.
9. EF regeneró el snapshot de AccessControl, Permissions y Documents al crear cada migración nueva. Ninguna migración existente se editó.

**Pruebas existentes editadas**, solo para pasar `IAuditTrail` al handler y sin cambiar ninguna aserción:

- `Permissions.Test/Application/ApprovePermissionRequestHandlerTests.cs`
- `Permissions.Test/Application/RejectPermissionRequestHandlerTests.cs`
- `Permissions.Test/Application/PermissionRequestResolvedNotificationTests.cs`
- `Documents.Test/Application/UploadDocumentHandlerTests.cs`
- `Documents.Test/Application/DeleteDocumentHandlerTests.cs`

**Incidencias que reportó el propio agente:**

1. Las primeras 9 pruebas de `AccessControl.Test` fallaron con `KeyNotFoundException : The given key 'Property: User.ActivationToken#OneTimeToken.ExpiresAt (DateTime) Required' was not present in the dictionary.`: EF InMemory no materializa propiedades complejas anulables. Lo resolvió con la desviación 6; después pasaron 10 de 10.
2. En la verificación, `reset-password` dio 400 porque su script extraía mal el código del correo. El código es Base64Url y lleva `-` y `_`. Era el script, no la API; lo corrigió y repitió todo desde una base limpia.
3. Un comando suyo dejó un archivo suelto `0` en la raíz del repositorio (una redirección accidental en `awk`). Lo borró antes de terminar y no entró en ningún commit.

### Fase B

Pendiente: se hace cuando la fase A esté fusionada en `main`.

## 3. Error del agente (detectado y corregido)

- **Qué hizo mal:** al crear `AccessControl.Test`, el agente supuso que EF InMemory podía guardar y leer `User` igual que cualquier otra entidad. Armó el soporte de pruebas con el `UserRepository` real sobre `AccessControlDbContext` InMemory: sembraba los usuarios con `Context.Users.AddRange(...)` y el handler los leía con `db.Users.FirstOrDefaultAsync(...)`. No revisó cómo está mapeado `User`. Sus dos `OneTimeToken` (`ActivationToken` y `PasswordResetToken`) son **propiedades complejas anulables** (`ComplexProperty`), y el proveedor InMemory de EF Core 10 no sabe materializarlas.
- **Cómo lo detecté:** al correr la suite completa (`dotnet test Wheelby.slnx`) después de escribir las pruebas de RF-AUD-04, antes del commit. `AccessControl.Test` dio 9 de 10 en rojo, y todas fallaban en la misma línea: al **leer** el usuario, no en la auditoría. La única que pasó fue la que no lee usuarios desde la base.
- **Evidencia:** salida real de la sesión:

  ```
  [xUnit.net 00:00:03.25]     AccessControl.Test.Application.UserRoleAndStatusAuditTests.RF_AUD_04_reactivar_registra_estado_anterior_y_nuevo [FAIL]
  [xUnit.net 00:00:03.28]     AccessControl.Test.Application.UserRoleAndStatusAuditTests.RF_AUD_04_desactivar_a_alguien_ya_desactivado_no_deja_registro [FAIL]
  ...
  Failed!  - Failed:     9, Passed:     1, Skipped:     0, Total:    10, Duration: 2 s - AccessControl.Test.dll (net10.0)

    Failed AccessControl.Test.Application.UserRoleAndStatusAuditTests.RF_AUD_04_reactivar_registra_estado_anterior_y_nuevo [615 ms]
    Error Message:
     System.Collections.Generic.KeyNotFoundException : The given key 'Property: User.ActivationToken#OneTimeToken.ExpiresAt (DateTime) Required' was not present in the dictionary.
    Stack Trace:
       at System.Collections.Generic.Dictionary`2.get_Item(TKey key)
       at Microsoft.EntityFrameworkCore.InMemory.Query.Internal.InMemoryShapedQueryCompilingExpressionVisitor.ShaperExpressionProcessingExpressionVisitor.VisitMethodCall(...)
  ```

  El soporte de pruebas que falló (primera versión de `TestSupport/AccessControlDb.cs`):

  ```csharp
  public UserRepository Users => new(Context);          // repositorio real sobre InMemory
  public async Task SeedAsync(params User[] users)
  {
      Context.Users.AddRange(users);
      await Context.SaveChangesAsync();
      Context.ChangeTracker.Clear();                     // el handler vuelve a leer el User → falla
  }
  ```

  El mapeo que lo explica (`UserConfiguration.cs`, que no se tocó):

  ```csharp
  builder.ComplexProperty(u => u.ActivationToken, token => { ... });
  builder.ComplexProperty(u => u.PasswordResetToken, token => { ... });
  ```

- **Cómo se corrigió:** no se cambió el código de producción, porque contra PostgreSQL `User` se lee bien (lo confirma el recorrido de la sección 6). Se cambió solo el soporte de las pruebas: los usuarios viven en un `InMemoryUserRepository`, que implementa `IUserRepository` sobre una lista, y su `SaveChangesAsync` llama al `SaveChangesAsync` del `AccessControlDbContext` real. Así las sesiones y el `AuditEntry` siguen pasando por ese `DbContext` y por el mismo `SaveChanges` que en producción, que es lo que la prueba tiene que comprobar. Con el cambio, `AccessControl.Test` quedó en 10 de 10, y después en 16 de 16 con las pruebas de RF-AUD-05:

  ```
  Passed!  - Failed:     0, Passed:    10, Skipped:     0, Total:    10, Duration: 834 ms - AccessControl.Test.dll (net10.0)
  ```

  La corrección entró en el mismo commit de las pruebas, `bc0b48f` (`RF-AUD-04: audita rol y estado de usuarios`), porque el error se detectó antes de hacerlo. La limitación quedó documentada en `docs/auditoria/README.md` (sección 5) para que nadie vuelva a intentar leer `User` desde InMemory.
- **Lección:** las pruebas con EF InMemory no reproducen todo lo que hace PostgreSQL, igual que en la trampa de la Práctica 3 (`AGENTS.md` §8), pero aquí en sentido contrario: InMemory falla donde PostgreSQL funciona. Antes de escribir pruebas sobre un `DbContext`, hay que revisar cómo está mapeada la entidad (propiedades complejas, conversiones, `xmin`) y no suponer que el proveedor en memoria la soporta.

## 4. Decisiones y su defensa

| Decisión                                | Por qué                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Registro en la misma transacción        | No puede quedar un cambio sin registro ni un registro sin cambio                                      |
| `to` inclusivo (distinto de `/reports`) | Evita excluir el último día; es lo que espera quien filtra por fechas                                 |
| `userId` = quien actuó                  | Igual que `git log --author`; lo que le pasó a un usuario se consulta por `entityType=User&entityId=` |
| `forgot-password` no se audita          | No cambia la credencial                                                                               |
| Flujo forzado deja dos registros        | Se ve quién inició cada paso                                                                          |
| Trigger además de no exponer rutas      | La inmutabilidad se mantiene aunque alguien escriba código nuevo                                      |
| `IAuditTrail` con clave por módulo      | Cada registro va al `DbContext` del módulo que cambia; sin clave, el último módulo registrado ganaría y el registro se perdería sin error |
| `OccurredAt` dentro del `AuditRecord`   | El registro tiene el mismo instante que el cambio (RD-11), no una segunda lectura del reloj           |
| `AuditEntry` en `Audit.Contracts`, con EF Core Relational | Los módulos solo dependen de Contracts (RD-03) y comparten un único mapeo de la tabla en lugar de tres copias |
| Claves prohibidas rechazadas en la fábrica | Segunda capa contra secretos: aunque alguien arme mal los valores, `AuditEntry.Create` falla y no se guarda nada |
| Migración vacía en cada módulo que escribe | Sin ella, EF Core 10 rechaza `Migrate()` por cambios pendientes en el modelo y la API no arranca   |

## 5. Paralelo con git

Registro real de `GET /admin/audit/{id}` (cambio de rol, contra PostgreSQL):

```json
{
  "id": "a420eb00-0509-400f-800c-dc97a095558d",
  "occurredAt": "2026-11-30T02:47:11.609412Z",
  "actorId": "6ef2a2df-570e-4f1a-912c-3a6ce924d8e0",
  "actorEmail": "admin.a4@wheelby.test",
  "actorRole": "Administrator",
  "action": "user.role-changed",
  "entityType": "User",
  "entityId": "a2b92857-3221-4f6e-b0ae-5c632313cb72",
  "oldValues": { "role": "Standard" },
  "newValues": { "role": "Administrator" }
}
```

Commit real de este repositorio (`git show --stat 830a160`):

```
commit 830a16059dbdb543d21e1c676371c7a90033c8e7
Author: apiolli
Date:   Sun Nov 29 22:35:17 2026 -0400

    RF-AUD-03: audita subida y borrado de documentos

 .../Documents.Application/Common/DocumentsAudit.cs |  59 ++++++++
 .../Documents.Application.csproj                   |   1 +
 .../DeleteDocument/DeleteDocumentCommandHandler.cs |   9 +-
 .../UploadDocument/UploadDocumentCommandHandler.cs |  10 +-
 .../DependencyInjection.cs                         |   5 +
 .../Persistence/DocumentsDbContext.cs              |   4 +
 .../20261130023446_AuditEntriesMapping.Designer.cs | 132 ++++++++++++++++++
 .../20261130023446_AuditEntriesMapping.cs          |  24 ++++
 .../Migrations/DocumentsDbContextModelSnapshot.cs  |  59 ++++++++
 .../Application/DeleteDocumentHandlerTests.cs      |   2 +-
 .../Application/DocumentAuditTests.cs              | 148 +++++++++++++++++++++
 .../Application/UploadDocumentHandlerTests.cs      |   4 +-
 .../Documents.Test/TestSupport/AuditJson.cs        |  16 +++
 .../TestSupport/RecordingAuditTrail.cs             |  11 ++
 14 files changed, 479 insertions(+), 5 deletions(-)
```

| Commit de git                             | Registro de auditoría                   | Qué tiene uno que el otro no                                                                                |
| ----------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Autor (`Author`)                          | `ActorId`, `ActorEmail`, `ActorRole`    | El registro guarda el rol del actor en ese momento; git distingue autor y committer                         |
| Mensaje                                   | `Action` (más el motivo en `NewValues`) | El mensaje es texto libre; la acción es un código estable y filtrable                                       |
| Fecha                                     | `OccurredAt` (UTC)                      | Git guarda la zona horaria del autor; el registro siempre está en UTC                                       |
| Hash del commit                           | `Id`                                    | El hash se calcula del contenido y encadena con el padre; el `Id` es un Guid sin relación con el anterior   |
| Diff                                      | `OldValues` → `NewValues`               | El diff muestra líneas de archivos; el registro guarda el estado relevante de una entidad                   |
| —                                         | `EntityType`, `EntityId`                | Git no conoce entidades, solo archivos y rutas                                                              |
| Commit padre, árbol completo              | —                                       | Git reconstruye cualquier versión; el historial no reconstruye la entidad completa                          |
| Se puede reescribir (`rebase`, `--force`) | Trigger que rechaza `UPDATE` y `DELETE` | Los commits de la Práctica 5 en `main` tienen otros hashes que los de la etiqueta por el "Rebase and merge" |

En el ejemplo: el commit `830a160` dice **qué archivos** cambiaron y cuántas líneas; el registro dice **qué entidad** cambió (`User` `a2b92857…`), su valor exacto antes y después (`Standard` → `Administrator`) y con qué rol actuó quien lo hizo (`Administrator`). Ninguno de los dos se puede reconstruir a partir del otro.

## 6. Evidencia de verificación

La verificación contra PostgreSQL se hizo en un proyecto de compose aparte, `docker compose -p wheelby-a4`, en el puerto 8081, solo con `postgres` y `api` y con un Administrador de prueba propio. Así no se tocaron los datos del proyecto principal ni se enviaron correos reales. Es el mismo `docker-compose.yml`; solo cambian el nombre del proyecto y sus volúmenes. Al terminar se borró con `down -v`.

**Pruebas** (`docker build --target test .`):

```
Passed!  - Failed:     0, Passed:    16, Skipped:     0, Total:    16 - AccessControl.Test.dll (net10.0)
Passed!  - Failed:     0, Passed:    48, Skipped:     0, Total:    48 - Documents.Test.dll (net10.0)
Passed!  - Failed:     0, Passed:    66, Skipped:     0, Total:    66 - Notifications.Test.dll (net10.0)
Passed!  - Failed:     0, Passed:   100, Skipped:     0, Total:   100 - Permissions.Test.dll (net10.0)
Passed!  - Failed:     0, Passed:    72, Skipped:     0, Total:    72 - Audit.Test.dll (net10.0)
Passed!  - Failed:     0, Passed:   195, Skipped:     0, Total:   195 - Wheelby.Test.dll (net10.0)
```

`dotnet build` en Debug y en Release: `0 Warning(s)`, `0 Error(s)`.

**Modelo sin cambios pendientes** (`dotnet ef migrations has-pending-model-changes`), en Audit, AccessControl, Permissions y Documents:

```
No changes have been made to the model since the last migration.
```

**Arranque limpio** (`down -v` y `up --build`): la API aplica primero Audit y luego los demás módulos, sin errores. Los `fail` del log son el aviso normal de EF al no existir todavía cada `__EFMigrationsHistory`:

```
Applying migration '20261130022721_AuditEntries'.
Applying migration '20261004020454_InitialQueuedEmails'.
...
```

Última migración aplicada en cada esquema:

```
 audit          | 20261130022721_AuditEntries
 access_control | 20261130023753_AuditEntriesMapping
 permissions    | 20261130023153_AuditEntriesMapping
 documents      | 20261130023446_AuditEntriesMapping
```

**Rutas por HTTP:**

```
GET /admin/audit/{id inexistente}: 404
como Estándar: 403
sin token: 401
?entityType=Vehicle → 400 entityType validation
?userId=abc → 400 userId validation
?from=01-12-2026 → 400 from validation
?from=2026-12-05&to=2026-12-01 → 400 from validation
?page=0 → 400 page validation
?pageSize=101 → 400 pageSize validation
POST /admin/audit: 405
DELETE /admin/audit/{id}: 405
aprobar otra vez (409, sin registro): 409
```

**Consulta SQL de secretos:**

```sql
SELECT count(*) FROM audit."AuditEntries"
WHERE "OldValues"::text ~* '(password|hash|token|"code")' OR "NewValues"::text ~* '(password|hash|token|"code")';
```

```
count: 0
```

**Trigger en psql:**

```
UPDATE: ERROR:  El historial de auditoría no se modifica ni se elimina.
CONTEXT:  PL/pgSQL function audit.reject_change() line 1 at RAISE
DELETE: ERROR:  El historial de auditoría no se modifica ni se elimina.
CONTEXT:  PL/pgSQL function audit.reject_change() line 1 at RAISE
TRUNCATE: ERROR:  El historial de auditoría no se modifica ni se elimina.
CONTEXT:  PL/pgSQL function audit.reject_change() line 1 at RAISE
filas: 11
```

**Actor sistema** (otro Administrador le quitó el rol al Administrador del `.env` y se reinició la API):

```
      Action       |               ActorId                |      ActorEmail      |   ActorRole   |         OldValues         |         NewValues
-------------------+--------------------------------------+----------------------+---------------+---------------------------+---------------------------
 user.role-changed | a2b92857-3221-4f6e-b0ae-5c632313cb72 | luis.a4@wheelby.test | Administrator | {"role": "Administrator"} | {"role": "Standard"}
 user.role-changed | 00000000-0000-0000-0000-000000000000 | sistema              | System        | {"role": "Standard"}      | {"role": "Administrator"}
```

**Persistencia** (`docker compose down` sin `-v`, luego `up`):

```
## Antes de down
 count
-------
    13
## Después de down (sin -v) y up
 count
-------
    13
```
