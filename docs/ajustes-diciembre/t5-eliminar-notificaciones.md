# T5: eliminar notificaciones leídas

## 0. Antes de empezar

- Lee completos `AGENTS.md`, este documento, la sección 12 del `README.md` y `src/frontend/README.md`.
- Rama: `feature/eliminar-notificaciones`, desde `main` ya con T2 fusionada.
- Backend y frontend en la misma tarea. **Sin migraciones** (no cambia el esquema).
- No se editan pruebas existentes.
- Backend: `docker build --target test .` en verde, y `docker compose up --build` arranca limpio.
- Frontend: guarda la línea base de `npm run build` y `npm run lint`. Al final, nada nuevo.
- Commits con el formato de `AGENTS.md` §2.1.
- Si algo no está claro, detente y pregunta.

## 1. Reglas

1. Solo se elimina una notificación **leída** (`ReadAt != null`). Una no leída responde **409** `notification.unread`.
2. Solo la elimina su destinatario. La de otro usuario responde **404**, el mismo mensaje que una que no existe (CA-NOT-05.2).
3. El borrado es **físico**: la fila desaparece.
4. El correo encolado (`QueuedEmail`) **no se toca**. Revisa la configuración de EF de `Notification` y `QueuedEmail`. Si hay una FK con borrado en cascada de la notificación hacia el correo, detente y avisa.
5. "Eliminar leídas" borra solo las leídas **del usuario actual**.
6. Las notificaciones no son parte del historial de auditoría. No se agrega ningún registro.

## 2. Backend (`src/backend/src/Core/Notifications`)

### 2.1 Códigos de error

En `NotificationErrorCodes`:

```csharp
public const string NotificationUnread = "notification.unread";
```

### 2.2 Repositorio

En `INotificationRepository` y su implementación:

```csharp
void Remove(Notification notification);

// Borra las leídas del destinatario y devuelve cuántas borró.
Task<int> DeleteReadForRecipientAsync(Guid recipientId, CancellationToken cancellationToken);
```

`DeleteReadForRecipientAsync` usa `ExecuteDeleteAsync` sobre `RecipientId == recipientId && ReadAt != null`. **`ExecuteDeleteAsync` no funciona con EF InMemory.** Agrega un camino alternativo, solo cuando `db.Database.IsInMemory()`, que cargue las filas y use `RemoveRange` + `SaveChangesAsync`. Explícalo con un comentario y en el PR.

### 2.3 Comandos

`Application/Features/DeleteNotification/DeleteNotificationCommand.cs`:

```csharp
// DELETE /notifications/{id} (RF-NOT-12).
public sealed record DeleteNotificationCommand(Guid Id) : ICommand;

internal sealed class DeleteNotificationCommandHandler(
    INotificationRepository notifications,
    INotificationsUnitOfWork unitOfWork,
    ICurrentUser currentUser) : IRequestHandler<DeleteNotificationCommand, Unit>
{
    public async Task<Unit> Handle(DeleteNotificationCommand request, CancellationToken ct)
    {
        var notification = await notifications.GetForRecipientAsync(request.Id, currentUser.Id, ct)
            ?? throw new NotFoundException("La notificación no existe.", NotificationErrorCodes.NotificationNotFound);

        if (!notification.IsRead)
            throw new ConflictException("Solo se pueden eliminar notificaciones leídas.", NotificationErrorCodes.NotificationUnread);

        notifications.Remove(notification);
        await unitOfWork.SaveChangesAsync(ct);
        return Unit.Value;
    }
}
```

`Application/Features/DeleteReadNotifications/DeleteReadNotificationsCommand.cs`:

```csharp
// DELETE /notifications/read (RF-NOT-12).
public sealed record DeleteReadNotificationsCommand : ICommand<DeleteReadNotificationsResult>;
public sealed record DeleteReadNotificationsResult(int Deleted);
// Handler: return new(await notifications.DeleteReadForRecipientAsync(currentUser.Id, ct));
```

Si `ConflictException` no acepta un `code`, usa el constructor que ya usen las otras excepciones con código. No crees una excepción nueva.

### 2.4 Endpoints

En el grupo autenticado `/notifications` (`Infrastructure/Endpoints`):

| Método y ruta                     | Respuestas                                                                   |
| --------------------------------- | ---------------------------------------------------------------------------- |
| `DELETE /notifications/{id:guid}` | 204; 404 `notification.not-found`; 409 `notification.unread`; 401 sin sesión |
| `DELETE /notifications/read`      | 200 `{ "deleted": n }` (0 si no había ninguna); 401 sin sesión               |

La restricción `:guid` evita que `read` choque con `{id}`. Compruébalo en una prueba de rutas.

## 3. Pruebas (`Notifications.Test`)

Las pruebas siguen RD-12: sin levantar la app, en tres fases y cada una independiente, con EF InMemory y un nombre de base único por prueba.

| Prueba                                                        | Comprueba                                                                                                                     |
| ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------- |
| `RF_NOT_12_eliminar_una_leida_la_borra`                       | Ya no está en el `DbContext`                                                                                                  |
| `RF_NOT_12_eliminar_una_no_leida_responde_409_y_no_la_borra`  | `ConflictException` con el código, y la fila sigue                                                                            |
| `RF_NOT_12_eliminar_una_ajena_responde_404_y_no_la_borra`     | `NotFoundException`, y la fila del otro sigue                                                                                 |
| `RF_NOT_12_eliminar_una_inexistente_responde_404`             |                                                                                                                               |
| `RF_NOT_12_eliminar_leidas_borra_solo_las_leidas_del_usuario` | Datos: 2 leídas y 1 no leída propias, y 1 leída ajena. `Deleted == 2`, y quedan la no leída propia y la ajena                 |
| `RF_NOT_12_eliminar_leidas_sin_ninguna_devuelve_0`            |                                                                                                                               |
| `RF_NOT_12_eliminar_no_toca_el_correo_encolado`               | La notificación tenía `EmailId`; el `QueuedEmail` sigue en el contexto                                                        |
| `RF_NOT_12_rutas_de_eliminar_existen_y_exigen_sesion`         | Las dos rutas `DELETE`, leídas con `((IEndpointRouteBuilder)app).DataSources` (`AGENTS.md` §8), con metadatos de autorización |

## 4. Frontend (`src/frontend/src`)

### 4.1 API

En `api/notifications.api.ts`:

```ts
export const deleteNotification = (id: string) =>
  wheelbyApi.delete(`/notifications/${id}`).then(() => undefined);

export const deleteReadNotifications = () =>
  wheelbyApi
    .delete<{ deleted: number }>("/notifications/read")
    .then((r) => r.data);
```

### 4.2 Hooks

`features/notifications/hooks/useDeleteNotification.ts` (mutación optimista):

- `onMutate(id)`:
  - `await queryClient.cancelQueries({ queryKey: ["notifications", "list"] })`;
  - guarda las páginas actuales y quita el item de cada página cacheada con `setQueriesData`, restando 1 de `totalItems`.
- `onError`: restaura lo guardado y muestra un toast con `errorMessage(error)`.
- `onSuccess`: `showToast("Notificación eliminada")`.
- `onSettled`: `invalidateQueries({ queryKey: queryKeys.notificationsAll })`.

`useDeleteReadNotifications.ts`:

- `onSuccess({ deleted })`: `showToast(deleted === 1 ? "Se eliminó 1 notificación" : \`Se eliminaron ${deleted} notificaciones\`)`;
- `onSettled`: invalida `queryKeys.notificationsAll`.

### 4.3 `features/notifications/NotificationsPage.tsx`

- **Botón por notificación**, solo si `notification.readAt !== null`:

```tsx
<Tooltip>
  <TooltipTrigger
    render={
      <Button
        variant="ghost"
        size="icon"
        aria-label="Eliminar notificación"
        onClick={(e) => {
          e.stopPropagation();
          remove.mutate(n.id);
        }}
        disabled={remove.isPending && remove.variables === n.id}
      >
        <Trash2 className="size-4" />
      </Button>
    }
  />
  <TooltipContent>Eliminar</TooltipContent>
</Tooltip>
```

- Usa la API de `Tooltip` que ya se use en el proyecto (revisa `EmailsSection`).
- El clic no debe activar el enlace ni marcar como leída la notificación.
- Las no leídas **no** muestran el botón.
- **"Eliminar leídas"** en la cabecera:
  - visible solo si el filtro actual puede contener leídas (todas o leídas) y hay al menos una leída en la página;
  - envuelto en `ConfirmAction`, con el título "¿Eliminar las notificaciones leídas?", la descripción "Se borrarán de forma permanente. No se puede deshacer." y el botón "Eliminar", en variante destructiva.
- **Página vacía.** Si después de eliminar la página actual queda vacía y `pagina > 1`, quita o baja `pagina` en la URL con `setParams(..., { replace: true })`.
- La salida del item usa la `AnimatePresence` que ya tiene la lista.
- **`NotificationBell` no cambia**: solo muestra no leídas.

### 4.4 README del frontend

En la sección de notificaciones de `src/frontend/README.md`, agrega: "Las leídas se pueden eliminar una por una o todas a la vez; el borrado es permanente y no afecta a los correos enviados."

## 5. README raíz

En la sección 12 (Notificaciones):

- agrega las dos rutas a la tabla de rutas, con sus respuestas;
- agrega un paso para verlas funcionar:
  1. marca una como leída;
  2. `DELETE /notifications/<id>` → 204;
  3. con una no leída → 409;
  4. `DELETE /notifications/read` → `{ "deleted": n }`.

Actualiza el conteo de pruebas de la sección "Pruebas".

## 6. Verificación manual (pega el resultado en el PR)

1. En `/notificaciones`, las leídas muestran la papelera y las no leídas no.
2. Eliminar una: desaparece al instante, sale el toast, y al recargar sigue sin aparecer.
3. Con la API detenida, eliminar una: vuelve a aparecer y sale un toast de error.
4. "Eliminar leídas": confirma, y quedan solo las no leídas. El número de la campana no cambia.
5. En la última página, eliminar la única notificación: la pantalla baja a la página anterior.
6. Por Swagger:
   - una no leída → 409;
   - una de otra cuenta → 404;
   - sin token → 401.
7. En `psql`, el `QueuedEmail` de una notificación eliminada sigue en `notifications."QueuedEmails"`.

## 7. Commits

1. `RF-NOT-12: elimina notificaciones leidas` (backend, pruebas y README raíz)
2. `RF-NOT-12: agrega eliminar en la bandeja` (frontend y su README)

## 8. Qué me devuelves

1. `git log --oneline main..HEAD`.
2. La salida de `docker build --target test .`, con el conteo antes y después.
3. La salida de `npm run build` y `npm run lint`, antes y después.
4. La verificación manual, paso por paso.
5. Cómo resolviste `ExecuteDeleteAsync` con InMemory, y lo que encontraste de la FK con `QueuedEmail`.
6. Toda desviación o duda.
