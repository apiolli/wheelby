using Wheelby.Domain.Locations;

namespace Wheelby.Test.Domain;

// RF-CAT-01 y 02: el catálogo de municipios y cómo resuelve lo que escribe el usuario.
public sealed class DominicanMunicipalitiesTests
{
    [Fact]
    public void RF_CAT_01_el_catalogo_tiene_158_municipios_y_32_demarcaciones()
    {
        // Arrange
        var todos = DominicanMunicipalities.All;

        // Act
        var provincias = todos.Select(m => m.Province).Distinct(StringComparer.Ordinal).Count();

        // Assert
        Assert.Equal(158, todos.Count);
        Assert.Equal(32, provincias);
    }

    [Fact]
    public void RF_CAT_01_no_hay_nombres_repetidos()
    {
        // Arrange
        var claves = DominicanMunicipalities.All.Select(m => DominicanMunicipalities.Normalize(m.Name));

        // Act
        var repetidos = claves.GroupBy(c => c).Where(g => g.Count() > 1).Select(g => g.Key).ToList();

        // Assert
        Assert.Empty(repetidos);
    }

    [Fact]
    public void RF_CAT_01_cada_alias_apunta_a_un_municipio_del_catalogo()
    {
        // Arrange
        var nombres = DominicanMunicipalities.All.Select(m => m.Name).ToHashSet(StringComparer.Ordinal);

        // Act
        var sinDestino = DominicanMunicipalities.AliasTargets
            .Where(a => !nombres.Contains(a.Value))
            .Select(a => a.Key)
            .ToList();

        // Assert
        Assert.NotEmpty(DominicanMunicipalities.AliasTargets);
        Assert.Empty(sinDestino);
        // Las claves ya están normalizadas: si no, nunca coincidirían.
        Assert.All(DominicanMunicipalities.AliasTargets.Keys,
            k => Assert.Equal(DominicanMunicipalities.Normalize(k), k));
    }

    [Theory]
    [InlineData("higuey")]
    [InlineData("HIGÜEY")]
    [InlineData("  Higüey ")]
    public void RF_CAT_02_resuelve_sin_tildes_ni_mayusculas(string entrada)
    {
        // Arrange (en InlineData)

        // Act
        var resuelto = DominicanMunicipalities.TryResolve(entrada, out var municipio);

        // Assert
        Assert.True(resuelto);
        Assert.Equal(new Municipality("Higüey", "La Altagracia"), municipio);
    }

    [Fact]
    public void RF_CAT_02_resuelve_alias()
    {
        // Arrange
        const string entrada = "Santiago";

        // Act
        var resuelto = DominicanMunicipalities.TryResolve(entrada, out var municipio);

        // Assert
        Assert.True(resuelto);
        Assert.Equal("Santiago de los Caballeros", municipio!.Name);
        Assert.Equal("Santiago", municipio.Province);
    }

    [Theory]
    [InlineData("Narnia")]
    [InlineData("Santo Domingo")]
    [InlineData("")]
    [InlineData(null)]
    public void RF_CAT_02_no_resuelve_un_nombre_inventado(string? entrada)
    {
        // Arrange (en InlineData; "Santo Domingo" es ambiguo y no tiene alias)

        // Act
        var resuelto = DominicanMunicipalities.TryResolve(entrada, out var municipio);

        // Assert
        Assert.False(resuelto);
        Assert.Null(municipio);
    }
}
