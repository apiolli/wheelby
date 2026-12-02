using Permissions.Contracts;

namespace Permissions.Application.Abstractions;

// Catálogo de permisos registrados por los módulos en DI.
public interface IPermissionCatalog
{
    bool Exists(string permissionCode);

    // Implementación por defecto: un catálogo que solo sabe Exists (como los dobles de prueba
    // previos) se trata como uno sin requisitos.
    IPermissionDefinition? Find(string permissionCode) => null;

    IReadOnlyList<IPermissionDefinition> All => [];
}
