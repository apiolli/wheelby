# Wheelby · Frontend

Interfaz web de Wheelby. Implementa el diseño de `apiolli/wheelby-design` sobre la API real del backend (`src/backend`), solo con las funciones que la API ya ofrece.

## Arranque

Requisitos: Node `^20.19.0 || >=22.12.0` y la API corriendo (`docker compose up --build` desde la raíz del repositorio).

```bash
npm install
npm run dev      # http://localhost:5173
npm run build    # typecheck + build de producción
npm run lint
```

La URL de la API se configura con `VITE_API_URL` (ver `.env.example`; por defecto `http://localhost:8080`). La API ya permite CORS desde `http://localhost:5173`.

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
| `/` | Catálogo de vehículos libres (solo rol Estándar) | `?desde=&hasta=&moneda=DOP\|USD\|EUR&pagina=` |
| `/buscar` | Resultados de la búsqueda por fechas y moneda (solo Estándar) | `?desde=&hasta=&moneda=` |
| `/vehiculos/:id` | Ficha del vehículo: fotos, disponibilidad, precio y reseñas (solo Estándar) | `?desde=&hasta=&moneda=` |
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
| `/perfil/anfitrion` | Solicitar ser anfitrión, "Mis solicitudes" por mes y mis documentos | `?desde=&hasta=&vista=tabla` |
| `/admin` | Resumen (solo Administrador) | — |
| `/admin/usuarios` | Usuarios y sus acciones | `?q=&rol=&estado=&pagina=&cuenta=<id>` |
| `/admin/verificaciones` | Solicitudes de permiso pendientes | — |
| `/admin/reservas` | Todas las reservas | `?estado=&pagina=` |
| `/admin/documentos` | Documentos de todas las cuentas | `?pagina=` |
| `/admin/correos` | Cola de correos: estado, intentos y último error (sin el cuerpo) | `?estado=pendiente\|enviado\|fallido&pagina=&correo=<id>` |
| `/admin/reportes` | Reportes de ingresos y de solicitudes de permiso | `?reporte=ingresos\|permisos&desde=&hasta=&vista=tabla` |

`/perfil/solicitudes`, la ruta anterior de las reservas recibidas, redirige a `/anfitrion/reservas`. Las rutas `/anfitrion/*` exigen el permiso de publicar; sin él muestran un 403. Un parámetro inválido se ignora y se usa su valor por defecto.

Sin sesión, cualquier ruta protegida lleva a `/auth/login?redirect=…`. Un 401 en cualquier llamada cierra la sesión y muestra "Tu sesión expiró".

## Notificaciones

La API no tiene tiempo real: el cliente **consulta cada 30 s** `GET /notifications?read=false&page=1&pageSize=5`. Solo con sesión y no en segundo plano (al volver a la pestaña consulta enseguida); mientras se ve la franja "Sin conexión", el sondeo se pausa.

- **Campana** en todos los headers (miembro, Administrador, móvil y panel) con el número de no leídas ("9+" si pasa de 9). Abre las 5 últimas (Popover en escritorio, Sheet en móvil) y "Ver todas" lleva a `/notificaciones`.
- **Título de la pestaña:** `(N) Wheelby` mientras haya no leídas; `Wheelby` con 0.
- **Al llegar notificaciones nuevas** se invalidan las consultas que cambiaron (la reserva y las listas de reservas; el estado de anfitrión, así el menú cambia sin recargar; las solicitudes pendientes del panel) y se muestra **un solo** toast "Tienes N notificaciones nuevas" con "Ver" (ninguno si la campana está abierta o ya estás en la bandeja).
- **Fallos del sondeo:** silenciosos. Se conserva el último dato y no hay toasts; solo `/notificaciones` avisa "No pudimos actualizar" con reintento.
- **Marcar como leída** es optimista: resta 1 y la quita de la vista previa y de "No leídas". Si falla, se revierte y se muestra el error; un 404 solo vuelve a consultar. Abrir una notificación la marca **antes** de navegar, aunque el destino luego responda 403 o 404. No existe "marcar todas".
- **Preferencia:** `/perfil/notificaciones` enciende o apaga el correo de cada notificación. La bandeja no se apaga, y los correos de cuenta (activación y recuperación) se envían siempre.

A dónde lleva cada tipo (`src/lib/notifications.ts`):

| Tipo | Destino |
| --- | --- |
| `permission.request-created` | `/admin/verificaciones` |
| `permission.request-approved`, `permission.request-rejected` | `/perfil/anfitrion` |
| `reservation.*` con `referenceId` | `/reservas/{referenceId}` |
| `referenceId` nulo o tipo desconocido | Sin enlace (un tipo desconocido usa un ícono genérico) |

## Reportes

- **Rango:** `?desde=yyyy-MM-dd&hasta=yyyy-MM-dd`, con atajos Este mes, Mes pasado, Últimos 3 meses, Este año (por defecto) y Personalizado. En la interfaz **`hasta` es inclusivo**; la API recibe `to` **exclusivo**, así que se envía `to = hasta + 1 día`. Un rango inválido vuelve a "Este año" con un aviso.
- **Fechas en UTC:** la API agrupa en UTC, y el cliente calcula y formatea en UTC (`Date.UTC` sobre la cadena `yyyy-MM-dd` y `timeZone: "UTC"`), para que en UTC-4 noviembre no se vea como octubre. La pantalla lo indica: "Fechas en UTC".
- **Qué ve cada rol:** lo decide la API con el token (`scope`); el cliente no filtra datos de otros.
  - Anfitrión, en `/anfitrion/ingresos` (`scope = own`): ingresos, días y reservas de sus vehículos, con enlace a cada uno.
  - Estándar, en `/perfil/anfitrion` (`scope = own`): "Mis solicitudes" por mes y estado.
  - Administrador, en `/admin/reportes` (`scope = all`): ingresos de todos los vehículos (sin enlace, porque la API le niega `/vehicles`) y solicitudes de permiso con totales por estado.
- **Gráficos propios**, sin librerías: barras horizontales y una barra segmentada por mes, con el valor en texto en cada barra. "Ver como tabla" (`?vista=tabla`) muestra los mismos números en una tabla. Las solicitudes aprobadas y aplicadas se cuentan juntas como "Aprobadas", igual que en el resto de la interfaz.

## Estructura

```
src/
├── api/            # cliente axios, errores (problem+json) y una función por endpoint
├── stores/         # sesión y campana abierta (Zustand)
├── hooks/          # media queries, scroll y conexión
├── lib/            # schemas (Zod), formatos, transiciones de Motion, claves de Query, textos de estados, tipos de notificación
├── router/         # rutas y páginas en carga diferida
├── components/
│   ├── ui/         # primitivos (no llevan lógica de negocio)
│   ├── custom/     # piezas compartidas: ConfirmAction, EmptyState, Pagination, badges de estado…
│   └── layout/     # ProtectedRoute, AppLayout, MotionRoot
└── features/
    ├── auth/          # login, registro, recuperación y activación
    ├── marketplace/   # header, catálogo, búsqueda, ficha y reserva
    ├── reservations/  # detalle de una reserva
    ├── host/          # anfitrión: mis vehículos, reservas recibidas e ingresos
    ├── profile/       # secciones del perfil
    ├── notifications/ # campana, sondeo, bandeja y marcar como leída
    ├── reports/       # selector de rango, barras, tablas y reportes
    ├── admin/         # panel de administración (incluye la cola de correos y los reportes)
    ├── legal/         # términos y privacidad
    └── errors/        # páginas de error
```

## Diferencias con el prototipo de diseño

El prototipo usa datos simulados. Donde la API no tiene la función, se adaptó o se quitó en lugar de inventarla:

- **Búsqueda:** la API busca por fechas (y convierte precios), no por ciudad ni tipo. La barra tiene Recogida, Devolución y Moneda, sin filtros de ciudad o tipo.
- **Datos del vehículo:** el anfitrión puede cargar tipo, ciudad, descripción y hasta 10 fotos (`src/lib/features.ts`). El catálogo y la ficha muestran las fotos (la ilustración de marca si no hay ninguna); el tipo, la ciudad y la descripción solo se editan en el formulario del anfitrión.
- **Calificación:** la API no tiene una calificación del vehículo. La ficha muestra las reseñas de reservas completadas y su promedio, calculado en el cliente; las tarjetas del catálogo no llevan calificación.
- **Favoritos:** no existen en la API; se quitaron.
- **Anfitrión:** es el permiso `wheelby.publish-vehicle`, que se pide y aprueba desde Gestión de permisos. No hay documentos adjuntos a la solicitud.
- **Usuarios:** los estados son Activa, Sin activar y Desactivada (la API no expone el bloqueo por intentos). La búsqueda y los filtros se hacen en el cliente, porque la API solo pagina.
- **Notificaciones:** no hay tiempo real ni "marcar todas como leídas"; la campana consulta cada 30 s.
- **Cola de correos:** el Administrador la consulta, pero no puede reintentar un envío ni ver el cuerpo: la API no lo ofrece.
- **Administrador:** la API no le permite reservar ni publicar, así que no ve el catálogo; entra directo a su panel.
