# Revision de limpieza del repositorio

## .gitignore
- Existe un .gitignore adecuado para el proyecto.
- Incluye archivos y carpetas generados por .NET.
- Incluye .env para evitar versionar variables de entorno.

## Archivos versionados
- Se revisaron los archivos actualmente versionados.
- No se encontraron carpetas bin/ u obj/ versionadas.
- No fue necesario utilizar git rm --cached.

## Historial
- Se revisaron los commits existentes.
- No se encontraron credenciales reales ni valores sensibles en los cambios revisados.

## Resultado
La revision no requirio modificaciones al .gitignore ni eliminacion de archivos del indice.

## Revisión del 2 de diciembre de 2026
- El `.gitignore` sigue excluyendo `.env` en cualquier carpeta (también `src/frontend/.env`), `bin/` y `obj/`; `src/frontend/.gitignore` excluye `node_modules` y `dist`.
- `git log --all -- .env '**/.env'` no devuelve nada: ningún `.env` entró al historial.
- En el historial solo aparecen nombres de variables y valores de ejemplo de `.env.example` (`change_me`, `wheelby_local_123`, `smtp.example.com`). Si el `.env` real usa alguno de esos valores, hay que cambiarlo en el `.env`, no en el repositorio.
- Un clon limpio de `main` ejecuta la suite con `docker build --target test .`: 560 pruebas en verde.
- La ruta más larga del repositorio mide 146 caracteres. En Windows, clonar en una carpeta de más de unos 110 caracteres falla con "Filename too long"; en ese caso, clonar en una ruta más corta o activar `git config --global core.longpaths true`.
