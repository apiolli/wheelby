# T4: verificación de cuenta para reservar y política de anfitriones

## 0. Antes de empezar

- Lee completos `AGENTS.md`, este documento, las secciones 4, 5, 12 y 14 del `README.md`, `docs/gestion-permisos/README.md` y `src/frontend/README.md`.
- Rama: `feature/verificacion-y-anfitriones`, desde `main` ya con T3 fusionada.
- Backend y frontend.
- **Migraciones:** una sola, nueva, en Permissions (`PermissionRequestAttachmentsAndTerms`). No se editan las existentes.
- **No se tocan:**
  - `PermissionRequestStateMachine.cs` ni `ReservationStateMachine.cs`;
  - el formato de los registros de auditoría (`permission.request-approved` y `permission.request-rejected`, porque sus pruebas comparan clave por clave).
- **Pruebas existentes que puedes editar solo para agregar una dependencia al constructor**, sin cambiar ninguna aserción y listándolas en el PR:
  - `Permissions.Test/.../CreatePermissionRequestHandlerTests.cs`;
  - `Wheelby.Test/Application/RequestReservationHandlerTests.cs`;
  - `Wheelby.Test/Application/Priority4Tests.cs`.

  Si otra prueba existente se rompe, **detente y avisa**.

- RD-03: Core/Permissions no conoce Wheelby. Todo lo específico (códigos, documentos que se piden, términos) vive en las definiciones de Wheelby.
- Backend: `docker build --target test .` en verde, y `docker compose down -v && docker compose up --build` arranca limpio.
- Frontend: guarda la línea base de `npm run build` y `npm run lint`. Al final, nada nuevo. Sin dependencias nuevas.
- Commits con el formato de `AGENTS.md` §2.1.
- Si algo no está claro, detente y pregunta.

## 1. Situación actual

- `RequestReservationCommandHandler` no comprueba ningún permiso: cualquier cuenta Estándar reserva.
- Pedir ser anfitrión es un clic: `HostSection` llama a `requestPermission("wheelby.publish-vehicle")` sin requisitos.
- `PermissionRequest` no admite adjuntos. `IPermissionDefinition` solo tiene `Code` y `Description`.
- El Administrador ya descarga cualquier documento con `GET /documents/{id}/content`. **No hace falta una ruta nueva de descarga.**

## 2. Reglas de negocio

### 2.1 Verificación de cuenta (permiso nuevo `wheelby.reserve-vehicle`)

1. Para **pedir una reserva** hace falta tener concedido `wheelby.reserve-vehicle`. Si no, responde 403 `reservation.account-not-verified`.
2. Para **solicitar** la verificación se adjuntan dos documentos **del propio usuario**:
   - `identity-card`: cédula de identidad, ambas caras;
   - `driver-license`: licencia de conducir vigente.

   Tipos permitidos: `application/pdf`, `image/jpeg` e `image/png`.

3. El Administrador **aprueba** si están completos y correctos. **Rechaza** con un motivo si llegan incompletos o con documentos erróneos. El usuario puede volver a solicitar después de un rechazo (ya funciona así hoy).
4. **Ningún usuario existente queda verificado**: no hay migración ni seed que conceda el permiso. Esto incluye a los anfitriones actuales, que deben verificarse para reservar.

### 2.2 Política de anfitriones (`wheelby.publish-vehicle`, que ya existe)

Para **enviar** la solicitud hace falta cumplir los tres requisitos:

1. Tener la cuenta verificada (requisito previo `wheelby.reserve-vehicle`). Si no, 403 `permission.prerequisite-missing`.
2. Adjuntar `vehicle-registration`: la matrícula del vehículo a nombre del solicitante.
3. Aceptar los términos de anfitrión vigentes, `TermsVersion = "anfitrion-2026-12"`. Si no, 400 en `acceptTerms`.

Quien ya tiene `wheelby.publish-vehicle` lo conserva.

### 2.3 Adjuntos

- Un mismo documento no puede ir en dos claves de la misma solicitud.
- No se aceptan claves que la definición no pide, ni claves repetidas.
- Si el usuario elimina un documento adjunto mientras la solicitud está pendiente, **aprobar responde 409** `permission.attachment-missing`, el estado no cambia, y el Administrador debe rechazarla.

## 3. Backend: Core/Permissions (genérico)

### 3.1 `Permissions.Contracts`

```csharp
public sealed record PermissionAttachmentRequirement(
    string Key, string Label, IReadOnlyList<string> AllowedContentTypes);

public interface IPermissionDefinition
{
    string Code { get; }
    string Description { get; }

    // Miembros con implementación por defecto: DemoPermissionDefinition compila sin cambios.
    string DisplayName => Code;
    IReadOnlyList<string> PrerequisiteCodes => [];
    IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments => [];
    string? TermsVersion => null; // null = no exige términos
}

public static class PermissionErrorCodes // si ya existe una clase de códigos, agrega aquí
{
    public const string PrerequisiteMissing = "permission.prerequisite-missing";
    public const string AttachmentNotOwner = "permission.attachment-not-owner";
    public const string AttachmentMissing = "permission.attachment-missing";
}
```

`IPermissionCatalog` agrega:

```csharp
IPermissionDefinition? Find(string permissionCode);
IReadOnlyList<IPermissionDefinition> All { get; }
```

`PermissionCatalog` los implementa con un `Dictionary<string, IPermissionDefinition>`.

`Permissions.Application` y `Permissions.Infrastructure` agregan la referencia a `Documents.Contracts`, de Core a Core. Compruébalo en el `.csproj` y anótalo en el PR.

### 3.2 `Permissions.Domain`

```csharp
// Owned de PermissionRequest. Tabla permissions."PermissionRequestAttachments".
public sealed class PermissionRequestAttachment
{
    public const int KeyMaxLength = 50;
    public string Key { get; private set; } = default!;
    public Guid DocumentId { get; private set; }
    private PermissionRequestAttachment() { }
    internal PermissionRequestAttachment(string key, Guid documentId) { Key = key; DocumentId = documentId; }
}
```

En `PermissionRequest`:

```csharp
public const int TermsVersionMaxLength = 50;

private readonly List<PermissionRequestAttachment> _attachments = [];
public IReadOnlyCollection<PermissionRequestAttachment> Attachments => _attachments;
public DateTime? TermsAcceptedAt { get; private set; }
public string? TermsVersion { get; private set; }

public static PermissionRequest Create(
    Guid requesterId, string permissionCode, DateTime utcNow,
    IReadOnlyDictionary<string, Guid>? attachments = null,
    string? acceptedTermsVersion = null)
```

Validaciones nuevas en `Create`, con `InvalidPermissionRequestDataException`:

- claves no vacías y de 50 caracteres como máximo;
- `DocumentId != Guid.Empty`;
- sin `DocumentId` repetido;
- `acceptedTermsVersion` de 50 caracteres como máximo;
- si viene `acceptedTermsVersion`, `TermsAcceptedAt = utcNow`.

Los parámetros opcionales mantienen compilando todas las llamadas existentes.

### 3.3 Persistencia

- `PermissionRequestConfiguration`:

```csharp
  builder.OwnsMany(r => r.Attachments, a =>
  {
      a.ToTable("PermissionRequestAttachments");
      a.WithOwner().HasForeignKey("PermissionRequestId");
      a.HasKey("PermissionRequestId", nameof(PermissionRequestAttachment.Key));
      a.Property(x => x.Key).HasMaxLength(PermissionRequestAttachment.KeyMaxLength);
  });
  builder.Property(r => r.TermsVersion).HasMaxLength(PermissionRequest.TermsVersionMaxLength);
```

Usa el `PropertyAccessMode.Field` que haga falta para `_attachments`.

- Migración nueva `PermissionRequestAttachmentsAndTerms`. Revisa que el `Up` solo agregue la tabla y las dos columnas, y que `Down` las quite.
- Los repositorios que leen solicitudes deben cargar `Attachments`. Con `OwnsMany` se cargan solos; compruébalo.

### 3.4 Crear la solicitud

```csharp
public sealed record PermissionAttachmentInput(string Key, Guid DocumentId);

public sealed record CreatePermissionRequestCommand(
    string PermissionCode,
    IReadOnlyList<PermissionAttachmentInput>? Attachments = null,
    bool AcceptTerms = false) : ICommand<Guid>;
```

El cuerpo HTTP de `POST /permissions/requests` amplía `CreatePermissionRequestRequest`. Los campos nuevos son opcionales:

```json
{
  "permissionCode": "wheelby.reserve-vehicle",
  "attachments": [
    { "key": "identity-card", "documentId": "..." },
    { "key": "driver-license", "documentId": "..." }
  ],
  "acceptTerms": false
}
```

El validador comprueba la forma: `Key` no vacía y de 50 caracteres como máximo, y `DocumentId` distinto de vacío.

El handler agrega `IDocumentAccess documents` **antes** del parámetro opcional `notifier`. Edita `CreatePermissionRequestHandlerTests.cs` solo para pasar un doble (`FakeDocumentAccess` en `TestSupport/`). Orden de comprobaciones:

| #   | Comprobación                                                                                                                                       | Si falla                                                                                       |
| --- | -------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------- |
| 1   | `catalog.Find(code)` existe                                                                                                                        | 400 (igual que hoy)                                                                            |
| 2   | Cada `PrerequisiteCodes` está concedido (`grants.ExistsAsync`)                                                                                     | 403 `permission.prerequisite-missing`, "Primero debes completar: {DisplayName del requisito}." |
| 3   | No hay una solicitud pendiente                                                                                                                     | 409 (igual que hoy)                                                                            |
| 4   | No está ya concedido                                                                                                                               | 409 (igual que hoy)                                                                            |
| 5   | Las claves enviadas son exactamente las de `RequiredAttachments`: sin faltantes, desconocidas ni repetidas, y sin un mismo documento en dos claves | 400 en `attachments`, con un mensaje que nombra la etiqueta que falta o sobra                  |
| 6   | Por cada adjunto, `documents.GetInfoAsync(id)` no es `null`                                                                                        | 400 en `attachments`: "El documento de {Label} no existe."                                     |
| 7   | `info.OwnerId == currentUser.Id`                                                                                                                   | 403 `permission.attachment-not-owner`, "Solo puedes adjuntar tus propios documentos."          |
| 8   | `info.ContentType` está en `AllowedContentTypes`                                                                                                   | 400 en `attachments`: "{Label} debe ser PDF, JPG o PNG."                                       |
| 9   | Si `TermsVersion != null`, `AcceptTerms == true`                                                                                                   | 400 en `acceptTerms`: "Debes aceptar los términos de anfitrión."                               |

Para devolver 400 con el campo, usa el mismo mecanismo que usan hoy los validadores (`ValidationException` de FluentValidation, con `PropertyName`), para que el `problem+json` tenga `errors.attachments` o `errors.acceptTerms`. Si en este proyecto no se puede lanzar desde un handler, detente y pregunta.

Después: `PermissionRequest.Create(..., attachments: dict, acceptedTermsVersion: def.TermsVersion if AcceptTerms)`. Una definición sin requisitos (`core.demo-action`) se comporta **exactamente** como hoy.

### 3.5 Aprobar

`ApprovePermissionRequestCommandHandler` agrega `IDocumentAccess`, antes de `notifier`. Edita las pruebas existentes que lo construyan **solo si** existen y solo en el constructor; lístalas.

Después de la comprobación 403 (propia solicitud) y **antes** de `Approve`: por cada adjunto, si `GetInfoAsync` devuelve `null`, responde 409 `permission.attachment-missing`: "Un documento adjunto fue eliminado. Rechaza la solicitud.". En ese caso no cambia el estado, no se concede nada, no notifica y no deja registro de auditoría.

Rechazar no cambia.

### 3.6 Lectura

- `PermissionRequestDTO` agrega:

```csharp
  string DisplayName,
  IReadOnlyList<PermissionRequestAttachmentDTO> Attachments,
  string? TermsVersion,
  DateTime? TermsAcceptedAt
  // PermissionRequestAttachmentDTO(string Key, string Label, Guid DocumentId,
  //                                string? FileName, string? ContentType, bool Missing)
```

- `Label` sale de la definición.
- `FileName` y `ContentType` salen de `IDocumentAccess`. Si el documento no existe, `Missing = true` y los dos van en `null`.
- Aplica a `GET /permissions/requests/mine` y a `GET /admin/permissions/requests`.
- `GET /permissions/catalog` (con sesión) → `200 [{ code, displayName, description, prerequisiteCodes, requiredAttachments: [{ key, label, allowedContentTypes }], termsVersion }]`.
- `GET /permissions/mine` (con sesión) → `200 { "codes": ["wheelby.reserve-vehicle"] }`, con los permisos concedidos del usuario actual. `IPermissionGrantRepository` agrega `ListCodesAsync(userId)`.

### 3.7 Notificaciones

Revisa `PermissionRequestNotifier`: los títulos y los mensajes deben usar `DisplayName`, no el código. Por ejemplo:

- "Nueva solicitud: Verificación de cuenta"
- "Tu verificación de cuenta fue aprobada"
- "Tu solicitud de anfitrión fue rechazada: {motivo}"

Si hoy usa `Description` o el código, cámbialo y agrega las pruebas.

## 4. Backend: Wheelby

### 4.1 Códigos y definiciones

```csharp
// WheelbyPermissionCodes
public const string ReserveVehicle = "wheelby.reserve-vehicle";

// WheelbyErrorCodes
public const string ReservationAccountNotVerified = "reservation.account-not-verified";

internal static class DocumentTypes
{
    public static readonly IReadOnlyList<string> PdfOrImage = ["application/pdf", "image/jpeg", "image/png"];
}
```

`Wheelby.Infrastructure/Permissions/ReserveVehiclePermissionDefinition.cs`, registrado en `DependencyInjection.cs` igual que `PublishVehiclePermissionDefinition`:

```csharp
internal sealed class ReserveVehiclePermissionDefinition : IPermissionDefinition
{
    public string Code => WheelbyPermissionCodes.ReserveVehicle;
    public string DisplayName => "Verificación de cuenta";
    public string Description => "Permite reservar vehículos. Requiere cédula y licencia de conducir.";
    public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
    [
        new("identity-card", "Cédula de identidad (ambas caras)", DocumentTypes.PdfOrImage),
        new("driver-license", "Licencia de conducir vigente", DocumentTypes.PdfOrImage),
    ];
}
```

`PublishVehiclePermissionDefinition`:

```csharp
public string DisplayName => "Anfitrión";
public IReadOnlyList<string> PrerequisiteCodes => [WheelbyPermissionCodes.ReserveVehicle];
public IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments =>
    [ new("vehicle-registration", "Matrícula del vehículo a tu nombre", DocumentTypes.PdfOrImage) ];
public string? TermsVersion => "anfitrion-2026-12";
```

### 4.2 Reservar

`RequestReservationCommandHandler` agrega `IPermissionChecker permissionChecker`. Edita `RequestReservationHandlerTests.cs` y `Priority4Tests.cs` **solo** para pasar un doble que devuelve `true`.

Orden:

1. 404, el vehículo no existe;
2. **403 `reservation.account-not-verified`**, "Verifica tu cuenta para reservar.";
3. 403, vehículo propio;
4. lo demás, sin cambios.

## 5. Pruebas nuevas

**`Permissions.Test`**, con un `FakeDocumentAccess` configurable en `TestSupport/` y definiciones de prueba propias (no las de Wheelby):

| Prueba                                                             | Comprueba                                                  |
| ------------------------------------------------------------------ | ---------------------------------------------------------- |
| `RF_VER_01_solicitar_sin_adjuntos_requeridos_responde_400`         | El error está en `attachments`                             |
| `RF_VER_01_adjunto_con_clave_desconocida_responde_400`             |                                                            |
| `RF_VER_01_clave_repetida_responde_400`                            |                                                            |
| `RF_VER_01_mismo_documento_en_dos_claves_responde_400`             |                                                            |
| `RF_VER_01_documento_inexistente_responde_400`                     |                                                            |
| `RF_VER_01_documento_ajeno_responde_403_attachment_not_owner`      |                                                            |
| `RF_VER_01_tipo_no_permitido_responde_400`                         |                                                            |
| `RF_VER_01_solicitud_valida_guarda_los_adjuntos`                   | Claves e ids exactos en la entidad guardada                |
| `RF_VER_01_permiso_sin_requisitos_sigue_igual`                     | `core.demo-action` sin adjuntos → se crea                  |
| `RF_ANF_01_sin_requisito_previo_responde_403_prerequisite_missing` | Y no se crea la solicitud                                  |
| `RF_ANF_01_sin_aceptar_terminos_responde_400`                      | El error está en `acceptTerms`                             |
| `RF_ANF_01_con_requisitos_guarda_version_y_fecha_de_terminos`      | `TermsVersion` y `TermsAcceptedAt == clock.UtcNow`         |
| `RF_VER_02_aprobar_con_adjunto_eliminado_responde_409_y_no_cambia` | Estado `Pending`, sin concesión, sin registro de auditoría |
| `RF_VER_02_aprobar_con_adjuntos_concede_el_permiso`                |                                                            |
| `RF_VER_03_dto_marca_missing_si_el_documento_ya_no_existe`         |                                                            |
| `RF_VER_04_catalogo_expone_requisitos`                             |                                                            |
| `RF_VER_04_mine_devuelve_solo_los_concedidos_del_usuario`          |                                                            |
| `RF_VER_04_rutas_catalog_y_mine_existen_y_exigen_sesion`           | Con `DataSources` (`AGENTS.md` §8)                         |
| `RF_VER_06_notificacion_usa_el_nombre_visible`                     | El título contiene "Verificación de cuenta" y no el código |

**`Wheelby.Test`**

| Prueba                                                                  | Comprueba                                                                |
| ----------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| `RF_VER_05_reservar_sin_verificacion_responde_403_account_not_verified` | Y no se crea la reserva                                                  |
| `RF_VER_05_reservar_verificado_crea_la_reserva`                         |                                                                          |
| `RF_VER_05_reserva_de_vehiculo_inexistente_sigue_respondiendo_404`      | Precedencia                                                              |
| `RF_VER_05_definiciones_registradas_con_sus_requisitos`                 | Desde DI: las claves, el requisito previo del anfitrión y `TermsVersion` |

## 6. Frontend (`src/frontend/src`)

### 6.1 API, tipos y hooks

- `types/types.ts`:

```ts
export interface PermissionAttachment {
  key: string;
  label: string;
  documentId: string;
  fileName: string | null;
  contentType: string | null;
  missing: boolean;
}
// PermissionRequest agrega: displayName, attachments, termsVersion, termsAcceptedAt
export interface PermissionDefinition {
  code: string;
  displayName: string;
  description: string;
  prerequisiteCodes: string[];
  requiredAttachments: {
    key: string;
    label: string;
    allowedContentTypes: string[];
  }[];
  termsVersion: string | null;
}
```

- `api/wheelby.api.ts`:

```ts
export const requestPermission = (
  code: string,
  attachments?: { key: string; documentId: string }[],
  acceptTerms = false,
) =>
  wheelbyApi
    .post<{
      id: string;
    }>("/permissions/requests", { permissionCode: code, attachments, acceptTerms })
    .then((r) => r.data);
export const getPermissionCatalog = () =>
  wheelbyApi
    .get<PermissionDefinition[]>("/permissions/catalog")
    .then((r) => r.data);
export const getMyPermissions = () =>
  wheelbyApi
    .get<{ codes: string[] }>("/permissions/mine")
    .then((r) => r.data.codes);
```

Actualiza **todas** las llamadas existentes a `requestPermission`.

- `lib/permissions.ts`: `export const RESERVE_VEHICLE = "wheelby.reserve-vehicle";`
- `lib/query-keys.ts`:
  - `permissionCatalog: ["permissions", "catalog"]`;
  - `myPermissions: ["permissions", "granted"]`.
- `hooks/usePermissions.ts`:
  - `useMyPermissions()`;
  - `useIsVerified()` → `codes.includes(RESERVE_VEHICLE)`;
  - `usePermissionDefinition(code)`.
- `NotificationsSync`: con los tipos `permission.request-*`, invalida también `["permissions"]`.

### 6.2 Componente `features/profile/components/DocumentSlot.tsx`

Un "hueco" para un documento requerido. Props: `{ label: string; allowedContentTypes: string[]; value: string | null; onChange(id: string | null): void; error?: string }`.

- **Elegir uno ya subido:** un `Select` con los documentos del usuario (`GET /documents`, la clave `documents` que ya existe), filtrados por `allowedContentTypes`.
- **Subir uno nuevo:** reutiliza la subida y la validación de `DocumentsManager` (`documentSchema`, `MAX_DOCUMENT_BYTES`). Al terminar, selecciona el nuevo e invalida `documents`.
- Muestra el nombre del archivo elegido, con un botón para quitarlo.
- El texto de error va asociado con `aria-describedby`.

### 6.3 Sección de perfil "Verificación" (`/perfil/verificacion`)

- `features/profile/sections.ts`: agrega `{ id: "verificacion", label: "Verificación", description: "Cédula y licencia", icon: BadgeCheck, standardOnly: true }` después de "Seguridad". `ProfilePage` la monta.
- `sections/VerificationSection.tsx`. Su estado sale de `useIsVerified()` y de la última solicitud de `RESERVE_VEHICLE` en `requests/mine`:

| Estado        | Contenido                                                                                                                                                                                                                                                                                                   |
| ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Sin solicitud | Texto: "Para reservar necesitamos confirmar tu identidad. Un administrador revisa tus documentos." Un `DocumentSlot` por cada `requiredAttachments` de la definición (del catálogo, no fijos en el código). Botón "Enviar a revisión", deshabilitado hasta completar todos. Enlace a `/politicas#reservas`. |
| Pendiente     | Badge "En revisión" con la fecha de envío y la lista de archivos enviados. Sin formulario.                                                                                                                                                                                                                  |
| Rechazada     | Alerta con el motivo y la fecha. El mismo formulario, con los documentos anteriores preseleccionados (los que no estén `missing`).                                                                                                                                                                          |
| Verificada    | Badge "Cuenta verificada" con la fecha de aprobación.                                                                                                                                                                                                                                                       |

- Un 400 de la API se muestra en el hueco correspondiente con `toApiError(error).fields`.
- `?volver=<ruta>`: valida que sea una ruta interna con `lib/redirect.ts`. En el estado "Pendiente" o "Verificada", muestra el enlace "Volver a tu reserva".

### 6.4 Reservar

`features/marketplace/reserve/ReservePage.tsx` y el botón "Reservar" de la ficha del vehículo:

- Si `useIsVerified()` es `false`, el formulario de confirmación se sustituye por la tarjeta `VerifyAccountCard`:
  - título "Verifica tu cuenta para reservar";
  - el estado de la solicitud si existe ("En revisión" o "Rechazada: {motivo}");
  - botón o enlace a `/perfil/verificacion?volver=<pathname+search actual>`.
- Si `POST /reservations` responde 403 con `code === "reservation.account-not-verified"`:
  - invalida `queryKeys.myPermissions`;
  - muestra la misma tarjeta, sin toast genérico.
- Mientras `useMyPermissions` carga, se muestra el esqueleto. No se muestra el formulario y luego se quita.

### 6.5 Anfitrión (`features/profile/sections/HostSection.tsx`)

- "Conviértete en anfitrión" y "Volver a solicitar" ya **no** envían. Abren `HostApplicationSheet.tsx`, un `Sheet`, con:
  1. **Requisitos**, una lista con ícono y texto. El estado no se transmite solo con color: cada uno dice "Cumplido" o "Falta".
     - "Cuenta verificada": si falta, enlace a `/perfil/verificacion?volver=/perfil/anfitrion`.
     - "Matrícula del vehículo".
     - "Aceptar los términos".
  2. Un `DocumentSlot` por cada `requiredAttachments` de la definición de `PUBLISH_VEHICLE`.
  3. Los términos: lista de `HOST_TERMS` en un contenedor con `max-h` y desplazamiento, la versión visible y un `Checkbox`: "Leí y acepto los términos de anfitrión (versión anfitrion-2026-12)".
  4. El botón "Enviar solicitud". Si falta la verificación, está deshabilitado con `DisabledHint`: "Primero verifica tu cuenta". También está deshabilitado mientras falten documentos o la aceptación.
- `features/profile/host-terms.ts`:

```ts
export const HOST_TERMS_VERSION = "anfitrion-2026-12";
export const HOST_TERMS = [
  "Publicas solo vehículos que son tuyos o que estás autorizado a alquilar, con la matrícula a tu nombre.",
  "El vehículo tiene el seguro y la revista vigentes durante cada alquiler.",
  "Las fotos y los datos del anuncio corresponden al vehículo real.",
  "Respondes cada solicitud de reserva antes de que venza y cumples las reservas que confirmas.",
  "Entregas el vehículo limpio, con el combustible acordado y en el estado del anuncio.",
  "Wheelby puede retirar tu permiso de anfitrión si incumples estas reglas.",
] as const;
```

Si `HOST_TERMS_VERSION` no coincide con el `termsVersion` del catálogo, muestra un error ("Los términos cambiaron; recarga la página") y no permite enviar.

### 6.6 Página pública `/politicas`

- `features/policies/PoliciesPage.tsx`, una ruta pública en `router/app.router.tsx` y `router/pages.ts`.
- Sección `#reservas`, "Política de reservas":
  - qué se verifica (identidad y licencia), para qué, y qué documentos (cédula por ambas caras y licencia vigente, en PDF, JPG o PNG de hasta 10 MB);
  - un administrador los revisa;
  - si se rechaza, se ve el motivo y se puede reenviar;
  - los documentos solo los ven el usuario y los administradores.
- Sección `#anfitriones`, "Política de anfitriones": los tres requisitos y `HOST_TERMS`, importados (no se duplica el texto).
- Enlaces desde el pie del marketplace, desde `VerificationSection` y desde `HostApplicationSheet`.

### 6.7 Administrador (`features/admin/sections/VerificationsSection.tsx`)

- En cada tarjeta:
  - el tipo con `displayName`, en un `Badge`;
  - el solicitante (como hoy);
  - la lista de adjuntos: `label`, `fileName` y el botón "Ver".
- "Ver" descarga `GET /documents/{documentId}/content` como blob y lo abre en una pestaña nueva con `URL.createObjectURL`. Revoca la URL con `setTimeout(..., 60_000)`. Si ya existe una función de descarga de documentos en el proyecto, reutilízala.
- Un adjunto `missing` muestra "Eliminado por el usuario", sin el botón "Ver".
- En las de anfitrión: "Aceptó los términos {termsVersion} el {fecha}".
- Rechazo (`ReasonAction`): agrega chips de motivos rápidos que **rellenan** el texto. Sigue siendo editable y con el mínimo de 10 caracteres que ya existe.
  - "Documentos incompletos: falta una cara de la cédula."
  - "El documento no es legible."
  - "El documento no corresponde al titular de la cuenta."
  - "La licencia de conducir está vencida."
  - "La matrícula no está a nombre del solicitante."
- Aprobar con 409 `permission.attachment-missing`: muestra el mensaje de la API en la tarjeta y la solicitud sigue en la lista.

### 6.8 README del frontend

- Rutas nuevas: `/perfil/verificacion` (con el parámetro `?volver=`) y `/politicas` (con las anclas `#reservas` y `#anfitriones`).
- Una nota: reservar exige la verificación, y la solicitud de anfitrión exige la verificación, la matrícula y los términos.

## 7. README raíz

- **Sección 4 (frentes):**
  - antes de cualquier paso que reserve, el paso "Verificar la cuenta", con cuerpos JSON completos:
    1. `POST /documents` dos veces (cédula y licencia);
    2. `POST /permissions/requests` con `wheelby.reserve-vehicle` y `attachments`;
    3. como Administrador, `POST /admin/permissions/requests/{id}/approve`;
  - el frente de anfitrión agrega la matrícula y `"acceptTerms": true`;
  - cada error nuevo, con un ejemplo: 403 `reservation.account-not-verified`, 403 `permission.prerequisite-missing` y 400 en `acceptTerms`.
- **Sección nueva "Verificación y anfitriones":**
  - las reglas de la sección 2 de este documento;
  - las rutas nuevas y las que cambian;
  - los códigos de error;
  - que **ningún usuario existente queda verificado**;
  - la versión de los términos y cómo se cambia (subir la versión en la definición y en `host-terms.ts`).
- La sección 9 (SQL): una consulta para ver solicitudes con sus adjuntos.
- Actualiza el conteo de pruebas.

## 8. Verificación manual (pega el resultado en el PR)

Con `docker compose down -v && docker compose up --build`, y Ana y Beto creados según la sección 4:

1. Ana, sin verificar, abre un vehículo y pulsa "Reservar": ve la tarjeta de verificación. Por Swagger, `POST /reservations` → 403 `reservation.account-not-verified`.
2. Ana, desde `/perfil/verificacion`, sube solo la cédula: el botón sigue deshabilitado. Por Swagger, con un solo adjunto → 400 en `attachments`.
3. Ana envía la cédula y la licencia: queda "En revisión".
4. El Administrador, en `/admin/verificaciones`, ve "Verificación de cuenta" y abre los dos archivos. Rechaza con el motivo rápido "El documento no es legible.". Ana recibe la notificación con el motivo y ve el formulario otra vez.
5. Ana reenvía, el Administrador aprueba y Ana reserva. La tarjeta ya no aparece.
6. Beto, sin verificar, abre "Conviértete en anfitrión": "Cuenta verificada" dice "Falta" y el botón está deshabilitado. Por Swagger → 403 `permission.prerequisite-missing`.
7. Beto se verifica. Envía la solicitud de anfitrión sin aceptar los términos (Swagger) → 400 en `acceptTerms`. Con todo correcto, el Administrador aprueba y Beto publica.
8. Ana envía otra solicitud de anfitrión y luego borra su matrícula en `/perfil/documentos`. El Administrador aprueba → 409. En la tarjeta, el adjunto aparece como "Eliminado por el usuario". El Administrador rechaza.
9. Por Swagger, Ana adjunta un `documentId` de Beto → 403 `permission.attachment-not-owner`.
10. `/admin/auditoria` muestra las aprobaciones y los rechazos con el formato de siempre.
11. `/politicas` se ve sin sesión, y sus enlaces funcionan desde el pie, la verificación y el `Sheet`.
12. `npm run build` y `npm run lint` sin nada nuevo.

## 9. Commits

1. `RF-VER-01: agrega adjuntos a las solicitudes` (dominio, migración, handler de crear y pruebas)
2. `RF-ANF-01: agrega requisitos y terminos` (requisito previo, términos, definiciones de Wheelby y pruebas)
3. `RF-VER-02: valida adjuntos al aprobar`
4. `RF-VER-04: expone catalogo y permisos propios`
5. `RF-VER-05: exige verificacion para reservar`
6. `RF-VER-01: agrega la verificacion en el perfil`
7. `RF-ANF-01: agrega la solicitud de anfitrion`
8. `RF-VER-02: muestra adjuntos al administrador`
9. `RF-VER-01: agrega pagina de politicas`
10. `RF-VER-01: documenta verificacion y anfitriones`

Cada commit compila con la suite en verde. Los de frontend, además, con `npm run build`.

## 10. Qué me devuelves

1. `git log --oneline main..HEAD`.
2. La salida de `docker build --target test .`, con el conteo antes y después.
3. La salida de `npm run build` y `npm run lint`, antes y después.
4. El `Up` de la migración nueva, completo.
5. `git diff main -- '*Tests.cs'` limitado a las pruebas **existentes** que editaste, para comprobar que solo cambiaron constructores.
6. La verificación manual, paso por paso.
7. Toda desviación o duda.
