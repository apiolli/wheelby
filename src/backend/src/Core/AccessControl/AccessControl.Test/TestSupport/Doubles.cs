using AccessControl.Application.Abstractions;
using AccessControl.Contracts;
using Notifications.Contracts;
using Shared.Application.Abstractions;

namespace AccessControl.Test.TestSupport;

// Reloj fijo: siempre devuelve el mismo momento.
public sealed class FixedClock(DateTime utcNow) : IClock
{
    public DateTime UtcNow { get; } = utcNow;
}

// Usuario autenticado fijo. Correo y rol se escriben a mano en cada prueba.
public sealed class FixedCurrentUser(Guid id, string email, string role) : ICurrentUser
{
    public bool IsAuthenticated => true;
    public Guid Id { get; } = id;
    public string Email { get; } = email;
    public string Role { get; } = role;
}

// Hasher falso y predecible: "hash:" + contraseña.
public sealed class FakePasswordHasher : IPasswordHasher
{
    public string Hash(string password) => $"hash:{password}";
    public bool Verify(string passwordHash, string password) => passwordHash == $"hash:{password}";
    public void SimulateVerification(string password) { }
}

// Generador falso: entrega los códigos en orden y su hash es "th:" + código.
public sealed class FakeOneTimeTokenGenerator(params string[] values) : IOneTimeTokenGenerator
{
    private int _next;

    public GeneratedToken Generate()
    {
        var value = values[_next++ % values.Length];
        return new GeneratedToken(value, Hash(value));
    }

    public string Hash(string token) => $"th:{token}";
}

// Cola de correos falsa: solo guarda lo encolado.
public sealed class FakeEmailQueue : IEmailQueue
{
    public List<(string To, string Subject, string Body)> Sent { get; } = new();

    public Task EnqueueAsync(string to, string subject, string body, CancellationToken cancellationToken = default)
    {
        Sent.Add((to, subject, body));
        return Task.CompletedTask;
    }
}

// Emisor de tokens falso: el valor del token es fijo.
public sealed class FakeTokenIssuer : ITokenIssuer
{
    public TimeSpan Lifetime => TimeSpan.FromMinutes(60);

    public IssuedToken Issue(Guid userId, Guid sessionId, DateTime issuedAt, DateTime expiresAt)
        => new("jwt-de-prueba", expiresAt);
}
