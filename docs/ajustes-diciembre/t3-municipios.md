# T3: todos los municipios de la República Dominicana

## 0. Antes de empezar

- Lee completos `AGENTS.md`, este documento, las secciones 4 y 6 del `README.md` y `src/frontend/README.md`.
- Rama: `feature/municipios`, desde `main` ya con T5 fusionada.
- Backend y frontend. **Sin migraciones de EF.** No se editan pruebas existentes.
- `Vehicle.Create` y `Vehicle.Update` del dominio **no cambian**: hay pruebas de dominio que usan `"Santiago"` y `"Santo Domingo"`.
- Backend: `docker build --target test .` en verde, y `docker compose up --build` arranca limpio.
- Frontend: guarda la línea base de `npm run build` y `npm run lint`. Al final, nada nuevo. Sin dependencias nuevas.
- Commits con el formato de `AGENTS.md` §2.1.
- Si algo no está claro, detente y pregunta.

## 1. Situación actual

- La ciudad del vehículo es texto libre (`Vehicle.City`, hasta 80 caracteres, opcional).
- La búsqueda filtra con igualdad exacta sin mayúsculas: `VehicleReadStore`, `v.City.ToLower() == city.ToLower()`.
- Las sugerencias del buscador salen de los vehículos que ya están en la caché (`features/marketplace/search/citySuggestions.ts`). Sin vehículos cargados no hay sugerencias, y un municipio sin vehículos no aparece nunca.

## 2. Objetivo y decisiones

1. El buscador ofrece **los 158 municipios** de la República Dominicana, haya o no vehículos en ellos.
2. Al publicar o editar un vehículo, la ciudad es **obligatoria** y debe ser un municipio del catálogo. Se guarda el **nombre oficial**.
3. La búsqueda acepta el municipio sin tildes ni mayúsculas, o por un alias conocido, y busca por el nombre oficial. Una ciudad desconocida responde 400; nunca devuelve una lista vacía en silencio.
4. Los vehículos que ya existen se normalizan al arrancar la API, sin una migración de esquema.

## 3. Backend (`src/backend/src/Domain/Wheelby`)

### 3.1 Catálogo: `Wheelby.Domain/Locations/`

```csharp
namespace Wheelby.Domain.Locations;

public sealed record Municipality(string Name, string Province);

// Fuente: <ONE, División Territorial, año> o <tabla "List of municipalities of the Dominican
// Republic", 158 municipios, junio 2021>. Nombres oficiales, con tildes.
public static class DominicanMunicipalities
{
    public static IReadOnlyList<Municipality> All { get; } =
    [
        // new("Santo Domingo de Guzmán", "Distrito Nacional"),
        // new("Higüey", "La Altagracia"),
        // ... los 158, agrupados por provincia y en orden alfabético dentro de cada una
    ];

    // Alias de uso común → nombre oficial. Clave ya normalizada (Normalize).
    private static readonly Dictionary<string, string> Aliases = new(StringComparer.Ordinal)
    {
        ["santiago"] = "Santiago de los Caballeros",
        ["santo domingo"] = "Santo Domingo de Guzmán",
        ["distrito nacional"] = "Santo Domingo de Guzmán",
        // Punta Cana y Bávaro no son municipios: apúntalos al municipio al que pertenecen
        // según la fuente. Agrega solo alias cuyo destino confirmes.
    };

    private static readonly Dictionary<string, Municipality> ByKey =
        All.ToDictionary(m => Normalize(m.Name), StringComparer.Ordinal);

    // Minúsculas, sin tildes ni diéresis, espacios colapsados y recortados.
    public static string Normalize(string value) { /* FormD sin NonSpacingMark, ToLowerInvariant */ }

    public static bool TryResolve(string? input, [NotNullWhen(true)] out Municipality? municipality)
    {
        municipality = null;
        if (string.IsNullOrWhiteSpace(input)) return false;
        var key = Normalize(input);
        if (Aliases.TryGetValue(key, out var official)) key = Normalize(official);
        return ByKey.TryGetValue(key, out municipality);
    }

    public static bool IsCanonical(string? name)
        => name is not null && TryResolve(name, out var m) && m.Name == name;
}
```

**Datos:**

- Deben ser **158 municipios** en **32 demarcaciones** (31 provincias y el Distrito Nacional).
- Si tu fuente da otro número, o un nombre de municipio se repite en dos provincias (y por tanto `ByKey` no puede ser único), **detente y avisa**: no inventes un desempate.
- Nombres con tildes, tal como están en la fuente.
- La fuente y la fecha van en el comentario de cabecera.

### 3.2 Publicar y editar

En `PublishVehicleCommandValidator` y `UpdateVehicleCommandValidator`, reemplaza la regla actual de `City` por:

```csharp
RuleFor(x => x.City)
    .Cascade(CascadeMode.Stop)
    .NotEmpty().WithMessage("La ciudad es obligatoria.")
    .Must(c => DominicanMunicipalities.TryResolve(c, out _))
    .WithMessage("La ciudad debe ser un municipio de la República Dominicana.");
```

En `PublishVehicleCommandHandler` y `UpdateVehicleCommandHandler`, antes de llamar al dominio:

```csharp
DominicanMunicipalities.TryResolve(command.City, out var municipality);
// pasar municipality!.Name en lugar de command.City
```

### 3.3 Búsqueda

- `SearchAvailableVehiclesQueryValidator`: si `City` no está vacía, `Must(TryResolve)` con el mensaje "No conocemos ese municipio." (400 en `city`).
- `SearchAvailableVehiclesQueryHandler`: pasa `municipality.Name` al `VehicleReadStore`.

### 3.4 Endpoint público

En `Wheelby.Infrastructure/Endpoints`:

```
GET /cities  →  200 [{ "name": "Higüey", "province": "La Altagracia" }, ...]
```

- Es anónimo (el catálogo del marketplace también lo es).
- Ordenado por `name` con `StringComparer.Create(new CultureInfo("es-DO"), ignoreCase: true)`.
- Cabecera `Cache-Control: public, max-age=86400`.
- DTO `MunicipalityDTO(string Name, string Province)` en `Wheelby.Application/DTOs`.

### 3.5 Normalizar los vehículos existentes

`Wheelby.Application/Features/Commands/NormalizeVehicleCities/NormalizeVehicleCitiesCommand.cs`:

```csharp
public sealed record NormalizeVehicleCitiesCommand : ICommand<NormalizeVehicleCitiesResult>;
public sealed record NormalizeVehicleCitiesResult(int Updated, IReadOnlyList<Guid> Unresolved);
```

Handler:

- recorre los vehículos con `City != null` que **no** son canónicos (`IsCanonical`);
- si `TryResolve` funciona, llama a `vehicle.Update(...)` con **todos los demás campos iguales** y `City = municipality.Name`;
- si no, agrega el id a `Unresolved` y no toca el vehículo;
- hace un solo `SaveChangesAsync`;
- **es idempotente**: la segunda ejecución devuelve `Updated = 0`.

En `Host.WebAPI/Program.cs`, después de `ApplyWheelbyMigrationsAsync()`, crea un scope, envía el comando y registra el resultado:

- un `LogInformation` con `Updated`;
- un `LogWarning` por cada id de `Unresolved`: `"Vehículo {Id}: ciudad fuera del catálogo; el anfitrión debe elegir un municipio al editarlo."`.

El arranque no falla por esto.

Si `vehicle.Update` exige un `utcNow` o actualiza `UpdatedAt`, anótalo en el PR (es aceptable).

## 4. Pruebas (`Wheelby.Test`)

| Prueba                                                          | Comprueba                                                       |
| --------------------------------------------------------------- | --------------------------------------------------------------- |
| `RF_CAT_01_el_catalogo_tiene_158_municipios_y_32_demarcaciones` | `All.Count == 158` y provincias distintas = 32                  |
| `RF_CAT_01_no_hay_nombres_repetidos`                            | Únicos después de `Normalize`                                   |
| `RF_CAT_01_cada_alias_apunta_a_un_municipio_del_catalogo`       | Por reflexión o con un método `internal` que exponga los alias  |
| `RF_CAT_02_resuelve_sin_tildes_ni_mayusculas`                   | `"higuey"`, `"HIGÜEY"` y `"  Higüey "` dan el mismo resultado   |
| `RF_CAT_02_resuelve_alias`                                      | `"Santiago"` → `"Santiago de los Caballeros"`                   |
| `RF_CAT_02_no_resuelve_un_nombre_inventado`                     |                                                                 |
| `RF_CAT_03_publicar_sin_ciudad_responde_400`                    | Validador                                                       |
| `RF_CAT_03_publicar_con_ciudad_fuera_del_catalogo_responde_400` | Validador                                                       |
| `RF_CAT_03_publicar_guarda_el_nombre_canonico`                  | Handler: `"santiago"` → guardado `"Santiago de los Caballeros"` |
| `RF_CAT_03_editar_con_ciudad_fuera_del_catalogo_responde_400`   |                                                                 |
| `RF_CAT_04_buscar_con_ciudad_desconocida_responde_400`          |                                                                 |
| `RF_CAT_04_buscar_por_alias_encuentra_el_vehiculo`              |                                                                 |
| `RF_CAT_05_normalizar_corrige_alias_y_deja_los_desconocidos`    | `Updated` y `Unresolved` exactos                                |
| `RF_CAT_05_normalizar_dos_veces_no_cambia_nada`                 | Segunda ejecución con `Updated == 0`                            |
| `RF_CAT_06_get_cities_existe_y_es_anonimo`                      | Prueba de rutas con `DataSources` (`AGENTS.md` §8)              |

Las pruebas de publicar que ya existen deben seguir en verde. Si alguna existente publica con una ciudad que no está en el catálogo y falla, **no la edites**: detente y avisa.

## 5. Frontend (`src/frontend/src`)

### 5.1 Datos

- `types/types.ts`: `export interface Municipality { name: string; province: string }`.
- `api/wheelby.api.ts`: `export const listCities = () => wheelbyApi.get<Municipality[]>("/cities").then((r) => r.data);`
- `lib/query-keys.ts`: `cities: ["cities"] as const`.
- `hooks/useMunicipalities.ts`: `useQuery({ queryKey: queryKeys.cities, queryFn: listCities, staleTime: Infinity, gcTime: Infinity })`.
- `lib/text.ts`: `export const normalizeText = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "").toLowerCase().trim().replace(/\s+/g, " ");`

### 5.2 Componente compartido `components/custom/MunicipalityPicker.tsx`

Props: `{ value: string; onChange(name: string): void; required?: boolean; error?: string; autoFocus?: boolean; id?: string }`.

- Un `Input` con lista desplegable, con `role="combobox"`, `aria-expanded` y `aria-controls`. La lista lleva `role="listbox"` y cada opción `role="option"` con `aria-selected`.
- Filtra con `normalizeText` por nombre **y** por provincia. Muestra hasta 8 resultados en la forma "Higüey · La Altagracia". Si hay más, muestra la línea "Sigue escribiendo para afinar".
- Teclado: ↑ y ↓ mueven, Enter elige, Escape cierra, Tab sale sin elegir.
- Sin coincidencias: "No encontramos ese municipio."
- Al elegir se llama a `onChange(municipality.name)` con el nombre oficial.
- Al salir del campo, si el texto no coincide con ningún municipio (comparado con `normalizeText`), se muestra el error "Elige un municipio de la lista." y no se llama a `onChange` con el texto libre.
- Mientras carga la lista, el campo queda habilitado con el texto "Cargando municipios…". Si la carga falla, se muestra el error con un botón para reintentar.

### 5.3 Búsqueda del marketplace

- `features/marketplace/search/citySuggestions.ts` se **elimina**. `CityField.tsx` pasa a usar `MunicipalityPicker` por dentro:
  - quita la nota "Escribe la ciudad tal como la publicó el anfitrión";
  - quita la etiqueta "En los resultados";
  - conserva `onPick` y `onChange`, porque los usan el chip "Ciudad" y la búsqueda en móvil.
- `lib/schemas.ts` (`parseCatalogParams`): un `?ciudad=` que no resuelve contra la lista cargada se ignora, se limpia de la URL con `replace` y se avisa con un toast: "No conocemos ese municipio; mostramos todos.". Mientras la lista no haya cargado, el parámetro se respeta tal cual.
- Si `CITY_FILTER_MAX` deja de usarse, elimínalo.

### 5.4 Formulario del vehículo (`features/host/vehicles/VehicleFormPage.tsx`)

- El campo "Ciudad" pasa a ser `MunicipalityPicker` y es **obligatorio**. Ajusta el esquema Zod con `city: z.string().min(1, "Elige un municipio de la lista.")`.
- Al editar un vehículo cuya `city` no es un nombre del catálogo, el campo empieza vacío con el error "Elige un municipio de la lista.". Si coincide salvo por las tildes, se precarga con el nombre oficial.
- La vista previa del anuncio muestra el nombre oficial.
- Si `CITY_MAX` deja de usarse, elimínalo.

### 5.5 README del frontend

Agrega a la descripción del catálogo y del formulario: "La ciudad se elige de los 158 municipios oficiales (`GET /cities`); no se escribe libre."

## 6. README raíz

- En la sección de vehículos o del catálogo:
  - `GET /cities`;
  - la ciudad es obligatoria y debe ser un municipio;
  - los alias que se aceptan;
  - 400 en `city` al buscar uno desconocido.
- Revisa los cuerpos JSON de ejemplo de la sección 4 que publican vehículos: deben usar un municipio oficial.
- Una nota en "Problemas frecuentes": cómo ver en el log los vehículos que no se pudieron normalizar.
- Actualiza el conteo de pruebas.

## 7. Verificación manual (pega el resultado en el PR)

1. Con el catálogo vacío (sin vehículos), el buscador de ciudad lista municipios. "higuey" encuentra Higüey. "altagracia" lista los de esa provincia.
2. Buscar por Santiago encuentra los vehículos guardados como "Santiago de los Caballeros".
3. `/?ciudad=Narnia` limpia el parámetro y muestra el toast.
4. Publicar desde la interfaz: no se puede enviar sin elegir un municipio.
5. Swagger, `POST /vehicles` con `"city": "Narnia"` → 400 en `city`. Con `"city": "santiago"` → 201, y el vehículo queda con `"Santiago de los Caballeros"`.
6. En `psql`:

```sql
   UPDATE wheelby."Vehicles" SET "City" = 'santiago' WHERE "Id" = '<id1>';
   UPDATE wheelby."Vehicles" SET "City" = 'Narnia' WHERE "Id" = '<id2>';
```

Reinicia la API: el primero queda como "Santiago de los Caballeros" y el log avisa del segundo. Al editar el segundo en la interfaz, el campo aparece vacío con el error. 7. `GET /cities` sin token → 200, con la cabecera `Cache-Control`.

## 8. Commits

1. `RF-CAT-01: agrega catalogo de municipios` (catálogo, `GET /cities` y pruebas)
2. `RF-CAT-03: valida la ciudad al publicar` (validadores, handlers y búsqueda)
3. `RF-CAT-05: normaliza ciudades existentes`
4. `RF-CAT-02: busca entre todos los municipios` (frontend y READMEs)

## 9. Qué me devuelves

1. `git log --oneline main..HEAD`.
2. La fuente exacta del catálogo (URL o documento y fecha), y los alias que agregaste con su comprobación.
3. La salida de `docker build --target test .`, con el conteo antes y después.
4. La salida de `npm run build` y `npm run lint`, antes y después.
5. La verificación manual, paso por paso, incluido el log del paso 6.
6. Toda desviación o duda.
