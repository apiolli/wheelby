using System.Diagnostics.CodeAnalysis;
using System.Globalization;
using System.Text;

namespace Wheelby.Domain.Locations;

public sealed record Municipality(string Name, string Province);

// RF-CAT-01: los 158 municipios de la República Dominicana, en 32 demarcaciones (31 provincias y
// el Distrito Nacional). Los municipios, no los distritos municipales.
// Fuente: Wikipedia, "List of municipalities of the Dominican Republic", datos "as of June 1, 2021"
// (https://en.wikipedia.org/wiki/List_of_municipalities_of_the_Dominican_Republic, revisión
// oldid=1371340064, consultada el 2 de diciembre de 2026). Nombres oficiales, con tildes, tal como
// están en la fuente. Ningún nombre se repite entre provincias.
public static class DominicanMunicipalities
{
    public static IReadOnlyList<Municipality> All { get; } =
    [
        new("Azua de Compostela", "Azua"),
        new("Estebanía", "Azua"),
        new("Guayabal", "Azua"),
        new("Las Charcas", "Azua"),
        new("Las Yayas de Viajama", "Azua"),
        new("Padre Las Casas", "Azua"),
        new("Peralta", "Azua"),
        new("Pueblo Viejo", "Azua"),
        new("Sabana Yegua", "Azua"),
        new("Tábara Arriba", "Azua"),

        new("Galván", "Bahoruco"),
        new("Los Ríos", "Bahoruco"),
        new("Neiba", "Bahoruco"),
        new("Tamayo", "Bahoruco"),
        new("Villa Jaragua", "Bahoruco"),

        new("Barahona", "Barahona"),
        new("Cabral", "Barahona"),
        new("El Peñón", "Barahona"),
        new("Enriquillo", "Barahona"),
        new("Fundación", "Barahona"),
        new("Jaquimeyes", "Barahona"),
        new("La Ciénaga", "Barahona"),
        new("Las Salinas", "Barahona"),
        new("Paraíso", "Barahona"),
        new("Polo", "Barahona"),
        new("Vicente Noble", "Barahona"),

        new("Dajabón", "Dajabón"),
        new("El Pino", "Dajabón"),
        new("Loma de Cabrera", "Dajabón"),
        new("Partido", "Dajabón"),
        new("Restauración", "Dajabón"),

        new("Santo Domingo de Guzmán", "Distrito Nacional"),

        new("Arenoso", "Duarte"),
        new("Castillo", "Duarte"),
        new("Eugenio María de Hostos", "Duarte"),
        new("Las Guáranas", "Duarte"),
        new("Pimentel", "Duarte"),
        new("San Francisco de Macorís", "Duarte"),
        new("Villa Riva", "Duarte"),

        new("El Seibo", "El Seibo"),
        new("Miches", "El Seibo"),

        new("Bánica", "Elías Piña"),
        new("Comendador", "Elías Piña"),
        new("El Llano", "Elías Piña"),
        new("Hondo Valle", "Elías Piña"),
        new("Juan Santiago", "Elías Piña"),
        new("Pedro Santana", "Elías Piña"),

        new("Cayetano Germosén", "Espaillat"),
        new("Gaspar Hernández", "Espaillat"),
        new("Jamao al Norte", "Espaillat"),
        new("Moca", "Espaillat"),
        new("San Víctor", "Espaillat"),

        new("El Valle", "Hato Mayor"),
        new("Hato Mayor del Rey", "Hato Mayor"),
        new("Sabana de la Mar", "Hato Mayor"),

        new("Salcedo", "Hermanas Mirabal"),
        new("Tenares", "Hermanas Mirabal"),
        new("Villa Tapia", "Hermanas Mirabal"),

        new("Cristóbal", "Independencia"),
        new("Duvergé", "Independencia"),
        new("Jimaní", "Independencia"),
        new("La Descubierta", "Independencia"),
        new("Mella", "Independencia"),
        new("Postrer Río", "Independencia"),

        new("Higüey", "La Altagracia"),
        new("San Rafael del Yuma", "La Altagracia"),

        new("Guaymate", "La Romana"),
        new("La Romana", "La Romana"),
        new("Villa Hermosa", "La Romana"),

        new("Constanza", "La Vega"),
        new("Jarabacoa", "La Vega"),
        new("Jima Abajo", "La Vega"),
        new("La Vega", "La Vega"),

        new("Cabrera", "María Trinidad Sánchez"),
        new("El Factor", "María Trinidad Sánchez"),
        new("Nagua", "María Trinidad Sánchez"),
        new("Río San Juan", "María Trinidad Sánchez"),

        new("Bonao", "Monseñor Nouel"),
        new("Maimón", "Monseñor Nouel"),
        new("Piedra Blanca", "Monseñor Nouel"),

        new("Castañuelas", "Monte Cristi"),
        new("Guayubín", "Monte Cristi"),
        new("Las Matas de Santa Cruz", "Monte Cristi"),
        new("Monte Cristi", "Monte Cristi"),
        new("Pepillo Salcedo", "Monte Cristi"),
        new("Villa Vásquez", "Monte Cristi"),

        new("Bayaguana", "Monte Plata"),
        new("Monte Plata", "Monte Plata"),
        new("Peralvillo", "Monte Plata"),
        new("Sabana Grande de Boyá", "Monte Plata"),
        new("Yamasá", "Monte Plata"),

        new("Oviedo", "Pedernales"),
        new("Pedernales", "Pedernales"),

        new("Baní", "Peravia"),
        new("Matanzas", "Peravia"),
        new("Nizao", "Peravia"),

        new("Altamira", "Puerto Plata"),
        new("Guananico", "Puerto Plata"),
        new("Imbert", "Puerto Plata"),
        new("Los Hidalgos", "Puerto Plata"),
        new("Luperón", "Puerto Plata"),
        new("San Felipe de Puerto Plata", "Puerto Plata"),
        new("Sosúa", "Puerto Plata"),
        new("Villa Isabela", "Puerto Plata"),
        new("Villa Montellano", "Puerto Plata"),

        new("Las Terrenas", "Samaná"),
        new("Samaná", "Samaná"),
        new("Sánchez", "Samaná"),

        new("Bajos de Haina", "San Cristóbal"),
        new("Cambita Garabitos", "San Cristóbal"),
        new("Los Cacaos", "San Cristóbal"),
        new("Sabana Grande de Palenque", "San Cristóbal"),
        new("San Cristóbal", "San Cristóbal"),
        new("San Gregorio de Nigua", "San Cristóbal"),
        new("Villa Altagracia", "San Cristóbal"),
        new("Yaguate", "San Cristóbal"),

        new("Rancho Arriba", "San José de Ocoa"),
        new("Sabana Larga", "San José de Ocoa"),
        new("San José de Ocoa", "San José de Ocoa"),

        new("Bohechío", "San Juan"),
        new("El Cercado", "San Juan"),
        new("Juan de Herrera", "San Juan"),
        new("Las Matas de Farfán", "San Juan"),
        new("San Juan de la Maguana", "San Juan"),
        new("Vallejuelo", "San Juan"),

        new("Consuelo", "San Pedro de Macorís"),
        new("Guayacanes", "San Pedro de Macorís"),
        new("Ingenio Quisqueya", "San Pedro de Macorís"),
        new("Ramón Santana", "San Pedro de Macorís"),
        new("San José de los Llanos", "San Pedro de Macorís"),
        new("San Pedro de Macorís", "San Pedro de Macorís"),

        new("Cevicos", "Sánchez Ramírez"),
        new("Cotuí", "Sánchez Ramírez"),
        new("Fantino", "Sánchez Ramírez"),
        new("La Mata", "Sánchez Ramírez"),

        new("Baitoa", "Santiago"),
        new("Jánico", "Santiago"),
        new("Licey al Medio", "Santiago"),
        new("Puñal", "Santiago"),
        new("Sabana Iglesia", "Santiago"),
        new("San José de las Matas", "Santiago"),
        new("Santiago de los Caballeros", "Santiago"),
        new("Tamboril", "Santiago"),
        new("Villa Bisonó", "Santiago"),
        new("Villa González", "Santiago"),

        new("Monción", "Santiago Rodríguez"),
        new("San Ignacio de Sabaneta", "Santiago Rodríguez"),
        new("Villa Los Almácigos", "Santiago Rodríguez"),

        new("Boca Chica", "Santo Domingo"),
        new("Los Alcarrizos", "Santo Domingo"),
        new("Pedro Brand", "Santo Domingo"),
        new("San Antonio de Guerra", "Santo Domingo"),
        new("Santo Domingo Este", "Santo Domingo"),
        new("Santo Domingo Norte", "Santo Domingo"),
        new("Santo Domingo Oeste", "Santo Domingo"),

        new("Esperanza", "Valverde"),
        new("Laguna Salada", "Valverde"),
        new("Mao", "Valverde"),
    ];

    // Alias de uso común → nombre oficial. Clave ya normalizada (Normalize). Solo alias cuyo destino
    // está confirmado en una fuente:
    // - "santiago": la ciudad de Santiago es el municipio Santiago de los Caballeros (lista de arriba).
    // - "distrito nacional": su único municipio es Santo Domingo de Guzmán (lista de arriba).
    // - "punta cana", "veron", "veron punta cana": el distrito municipal Verón-Punta Cana pertenece al
    //   municipio de Higüey, La Altagracia (es.wikipedia.org/wiki/Punta_Cana: "forma parte del
    //   distrito municipal de Verón-Punta Cana, el cual pertenece al municipio de Higüey").
    // No hay alias "santo domingo": es ambiguo entre el Distrito Nacional y Santo Domingo Este, Norte
    // y Oeste (decisión del estudiante en T3). Bávaro tampoco: la fuente no dice a qué municipio
    // pertenece.
    private static readonly Dictionary<string, string> Aliases = new(StringComparer.Ordinal)
    {
        ["santiago"] = "Santiago de los Caballeros",
        ["distrito nacional"] = "Santo Domingo de Guzmán",
        ["punta cana"] = "Higüey",
        ["veron"] = "Higüey",
        ["veron punta cana"] = "Higüey",
        ["veron-punta cana"] = "Higüey",
    };

    private static readonly Dictionary<string, Municipality> ByKey =
        All.ToDictionary(m => Normalize(m.Name), StringComparer.Ordinal);

    // Cada alias y su destino (solo lectura; lo usan las pruebas del catálogo).
    public static IReadOnlyDictionary<string, string> AliasTargets => Aliases;

    // Minúsculas, sin tildes ni diéresis (la ñ queda como n), espacios colapsados y recortados.
    public static string Normalize(string value)
    {
        var decomposed = value.Normalize(NormalizationForm.FormD);
        var builder = new StringBuilder(decomposed.Length);
        var lastWasSpace = false;

        foreach (var c in decomposed)
        {
            if (CharUnicodeInfo.GetUnicodeCategory(c) == UnicodeCategory.NonSpacingMark)
                continue;

            if (char.IsWhiteSpace(c))
            {
                if (!lastWasSpace && builder.Length > 0)
                    builder.Append(' ');
                lastWasSpace = true;
                continue;
            }

            builder.Append(char.ToLowerInvariant(c));
            lastWasSpace = false;
        }

        return builder.ToString().TrimEnd().Normalize(NormalizationForm.FormC);
    }

    public static bool TryResolve(string? input, [NotNullWhen(true)] out Municipality? municipality)
    {
        municipality = null;
        if (string.IsNullOrWhiteSpace(input))
            return false;

        var key = Normalize(input);
        if (Aliases.TryGetValue(key, out var official))
            key = Normalize(official);

        return ByKey.TryGetValue(key, out municipality);
    }

    public static bool IsCanonical(string? name)
        => name is not null && TryResolve(name, out var m) && m.Name == name;
}
