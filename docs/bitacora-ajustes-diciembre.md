# Bitácora — Ajustes de diciembre

Planes de origen: `docs/ajustes-diciembre/` (T2, T5, T3 y T4). Cada tarea tiene su rama y su PR.

## Resumen

| Tarea | Qué resolvía | Rama | PR | Commit de merge | Estado |
|---|---|---|---|---|---|
| T2 | Datos de otro usuario en la sesión actual | `fix/cache-por-sesion` | | | Pendiente |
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
<enlace al plan y correcciones pedidas durante la tarea>

### Causa encontrada
<archivo y línea; cómo se reproducía>

### Qué hizo
| Commit | Mensaje | Qué cambió |
|---|---|---|

### Verificación
<resultado de cada paso de la sección 4 del plan; build y lint antes y después>

### Errores y correcciones del agente
<obligatorio; "Ninguno" si no hubo>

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
