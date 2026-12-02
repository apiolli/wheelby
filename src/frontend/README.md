# Wheelby · Frontend

Interfaz web de Wheelby. Implementa el diseño de `apiolli/wheelby-design` sobre la API real del backend (`src/backend`), solo con las funciones que la API ya ofrece.

## Arranque

Hay dos formas. En las dos la app queda en `http://localhost:5173`, el origen que la API ya permite por CORS.

**Con Docker (lo que sigue el README principal).** Desde la raíz del repositorio, `docker compose up --build` levanta también el servicio `web`: compila la app con Node (`Dockerfile`, etapa 1) y la sirve con nginx (etapa 2, `nginx.conf`), que devuelve `index.html` para cualquier ruta, así que recargar en `/vehiculos/<id>` funciona. La URL de la API se fija al construir con `VITE_API_URL` (por defecto `http://localhost:8080`); el `.env` de esta carpeta nunca entra en la imagen (`.dockerignore`).

**En modo desarrollo, sin Docker.** Requiere Node `^20.19.0 || >=22.12.0` y la API corriendo. Si el servicio `web` está levantado, detenlo antes (`docker compose stop web`) para liberar el puerto 5173.

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + build de producción
npm run lint
```

La URL de la API se configura con `VITE_API_URL` (ver `.env.example`; por defecto `http://localhost:8080`).

**Activación de cuentas:** el enlace del correo debe abrir la página del frontend. En el `.env` de la raíz, usa `App__ActivationUrl=http://localhost:5173/auth/activar`. La página llama a `POST /auth/activate` y lleva al login.

## Stack

| Para qué | Librería |
| --- | --- |
| Navegación | React Router 8 (`createBrowserRouter`) |
| Datos del servidor | axios + TanStack Query |
| Estado global | Zustand: sesión (`src/stores/session.store.ts`) y campana abierta (`src/stores/notifications.store.ts`) |
| Validaciones | Zod (`src/lib/schemas.ts`): formularios y parámetros de la URL |
| Animaciones | Motion (`m.*` con `LazyMotion strict`); GSAP solo en la coreografía ya existente de las páginas de acceso |
| UI | Tailwind 4 + primitivos estilo shadcn sobre Base UI (`src/components/ui`) |

## Navegación por URL

Todo lo que se ve vive en la ruta o en su query string, así se puede enlazar, recargar y usar atrás/adelante:

| Ruta | Qué muestra | Parámetros |
| --- | --- | --- |
| `/auth/login`, `/auth/registro`, `/auth/recuperar` | Acceso | `?redirect=` (vuelta tras iniciar sesión) |
| `/auth/activar` | Activación desde el correo | `?userId=&token=` |
| `/terminos`, `/privacidad` | Textos legales (con o sin sesión) | — |
| `/politicas` | Política de reservas y de anfitriones (con o sin sesión) | anclas `#reservas` y `#anfitriones` |
| `/` | Catálogo de vehículos libres (solo rol Estándar) | `?desde=&hasta=&moneda=DOP\|USD\|EUR&tipo=&ciudad=&pagina=` |
| `/buscar` | Resultados de la búsqueda por fechas, moneda, tipo y ciudad (solo Estándar) | `?desde=&hasta=&moneda=&tipo=auto\|moto\|bicicleta\|scooter\|otro&ciudad=` |
| `/vehiculos/:id` | Ficha del vehículo: fotos, tipo, ciudad, descripción, disponibilidad, precio y reseñas (solo Estándar) | `?desde=&hasta=&moneda=` |
| `/reservar/:vehiculoId` | Revisar y enviar la solicitud de reserva (solo Estándar) | `?desde=&hasta=&moneda=` |
| `/reservas/:id` | Detalle de una reserva: línea de tiempo, acciones, documentos y reseñas (las dos partes y el Administrador) | — |
| `/anfitrion/vehiculos` | Mis vehículos (anfitrión verificado) | `?pagina=` |
| `/anfitrion/vehiculos/nuevo`, `/anfitrion/vehiculos/:id` | Publicar o editar un vehículo | — |
| `/anfitrion/reservas` | Reservas recibidas (confirmar, rechazar, iniciar, completar, cancelar) | `?pestana=solicitudes\|confirmadas\|en-curso\|historial&vehiculo=<id>` |
| `/anfitrion/ingresos` | Ingresos por vehículo en un período | `?desde=&hasta=&vista=tabla` |
| `/notificaciones` | Bandeja de notificaciones (los dos roles) | `?filtro=todas\|no-leidas\|leidas&pagina=` |
| `/perfil/cuenta`, `seguridad`, `documentos` | Perfil | `documentos?pagina=` |
| `/perfil/notificaciones` | Correo y avisos: recibir también por correo (los dos roles) | — |
| `/perfil/reservas` | Reservas como arrendatario | `?pagina=` |
| `/perfil/verificacion` | Verificación de cuenta: cédula y licencia, y su estado (solo Estándar) | `?volver=<ruta interna>` (validada con `lib/redirect.ts`) |
| `/perfil/anfitrion` | Solicitar ser anfitrión (con sus requisitos), "Mis solicitudes" por mes y mis documentos | `?desde=&hasta=&vista=tabla` |
| `/admin` | Resumen (solo Administrador) | — |
| `/admin/usuarios` | Usuarios y sus acciones | `?q=&rol=&estado=&pagina=&cuenta=<id>` |
| `/admin/verificaciones` | Solicitudes de permiso pendientes, con sus adjuntos y términos | — |
| `/admin/reservas` | Todas las reservas | `?estado=&pagina=` |
| `/admin/documentos` | Documentos de todas las cuentas | `?pagina=` |
| `/admin/correos` | Cola de correos: estado, intentos y último error (sin el cuerpo) | `?estado=pendiente\|enviado\|fallido&pagina=&correo=<id>` |
| `/admin/reportes` | Reportes de ingresos y de solicitudes de permiso | `?reporte=ingresos\|permisos&desde=&hasta=&vista=tabla` |
| `/admin/auditoria` | Historial de auditoría, solo lectura | `?usuario=<id>&tipo=usuario\|solicitud\|documento&entidad=<id>&accion=&desde=&hasta=&pagina=&registro=<id>` |

`/perfil/solicitudes`, la ruta anterior de las reservas recibidas, redirige a `/anfitrion/reservas`. Las rutas `/anfitrion/*` exigen el permiso de publicar; sin él muestran un 403. Un parámetro inválido se ignora y se usa su valor por defecto.

Sin sesión, cualquier ruta protegida lleva a `/auth/login?redirect=…`. Un 401 en cualquier llamada cierra la sesión y muestra "Tu sesión expiró".

## Notificaciones

La API no tiene tiempo real: el cliente **consulta cada 30 s** `GET /notifications?read=false&page=1&pageSize=5`. Solo con sesión y no en segundo plano (al volver a la pestaña consulta enseguida); mientras se ve la franja "Sin conexión", el sondeo se pausa.

- **Campana** en todos los headers (miembro, Administrador, móvil y panel) con el número de no leídas ("9+" si pasa de 9). Abre las 5 últimas (Popover en escritorio, Sheet en móvil) y "Ver todas" lleva a `/notificaciones`.
- **Título de la pestaña:** `(N) Wheelby` mientras haya no leídas; `Wheelby` con 0.
- **Al llegar notificaciones nuevas** se invalidan las consultas que cambiaron (la reserva y las listas de reservas; el estado de anfitrión, así el menú cambia sin recargar; las solicitudes pendientes del panel) y se muestra **un solo** toast "Tienes N notificaciones nuevas" con "Ver" (ninguno si la campana está abierta o ya estás en la bandeja).
- **Fallos del sondeo:** silenciosos. Se conserva el último dato y no hay toasts; solo `/notificaciones` avisa "No pudimos actualizar" con reintento.
- **Marcar como leída** es optimista: resta 1 y la quita de la vista previa y de "No leídas". Si falla, se revierte y se muestra el error; un 404 solo vuelve a consultar. Abrir una notificación la marca **antes** de navegar, aunque el destino luego responda 403 o 404. No existe "marcar todas".
- **Eliminar:** las leídas se pueden eliminar una por una o todas a la vez; el borrado es permanente y no afecta a los correos enviados. La papelera de cada leída es optimista (sale al instante y, si falla, vuelve con un toast de error). "Eliminar leídas" (en "Todas" y "Leídas", si la página muestra alguna leída) pide confirmación y borra todas las leídas del usuario, no solo las de la página. Si la página queda vacía, se vuelve a la anterior. La campana no cambia: solo muestra no leídas.
- **Preferencia:** `/perfil/notificaciones` enciende o apaga el correo de cada notificación. La bandeja no se apaga, y los correos de cuenta (activación y recuperación) se envían siempre.

A dónde lleva cada tipo (`src/lib/notifications.ts`):

| Tipo | Destino |
| --- | --- |
| `permission.request-created` | `/admin/verificaciones` |
| `permission.request-approved`, `permission.request-rejected` | `/perfil/anfitrion` (también las de verificación: el tipo no distingue el permiso, y no se decide con el texto) |
| `reservation.*` con `referenceId` | `/reservas/{referenceId}` |
| `referenceId` nulo o tipo desconocido | Sin enlace (un tipo desconocido usa un ícono genérico) |

## Verificación y anfitriones

- **Reservar exige la cuenta verificada** (`wheelby.reserve-vehicle`). Sin ella, `/reservar/:id` muestra "Verifica tu cuenta para reservar" en lugar del formulario (también si `POST /reservations` responde 403 `reservation.account-not-verified`), con el enlace a `/perfil/verificacion?volver=…`. Mientras se consultan los permisos (`GET /permissions/mine`) se ve el esqueleto, nunca el formulario.
- **La solicitud de anfitrión exige la verificación, la matrícula y aceptar los términos** (`HostApplicationSheet`). Cada requisito dice "Cumplido" o "Falta". Los términos viven en `features/profile/host-terms.ts`, con su versión, que debe coincidir con la del catálogo; si no coincide, no se puede enviar.
- Los documentos que se piden salen del catálogo (`GET /permissions/catalog`), no están fijos en el código. `DocumentSlot` elige uno ya subido o sube uno nuevo con las reglas de "Mis documentos".
- El Administrador ve en `/admin/verificaciones` el tipo de solicitud, los adjuntos ("Ver" los abre como blob en otra pestaña; "Eliminado por el usuario" si ya no existe), los términos aceptados, y motivos rápidos al rechazar. Un 409 `permission.attachment-missing` al aprobar queda escrito en la tarjeta.
- Las notificaciones de permisos invalidan todo `["permissions"]`: solicitudes, permisos concedidos y catálogo.

## Reportes

- **Rango:** `?desde=yyyy-MM-dd&hasta=yyyy-MM-dd`, con atajos Este mes, Mes pasado, Últimos 3 meses, Este año (por defecto) y Personalizado. En la interfaz **`hasta` es inclusivo**; la API recibe `to` **exclusivo**, así que se envía `to = hasta + 1 día`. Un rango inválido vuelve a "Este año" con un aviso. En Personalizado, tocar dos veces el mismo día elige solo ese día (`desde = hasta`).
- **Fechas en UTC:** la API agrupa en UTC, y el cliente calcula y formatea en UTC (`Date.UTC` sobre la cadena `yyyy-MM-dd` y `timeZone: "UTC"`), para que en UTC-4 noviembre no se vea como octubre. La pantalla lo indica: "Fechas en UTC".
- **Qué ve cada rol:** lo decide la API con el token (`scope`); el cliente no filtra datos de otros.
  - Anfitrión, en `/anfitrion/ingresos` (`scope = own`): ingresos, días y reservas de sus vehículos, con enlace a cada uno.
  - Estándar, en `/perfil/anfitrion` (`scope = own`): "Mis solicitudes" por mes y estado.
  - Administrador, en `/admin/reportes` (`scope = all`): ingresos de todos los vehículos (sin enlace, porque la API le niega `/vehicles`) y solicitudes de permiso con totales por estado.
- **Gráficos propios**, sin librerías: barras horizontales y una barra segmentada por mes, con el valor en texto en cada barra. "Ver como tabla" (`?vista=tabla`) muestra los mismos números en una tabla. Las solicitudes aprobadas y aplicadas se cuentan juntas como "Aprobadas", igual que en el resto de la interfaz.

## Auditoría

`/admin/auditoria` (solo Administrador, RF-AUD-07 y RF-AUD-01) muestra el historial de `GET /admin/audit`: quién hizo qué, sobre qué y cuándo, con el valor anterior y el nuevo.

- **Solo lectura.** No hay ningún botón de editar, borrar ni **exportar**: la API no lo permite. Tampoco hay sondeo; se refresca con "Actualizar" o al volver a la pestaña.
- **Quién actuó y qué le pasó.** `?usuario=<id>` (`userId` en la API) es **quien actuó**, como `git log --author`; "Sistema" usa el Guid vacío. Lo que **le pasó** a una cuenta, un documento o una solicitud se pide con `?tipo=…&entidad=<id>`. A esa vista se llega desde el panel de una cuenta ("Historial de esta cuenta" y "Acciones de esta persona"), desde "Historial" en cada fila de Documentos del panel, y desde Verificaciones ("Ver solicitudes resueltas en la auditoría", porque la API de solicitudes solo lista las pendientes).
- **Días UTC e inclusivos.** `desde` y `hasta` son días UTC y se mandan **tal cual**: los dos extremos entran completos. Es lo contrario de `/reports`, donde se envía `hasta + 1 día`. Desde las 20:00 de República Dominicana ya es el día siguiente en UTC, y la pantalla lo explica junto al rango ("Días en UTC"). La tabla y el detalle muestran la hora local, con la UTC en un Tooltip, y no se agrupan por día local. "Todo el historial" (sin fechas) es el valor por defecto.
- **Filtros en la URL.** Persona (con búsqueda), tipo, acción (agrupada por tipo), período y entidad, como chips removibles. Un valor inválido de la dirección se descarta con un aviso, `desde > hasta` se intercambian y un 400 se muestra junto a su filtro sin vaciar la tabla.
- **Detalle** (`?registro=<id>`): toma el registro de la lista o lo pide a la API; un 404 dice "Este registro no existe.". La tabla de antes y después pone primero los campos que cambiaron (el anterior tachado y una flecha "cambió a") y pliega los iguales; "Ver JSON" muestra los dos objetos. Los valores se muestran siempre como texto, nunca como HTML, y el registro nunca trae contraseñas, códigos ni tokens.
- **Resumen del panel:** la tarjeta "Actividad de hoy (UTC)" cuenta los registros del día UTC actual.
- **Qué se audita:** solo el Core (cuentas, solicitudes de permiso y documentos). Wheelby (vehículos y reservas) **no se audita**.

Cómo se muestra cada acción, cada campo y cada valor está en un solo lugar: `src/lib/audit.ts`.

## Estructura

```
src/
├── api/            # cliente axios, errores (problem+json) y una función por endpoint
├── stores/         # sesión y campana abierta (Zustand)
├── hooks/          # media queries, scroll, conexión, hora actual, municipios y permisos propios
├── lib/            # schemas (Zod), formatos, transiciones de Motion, claves de Query, textos de estados, tipos de notificación
│   └── audit.ts    # cómo se muestra la auditoría: acciones, campos, valores y resúmenes
├── router/         # rutas y páginas en carga diferida
├── components/
│   ├── ui/         # primitivos (no llevan lógica de negocio)
│   ├── custom/     # piezas compartidas: ConfirmAction, EmptyState, Pagination, MunicipalityPicker, badges de estado…
│   └── layout/     # ProtectedRoute, AppLayout, MotionRoot
└── features/
    ├── auth/          # login, registro, recuperación y activación
    ├── marketplace/   # header, catálogo, búsqueda, ficha y reserva
    ├── reservations/  # detalle de una reserva
    ├── host/          # anfitrión: mis vehículos, reservas recibidas e ingresos
    ├── profile/       # secciones del perfil (incluye la verificación y la solicitud de anfitrión)
    ├── notifications/ # campana, sondeo, bandeja, marcar como leída y eliminar leídas
    ├── reports/       # selector de rango (compartido con la auditoría), barras, tablas y reportes
    ├── admin/         # panel de administración (incluye la cola de correos y los reportes)
    │   └── sections/AuditSection.tsx  # auditoría: filtros, tabla y detalle (components/Audit*.tsx)
    ├── legal/         # términos y privacidad
    ├── policies/      # /politicas: reservas y anfitriones
    └── errors/        # páginas de error
```

## Diferencias con el prototipo de diseño

El prototipo usa datos simulados. Donde la API no tiene la función, se adaptó o se quitó en lugar de inventarla:

- **Ciudad:** la ciudad se elige de los 158 municipios oficiales (`GET /cities`); no se escribe libre. `MunicipalityPicker` (combobox: filtra por nombre y provincia sin tildes, ↑ ↓ Enter Escape) se usa en el chip "Ciudad", en la búsqueda móvil y en el formulario del vehículo, donde es obligatoria. En la URL, `?ciudad=` que coincide con un municipio se reescribe con el nombre oficial; si la API responde 400 en `city` (municipio desconocido), se quita con un aviso. Los alias (`santiago` → Santiago de los Caballeros) los resuelve la API. Al editar un vehículo con una ciudad fuera del catálogo, el campo empieza vacío con el error.
- **Datos del vehículo:** el anfitrión carga tipo, ciudad, descripción y hasta 10 fotos (`src/lib/features.ts`). Las tarjetas muestran el tipo y la ciudad; la ficha, además, la descripción. Las reservas no muestran el tipo: la API de reservas no lo devuelve.
- **Calificación:** la API no tiene una calificación del vehículo. La ficha muestra las reseñas de reservas completadas y su promedio, calculado en el cliente; las tarjetas del catálogo no llevan calificación.
- **Favoritos:** no existen en la API; se quitaron.
- **Anfitrión:** es el permiso `wheelby.publish-vehicle`, que se pide y aprueba desde Gestión de permisos. Desde T4 exige la cuenta verificada, la matrícula adjunta y aceptar los términos (ver "Verificación y anfitriones").
- **Usuarios:** los estados son Activa, Sin activar y Desactivada (la API no expone el bloqueo por intentos). La búsqueda y los filtros se hacen en el cliente, porque la API solo pagina.
- **Notificaciones:** no hay tiempo real ni "marcar todas como leídas"; la campana consulta cada 30 s. Las leídas se pueden eliminar.
- **Cola de correos:** el Administrador la consulta, pero no puede reintentar un envío ni ver el cuerpo: la API no lo ofrece.
- **Administrador:** la API no le permite reservar ni publicar, así que no ve el catálogo; entra directo a su panel.
