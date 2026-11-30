# Historial de auditoría (Asignación 4, Pieza 6 del Core)

Diseño del historial de auditoría y cómo verificar cada requisito `RF-AUD-*`. Los pasos para un revisor están en el README principal, sección [14. Auditoría](../../README.md#14-auditoría).

---

## 1. Piezas

| Pieza | Dónde | Qué hace |
|---|---|---|
| `AuditEntry` | `Audit.Contracts` | La entidad. Inmutable: propiedades `private init`, constructor privado para EF y una sola fábrica, `AuditEntry.Create`, que valida todos los campos (sección 3) |
| `IAuditTrail` | `Audit.Contracts` | Un único método, `Record(AuditRecord)`. Agrega la fila al `DbContext` del módulo y **no guarda** |
| `AuditRecord`, `AuditActor` | `Audit.Contracts` | Lo que un módulo pide registrar: acción, entidad, id, actor, valores anterior y nuevo (objetos) y `OccurredAt`. `AuditActor.System` = `00000000-0000-0000-0000-000000000000`, `sistema`, `System` |
| `AuditActions`, `AuditEntityTypes` | `Audit.Contracts` | Las constantes de las acciones y los tipos `User`, `PermissionRequest` y `Document` |
| `AuditModel.MapAuditEntries` | `Audit.Contracts` | El mapeo común: tabla `AuditEntries` en el esquema `audit`, valores en `jsonb`, largos e índices. Con `excludeFromMigrations: true` en los módulos que solo escriben |
| `DbContextAuditTrail<TContext>` | `Audit.Contracts` | La implementación de `IAuditTrail`, reutilizable: serializa los valores con `System.Text.Json` en camelCase y llama a `db.Set<AuditEntry>().Add(...)` |
| `AuditDbContext` y su migración | `Audit.Infrastructure` | Dueño del esquema `audit`: crea la tabla, los tres índices, la función y los dos triggers |
| `IAuditReadStore` / `AuditReadStore` | `Audit.Application` / `Audit.Infrastructure` | Solo lectura (`AsNoTracking`), con filtros, paginación y orden `OccurredAt DESC, Id` |
| `ListAuditEntriesQuery`, `GetAuditEntryQuery` | `Audit.Application` | La consulta y su validador (FluentValidation) |
| `MapAuditEndpoints` | `Audit.Infrastructure/Endpoints` | `GET /admin/audit` y `GET /admin/audit/{id}`, con `RequireAdministrator` sobre el grupo |
| `PermissionsAudit`, `DocumentsAudit`, `UserAudit` | `X.Application/Common` de cada módulo | Arman el `AuditRecord` de cada evento a partir de la entidad: un solo lugar por módulo decide qué valores se guardan |

Tabla `audit."AuditEntries"`:

| Columna | Tipo |
|---|---|
| `Id` | `uuid`, PK |
| `OccurredAt` | `timestamp with time zone` (UTC) |
| `ActorId` | `uuid` |
| `ActorEmail` | `varchar(320)` |
| `ActorRole` | `varchar(50)` |
| `Action` | `varchar(100)` |
| `EntityType` | `varchar(50)` |
| `EntityId` | `varchar(100)` |
| `OldValues`, `NewValues` | `jsonb`, nunca nulos |

Índices: `(OccurredAt DESC, Id)` para el listado, `(ActorId, OccurredAt)` para el filtro por usuario y `(EntityType, EntityId, OccurredAt)` para el historial de una entidad.

Migraciones nuevas (las existentes no se tocaron):

| Módulo | Migración | Qué hace |
|---|---|---|
| Audit | `AuditEntries` | Crea el esquema, la tabla, los índices, `audit.reject_change()` y los triggers `audit_entries_immutable` (`BEFORE UPDATE OR DELETE`, por fila) y `audit_entries_no_truncate` (`BEFORE TRUNCATE`). `Down` los quita en orden inverso |
| AccessControl, Permissions, Documents | `AuditEntriesMapping` | **Vacía a propósito.** Solo alinea el snapshot con el modelo, que ahora incluye `AuditEntry` excluida de migraciones. Sin ella, EF Core 10 rechaza `Migrate()` por cambios pendientes en el modelo y la API no arranca |

La API aplica la migración de Audit **antes** que las de los demás módulos (`Program.cs`): ellos escriben en una tabla que no crean.

## 2. Cómo se escribe: misma transacción

Cada handler que cambia algo:

1. hace las comprobaciones (404, 403, 409, 400): si falla alguna, sale **antes** de registrar;
2. aplica el cambio a la entidad;
3. llama a `auditTrail.Record(...)` con el estado anterior y el nuevo;
4. llama al `SaveChanges` de siempre, que guarda **la entidad y el registro juntos**.

Si `AuditEntry.Create` rechaza el registro (por ejemplo, una clave prohibida), lanza `InvalidAuditEntryException` antes del guardado: la operación falla entera con un 500 controlado por `GlobalExceptionHandler` y no queda nada a medias. `Record` nunca va dentro de un `try/catch` que lo silencie. En `UploadDocumentCommandHandler`, `Record` va **dentro** del `try` que compensa el archivo: si el registro o el guardado fallan, se borra el archivo y no queda ni fila ni registro.

**Un `IAuditTrail` por módulo, con clave.** Los tres módulos viven en el mismo contenedor de DI. Si cada uno registrara `IAuditTrail` sin más, el último registrado ganaría y, por ejemplo, Permissions agregaría su fila al `DbContext` de Documents, que nunca se guarda en esa petición: el registro se perdería sin error. Por eso cada módulo lo registra con `AddKeyedScoped<IAuditTrail>(clave, ...)` sobre **su** `DbContext` (`"access-control"`, `"permissions"`, `"documents"`) y sus handlers lo piden con `[FromKeyedServices(clave)]`.

## 3. Valores y secretos

- `OldValues` y `NewValues` son **siempre objetos JSON**: `AuditEntry.Create` rechaza `null`, arreglos, escalares y JSON inválido. Una creación usa `{ "state": "absent" }` como valor anterior.
- **Nunca** se guarda una contraseña, un hash, un código ni un token, en dos capas:
  1. los valores se arman a mano en `UserAudit` con el **estado** de la credencial (`credential`, `initiatedBy`, `completedBy`, `sessionsRevoked`, `resetCodePending`), nunca con `PasswordHash`, `PasswordResetToken` ni `ActivationToken`;
  2. `AuditEntry.Create` rechaza las claves `password`, `passwordHash`, `newPassword`, `currentPassword`, `code`, `token`, `tokenHash`, `hash` y `secret`, sin distinguir mayúsculas y a cualquier nivel de anidación.
- Las claves que solo contienen la palabra (`credential`, `resetCodePending`) son válidas: no guardan el secreto.

## 4. Decisiones

- **Una sola tabla, dueña Audit.** Una sola fuente del esquema; los demás módulos solo escriben. No hay claves foráneas entre esquemas: `EntityId` es texto y `ActorId` un Guid sin relación (RD-03).
- **RD-03.** Audit no conoce a nadie: `EntityType` es texto y los valores son JSON. Los módulos dependen de `Audit.Contracts`, nunca al revés. `Audit.Infrastructure` solo usa el nombre de la política de `AccessControl.Contracts`, como los demás módulos. Wheelby no se audita en esta asignación.
- **`AuditEntry` vive en `Audit.Contracts`** y no hay `Audit.Domain`: los módulos la agregan a su propio `DbContext` y solo pueden depender de `Audit.Contracts`.
- **Compromiso de diseño:** `Audit.Contracts` depende de `Microsoft.EntityFrameworkCore.Relational` (10.0.12, la versión del resto del repo) para ofrecer `AuditModel` y `DbContextAuditTrail`. La alternativa, repetir el mapeo en cada módulo, arriesgaba tres definiciones distintas de la misma tabla.
- **`OccurredAt` va en el `AuditRecord`.** Es el mismo `utcNow` que el handler usó para el cambio (RD-11), no una segunda lectura del reloj, que daría un instante unos microsegundos distinto. Por eso `AuditRecord` lleva un séptimo campo, `OccurredAt`, que no estaba en el diseño original.
- **El actor es una instantánea** (`ActorEmail`, `ActorRole`). En los flujos con sesión sale de `ICurrentUser`; en `reset-password`, que es anónimo, es el propio usuario.
- **Actor del sistema.** `EnsureAdministrator`, al restaurar el rol o el estado del Administrador del `.env`, registra `user.role-changed` y/o `user.enabled` con `AuditActor.System`. Crear al Administrador por primera vez no se audita: es la instalación, no un cambio.
- **Solo cambios reales.** Cambiar al mismo rol, desactivar a alguien ya desactivado o reactivar a alguien que no estaba desactivado no dejan registro.
- **`forgot-password` no se audita:** pedir el código no cambia la credencial. Sí se audita usarlo.
- **El flujo forzado deja dos registros:** `user.password-reset-forced` del Administrador y, cuando el usuario usa el código, `user.password-reset` del usuario. Así se ve quién inició cada paso. El segundo registro es el mismo que el del restablecimiento por cuenta propia: `{ resetCodePending: true }` → `{ credential: "reset", completedBy: "self", sessionsRevoked: true }`. No dice `initiatedBy` ni `credential: "set"`, porque `reset-password` no sabe quién inició el flujo ni si la contraseña anterior servía (tras un forzado, no servía); quién lo inició está en el registro del forzado.
- **Inmutable en dos capas:** sin rutas ni métodos de edición o borrado, y además un trigger en la base.
- **Rango de la consulta:** `from` y `to` son días `yyyy-MM-dd` **inclusivos**; internamente `[from 00:00, to + 1 día 00:00)` UTC. Es distinto de `/reports`, donde `to` es exclusivo, porque aquí se piensa en días («del 1 al 3») y allí en períodos encadenados.
- **`userId` = quien actuó**, como `git log --author`. Lo que le pasó a alguien se consulta con `entityType=User&entityId=<id>`, como `git log -- <archivo>`.
- **Filtros como texto.** Todos los parámetros llegan como `string?` y los valida FluentValidation, para responder 400 por campo con `code` = `validation` en lugar del 400 genérico de enlace de parámetros.

## 5. Verificación de cada criterio

| Criterio | Prueba automática | Verificación manual (README, sección 14) |
|---|---|---|
| **RF-AUD-01** Todo registro tiene actor, acción, entidad, fecha y valores anterior y nuevo | `Audit.Test/Domain/AuditEntryTests.cs`: `RF_AUD_01_crear_sin_*_es_rechazado` (fecha, fecha no UTC, actor, correo, rol, acción, tipo, id, valor anterior y nuevo), `RF_AUD_01_crear_con_el_actor_del_sistema_es_valido` | 14.1: cada registro de `GET /admin/audit` trae los diez campos |
| **RF-AUD-02** Aprobar y rechazar una solicitud | `Permissions.Test/Application/PermissionRequestAuditTests.cs`: `RF_AUD_02_aprobar_registra_actor_y_estado_anterior_y_nuevo`, `RF_AUD_02_rechazar_registra_el_motivo_en_el_valor_nuevo`, y que resolver la propia o rechazar sin motivo no deja registro | 14.3, paso 1 |
| **RF-AUD-03** Subir y eliminar un documento | `Documents.Test/Application/DocumentAuditTests.cs`: `RF_AUD_03_subir_registra_el_documento_con_estado_anterior_absent`, `RF_AUD_03_eliminar_registra_active_a_deleted`, `RF_AUD_03_si_el_guardado_falla_no_queda_registro_ni_archivo` | 14.3, paso 2 |
| **RF-AUD-04** Rol y estado de usuarios | `AccessControl.Test/Application/UserRoleAndStatusAuditTests.cs`: `RF_AUD_04_cambiar_rol_registra_rol_anterior_y_nuevo`, `RF_AUD_04_desactivar_registra_estado_anterior_y_nuevo`, `RF_AUD_04_reactivar_registra_estado_anterior_y_nuevo`, los casos sin cambio real y `RF_AUD_04_restaurar_al_administrador_del_env_registra_al_actor_sistema` | 14.3, pasos 3, 4 y 8 |
| **RF-AUD-05** Restablecimiento y cambio de contraseña, sin secretos | `AccessControl.Test/Application/PasswordAuditTests.cs`: `RF_AUD_05_restablecer_con_codigo_registra_que_lo_completo_el_usuario`, `RF_AUD_05_restablecimiento_forzado_registra_que_lo_inicio_el_administrador`, `RF_AUD_05_cambiar_contrasena_registra_initiated_by_self`, `RF_AUD_05_flujo_forzado_deja_un_registro_del_administrador_y_otro_del_usuario`, `RF_AUD_05_el_flujo_forzado_deja_dos_registros_sin_contradecirse`; cada una comprueba que ningún campo contiene la contraseña, el código, el hash ni el hash del código. `Audit.Test`: `RF_AUD_05_valores_con_clave_prohibida_son_rechazados` | 14.3, pasos 5 a 7, y la consulta SQL de 14.5 (debe dar 0) |
| **RF-AUD-06** Nadie modifica ni borra el historial | `Audit.Test/Infrastructure/AuditEndpointRouteTests.cs`: `RF_AUD_06_ninguna_operacion_expuesta_modifica_o_borra_el_historial` (todos los módulos mapeados). `Audit.Test/Domain/AuditImmutabilityTests.cs`: `RF_AUD_06_el_historial_no_tiene_metodos_de_edicion_ni_de_borrado` y las de setters, métodos y constructores de `AuditEntry` | 14.6: `POST`/`DELETE` dan 405 y `UPDATE`, `DELETE` y `TRUNCATE` fallan en `psql` con el mensaje del trigger |
| **RF-AUD-07** Solo el Administrador consulta, con filtros | `AuditEndpointRouteTests`: `RF_AUD_07_estandar_no_consulta_el_historial` y `RF_AUD_07_administrador_consulta_el_historial` (evalúan la política real de `AddAccessControl` con un usuario de cada rol) y `RF_AUD_07_rutas_del_historial_exigen_la_politica_de_administrador`; `Audit.Test/Application/ListAuditEntriesTests.cs`: `RF_AUD_07_filtra_por_usuario`, `RF_AUD_07_filtra_por_entidad_y_id`, `RF_AUD_07_rango_incluye_el_ultimo_dia_completo`, `RF_AUD_07_rango_de_un_solo_dia`, `RF_AUD_07_registro_un_tick_despues_del_ultimo_dia_no_entra`, filtros combinados, valores como objetos y 404 | 14.4: 200 con cada filtro, 403 como Estándar, 401 sin token |
| **RD-07** Filtros inválidos | `Audit.Test/Application/ListAuditEntriesValidatorTests.cs`: `RD_07_filtros_invalidos_responden_400` | 14.4: los seis ejemplos dan 400 con el error en su campo |
| **Persistencia** | — | 14.7: `down` sin `-v` y `up` conservan el historial |

**Lo que InMemory no prueba:** el trigger, la migración de cada módulo y el SQL de los filtros contra PostgreSQL. Se verifican a mano con los pasos de la sección 14 del README.

**Límite de las pruebas de AccessControl:** EF InMemory no puede materializar `User`, porque sus `OneTimeToken` son propiedades complejas anulables. Por eso `AccessControl.Test` guarda los usuarios en un repositorio en memoria cuyo `SaveChangesAsync` es el del `AccessControlDbContext` real: las sesiones y los `AuditEntry` sí pasan por ese `DbContext` y su `SaveChanges`, como en producción.

## 6. Consultas de apoyo

```sql
-- Lo último que pasó
SELECT "OccurredAt", "ActorEmail", "ActorRole", "Action", "EntityType", "EntityId", "OldValues", "NewValues"
FROM audit."AuditEntries" ORDER BY "OccurredAt" DESC LIMIT 20;

-- Historial de una entidad
SELECT "OccurredAt", "ActorEmail", "Action", "OldValues", "NewValues"
FROM audit."AuditEntries" WHERE "EntityType" = 'User' AND "EntityId" = '<id>' ORDER BY "OccurredAt";

-- Ningún secreto: debe dar 0
SELECT count(*) FROM audit."AuditEntries"
WHERE "OldValues"::text ~* '(password|hash|token|"code")' OR "NewValues"::text ~* '(password|hash|token|"code")';

-- Los triggers
SELECT tgname FROM pg_trigger WHERE tgrelid = 'audit."AuditEntries"'::regclass AND NOT tgisinternal;
```
