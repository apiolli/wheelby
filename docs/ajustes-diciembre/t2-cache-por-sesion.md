# T2: los datos de un usuario aparecen en la sesión de otro (defecto)

## 0. Antes de empezar

- Lee completos `AGENTS.md`, este documento y `src/frontend/README.md`.
- Rama: `fix/cache-por-sesion`, desde `main` actualizado.
- **Solo frontend.** No se toca el backend.
- Sin dependencias nuevas. No hay corredor de pruebas en el frontend, y no se agrega uno.
- Línea base: antes de cambiar nada, corre `npm run build` y `npm run lint` en `src/frontend` y guarda la salida. Al final no puede haber errores ni warnings nuevos.
- Commits con el formato de `AGENTS.md` §2.1: 50 caracteres como máximo, sin acentos.
- Si algo no está claro, detente y pregunta.

## 1. Síntoma

Al iniciar sesión, o estando en el perfil, aparecen datos de otro usuario: documentos, reservas, notificaciones y solicitudes. Al recargar la página desaparecen.

## 2. Causa (confirmada en el código)

- `src/frontend/src/Wheelby.tsx` crea `const queryClient = new QueryClient(...)` a nivel de módulo: vive mientras viva la pestaña.
- `stores/session.store.ts`: ni `signIn`, ni `logout`, ni `expire` limpian la caché de TanStack Query.
- Las claves de `lib/query-keys.ts` no incluyen el id del usuario. Por ejemplo, `["documents"]`, `["reservations","mine",…]`, `["permissions","mine"]` y `["notifications"]`.
- `staleTime: 30_000`.

Si A cierra sesión o su sesión expira, y B entra en la misma pestaña, B recibe al instante los datos que A dejó en la caché, hasta que la consulta se vuelve a pedir. Recargar crea un `QueryClient` nuevo, por eso al recargar desaparecen.

## 3. Cambios

### 3.1 `src/lib/query-client.ts` (nuevo)

Mueve aquí la creación del cliente con **exactamente** las mismas `defaultOptions` de hoy (`staleTime`, `retry` y `NO_RETRY_CODES`):

```ts
import { QueryClient } from "@tanstack/react-query";

export const queryClient = new QueryClient({
  /* mismas defaultOptions que Wheelby.tsx */
});

// Borra todo lo de la sesión anterior: consultas en curso, datos cacheados y mutaciones.
export async function resetSessionCache() {
  await queryClient.cancelQueries();
  queryClient.clear(); // vacía QueryCache y MutationCache
}
```

`Wheelby.tsx` importa `queryClient` de aquí y deja de crearlo.

### 3.2 `src/stores/session.store.ts`

```ts
import { resetSessionCache } from "@/lib/query-client";

// Último usuario con sesión en esta pestaña.
let lastUserId: string | null = null;
```

- **`signIn`:** después de `authApi.getMe(...)` y **antes** de `set({ status: "authenticated", user, … })`:

```ts
if (lastUserId !== user.id) await resetSessionCache();
lastUserId = user.id;
```

En la validación inicial del token (el estado `checking`) también aplica. Así ningún componente autenticado se dibuja con la caché anterior.

- **`logout`:** `void resetSessionCache(); lastUserId = null;` antes del `set({ status: "anonymous", … })`.
- **`expire`:** lo mismo que `logout`, después de la comprobación `if (get().status === "anonymous") return;`.

### 3.3 Cachés fuera de TanStack Query

Busca `Map`, objetos o variables a nivel de módulo que guarden datos del usuario, por ejemplo URLs `blob:` de fotos o documentos:

```bash
grep -rn "new Map\|createObjectURL" src --include=*.ts --include=*.tsx
```

Si alguna guarda datos de la cuenta:

- expón una función `clear…()`;
- llámala desde `resetSessionCache`;
- revoca las URL con `URL.revokeObjectURL`.

Lista en el PR cada una que encuentres, aunque no haya que tocarla.

### 3.4 Lo que NO se cambia

- Las claves de `lib/query-keys.ts`, porque cambiarlas rompería las invalidaciones que ya existen.
- El backend.

## 4. Verificación manual (pega el resultado en el PR)

En Chrome, con DevTools → Red → "Slow 4G":

1. Inicia sesión como A. Abre `/perfil/documentos`, `/perfil/reservas`, `/perfil/anfitrion` y `/notificaciones`. Cierra sesión. Inicia sesión como B en la misma pestaña y abre las mismas rutas. **No aparece ningún dato de A, ni un instante**: se ve el esqueleto de carga y luego los datos de B.
2. Inicia sesión como A. En la consola, `localStorage.removeItem("wheelby.token")`. Navega hasta provocar un 401 (expira la sesión). Inicia sesión como B. Mismo resultado que el paso 1.
3. Con A, recarga en `/perfil/documentos`: se ven los datos de A, sin pantallas en blanco ni parpadeos nuevos.
4. Como Administrador, abre `/admin/usuarios`. Cierra sesión. Entra como un usuario Estándar: no queda nada del panel en la caché. Compruébalo con React Query Devtools: la lista de consultas se vacía al cerrar sesión.
5. `npm run build` y `npm run lint` sin errores ni warnings nuevos.

## 5. Commit

`FE-SES-01: limpia la cache al cambiar de sesion`

## 6. Qué me devuelves

1. `git log --oneline main..HEAD`.
2. La salida de `npm run build` y `npm run lint`, antes y después.
3. El resultado de cada paso de la sección 4.
4. Las cachés de módulo que encontraste (3.3) y qué hiciste con cada una.
5. Toda desviación o duda.
