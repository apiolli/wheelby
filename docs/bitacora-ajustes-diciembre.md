# Bitácora — Ajustes de diciembre

Planes de origen: `docs/ajustes-diciembre/` (T2, T5, T3 y T4). Cada tarea tiene su rama y su PR.

## Resumen

| Tarea | Qué resolvía | Rama | PR | Commit de merge | Estado |
|---|---|---|---|---|---|
| T2 | Datos de otro usuario en la sesión actual | `fix/cache-por-sesion` | | `cf9ab16` | Fusionada |
| T5 | Eliminar notificaciones leídas | `feature/eliminar-notificaciones` | | `a616f44` | Fusionada |
| T3 | Todos los municipios de RD | `feature/municipios` | | | Lista para PR |
| T4 | Verificación para reservar y política de anfitriones | `feature/verificacion-y-anfitriones` | | | Pendiente |

## Decisiones del estudiante

| Decisión | Elegida | Por qué |
|---|---|---|
| Requisitos para pedir ser anfitrión | Cuenta verificada + matrícula + aceptar términos | Exclusiva sin bloquear la demo |
| Usuarios existentes | Ninguno queda verificado | La regla vale para todos por igual |
| Ciudad del vehículo | Obligatoria del catálogo al publicar | La búsqueda siempre coincide |
| Eliminar notificaciones | Una por una y todas las leídas; borrado físico | Solo leídas: no se pierde nada sin ver |

---

## T2: caché por sesión

### Qué le pedí
Plan: [`docs/ajustes-diciembre/t2-cache-por-sesion.md`](ajustes-diciembre/t2-cache-por-sesion.md). Solo frontend, sin dependencias nuevas y sin tocar las claves de `lib/query-keys.ts`. No hubo correcciones durante la tarea.

### Causa encontrada
- `src/frontend/src/Wheelby.tsx:18` (en `origin/main`): `const queryClient = new QueryClient(...)` a nivel de módulo, vivo mientras viva la pestaña.
- `src/frontend/src/stores/session.store.ts`: `signIn` (línea 69), `logout` (95) y `expire` (110) no tocaban la caché.
- Las claves (`["documents", 1]`, `["reservations", "mine", "renter", 1]`, `["permissions", "mine"]`, `["notifications", …]`, `["admin", …]`) no llevan el id del usuario, y `staleTime` es de 30 s.

Se reproducía en la misma pestaña: A cierra sesión o le expira, entra B, y B recibe las consultas que A dejó en caché hasta que se vuelven a pedir. Al recargar se crea un `QueryClient` nuevo y desaparecen.

### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
| `4e98d8e` | `RD-12: prepara contexto de ajustes` | `AGENTS.md` (A.1 a A.5) y esta bitácora |
| `01734ba` | `FE-SES-01: limpia la cache al cambiar de sesion` | `lib/query-client.ts` nuevo con el cliente y las mismas `defaultOptions` (`staleTime`, `retry`, `NO_RETRY_CODES`) y `resetSessionCache()`. `Wheelby.tsx` lo importa. `session.store.ts` vacía la caché en `signIn` y en la validación inicial del token (si cambia el usuario, antes de `set`), en `logout` y en `expire` |
| `1e8a14f` | `RD-12: actualiza agents tras T2` | `AGENTS.md`: B.1 (509 pruebas), B.2 y B.3, más una trampa nueva sobre `wheelby.token` |

**Cachés fuera de TanStack Query (3.3).** Resultado de `grep -rn "new Map\|createObjectURL" src`:

| Lugar | Qué guarda | Qué se hizo |
|---|---|---|
| `features/marketplace/vehicle/usePhoto.ts` | URL `blob:` de cada foto, **dentro** de la caché de Query (`["photo", id]`, `staleTime: Infinity`) | `resetSessionCache` revoca esas URL con `URL.revokeObjectURL` antes de `clear()` |
| `api/wheelby.api.ts:252` (`openBlob`) y `:266` (`saveBlob`) | URL `blob:` temporal | Nada: se revoca sola a los 60 s y 1 s |
| `features/host/vehicles/usePhotoUploads.ts:111` | Vista previa de una foto local, en el estado del componente | Nada: muere con el componente y `remove` la revoca |
| `RangeCalendar.tsx:94`, `useAllUsers.ts:29`, `MyVehiclesPage.tsx:58`, `citySuggestions.ts:19`, `reports/permissions.ts:80,109` | `Map` local de un render o de una función | Nada: no son de módulo |

Variables de módulo revisadas: `lib/token.ts` (`memory`, se borra en `clearToken`), `wheelby-api.ts` (escuchas de 401), `gsap.ts` (preferencia de movimiento) y `stores/notifications.store.ts` (campanas abiertas). Ninguna guarda datos de la cuenta.

### Verificación
Vite en modo desarrollo contra la API real (Docker), con las cuentas de prueba Carla (Estándar), Ana (Estándar, anfitriona) y Beto (Administrador). Durante la prueba se registró la caché en cada cambio de `status` de la sesión.

1. **Cerrar sesión y entrar con otro usuario.** Carla abrió `/perfil/documentos`, `/perfil/reservas`, `/perfil/anfitrion` y `/notificaciones`, y cerró sesión desde el menú. Al cerrar, la caché quedó vacía (`[]`). Entró Ana desde el formulario: en el momento de pasar a `authenticated` la caché tenía `[]`, y cada consulta de esas rutas nació en `pending` sin datos. Los datos finales de documentos, reservas, permisos y notificaciones son distintos a los de Carla.
2. **Sesión expirada.** El paso del plan (`localStorage.removeItem("wheelby.token")`) **no provoca 401**: `lib/token.ts` sigue usando su copia en memoria. Se hizo con un token inválido en `localStorage`: 401, `status: "anonymous"`, `endReason: "expired"`, redirección a `/auth/login?redirect=%2Fperfil%2Fdocumentos` y caché `[]`. Entró Carla: caché `[]` al autenticarse, y los datos no coinciden con los de Ana.
3. **Recargar en `/perfil/documentos`.** Con Carla, splash de validación y luego su página de documentos ("Aún no has subido ningún documento"). Sin pantallas en blanco nuevas.
4. **Administrador.** Beto abrió `/admin/usuarios`, con caché `["admin","users"]`, `["admin","requests"]`, `["admin","reservations","Pending",1]`, `["admin","audit",…]` y `["admin","emails","count","Failed"]`. Al cerrar sesión desde el panel, la caché quedó `[]`. Entró Ana: caché `[]` al autenticarse y ninguna clave `["admin", …]` después. El catálogo cargó con su foto.
5. **Build y lint.** Iguales antes y después:
   ```
   npm run build   ✓ 3194 modules transformed (antes) / 3195 (después) · ✓ built
                   mismos 2 avisos previos: configLoader 'native' y chunk > 500 kB
   npm run lint    ✖ 5 problems (5 errors, 0 warnings)   (los 5 previos de AGENTS.md §7.1)
   ```
   `docker build --target test .`: 509 pruebas en verde (AccessControl 17, Audit 74, Documents 48, Notifications 66, Permissions 100, Wheelby 204).

No se probó con "Slow 4G" ni con React Query Devtools: el navegador del agente no tiene DevTools. En su lugar, la caché se leyó por consola importando `@/lib/query-client`. Conviene repetir el paso 1 con "Slow 4G".

### Errores y correcciones del agente
- **Suposición del plan que no se cumplía (paso 2):** borrar `wheelby.token` dejó la sesión activa (`status: "authenticated"` tras navegar), por la copia en memoria de `lib/token.ts`. Se provocó el 401 con un token inválido y se agregó la trampa a `AGENTS.md` §8.
- **Comando que se colgó:** un `cat > ../../../scratchpad-t2.cjs` sin entrada esperó en stdin hasta el tiempo límite (120 s) y dejó un archivo vacío **fuera del repositorio** (`vehicle-marketplace/scratchpad-t2.cjs`, 0 bytes). Se borró y el script se escribió en el directorio temporal.
- **Al cerrar sesión, la caché se vacía un instante después de `set({ status: "anonymous" })`**, porque `resetSessionCache` espera `cancelQueries()` antes de `clear()`. Así lo pide el plan (`void resetSessionCache()`), y no expone datos: sin sesión no se dibuja ninguna ruta de la cuenta. Se comprobó que la caché ya estaba vacía en `/auth/login`.

### Lo que detecté yo (estudiante)
<!-- La escribe el estudiante -->

---

## T5: eliminar notificaciones leídas

### Qué le pedí
Plan: [`docs/ajustes-diciembre/t5-eliminar-notificaciones.md`](ajustes-diciembre/t5-eliminar-notificaciones.md). Backend y frontend, sin migraciones y sin editar pruebas existentes.

Decisiones que se le pidieron al estudiante durante la tarea:
- **Prueba existente rota.** `NotificationEndpointRouteTests.RF_NOT_04_rutas_de_notificaciones_exigen_sesion` exige la lista exacta de rutas de `/notifications`, y las dos rutas `DELETE` la rompían. El estudiante autorizó agregar las dos rutas a esa lista, sin cambiar nada más.
- **ID repetido.** El plan usaba RF-NOT-12, pero en `docs/criterios-notificaciones-reportes.md` ese ID ya es "un correo enviado no se vuelve a enviar" y tiene 4 pruebas `RF_NOT_12_…`. El estudiante eligió **RF-NOT-14** para las pruebas, los commits y la documentación.

### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
| `ee7592d` | `RF-NOT-14: elimina notificaciones leidas` | `NotificationErrorCodes.NotificationUnread`, `Remove` y `DeleteReadForRecipientAsync` en el repositorio, `DeleteNotificationCommand` y `DeleteReadNotificationsCommand`, y las rutas `DELETE /notifications/{id:guid}` y `DELETE /notifications/read`. Además, 8 pruebas nuevas, la lista de rutas de la prueba previa, README §12.1, §12.4 (paso 5) y "Pruebas", y la tabla de rutas de `docs/notificaciones/README.md` |
| `2a08c01` | `RF-NOT-14: agrega eliminar en la bandeja` | `deleteNotification` y `deleteReadNotifications` en la API; los hooks `useDeleteNotification` (optimista) y `useDeleteReadNotifications`; la papelera en cada leída y "Eliminar leídas" con `ConfirmAction` en `NotificationsPage`; README del frontend |
| `2f70f55` | `RD-12: actualiza agents tras T5` | `AGENTS.md`: B.1 (517), B.2 y B.3, más dos trampas nuevas |

### Pruebas existentes editadas
`Notifications.Test/Infrastructure/NotificationEndpointRouteTests.cs`, con autorización del estudiante. Solo se agregaron dos elementos a la lista esperada; ninguna aserción cambió:

```diff
             new[]
             {
+                "DELETE /notifications/read",
+                "DELETE /notifications/{id:guid}",
                 "GET /notifications",
                 "GET /notifications/preferences",
                 "POST /notifications/{id:guid}/read",
```

### Pruebas nuevas
`Notifications.Test` pasó de 66 a 74 pruebas, y el total de 509 a 517.

- `Application/DeleteNotificationsHandlerTests.cs`:
  - `RF_NOT_14_eliminar_una_leida_la_borra`
  - `RF_NOT_14_eliminar_una_no_leida_responde_409_y_no_la_borra`
  - `RF_NOT_14_eliminar_una_ajena_responde_404_y_no_la_borra`
  - `RF_NOT_14_eliminar_una_inexistente_responde_404`
  - `RF_NOT_14_eliminar_leidas_borra_solo_las_leidas_del_usuario` (2 leídas y 1 no leída propias, y 1 leída ajena: `Deleted == 2`, y quedan la no leída propia y la ajena)
  - `RF_NOT_14_eliminar_leidas_sin_ninguna_devuelve_0`
  - `RF_NOT_14_eliminar_no_toca_el_correo_encolado`
- `Infrastructure/DeleteNotificationRouteTests.cs`:
  - `RF_NOT_14_rutas_de_eliminar_existen_y_exigen_sesion` (las dos rutas `DELETE`, con `AuthorizeAttribute`, y `{id}` con la restricción `guid`)

```
Passed!  - Failed: 0, Passed:  17 - AccessControl.Test.dll
Passed!  - Failed: 0, Passed:  74 - Audit.Test.dll
Passed!  - Failed: 0, Passed:  48 - Documents.Test.dll
Passed!  - Failed: 0, Passed:  74 - Notifications.Test.dll
Passed!  - Failed: 0, Passed: 100 - Permissions.Test.dll
Passed!  - Failed: 0, Passed: 204 - Wheelby.Test.dll
```

### Decisiones técnicas
- **`ExecuteDeleteAsync` con InMemory.** `DeleteReadForRecipientAsync` usa `ExecuteDeleteAsync` cuando `db.Database.IsRelational()`, y si no, carga las filas, llama a `RemoveRange` y guarda con `SaveChangesAsync`. El plan pedía `IsInMemory()`, pero ese método está en el paquete `Microsoft.EntityFrameworkCore.InMemory`, que solo referencian los proyectos de pruebas. `IsRelational()` viene con Npgsql y no suma ninguna dependencia a Infrastructure. Así quedó el SQL en PostgreSQL, sacado del log de la API:
  ```
  DELETE FROM notifications."Notifications" AS n
  WHERE n."RecipientId" = @recipientId AND n."ReadAt" IS NOT NULL
  ```
- **FK con `QueuedEmail`.** No existe. `NotificationConfiguration` declara `EmailId` como una propiedad simple, con el comentario "Sin clave foránea hacia QueuedEmails", y `QueuedEmailConfiguration` no tiene relación. No hay cascada, y lo confirman la prueba `RF_NOT_14_eliminar_no_toca_el_correo_encolado` y el paso 7.
- **Página vacía.** No se agregó código: `NotificationsPage` ya volvía a la página anterior con `<Navigate replace>` cuando la página queda sin items y `pagina > 1`.
- **"Eliminar leídas" no es optimista.** Pasa por `ConfirmAction`, que muestra el error y deja el diálogo abierto si falla.
- **`ERROR_CODES` del frontend no cambió.** La interfaz nunca ofrece borrar una no leída, así que no trata `notification.unread` de forma propia. Si llegara, se muestra el mensaje del servidor.

### Verificación
Probada contra la API en Docker (PostgreSQL real) y con la app servida por el contenedor `web`. Se usó la cuenta de Ana (anfitriona) y la de Carla (otra Estándar).

Se crearon 19 notificaciones de prueba por SQL (`Prueba T5 …`) y se borraron al terminar. Las dos notificaciones originales de Ana que se usaron por HTTP también quedaron borradas.

1. **Papelera solo en leídas:** 15 papeleras para 15 leídas, y ninguna en las 5 no leídas (que muestran "Marcar como leída").
2. **Eliminar una:** "Prueba T5 2" sale de la lista y aparece el toast "Notificación eliminada"; la URL sigue en `/notificaciones`. Al recargar, ya no está (20 filas).
3. **Con la API detenida** (`docker compose stop api`): sale `DELETE … net::ERR_CONNECTION_REFUSED`, a los 34 ms aparece el toast "No pudimos conectar con Wheelby. Revisa tu conexión e inténtalo de nuevo." y la fila vuelve a la lista.
4. **"Eliminar leídas":** el diálogo dice "¿Eliminar las notificaciones leídas?", "Se borrarán de forma permanente. No se puede deshacer." y muestra el botón "Eliminar" en rojo. Al confirmar sale el toast "Se eliminaron 15 notificaciones" y quedan las 5 no leídas. La campana sigue en 5 y el botón "Eliminar leídas" desaparece.
5. **Última página:** en `?pagina=2`, con una sola notificación ("Prueba T5 ultima"), al eliminarla la URL vuelve a `/notificaciones` con 20 filas.
6. **Por HTTP** (script con `fetch`, el equivalente de Swagger):
   ```
   DELETE no leída          -> 409 notification.unread "Solo se pueden eliminar notificaciones leídas." (sigue)
   DELETE de Ana con Carla  -> 404 notification.not-found
   DELETE sin token         -> 401 (las dos rutas)
   DELETE id inexistente    -> 404 notification.not-found
   DELETE leída             -> 204, ya no aparece; repetirlo -> 404
   DELETE /notifications/read -> 200 {"deleted":1}; repetirlo -> 200 {"deleted":0}
   DELETE /notifications/read-x -> 404 (no coincide con {id:guid} ni con /read)
   ```
7. **`psql`:** los correos `1d734afe…` y `3dc8bc46…`, de las dos notificaciones borradas, siguen en `notifications."QueuedEmails"` con estado `Sent`. Las notificaciones ya no existen (`count = 0`).

Build y lint del frontend, antes (salida de T2, misma base) y después:
```
npm run build   ✓ 3195 modules transformed → ✓ 3197 · ✓ built (mismos avisos previos: configLoader y chunk > 500 kB)
npm run lint    ✖ 5 problems (5 errors, 0 warnings) → ✖ 5 problems (5 errors, 0 warnings)
dotnet build -c Release → 0 Warning(s), 0 Error(s)
```

### Errores y correcciones del agente
- **Suposición del plan que no se cumplía (dos veces).** El plan daba por hecho que agregar rutas no rompería pruebas existentes y que RF-NOT-12 estaba libre. Me detuve y pregunté en los dos casos (ver "Qué le pedí").
- **`IsInMemory()` no está disponible en Infrastructure.** Se reemplazó por `IsRelational()` (ver "Decisiones técnicas"). No llegó a fallar ninguna compilación.
- **Ancla mal copiada en el script del README.** La primera ejecución falló (`tabla RF-NOT: 0`) porque busqué "una ruta con su política" y el texto real era "rutas con su política". El script se detuvo sin escribir nada; se corrigió el ancla y se volvió a ejecutar.
- **Campo de la respuesta de login.** El script de verificación leía `token`, pero la API devuelve `accessToken`, y falló con `Cannot read properties of undefined (reading 'map')`. Se corrigió en el script; no afecta al código.
- **Paso 3, primera lectura engañosa.** Al principio no vi el toast de error porque lo busqué después de que se había ido (dura unos 2,4 s). Un clic por coordenadas cayó además sobre un enlace, porque el aviso "No pudimos actualizar" había movido la página, y navegó a `/perfil/anfitrion`. Se repitió el paso observando el DOM desde el clic: toast a los 34 ms y la fila de vuelta.
### Lo que detecté yo (estudiante)
<!-- La escribe el estudiante -->

---

## T3: municipios

### Qué le pedí
Plan: [`docs/ajustes-diciembre/t3-municipios.md`](ajustes-diciembre/t3-municipios.md). Backend y frontend, sin migraciones de EF, sin cambiar `Vehicle.Create` ni `Vehicle.Update`, y sin editar pruebas existentes.

Durante la tarea se le pidieron al estudiante dos decisiones:
- **Pruebas de integración rotas.** Con la ciudad obligatoria en `PublishVehicleCommandValidator`, `Wheelby.Test/Infrastructure/PermissionsIntegrationTests.cs` fallaba, porque publica sin ciudad a través de MediatR con el `ValidationBehavior` real. El estudiante autorizó agregar `City: "Santiago de los Caballeros"` a sus 5 `PublishVehicleCommand`, sin tocar ninguna aserción.
- **Alias "santo domingo".** `Priority4Tests.El_dueno_edita_y_el_total_de_reservas_existentes_no_cambia` edita con `" Santo Domingo "` y espera `"Santo Domingo"`. El alias del plan la rompía, y además "Santo Domingo" es ambiguo: puede ser el Distrito Nacional o Santo Domingo Este, Norte u Oeste. El estudiante decidió **quitar el alias**. Esa prueba sigue en verde sin cambios, porque llama al handler sin el validador y el handler deja pasar lo que no resuelve.

### Fuente del catálogo
- **Documento:** Wikipedia, "List of municipalities of the Dominican Republic", <https://en.wikipedia.org/wiki/List_of_municipalities_of_the_Dominican_Republic> (revisión `oldid=1371340064`). La página dice "as of June 1, 2021" y la consulté el 2 de diciembre de 2026.
- **Conteo:** 158 municipios en 32 demarcaciones (31 provincias y el Distrito Nacional). La página dice "the 158 municipalities". No hay ningún nombre repetido entre provincias, ni antes ni después de `Normalize`, y lo comprueba `RF_CAT_01_no_hay_nombres_repetidos`.
- **Alias** (clave normalizada → nombre oficial):

| Alias | Destino | Cómo se verificó |
|---|---|---|
| `santiago` | Santiago de los Caballeros | Es el municipio de la ciudad de Santiago en la lista de la fuente (provincia Santiago) |
| `distrito nacional` | Santo Domingo de Guzmán | Es el único municipio del Distrito Nacional en la fuente |
| `punta cana`, `veron`, `veron punta cana`, `veron-punta cana` | Higüey | <https://es.wikipedia.org/wiki/Punta_Cana> dice que Punta Cana "forma parte del distrito municipal de Verón-Punta Cana, el cual pertenece al municipio de Higüey" (La Altagracia) |

Alias que no se agregaron:
- **"santo domingo"**, por decisión del estudiante (ver arriba).
- **"bávaro"**: la fuente lo menciona como playa y zona hotelera, pero no dice a qué municipio pertenece.

### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
| `860a9de` | `RF-CAT-01: agrega catalogo de municipios` | `Wheelby.Domain/Locations/DominicanMunicipalities.cs` (los 158 municipios, los alias, `Normalize`, `TryResolve`, `IsCanonical`), `MunicipalityDTO` y `GET /cities` (anónimo, ordenado con `es-DO`, `Cache-Control: public, max-age=86400`). Pruebas RF-CAT-01, 02 y 06 |
| `38e1dca` | `RF-CAT-03: valida la ciudad al publicar` | Ciudad obligatoria y del catálogo en `PublishVehicleCommandValidator` y `UpdateVehicleCommandValidator`. Los handlers guardan el nombre oficial. La búsqueda da 400 "No conocemos ese municipio." y busca por el nombre oficial. Pruebas RF-CAT-03 y 04, y `City` en las 5 llamadas de `PermissionsIntegrationTests` |
| `46ba3bf` | `RF-CAT-05: normaliza ciudades existentes` | `IVehicleCityStore` (lo implementa `VehicleRepository`), `NormalizeVehicleCitiesCommand` y su ejecución en `Program.cs` después de `ApplyWheelbyMigrationsAsync()`, con el log. Pruebas RF-CAT-05 |
| `a176812` | `RF-CAT-02: busca entre todos los municipios` | `MunicipalityPicker`, `useMunicipalities`, `listCities`, `lib/text.ts`, `useCityParam`. `CityField` usa el picker y se borró `citySuggestions.ts`. El formulario del vehículo pide la ciudad del catálogo y `CITY_MAX` se borró. README raíz (§4 "Ciudad del vehículo", ejemplo de `POST /vehicles`, §10, Pruebas), `docs/wheelby/README.md` y README del frontend |
| `10c704c` | `RD-12: actualiza agents tras T3` | `AGENTS.md`: B.1 (537), B.2 y B.3, más una trampa nueva |

### Pruebas existentes editadas
`Wheelby.Test/Infrastructure/PermissionsIntegrationTests.cs`, con autorización del estudiante. Solo cambian los argumentos de las 5 llamadas; ninguna aserción cambió:

```diff
-            mediator.Send(new PublishVehicleCommand("Toyota", "Corolla", 2020, "ABC-123", 15000m)));
+            mediator.Send(new PublishVehicleCommand("Toyota", "Corolla", 2020, "ABC-123", 15000m, City: "Santiago de los Caballeros")));
```

El mismo cambio se repite en las otras 4 llamadas: 5 líneas quitadas y 5 agregadas.

### Pruebas nuevas
`Wheelby.Test` pasó de 204 a 224 pruebas, y el total de 517 a 537. Las que tienen varios casos cuentan una vez por caso.

- `Domain/DominicanMunicipalitiesTests.cs` (12):
  - `RF_CAT_01_el_catalogo_tiene_158_municipios_y_32_demarcaciones`
  - `RF_CAT_01_no_hay_nombres_repetidos`
  - `RF_CAT_01_cada_alias_apunta_a_un_municipio_del_catalogo`
  - `RF_CAT_02_resuelve_sin_tildes_ni_mayusculas` (3 casos)
  - `RF_CAT_02_resuelve_alias`
  - `RF_CAT_02_no_resuelve_un_nombre_inventado` (4 casos: "Narnia", "Santo Domingo", "" y null)
- `Application/VehicleCityCatalogTests.cs` (6):
  - `RF_CAT_03_publicar_sin_ciudad_responde_400`
  - `RF_CAT_03_publicar_con_ciudad_fuera_del_catalogo_responde_400`
  - `RF_CAT_03_publicar_guarda_el_nombre_canonico`
  - `RF_CAT_03_editar_con_ciudad_fuera_del_catalogo_responde_400`
  - `RF_CAT_04_buscar_con_ciudad_desconocida_responde_400`
  - `RF_CAT_04_buscar_por_alias_encuentra_el_vehiculo` (con el `VehicleReadStore` real sobre EF InMemory)
- `Application/NormalizeVehicleCitiesHandlerTests.cs` (2):
  - `RF_CAT_05_normalizar_corrige_alias_y_deja_los_desconocidos`
  - `RF_CAT_05_normalizar_dos_veces_no_cambia_nada`
- `Infrastructure/CitiesEndpointRouteTests.cs` (1):
  - `RF_CAT_06_get_cities_existe_y_es_anonimo`

```
Passed!  - Failed: 0, Passed:  17 - AccessControl.Test.dll
Passed!  - Failed: 0, Passed:  74 - Audit.Test.dll
Passed!  - Failed: 0, Passed:  48 - Documents.Test.dll
Passed!  - Failed: 0, Passed:  74 - Notifications.Test.dll
Passed!  - Failed: 0, Passed: 100 - Permissions.Test.dll
Passed!  - Failed: 0, Passed: 224 - Wheelby.Test.dll
```

### Normalización de vehículos existentes
Antes de reconstruir la API, en `psql` se aplicaron los dos `UPDATE` del plan: M-002 pasó a `'santiago'` y un vehículo de otra cuenta (AS123SA1) a `'Narnia'`. Los datos ya tenían M-001 y A-001 con "Santiago", y B-001 con "Bávaro".

Primer arranque:
```
info: Program[0]
      Ciudades de vehículos normalizadas: 3.
warn: Program[0]
      Vehículo fd94276a-a2a3-4a82-a98c-d71d15744f4b: ciudad fuera del catálogo; el anfitrión debe elegir un municipio al editarlo.
warn: Program[0]
      Vehículo 46843b26-1515-4050-b3b6-2a8da35676ba: ciudad fuera del catálogo; el anfitrión debe elegir un municipio al editarlo.
```

M-001, M-002 y A-001 quedaron como "Santiago de los Caballeros", con `UpdatedAt` puesto. `Vehicle.Update` exige `utcNow` y actualiza `UpdatedAt`, lo que el plan acepta. B-001 (Bávaro) y AS123SA1 (Narnia) no cambiaron.

Segundo arranque (`docker compose restart api`): `Ciudades de vehículos normalizadas: 0.`, así que es idempotente.

Al final de la verificación, B-001 se dejó en Higüey desde la interfaz (paso 6) y AS123SA1 volvió a "Bonao" por SQL.

### Verificación
1. **Buscador:** en `/buscar`, el chip "Ciudad" lista municipios sin escribir nada: los primeros 8 y "Sigue escribiendo para afinar". "higuey" da `Higüey · La Altagracia`. "altagracia" da Higüey, San Rafael del Yuma y Villa Altagracia (San Cristóbal). "narnia" da "No encontramos ese municipio.". Se probó el teclado real: ↓ ↓ Enter eligió Pedro Brand y aplicó `?ciudad=Pedro+Brand`. El input tiene `role="combobox"`, `aria-expanded` y `aria-controls` apuntando al `listbox`.
2. **Santiago:** con Carla, por HTTP, `city=SANTIAGO` devolvió 4 vehículos, todos "Santiago de los Caballeros". En la interfaz, con Ana, `?ciudad=santiago` da 0 porque esos vehículos son suyos (la búsqueda excluye los propios). No se repitió en la interfaz con Carla.
3. **`/?ciudad=Narnia`:** la URL pasó de `?ciudad=Narnia` a vacía, y apareció el toast "No conocemos ese municipio; mostramos todos.". `?ciudad=HIGUEY` se reescribe a `?ciudad=Higüey`.
4. **Publicar sin municipio** (`/anfitrion/vehiculos/nuevo`, con los demás campos llenos): "Publicar vehículo" no envía nada (0 peticiones a `/vehicles`), el foco va a `v-city` y aparece "Elige un municipio de la lista.". Escribir "Bavaro" y salir deja el error. Escribir "SANTO DOMINGO ESTE" y salir lo convierte en "Santo Domingo Este". Enter en el campo elige y no envía el formulario.
5. **Por HTTP:**
   ```
   POST city Narnia   -> 400 validation {"City":["La ciudad debe ser un municipio de la República Dominicana."]}
   POST sin city      -> 400 validation {"City":["La ciudad es obligatoria."]}
   POST city santiago -> 201; GET /vehicles/<id> -> city = Santiago de los Caballeros
   GET available city=Narnia -> 400 {"City":["No conocemos ese municipio."]}
   GET available city=punta cana -> 200
   PUT city Narnia    -> 400 (misma regla al editar)
   ```
   El vehículo de prueba (T3-46126) quedó desactivado.
6. **`psql` y reinicio:** ver "Normalización de vehículos existentes". En la interfaz, editar B-001 (Bávaro) abre el campo vacío con "Elige un municipio de la lista.". Al elegir Higüey, la vista previa dice "Bicicleta · Higüey" y "Guardar cambios" guarda.
7. **`GET /cities` sin token:** `HTTP/1.1 200 OK`, `Cache-Control: public, max-age=86400`, 158 elementos, de `Altamira` a `Yamasá`.

Build y lint del frontend, antes (salida de T5, misma base) y después:
```
npm run build   ✓ 3197 modules transformed → ✓ 3200 · ✓ built (mismos avisos previos)
npm run lint    ✖ 5 problems (5 errors, 0 warnings) → ✖ 5 problems (5 errors, 0 warnings)
dotnet build -c Release → 0 Warning(s), 0 Error(s)
```

### Desviaciones del plan
- **`?ciudad=` desconocida:** decide la respuesta de la API, no la lista cargada. El plan pedía comparar contra la lista, pero el cliente no conoce los alias, y así `?ciudad=santiago` se habría borrado aunque la API lo acepta. `useCityParam` reescribe al nombre oficial lo que coincide con la lista, y quita el parámetro con un toast solo cuando la API responde 400 en `city`.
- **Handlers tolerantes:** si `TryResolve` falla, pasan `command.City` tal cual en lugar de `municipality!.Name`. Por la API nunca ocurre, porque el validador ya lo rechazó. Así las pruebas que llaman al handler sin validador (`PublishVehicleHandlerTests`, `Priority4Tests`) siguen en verde sin editarlas.
- **`IVehicleCityStore` aparte**, en vez de un método nuevo en `IVehicleRepository`. Agregar un miembro a esa interfaz obligaba a editar el doble existente `InMemoryVehicleRepository`.
- **Errores al normalizar:** si `vehicle.Update` lanza `InvalidVehicleDataException` (un dato viejo que el dominio actual rechaza), el vehículo va a `Unresolved` en vez de detener el arranque.
- **`AliasTargets` es público** (solo lectura), porque `Wheelby.Domain` no tiene `InternalsVisibleTo` hacia las pruebas.
- **`CITY_FILTER_MAX` se conserva**, porque `parseVehicleFilters` lo sigue usando. `CITY_MAX` del formulario sí se borró.

### Errores y correcciones del agente
- **Falta de `using` en una prueba:** `CitiesEndpointRouteTests.cs(17,26): error CS1061: 'IServiceCollection' does not contain a definition for 'AddScoped'`. Se agregó `using Microsoft.Extensions.DependencyInjection;`.
- **Comillas en un script de edición:** un `node -e` que reescribía otro script dejó un salto de línea real dentro de una cadena (`SyntaxError: Invalid or unexpected token`). El script falló antes de escribir nada; se corrigió con Edit y se volvió a ejecutar.
- **Orden de clases en el picker:** `cn("pl-10", className)` dejaba que el `px-3.5` de `inputClass` pisara el `pl-10`, y el texto quedaba sobre el ícono. Se invirtió a `cn(className, "pl-10")` antes de probar.
- **Primera prueba del paso 6 con un vehículo ajeno:** abrí la edición de AS123SA1 y salió el 404 de la app, que es correcto porque ese vehículo no es de Ana. Se repitió con B-001, que sí es suyo.
- **Clic en el botón equivocado:** en el paso 4, el script buscó el primer `button[type=submit]` y pulsó la búsqueda del header, que llevó a `/buscar`. Se repitió buscando el botón dentro del `<form>` del vehículo.
- **Prueba en paralelo con el estudiante:** durante el paso 3, el estudiante hizo clic en la misma pestaña y la URL cambió a `?tipo=auto`. Se repitió el paso navegando por código y observando la URL y el toast.

### Lo que detecté yo (estudiante)
<!-- La escribe el estudiante -->

---

## T4: verificación de cuenta y política de anfitriones

### Qué le pedí
### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
### Migración
<el `Up` completo de `PermissionRequestAttachmentsAndTerms`>
### Pruebas existentes editadas
<archivo, qué constructor y el diff que muestra que no cambió ninguna aserción>
### Pruebas nuevas
### Verificación
<los 12 pasos de la sección 8 del plan, con los códigos y los cuerpos reales>
### Errores y correcciones del agente
### Lo que detecté yo (estudiante)
<!-- La escribe el estudiante -->

---

## Cierre
<lo escribe el estudiante al final: qué quedó pendiente y qué aprendió de delegar>
