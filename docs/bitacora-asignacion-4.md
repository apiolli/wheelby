# Bitácora — Asignación 4: historial de auditoría

## 1. Qué le pedí al agente

<Pega las instrucciones que le diste: el plan completo, o el enlace a docs/asignacion-4/tarea-agente.md,
más cualquier corrección que le hayas pedido durante el trabajo.>

## 2. Qué me devolvió

<Fase A: lista de commits (git log --oneline feature/asignacion-4 ^main) y qué hizo cada uno.
Fase B: el commit del frontend.>

## 3. Error del agente (detectado y corregido)

- **Qué hizo mal:** <describe el error concreto>
- **Cómo lo detecté:** <qué comando, prueba, o revisión lo mostró>
- **Evidencia:** <pega la salida real: el error, la consulta SQL, el fragmento de código>
- **Cómo se corrigió:** <qué le pediste y qué commit lo arregló>

## 4. Decisiones y su defensa

| Decisión                                | Por qué                                                                                               |
| --------------------------------------- | ----------------------------------------------------------------------------------------------------- |
| Registro en la misma transacción        | No puede quedar un cambio sin registro ni un registro sin cambio                                      |
| `to` inclusivo (distinto de `/reports`) | Evita excluir el último día; es lo que espera quien filtra por fechas                                 |
| `userId` = quien actuó                  | Igual que `git log --author`; lo que le pasó a un usuario se consulta por `entityType=User&entityId=` |
| `forgot-password` no se audita          | No cambia la credencial                                                                               |
| Flujo forzado deja dos registros        | Se ve quién inició cada paso                                                                          |
| Trigger además de no exponer rutas      | La inmutabilidad se mantiene aunque alguien escriba código nuevo                                      |

## 5. Paralelo con git

<Pega un registro real: GET /admin/audit/{id} de, por ejemplo, un cambio de rol.>
<Pega un commit real: git show --stat <hash> de un commit de este repo.>

| Commit de git                             | Registro de auditoría                   | Qué tiene uno que el otro no                                                                                |
| ----------------------------------------- | --------------------------------------- | ----------------------------------------------------------------------------------------------------------- |
| Autor (`Author`)                          | `ActorId`, `ActorEmail`, `ActorRole`    | El registro guarda el rol del actor en ese momento; git distingue autor y committer                         |
| Mensaje                                   | `Action` (más el motivo en `NewValues`) | El mensaje es texto libre; la acción es un código estable y filtrable                                       |
| Fecha                                     | `OccurredAt` (UTC)                      | Git guarda la zona horaria del autor; el registro siempre está en UTC                                       |
| Hash del commit                           | `Id`                                    | El hash se calcula del contenido y encadena con el padre; el `Id` es un Guid sin relación con el anterior   |
| Diff                                      | `OldValues` → `NewValues`               | El diff muestra líneas de archivos; el registro guarda el estado relevante de una entidad                   |
| —                                         | `EntityType`, `EntityId`                | Git no conoce entidades, solo archivos y rutas                                                              |
| Commit padre, árbol completo              | —                                       | Git reconstruye cualquier versión; el historial no reconstruye la entidad completa                          |
| Se puede reescribir (`rebase`, `--force`) | Trigger que rechaza `UPDATE` y `DELETE` | Los commits de la Práctica 5 en `main` tienen otros hashes que los de la etiqueta por el "Rebase and merge" |

## 6. Evidencia de verificación

<Salida de `docker build --target test .`, del arranque limpio con `docker compose up --build`,
de la consulta SQL de secretos (debe dar 0) y de los fallos del trigger en psql.>
