# Bitácora — Asignación 3: auditoría y correcciones de la Práctica 5

Programación III · ITLA · 2026-C-3 · Wheelby

## 1. Encabezado

| Dato | Valor |
|---|---|
| Punto auditado | `main` en `2bfb895` (RD-12: prepara el frontend de notificaciones), 26/11/2026 |
| Fecha de la auditoría | 29/11/2026 |
| Ramas de trabajo | `feature/asignacion-3`, creada desde `2bfb895`; `feature/asignacion-3-ajustes`, creada desde `d04e71c` para separar las pruebas de borde |
| Entorno | Windows 11 + Docker Desktop, .NET SDK 10.0.401, Git Bash y PowerShell |
| Quién ejecutó | El agente (Claude Code), por encargo del estudiante |
| Pruebas antes de tocar nada | **387** en verde: Documents 44, Notifications 61, Permissions 93, Wheelby 189 (el README decía 386 con Notifications 60: estaba desactualizado en una) |
| Pruebas después | **401** en verde: Documents 44, Notifications 66, Permissions 96, Wheelby 195. 0 warnings en Debug y en Release |

**Cómo se ejecutó.** `docker compose down -v` y `docker compose up --build` con los valores de `.env.example` (Admin A = `admin@example.com`, SMTP `smtp.example.com`, que no existe). El `.env` del estudiante no se leyó ni se modificó: el agente lo sustituyó con un archivo de override de compose **fuera del repositorio** que carga `.env.example` en los dos servicios. Es equivalente al paso `cp .env.example .env` de la tarea. Usuarios: Admin A, **Ana** (`ana@example.com`, anfitriona) y **Beto** (`beto@example.com`, inquilino), registrados y activados leyendo el enlace de la cola. Para H2, usuarios nuevos `nuevoN@example.com`.

Cada reproducción se hizo por HTTP con `curl` desde Git Bash, con SQL de apoyo sobre PostgreSQL real (`docker compose exec postgres psql`). Las salidas están recortadas; los tokens no se muestran.

## 2. Tabla resumen

| H# | Título | Gravedad | Requisito o criterio incumplido | Estado | Commit |
|---|---|---|---|---|---|
| H1 | Un motivo de rechazo largo hace perder la notificación al solicitante | Alta | RF-NOT-02, CA-NOT-02.2, RF-NOT-06, RD-07 | Corregido | `888dcec` |
| H2 | Guardar la preferencia dos veces a la vez da 500 | Media | RD-07, RF-NOT-07 (CA-NOT-07.1) | Corregido | `b73da84` |
| H3 | El reporte de ingresos asigna toda la reserva al mes en que empieza | Media | RF-REP-02, RF-REP-05; también el criterio CA-REP-02.1 | Corregido | `c3b7f15` |
| H4 | Sin otro Administrador activo, la solicitud queda huérfana en silencio | Baja | Caso no previsto (CA-NOT-01.1) | Declarado, sin corregir | — |
| H5 | Un motivo de cancelación de reserva largo da 500 | Media | RD-07, RD-08 | Corregido | `f11d17e` |

H5 no estaba en la lista de candidatos: salió al revisar si H1 se repite. Una observación de gravedad menor (400 sin cuerpo `problem+json` ante un parámetro de consulta mal formado) quedó en la sección 4, porque cumple lo que se pidió: «400 controlado, nunca 500».

---

## 3. Hallazgos

### H1 · Un motivo de rechazo largo hace perder la notificación al solicitante · Alta

**Qué se pidió**

- CA-NOT-02.2: «Ana tiene exactamente una notificación de tipo `permission.request-rejected`, que dice que fue **rechazada** e incluye el texto exacto del motivo. El correo encolado para Ana también incluye el motivo.»
- `docs/practica-5/tarea-agente.md` §2.3, fila «Rechazar»: «`RejectPermissionRequestCommandHandler`, después de guardar | Solicitante | `permission.request-rejected` | "rechazada", `permissionCode` y el **motivo**».

**Qué entregó el agente.** `PermissionRequest.Reject` aceptaba un motivo de cualquier largo (sin validador ni límite en el dominio; la columna es `text`). `PermissionRequestNotifier.RequestRejectedAsync` armaba `"...Motivo: {motivo}"` y `Notification.Create` rechaza mensajes de más de 4000 caracteres con `InvalidNotificationDataException`. `SafelyAsync` capturaba la excepción y solo la escribía en el log: la API respondía 204, la solicitud quedaba `Rejected` y Ana no recibía ni la notificación ni el correo. Se introdujo en `b70ac46` (RF-NOT-06: agrega motor de notificaciones) y `f71576c` (RF-NOT-02: notifica resolucion al solicitante).

**Cómo se detectó** (antes, en `2bfb895`)

```text
$ # Motivo corto (control)
POST /admin/permissions/requests/<id>/reject {"reason":"No corresponde al perfil del usuario"} -> 204
GET /notifications?read=false (Ana):
"type":"permission.request-rejected"
"referenceId":"d2db00c0-84ac-47cc-bc66-0954c7ae249c"

$ # Motivo de 4000 caracteres
solicitud fc182701-dba8-47a9-a5de-db81e2dbbf84
POST /admin/permissions/requests/<id>/reject {"reason":"x...x" (4000)} -> 204
BD: Status|length(RejectionReason) = Rejected|4000
$ SELECT "Type", count(*) FROM notifications."Notifications" WHERE "ReferenceId"=<id 4000> GROUP BY 1
permission.request-created|1        <- solo la de Admin A al crear; ninguna permission.request-rejected para Ana
GET /notifications?read=false (Ana): solo la del motivo corto, "unreadCount":1
$ docker compose logs api | grep -i "Could not notify about permission request" -A1
      Could not notify about permission request fc182701-... (Rejected).
      Notifications.Domain.Inbox.Exceptions.InvalidNotificationDataException: El mensaje es obligatorio y tiene como máximo 4000 caracteres.
```

**Revisión de si se repite** (todo texto libre que viaja al motor): `FullName` tiene tope de 100, `PermissionCode` de 100, marca y modelo de 60, el motivo de `/reject` de reserva de 500 (validador). El motivo de `/cancel` de reserva **no** tenía validación: es el hallazgo nuevo **H5**.

**Por qué pasó.** Criterio incompleto: CA-NOT-02.2 no pedía entradas fuera de rango ni fijaba un largo máximo del motivo, y la prueba de la Práctica 5 solo usó motivos cortos. Además, el destino (el motor) descartaba en lugar de recortar.

**Corrección.** La hizo el agente. Instrucción exacta del estudiante (tarea de la Asignación 3, H1, «Corrección esperada»):

> 1. **Límite en el origen:** el motivo de rechazo de permisos tiene como máximo **500** caracteres, igual que el de reservas, y se valida **en el dominio** (`PermissionRequest`, no en el validador). Así se respeta el orden 404 → 403 → 409 → 400 que exige el comentario del handler. Excederlo da 400 y la solicitud sigue `Pending`. **No toques `PermissionRequestStateMachine.cs`** (`AGENTS.md` §2.3): pon la regla en `PermissionRequest.TransitionTo` o en `Reject`.
> 2. **Defensa en el motor:** `PublishNotificationCommandHandler` recorta título y mensaje a sus máximos (terminando en `…`) en lugar de lanzar, tanto en la notificación como en el correo. Así un texto largo no hace perder el aviso.

Commit `888dcec` `RF-NOT-02: H1 limita motivo y no pierde avisos`:

- `PermissionRequest.RejectionReasonMaxLength = 500`, validado en `TransitionTo` **después** de la máquina de estados, con `InvalidPermissionRequestDataException` (400). `PermissionRequestStateMachine.cs` no cambió.
- `PublishNotificationCommandHandler.Fit` recorta el título a 200 y el mensaje a 4000 terminando en `…`; el correo usa los textos ya recortados.
- Pruebas nuevas: `Permissions.Test/Domain/RejectionReasonLengthTests.cs` y `Notifications.Test/Application/LongTextNotificationTests.cs`.
- Documentación: README §4 (tabla de rutas) y §12.2 paso 5, `docs/notificaciones/README.md` §3 y §6.

Falla → pasa (sección 4 de la tarea). En las cuatro correcciones, las pruebas de regresión se copian **tal como están en la etiqueta** (`a26b57c`) sobre el commit anterior a la corrección. El filtro `~H#` solo selecciona pruebas de regresión: las de borde no llevan `H#` en el nombre (ver «Pruebas de borde» al final de la sección 3).

```text
$ git switch --detach 888dcec~1 && git checkout a26b57c -- <pruebas del hallazgo>
$ dotnet test --filter "FullyQualifiedName~H1"
Failed RF_NOT_02_H1_rechazar_con_motivo_de_mas_de_500_es_rechazado_y_sigue_pending      (Permissions.Test: 1 de 1 en rojo)
Failed RF_NOT_06_H1_mensaje_mas_largo_que_el_maximo_no_pierde_la_notificacion          (Notifications.Test: 2 de 2 en rojo)
Failed RF_NOT_06_H1_titulo_mas_largo_que_el_maximo_se_recorta_en_bandeja_y_correo
$ git switch main   (etiqueta asignacion-3)
Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1   (Permissions.Test)
Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2   (Notifications.Test)
```

Después, por HTTP contra PostgreSQL:

```text
$ # Motivo de 501
{"title":"Bad Request","status":400,"detail":"El motivo del rechazo no puede exceder los 500 caracteres.","traceId":"00-544f…-00","code":"bad-request"} [HTTP 400]
BD: Pending|t                        <- sigue Pending y RejectionReason es null
$ # Motivo de 500 sobre la misma solicitud
reject -> 204
notificacion: permission.request-rejected|t|t     <- tipo, motivo completo en Message, con correo
correo con el motivo: 1
$ # Rechazar otra vez con 501 (ya Rejected)
reject -> 409                        <- 409 antes que 400
```

**Qué cambias.** CA-NOT-02.4 en los criterios y la trampa «Todo texto libre que viaja a otro módulo…» en `AGENTS.md` §8. Commit `0cbfa21`.

---

### H2 · Guardar la preferencia dos veces a la vez da 500 · Media

**Qué se pidió**

- CA-NOT-07.1: «Con `PUT /notifications/preferences` y `{ "emailEnabled": false }` recibe 204, y la siguiente consulta devuelve `false`.»
- `tarea-agente.md` §2.1, fila `GetMyPreferences` / `UpdateMyPreferences`: «Query / Command | Sobre `NotificationPreference` del usuario actual.»

**Qué entregó el agente.** `UpdateMyPreferencesCommandHandler` lee la preferencia y, si no existe, la inserta. Dos peticiones simultáneas de un usuario sin fila leen `null` las dos e insertan las dos; PostgreSQL rechaza la segunda por la clave primaria `UserId` (23505). `NotificationsUnitOfWork` no traducía `DbUpdateException` (a diferencia de `PermissionsUnitOfWork` y `WheelbyUnitOfWork`), así que llegaba a `GlobalExceptionHandler` como 500 `internal`. Se introdujo en `c205b82` (RF-NOT-07: agrega preferencia de canal de correo); la unidad de trabajo, en `653f631`.

**Cómo se detectó.** Se reprodujo con el **primer** usuario nuevo; de cinco usuarios, apareció en dos:

```text
$ usuario nuevo1: filas previas en NotificationPreferences = 0
$ 10 x PUT /notifications/preferences {"emailEnabled":false} en paralelo
      8 204
      2 500
$ usuario nuevo2: …  10 204
$ usuario nuevo3: …   9 204, 1 500
$ usuario nuevo4: …  10 204
$ usuario nuevo5: …  10 204
$ docker compose logs api | grep -E "23505|Unhandled exception" | tail -3
      Unhandled exception. TraceId: 00-bdb8dd7b64a61df805add21c0877706a-c75f5d7b09caa99d-00
       ---> Npgsql.PostgresException (0x80004005): 23505: duplicate key value violates unique constraint "PK_NotificationPreferences"
```

**Revisión de si se repite.** En Notifications no hay otro «leer y, si no hay, insertar» por clave natural: `PublishNotification` y `EnqueueEmail` insertan filas con un `Guid` nuevo, y `MarkNotificationAsRead` y el procesador de la cola solo actualizan. Con la traducción en la unidad de trabajo, un 23505 en cualquier guardado del módulo que pase por ella es 409, no 500.

**Por qué pasó.** Instrucción incompleta (no pedía concurrencia ni la traducción de errores en la unidad de trabajo nueva) y revisión insuficiente (no se comparó `NotificationsUnitOfWork` con las de los otros módulos).

**Corrección.** La hizo el agente. Instrucción exacta del estudiante (H2, «Corrección esperada»):

> 1. `NotificationsUnitOfWork` traduce la violación de unicidad (23505) a `ConflictException`, como los otros módulos. Antes de lanzarla limpia el `ChangeTracker`, para que un reintento no vuelva a insertar lo mismo.
> 2. El handler, ante `ConflictException` en el camino de inserción, relee la preferencia, la actualiza y guarda **una** vez más. Si vuelve a fallar, responde 409 controlado, nunca 500.

Commit `b73da84` `RD-07: H2 evita error 500 al guardar preferencia`: los dos puntos tal cual, más `Notifications.Test/Application/ConcurrentPreferenceTests.cs` (dobles a mano: un repositorio que devuelve `null` la primera vez y la fila existente la segunda, y una unidad de trabajo cuyos primeros guardados lanzan `ConflictException`). Documentación: README §12.5 paso 2 y `docs/notificaciones/README.md` §3 y §6.

Falla → pasa:

```text
$ git switch --detach b73da84~1 && git checkout a26b57c -- <pruebas del hallazgo>
$ dotnet test --filter "FullyQualifiedName~H2"
Failed RF_NOT_07_H2_insercion_concurrente_de_la_preferencia_se_resuelve_sin_error
Failed RF_NOT_07_H2_si_el_reintento_vuelve_a_fallar_responde_409_controlado
Failed!  - Failed:     2, Passed:     0, Skipped:     0, Total:     2
$ git switch main   (etiqueta asignacion-3)
Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2
```

La traducción de 23505 no se prueba con InMemory. Verificación a mano contra PostgreSQL, con la imagen nueva:

```text
$ nuevo11 … nuevo15: 10 x PUT /notifications/preferences {"emailEnabled":false} en paralelo
     10 204        (los cinco usuarios)
  filas: 1|t       (una sola fila por usuario, con EmailEnabled = false)
$ docker compose logs api --since 5m | grep -cE "Unhandled exception"
0
$ docker compose logs api --since 5m | grep -c "23505"   <- choques reales, resueltos por el reintento
4
```

**Qué cambias.** CA-NOT-07.4 en los criterios y la trampa «Toda unidad de trabajo traduce 23505…» en `AGENTS.md` §8. Commit `0cbfa21`.

---

### H3 · El reporte de ingresos asigna toda la reserva al mes en que empieza · Media

**Qué se pidió**

- CA-REP-02.1: «Solo cuentan las reservas en estado `Confirmed`, `InProgress` o `Completed` cuya `StartDate` está en `[from, to)`» y «`days` (suma de `Days`)».
- `tarea-agente.md` §2.5: «Filtro: `Status ∈ [Confirmed, InProgress, Completed]` (arreglo) y `StartDate` en el rango» y «Por `VehicleId`: `count`, `sum(Days)`, `sum(TotalAmount)`».
- La pregunta de RF-REP-02: «¿cuánto generó cada vehículo y cuántos días estuvo alquilado **en un período**?».

**Qué entregó el agente.** Exactamente lo que decía el criterio: `VehicleRevenueReportStore` filtraba por `StartDate` en el rango y sumaba `Days` y `TotalAmount` completos. Commit `fccc46c` (RF-REP-02: agrega reporte de ingresos por vehiculo). Es un hallazgo **sobre el criterio**: el agente cumplió un criterio que respondía mal la pregunta del dominio.

**Cómo se detectó** (vehículo de 2500 DOP por día; reserva del 30/03 10:00Z al 04/04 10:00Z, confirmada)

```text
BD: Confirmed|5|12500.00
$ GET /reports/vehicle-revenue?from=2030-04-01&to=2030-05-01 (anfitrion)
{"from":"2030-04-01","to":"2030-05-01","scope":"own","currency":"DOP","totals":{"reservations":0,"days":0,"totalAmount":0},"rows":[]}
$ GET /reports/vehicle-revenue?from=2030-03-01&to=2030-04-01 (anfitrion)
{…,"totals":{"reservations":1,"days":5,"totalAmount":12500.00},"rows":[{…,"reservations":1,"days":5,"totalAmount":12500.00,"averageAmount":12500.00}]}
```

**Revisión de si se repite.** El reporte de permisos cuenta solicitudes por `CreatedAt`, que es un instante y no un período: no aplica.

**Por qué pasó.** Criterio incorrecto: la regla «por `StartDate`» no respondía la pregunta del dominio, y las pruebas de la Práctica 5 solo usaron reservas dentro de un mes.

**Corrección.** La hizo el agente. Instrucción exacta del estudiante (H3, «Corrección esperada (prorrateo por solape)»):

> - Entran las reservas válidas (`Confirmed`, `InProgress`, `Completed`) que **se solapan** con el rango: `StartDate < to && EndDate > from`.
> - Para cada una, `solape = min(EndDate, to) − max(StartDate, from)` y `duración = EndDate − StartDate`.
> - Por vehículo: `reservations` = cuántas reservas se solapan; `days` = Σ solape / 24 h, **decimal**, redondeado a 2 al final; `totalAmount` = Σ `TotalAmount × solape / duración`, redondeado a 2 al final; `averageAmount = totalAmount / reservations`.
> - **La agregación sigue en PostgreSQL** (RF-REP-03): LINQ con `GroupBy` y `Sum`, usando `CASE` para el min/max y la resta de fechas con `.TotalMilliseconds`, que Npgsql traduce a `date_part('epoch', …)`. […] Verifícalo con el SQL del log de EF contra PostgreSQL real.
> - **Contrato:** `days` pasa de `int` a `decimal` en `VehicleRevenueGroup`, `VehicleRevenueRow` y `VehicleRevenueTotals`.

Commit `c3b7f15` `RF-REP-02: H3 prorratea ingresos por solape`. Una desviación, justificada: en lugar de `.TotalMilliseconds` se usa **`.TotalSeconds`**. Con milisegundos, el SQL del log mostró que EF castea el valor a `numeric(14,2)` (el tipo de `TotalAmount`): una reserva de más de unos 31 años desbordaría el cast y daría 500. En segundos el tope es de unos 31 000 años, y `date_part('epoch', …)` ya devuelve segundos sin multiplicar. Los valores del ejemplo no cambian.

SQL real del log de EF contra PostgreSQL (la agregación es de la base; a memoria llega una fila por vehículo):

```sql
SELECT r."VehicleId", v."Brand", v."Model", v."Plate", count(*)::int AS "Reservations", COALESCE(sum(date_part('epoch', CASE
    WHEN r."EndDate" < @endUtc THEN r."EndDate"
    ELSE @endUtc
END - CASE
    WHEN r."StartDate" > @startUtc THEN r."StartDate"
    ELSE @startUtc
END)), 0.0) AS "OverlapSeconds", COALESCE(sum((r."TotalAmount" * date_part('epoch', CASE … END - CASE … END)::numeric(14,2))
  / date_part('epoch', r."EndDate" - r."StartDate")::numeric(14,2)), 0.0) AS "TotalAmount"
FROM wheelby."Reservations" AS r
INNER JOIN wheelby."Vehicles" AS v ON r."VehicleId" = v."Id"
WHERE r."Status" = ANY (@statuses) AND r."StartDate" < @endUtc AND r."EndDate" > @startUtc
GROUP BY r."VehicleId", v."Brand", v."Model", v."Plate"
```

**Pruebas previas.** Ninguna prueba de la Práctica 5 del reporte (`RF_REP_02_*`, `RF_REP_03_*`, `RF_REP_04_*`, `RF_REP_05_*`) dejó de compilar ni de pasar: sus reservas no cruzan de mes y `Assert.Equal(4, fila.Days)` compila contra `decimal`. **No se adaptó ninguna**, así que no hizo falta el permiso del estudiante.

Falla → pasa:

```text
$ git switch --detach c3b7f15~1 && git checkout a26b57c -- <pruebas del hallazgo>
$ dotnet test --filter "FullyQualifiedName~H3"
Failed RF_REP_02_H3_reserva_que_cruza_meses_reparte_dias_y_monto_por_solape
Failed RF_REP_05_H3_reserva_que_empieza_antes_del_rango_se_incluye_por_su_parte
(2 de 2 en rojo)
$ git switch main   (etiqueta asignacion-3)
Passed!  - Failed:     0, Passed:     2, Skipped:     0, Total:     2
```

Después, por HTTP contra PostgreSQL:

```text
$ GET /reports/vehicle-revenue?from=2030-04-01&to=2030-05-01 (anfitrion)
{…,"totals":{"reservations":1,"days":3.42,"totalAmount":8541.67},"rows":[{…,"reservations":1,"days":3.42,"totalAmount":8541.67,"averageAmount":8541.67}]}
$ GET /reports/vehicle-revenue?from=2030-03-01&to=2030-04-01 (anfitrion)
{…,"totals":{"reservations":1,"days":1.58,"totalAmount":3958.33},"rows":[{…,"days":1.58,"totalAmount":3958.33,"averageAmount":3958.33}]}
$ GET /reports/vehicle-revenue?from=0001-01-01&to=9999-12-31 (Admin A)
{…,"totals":{"reservations":1,"days":5,"totalAmount":12500.00},…} [HTTP 200]
$ # SQL de comparación del README §13.2 paso 6, con los dos rangos
0d2e62a2-…|1|1.58|3958.33
0d2e62a2-…|1|3.42|8541.67
```

Documentación: README §13 (tabla de rutas) y §13.2 (regla del solape, `days` decimal, el ejemplo que cruza de mes y el SQL de comparación nuevo), y `docs/wheelby/README.md`. El frontend todavía no consume este reporte, así que el cambio de `days` a decimal no lo afecta.

**Qué cambias.** CA-REP-02.1 reescrito, CA-REP-05.2 nuevo, la excepción de §2.3 y la trampa «Un reporte por período reparte por solape…» en `AGENTS.md`. Commit `0cbfa21`.

---

### H4 · Sin otro Administrador activo, la solicitud queda huérfana en silencio · Baja · declarado sin corregir

**Qué se pidió.** CA-NOT-01.1: «Admin A y Admin B tienen, cada uno, **exactamente una** notificación nueva sin leer de tipo `permission.request-created`». El criterio supone que siempre hay otro Administrador activo.

**Qué entregó el agente.** `PublishToAdministratorsAsync` recibe la lista de Administradores activos sin el solicitante; si queda vacía, no hace nada y no escribe en el log (`767a88f`, RF-NOT-01).

**Cómo se detectó** (base nueva, `docker compose down -v`, Admin A único Administrador)

```text
$ psql: Administradores activos
admin@example.com|Administrator
$ curl -X POST /permissions/requests (token Admin A) {"permissionCode":"core.demo-action"}
{"id":"bd7500ac-57df-4a5e-889c-fbce3aedc098"}
HTTP 201
$ SELECT count(*) FROM notifications."Notifications"
0
$ docker compose logs api   (después de la solicitud)
(ninguna línea sobre la notificación: solo los mensajes de arranque)
```

Nadie puede resolver esa solicitud: RF-GP-07 impide resolver la propia.

**Por qué pasó.** Criterio ausente: CA-NOT-01.1 suponía que siempre hay otro Administrador activo y ningún criterio cubría el caso sin destinatarios.

**Por qué no se corrige.** Es un caso de operación (que exista un segundo Administrador), no una regla que el código viole, y no afecta a ningún Estándar. Mejora propuesta: un `LogWarning` en `PublishToAdministratorsAsync` cuando no quedan destinatarios.

**Corrección.** Ninguna: queda declarado sin corregir, como permite la asignación para un hallazgo de gravedad baja (motivo en «Por qué no se corrige»). No hubo instrucción al agente ni commit de código para este hallazgo.

**Qué cambias.** CA-NOT-01.4 en los criterios, como caso conocido. Commit `0cbfa21`.

---

### H5 · Un motivo de cancelación de reserva largo da 500 · Media · hallazgo nuevo

**Qué se pidió.** Al delegar la Práctica 5, el motivo de cancelación pasó a viajar al motor de notificaciones:

- CA-NOT-03.2, fila «`Pending → Cancelled` o `Confirmed → Cancelled` | Anfitrión | Inquilino, **con el motivo** | `reservation.cancelled`».
- `tarea-agente.md` §2.3, fila «Transiciones de reserva»: «Vehículo, fechas, nuevo estado y **motivo si hay**».
- RD-07: «Se validan todas las entradas […] Rechazo controlado, nunca excepción sin manejar».

Ningún criterio fijaba el largo máximo de ese motivo ni pedía probarlo con uno largo. La tarea de la Asignación 3, en «Revisa si se repite» de H1, daba por cubiertos los motivos de reserva («tope de 500 (`Reservation.CancellationReasonMaxLength`), no se repite»).

**Qué entregó el agente.** El tope de 500 existe en la columna y en el validador de `/reject`, pero **no** en `/cancel`: `CancelReservationCommandValidator` solo valida el `Id` y `Reservation.TransitionTo` no comprueba el largo. Es anterior a la Práctica 5 (`16e8843`, RF-NEG-02: agrega cancelar reserva), pero desde la Práctica 5 ese motivo también viaja al motor (`reservation.cancelled`).

**Cómo se detectó**

```text
$ POST /reservations/<r>/cancel {"reason":"y...y" (600)} (token inquilino)
{"title":"Internal Server Error","status":500,"detail":"Ocurrió un error interno del servidor.","traceId":"00-457a…-00","code":"internal"}
HTTP 500
BD: Pending|
$ docker compose logs api | grep 22001
       ---> Npgsql.PostgresException (0x80004005): 22001: value too long for type character varying(500)
```

**Por qué pasó.** Criterio ausente y revisión insuficiente. El tope se puso en la columna y en un validador por ruta, no en el dominio, y la segunda ruta que escribe el mismo campo no lo copió. La revisión de H1 lo dio por cubierto sin ejecutarlo.

**Corrección.** La hizo el agente, siguiendo la misma regla que el estudiante fijó para H1 («se valida **en el dominio** […] Así se respeta el orden 404 → 403 → 409 → 400 […] **No toques** [la máquina de estados]»). Commit `f11d17e` `RD-07: H5 limita motivo de cancelacion de reserva`: `Reservation.TransitionTo` valida el tope **después** de `ReservationStateMachine.Validate` con `InvalidReservationDataException` (400, `reservation.invalid-data`). Sirve a `/cancel` y a `/reject`. `ReservationStateMachine.cs` no cambió. Pruebas en `Wheelby.Test/Domain/CancellationReasonLengthTests.cs`; documentación en `docs/wheelby/README.md`.

Falla → pasa:

```text
$ git switch --detach f11d17e~1 && git checkout a26b57c -- <pruebas del hallazgo>
$ dotnet test --filter "FullyQualifiedName~H5"
Failed RD_07_H5_cancelar_con_motivo_de_mas_de_500_es_rechazado_y_no_cambia
(1 de 1 en rojo)
$ git switch main   (etiqueta asignacion-3)
Passed!  - Failed:     0, Passed:     1, Skipped:     0, Total:     1
```

Después, por HTTP:

```text
$ POST /reservations/<r>/cancel {"reason":"y...y" (600)}
{"title":"Bad Request","status":400,"detail":"El motivo no puede exceder los 500 caracteres.","traceId":"00-d717…-00","code":"reservation.invalid-data"} [HTTP 400]
BD: Pending
cancel con 500 -> 204
BD: Cancelled|500 ; aviso al anfitrion: reservation.cancelled
```

**Qué cambias.**

- En los criterios, **CA-NOT-03.3** (commit `fee6f98`): un motivo de 501 caracteres en `/cancel` da 400 `reservation.invalid-data` y la reserva no cambia; con 500, 204 y la otra parte recibe el aviso con el motivo completo; una reserva terminal responde 409 aunque el motivo sea largo.
- En `AGENTS.md` §8, la trampa «Todo texto libre que viaja a otro módulo tiene un largo máximo validado en su dominio de origen, menor o igual que el del destino. El destino recorta, nunca descarta. (H1 y H5 de la Asignación 3.)» (commit `0cbfa21`).

---

### Pruebas de borde (no son de regresión)

Cada corrección trae, además de sus pruebas de regresión, pruebas de **borde** que protegen que la corrección no apriete de más. Por diseño pasan también antes de la corrección, así que **no** llevan `H#` en el nombre y su comentario lo dice:

| Corrección | Prueba de borde | Qué protege |
|---|---|---|
| H1 | `RF_NOT_02_rechazar_con_motivo_de_500_se_acepta` | 500 caracteres siguen aceptándose |
| H1 | `RF_NOT_02_motivo_largo_sobre_una_resuelta_prioriza_409` | El largo se valida después de la máquina: 409 antes que 400 |
| H1 | `RF_NOT_06_mensaje_de_exactamente_el_maximo_no_cambia` | 4000 caracteres no se recortan |
| H3 | `RF_REP_05_reserva_que_termina_justo_en_from_no_se_incluye` | `EndDate == from` no se solapa |
| H5 | `RD_07_cancelar_con_motivo_de_500_se_acepta` | 500 caracteres siguen aceptándose |
| H5 | `RD_07_motivo_largo_sobre_una_terminal_prioriza_409` | 409 antes que 400 |

Se separaron en el commit `a26b57c` (`RD-12: separa pruebas de borde de H1 H3 y H5`), que solo cambia nombres y comentarios.

---

## 4. Verificado sin defecto

| Caso | Qué se ejecutó | Resultado |
|---|---|---|
| Notificación de otro (RF-NOT-04 y 05, RD-06) | Ana: `POST /notifications/<id de Admin A>/read`, un `id` inexistente y `GET /notifications?pageSize=100` | 404 `notification.not-found` en los dos casos, con el mismo cuerpo; la de Admin A sigue sin leer (`ReadAt IS NULL` = `t`); 0 `recipientId` distintos del de Ana |
| SMTP caído (RF-NOT-08) | SMTP de ejemplo, worker detenido; `POST /auth/register` | 201 en 0.11 s; correo `Pending`, `Attempts = 0` |
| Reintentos (RF-NOT-10) | 6 × `docker compose run --rm worker --once` | Pasadas 1 a 4: `Pending` con `Attempts` 1…4; pasada 5: `Failed`, `Attempts = 5`, `FailedAt` con fecha; pasada 6: `Sent: 0. Failed: 0.` y `Attempts` sigue en 5. `LastError` = `SocketException: Name or service not known`; 0 errores contienen `Smtp__User` ni `Smtp__Password`. Código de salida 0 |
| Doble pasada (RF-NOT-12) | — | **No ejecutado por HTTP**: hace falta un SMTP real o simulado y el agente no tiene las credenciales (están en el `.env` del estudiante). Lo cubre `RF_NOT_12_dos_pasadas_no_duplican_el_envio`. Pendiente: el estudiante lo repite con su SMTP real |
| Correo desactivado (RF-NOT-07) | Ana `PUT` `false`; Beto solicita una reserva | Notificación `reservation.requested` con `EmailId = null`; correos a Ana: 5 antes y 5 después |
| Destinatario inválido | Registro con `ana..doble@example.com`, `"a b"@example.com` y `x@[999.1.1.1]`; luego `--once` | El primero se rechaza al registrar (400). Los otros dos se encolan y MimeKit los acepta: fallan por red como el resto (`Sent: 0. Failed: 3.`) y no cortan el lote. No se logró provocar un rechazo de MimeKit |
| Entradas vacías | `GET /admin/notifications/emails?status=`, `GET /notifications?read=`, `GET /reports/...?from=&to=` | 400 con error por campo en la cola y en los dos reportes; `read=` da 400 sin cuerpo (ver la observación de abajo). Ningún 500 |
| Fuera de rango | `pageSize=0`, `pageSize=101`, `page=0` en la bandeja y en la cola; `from=0001-01-01&to=9999-12-31` en los dos reportes | 400 con el error por campo en cada paginación; los dos reportes con el rango amplio responden 200 |
| Rango sin datos | Los dos reportes con `from=2040-01-01&to=2040-02-01` | 200, `rows` vacío, totales en 0 |
| Solicitudes simultáneas | 2 × `POST /permissions/requests` en paralelo (Beto, `core.demo-action`) | Una 201 y una 409; una sola solicitud; una sola notificación para el único Administrador |
| Alcance por rol (RF-REP-04) | Ana y Beto en los dos reportes; Admin A en el de permisos | `scope = own` en los dos; Ana total 3, Beto total 1, Admin A total 5 (≥ 3 + 1); Beto en ingresos: `rows` vacío y totales en 0 |
| RD-08 | Revisión de todas las respuestas de error de esta auditoría | Ninguna trae traza, ruta ni SQL; el 500 de H5 era el genérico `internal` (el detalle solo estaba en el log) |
| RD-03 | `grep -rn ProjectReference src/backend/src/Core --include=*.csproj \| grep -i wheelby` | Vacío |
| RD-10 | `git ls-files \| grep -E '(^\|/)\.env$'` | Vacío. `git log -p --all -S "<secreto real>"` queda para el estudiante: el agente no conoce los secretos reales |
| RD-11 | Fechas de notificaciones, correos y reportes | Todas terminan en `Z` (por ejemplo `"createdAt":"2026-11-30T00:38:27.275484Z"`); los reportes documentan UTC |
| RD-02 | `Endpoints.cs` de `/notifications`, `/admin/notifications` y `/reports` | Cada lambda solo arma el comando o la consulta y llama a `sender.Send` |
| Seis frentes (después de las correcciones) | Registro, sesión, rechazo a Estándar, recuperación, permisos, negocio | F1 201/403/200; F2 200/204/401; F3 403/401/200; F4 200; F5 403 sin permiso; F6 confirmar 204, iniciar 204, `InProgress → Cancelled` 409 `reservation.invalid-transition` |
| **Observación** (no es hallazgo): parámetro de consulta mal formado | `GET /notifications?read=`, `GET /notifications?read=talvez` y `GET /admin/users?page=abc` (ruta de la Práctica 1) | 400 con `Content-Length: 0`, sin `code` ni `traceId`. Cumple lo pedido («400 controlado, nunca 500»), pero no trae `problem+json`. Lo produce el enlace de parámetros de Minimal APIs en todas las rutas desde la Práctica 1. Mejora propuesta como tarea aparte: un manejo de `BadHttpRequestException` en `GlobalExceptionHandler` |

## 5. Commits de la rama

```text
fee6f98 RD-12: H5 agrega criterio de motivo al cancelar
a26b57c RD-12: separa pruebas de borde de H1 H3 y H5
ff4668d RD-12: actualiza conteo de pruebas en agents
fb3de5f RD-12: H1 a H4 agrega bitacora de asignacion 3
0cbfa21 RD-12: H1 a H4 ajusta criterios y contexto
c3b7f15 RF-REP-02: H3 prorratea ingresos por solape
f11d17e RD-07: H5 limita motivo de cancelacion de reserva
b73da84 RD-07: H2 evita error 500 al guardar preferencia
888dcec RF-NOT-02: H1 limita motivo y no pierde avisos
```

`feature/asignacion-3` se integró en `main` con el merge commit `d04e71c`, y `feature/asignacion-3-ajustes` (`a26b57c` y su ajuste de la bitácora) con el merge commit `a8b68f0`. `feature/asignacion-3-bitacora` (`fee6f98` y el commit de esta versión de la bitácora) se integró con un tercer merge commit, al que apunta la etiqueta `asignacion-3`.

## 6. Cambios a los criterios y al contexto

Los hice yo en el commit `0cbfa21` `RD-12: H1 a H4 ajusta criterios y contexto`, después de las correcciones y antes de esta bitácora. El criterio de H5 lo agregué después, en `fee6f98` `RD-12: H5 agrega criterio de motivo al cancelar`.

**`docs/criterios-notificaciones-reportes.md`**

| Criterio | Hallazgo | Qué agrega o cambia |
|---|---|---|
| CA-NOT-01.4 (nuevo) | H4 | Sin otro Administrador activo, la solicitud se crea igual y no se notifica a nadie. Queda declarado como caso conocido, sin corregir |
| CA-NOT-02.4 (nuevo) | H1 | Con un motivo de 500 caracteres llega la notificación con el motivo completo; con 501, 400 y la solicitud sigue `Pending`. El motor recorta título y mensaje, nunca descarta |
| CA-NOT-03.3 (nuevo, `fee6f98`) | H5 | Un motivo de 501 caracteres en `/cancel` da 400 y la reserva no cambia; con 500 llega el aviso con el motivo completo; una terminal responde 409 |
| CA-NOT-07.4 (nuevo) | H2 | 10 `PUT /notifications/preferences` simultáneos de un usuario sin preferencia: 204 (o 409 controlado), nunca 500, y una sola fila |
| CA-REP-02.1 (reescrito) | H3 | Una reserva cuenta si se solapa con `[from, to)`; `days` y `totalAmount` son la parte proporcional al solape, en decimales |
| CA-REP-05.2 (nuevo) | H3 | La reserva del 30/03 10:00Z al 04/04 10:00Z da en abril `3.42` días y `8541.67`, y en marzo `1.58` y `3958.33` |

**`AGENTS.md`**

- Aviso de tarea actual: Asignación 3, con la bitácora, el plan y los criterios como fuentes.
- §2.3: excepción para adaptar, con autorización, las pruebas de reportes que codificaban CA-REP-02.1. No hizo falta usarla.
- §8, trampas aprendidas: texto libre con tope en el origen y recorte en el destino; 23505 traducido en toda unidad de trabajo; reportes por período repartidos por solape; criterios con entradas vacías, fuera de rango y largas, sin destinatarios y con concurrencia.

## 7. Lecciones para la próxima delegación

- Todo texto libre que cruza módulos lleva tope en el dominio de origen, y el destino recorta en lugar de descartar (H1, H5).
- Toda unidad de trabajo nueva se compara con las existentes: traducción de 23505 y camino de reintento para «leer y, si no existe, insertar» (H2).
- Un criterio sobre un período se contrasta con la pregunta del dominio y con un caso que cruce el borde del período (H3).
- Cada criterio pide entradas vacías, fuera de rango y largas, el caso sin destinatarios y la concurrencia; y un «no se repite» solo vale si se ejecutó (H4, H5).
