using Audit.Application.Abstractions;
using Audit.Contracts;

namespace Audit.Test;

// Interfaces públicas del historial que revisa RF-AUD-06.
internal static class HistorialTypes
{
    public static readonly Type[] Interfaces = [typeof(IAuditTrail), typeof(IAuditReadStore)];
}
