# Bitácora — Ajustes de diciembre

Planes de origen: `docs/ajustes-diciembre/` (T2, T5, T3 y T4). Cada tarea tiene su rama y su PR.

## Resumen

| Tarea | Qué resolvía | Rama | PR | Commit de merge | Estado |
|---|---|---|---|---|---|
| T2 | Datos de otro usuario en la sesión actual | `fix/cache-por-sesion` | | | Lista para PR |
| T5 | Eliminar notificaciones leídas | `feature/eliminar-notificaciones` | | | Pendiente |
| T3 | Todos los municipios de RD | `feature/municipios` | | | Pendiente |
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
### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
### Pruebas nuevas
<nombres y conteo antes y después>
### Decisiones técnicas
<cómo resolvió `ExecuteDeleteAsync` con InMemory; qué encontró de la FK con `QueuedEmail`>
### Verificación
### Errores y correcciones del agente
### Lo que detecté yo (estudiante)
<!-- La escribe el estudiante -->

---

## T3: municipios

### Qué le pedí
### Fuente del catálogo
<URL o documento, fecha, conteo; alias agregados y cómo verificó cada destino>
### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|
### Pruebas nuevas
### Normalización de vehículos existentes
<salida del log al arrancar: actualizados y no resueltos>
### Verificación
### Errores y correcciones del agente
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
