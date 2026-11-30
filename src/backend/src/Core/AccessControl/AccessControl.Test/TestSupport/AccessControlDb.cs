using AccessControl.Application.Abstractions;
using AccessControl.Domain.Users;
using AccessControl.Infrastructure.Persistence;
using Audit.Contracts;
using Microsoft.EntityFrameworkCore;

namespace AccessControl.Test.TestSupport;

// RD-12: AccessControlDbContext sobre EF InMemory, con un nombre de base único por prueba.
// Sesiones y AuditEntries usan el DbContext real. Los usuarios no: EF InMemory no puede
// leer User (sus OneTimeToken son propiedades complejas anulables y falla al materializarlas).
// Por eso viven en InMemoryUserRepository, cuyo SaveChangesAsync es el del DbContext:
// el registro de auditoría se guarda en ese mismo SaveChanges, igual que en producción.
internal sealed class AccessControlDb
{
    public AccessControlDbContext Context { get; } = new(
        new DbContextOptionsBuilder<AccessControlDbContext>()
            .UseInMemoryDatabase($"access-control-{Guid.NewGuid():N}")
            .Options);

    public InMemoryUserRepository Users { get; }
    public SessionRepository Sessions => new(Context);
    public DbContextAuditTrail<AccessControlDbContext> AuditTrail => new(Context);

    public AccessControlDb() => Users = new InMemoryUserRepository(Context);

    public Task SeedAsync(params User[] users)
    {
        Users.All.AddRange(users);
        return Task.CompletedTask;
    }

    // Lee del almacén (no del seguimiento): solo aparece lo que el SaveChanges guardó.
    public Task<List<AuditEntry>> AuditEntriesAsync() => Context.Set<AuditEntry>().AsNoTracking().ToListAsync();
}

internal sealed class InMemoryUserRepository(AccessControlDbContext db) : IUserRepository
{
    public List<User> All { get; } = new();
    public int SaveCount { get; private set; }

    public Task<bool> ExistsByEmailAsync(Email email, CancellationToken cancellationToken)
        => Task.FromResult(All.Any(u => u.Email == email));

    public Task<User?> GetByIdAsync(Guid id, CancellationToken cancellationToken)
        => Task.FromResult(All.FirstOrDefault(u => u.Id == id));

    public Task<User?> GetByEmailAsync(Email email, CancellationToken cancellationToken)
        => Task.FromResult(All.FirstOrDefault(u => u.Email == email));

    public Task AddAsync(User user, CancellationToken cancellationToken)
    {
        All.Add(user);
        return Task.CompletedTask;
    }

    public async Task SaveChangesAsync(CancellationToken cancellationToken)
    {
        await db.SaveChangesAsync(cancellationToken);
        SaveCount++;
    }
}
