using AccessControl.Contracts;
using Audit.Contracts;
using Permissions.Application.Common;
using FluentValidation;
using MediatR;
using Microsoft.Extensions.Logging;
using INotificationPublisher = Notifications.Contracts.INotificationPublisher;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;
using Permissions.Application.Abstractions;
using Permissions.Application.Features.CreatePermissionRequest;
using Permissions.Contracts;
using Permissions.Infrastructure.Notifiers;
using Permissions.Infrastructure.Persistence;
using Permissions.Infrastructure.Permissions;

namespace Permissions.Infrastructure;

public static class DependencyInjection
{
    public static IServiceCollection AddPermissions(
        this IServiceCollection services, IConfiguration configuration)
    {
        var connectionString = configuration.GetConnectionString("Postgres")
            ?? throw new InvalidOperationException(
                "Falta la cadena de conexión ConnectionStrings__Postgres.");

        var applicationAssembly = typeof(CreatePermissionRequestCommand).Assembly;
        services.AddMediatR(cfg => cfg.RegisterServicesFromAssembly(applicationAssembly));
        services.AddValidatorsFromAssembly(applicationAssembly, includeInternalTypes: true);

        services.AddDbContext<PermissionsDbContext>(options =>
            options.UseNpgsql(connectionString, npgsql =>
                npgsql.MigrationsHistoryTable("__EFMigrationsHistory", PermissionsDbContext.Schema)));

        services.AddScoped<IPermissionRequestRepository, PermissionRequestRepository>();
        services.AddScoped<IPermissionGrantRepository, PermissionGrantRepository>();
        services.AddScoped<IPermissionGrantReadStore, PermissionGrantRepository>();
        services.AddScoped<IPermissionRequestExtrasStore, PermissionRequestExtrasStore>();
        services.AddScoped<IPermissionRequestReadStore, PermissionRequestReadStore>();
        services.AddScoped<IPermissionRequestReportStore, PermissionRequestReportStore>();
        services.AddScoped<IPermissionsUnitOfWork, PermissionsUnitOfWork>();

        // RF-AUD-02: historial sobre el DbContext de este módulo. Con clave, porque cada
        // módulo registra el suyo y un IAuditTrail sin clave quedaría con el último.
        services.AddKeyedScoped<IAuditTrail>(PermissionsAudit.TrailKey, (sp, _) =>
            new DbContextAuditTrail<PermissionsDbContext>(sp.GetRequiredService<PermissionsDbContext>()));

        // Catálogo de permisos: cada módulo registra los suyos (inversión de dependencia).
        services.AddSingleton<IPermissionDefinition, DemoPermissionDefinition>();
        services.AddSingleton<IPermissionCatalog, PermissionCatalog>();
        services.AddScoped<IPermissionChecker, PermissionChecker>();

        // RF-NOT-01 y 02: avisos por el motor de notificaciones (Notifications.Contracts).
        // El motor y el directorio son opcionales: sin el módulo Notifications, Permissions sigue funcionando.
        services.AddScoped<IPermissionRequestNotifier>(sp => new PermissionRequestNotifier(
            sp.GetService<INotificationPublisher>(),
            sp.GetService<IUserDirectory>(),
            sp.GetRequiredService<ILogger<PermissionRequestNotifier>>(),
            sp.GetRequiredService<IPermissionCatalog>()));

        return services;
    }

    // Genera las migraciones al arrancar
    public static async Task ApplyPermissionsMigrationsAsync(
        this IServiceProvider services, CancellationToken cancellationToken = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<PermissionsDbContext>();
        await db.Database.MigrateAsync(cancellationToken);
    }
}
