using System.Reflection;
using Audit.Contracts;

namespace Audit.Test.Domain;

// RF-AUD-06: el historial no expone ninguna forma de editarse ni de borrarse.
// El trigger de la base (UPDATE, DELETE y TRUNCATE) no se prueba aquí: se verifica contra PostgreSQL.
public sealed class AuditImmutabilityTests
{
    private static readonly string[] PrefijosProhibidos = ["Update", "Delete", "Remove", "Edit", "Set", "Clear"];

    private static IEnumerable<MethodInfo> MetodosPublicos(Type tipo)
        => tipo.GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static | BindingFlags.DeclaredOnly)
            .Where(m => !m.IsSpecialName);

    [Fact]
    public void RF_AUD_06_el_historial_no_tiene_metodos_de_edicion_ni_de_borrado()
    {
        // Arrange
        var tipos = HistorialTypes.Interfaces;

        // Act
        var prohibidos = tipos
            .SelectMany(MetodosPublicos)
            .Where(m => PrefijosProhibidos.Any(p => m.Name.StartsWith(p, StringComparison.OrdinalIgnoreCase)))
            .Select(m => $"{m.DeclaringType!.Name}.{m.Name}")
            .ToList();

        // Assert
        Assert.Empty(prohibidos);
    }

    [Fact]
    public void RF_AUD_06_AuditEntry_no_tiene_setters_publicos()
    {
        // Arrange
        var propiedades = typeof(AuditEntry).GetProperties(BindingFlags.Public | BindingFlags.Instance);

        // Act
        var conSetterPublico = propiedades
            .Where(p => p.SetMethod is { IsPublic: true })
            .Select(p => p.Name)
            .ToList();

        // Assert
        Assert.NotEmpty(propiedades);
        Assert.Empty(conSetterPublico);
    }

    [Fact]
    public void RF_AUD_06_AuditEntry_solo_expone_la_fabrica_y_metodos_de_lectura()
    {
        // Arrange
        var permitidos = new[] { "Create", "Equals", "GetHashCode", "ToString", "GetType" };

        // Act
        var otros = typeof(AuditEntry)
            .GetMethods(BindingFlags.Public | BindingFlags.Instance | BindingFlags.Static)
            .Where(m => !m.IsSpecialName && !permitidos.Contains(m.Name))
            .Select(m => m.Name)
            .ToList();

        // Assert
        Assert.Empty(otros);
    }

    [Fact]
    public void RF_AUD_06_AuditEntry_no_tiene_constructores_publicos()
    {
        // Arrange (el tipo)

        // Act
        var publicos = typeof(AuditEntry).GetConstructors(BindingFlags.Public | BindingFlags.Instance);

        // Assert
        Assert.Empty(publicos);
    }
}
