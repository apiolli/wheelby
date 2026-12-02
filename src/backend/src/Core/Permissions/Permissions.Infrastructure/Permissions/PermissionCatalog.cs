using Permissions.Application.Abstractions;
using Permissions.Contracts;

namespace Permissions.Infrastructure.Permissions;

// Catálogo construido con los permisos registrados en DI (IEnumerable<IPermissionDefinition>).
internal sealed class PermissionCatalog(IEnumerable<IPermissionDefinition> definitions) : IPermissionCatalog
{
    private readonly Dictionary<string, IPermissionDefinition> _byCode = definitions
        .ToDictionary(definition => definition.Code, StringComparer.Ordinal);

    public bool Exists(string permissionCode) => _byCode.ContainsKey(permissionCode);

    public IPermissionDefinition? Find(string permissionCode)
        => _byCode.GetValueOrDefault(permissionCode);

    public IReadOnlyList<IPermissionDefinition> All
        => _byCode.Values.OrderBy(d => d.Code, StringComparer.Ordinal).ToList();
}
