using Permissions.Domain.PermissionRequests.Exceptions;
using SharedKernel.Domain;

namespace Permissions.Domain.PermissionRequests;

// Entidad central del módulo Permissions. Su atributo Status nace en Pending
// y solo cambia a través de TransitionTo, que consulta a PermissionRequestStateMachine.
public sealed class PermissionRequest : AggregateRoot<Guid>
{
    // Hallazgo H1 (Asignación 3): el motivo viaja al motor de notificaciones, así que
    // tiene un tope en su origen, igual que el de las reservas.
    public const int RejectionReasonMaxLength = 500;
    public const int TermsVersionMaxLength = 50;

    public Guid RequesterId { get; private set; }
    public string PermissionCode { get; private set; } = default!;
    public PermissionRequestStatus Status { get; private set; }
    public Guid? ApproverId { get; private set; }
    public DateTime CreatedAt { get; private set; }
    public DateTime? ResolvedAt { get; private set; }
    public string? RejectionReason { get; private set; }

    // RF-VER-01 y RF-ANF-01: documentos adjuntos y términos aceptados al solicitar.
    private readonly List<PermissionRequestAttachment> _attachments = [];
    public IReadOnlyCollection<PermissionRequestAttachment> Attachments => _attachments;
    public DateTime? TermsAcceptedAt { get; private set; }
    public string? TermsVersion { get; private set; }

    private PermissionRequest() : base(Guid.Empty) { }

    private PermissionRequest(Guid id, Guid requesterId, string permissionCode, DateTime utcNow)
        : base(id)
    {
        RequesterId = requesterId;
        PermissionCode = permissionCode;
        Status = PermissionRequestStatus.Pending;
        CreatedAt = utcNow;
    }

    // Los parámetros opcionales mantienen compilando las llamadas previas: sin adjuntos ni términos.
    public static PermissionRequest Create(
        Guid requesterId,
        string permissionCode,
        DateTime utcNow,
        IReadOnlyDictionary<string, Guid>? attachments = null,
        string? acceptedTermsVersion = null)
    {
        if (requesterId == Guid.Empty)
            throw new InvalidPermissionRequestDataException("El solicitante es obligatorio.");

        if (string.IsNullOrWhiteSpace(permissionCode))
            throw new InvalidPermissionRequestDataException("El código de permiso es obligatorio.");

        if (!PermissionCodeRules.IsValid(permissionCode))
            throw new InvalidPermissionRequestDataException("El código de permiso no tiene un formato válido.");

        if (utcNow.Kind != DateTimeKind.Utc)
            throw new InvalidPermissionRequestDataException("La fecha debe estar en UTC.");

        foreach (var (key, documentId) in attachments ?? new Dictionary<string, Guid>())
        {
            if (string.IsNullOrWhiteSpace(key) || key.Length > PermissionRequestAttachment.KeyMaxLength)
                throw new InvalidPermissionRequestDataException(
                    $"La clave del adjunto es obligatoria y tiene como máximo {PermissionRequestAttachment.KeyMaxLength} caracteres.");

            if (documentId == Guid.Empty)
                throw new InvalidPermissionRequestDataException("El documento adjunto es obligatorio.");
        }

        if (attachments is not null && attachments.Values.Distinct().Count() != attachments.Count)
            throw new InvalidPermissionRequestDataException("Un mismo documento no puede adjuntarse dos veces.");

        if (acceptedTermsVersion?.Length > TermsVersionMaxLength)
            throw new InvalidPermissionRequestDataException(
                $"La versión de los términos tiene como máximo {TermsVersionMaxLength} caracteres.");

        var request = new PermissionRequest(Guid.NewGuid(), requesterId, permissionCode, utcNow);

        foreach (var (key, documentId) in attachments ?? new Dictionary<string, Guid>())
            request._attachments.Add(new PermissionRequestAttachment(key, documentId));

        if (acceptedTermsVersion is not null)
        {
            request.TermsVersion = acceptedTermsVersion;
            request.TermsAcceptedAt = utcNow;
        }

        return request;
    }

    // Único punto que cambia Status (RD-04).
    public void TransitionTo(
        PermissionRequestStatus target,
        PermissionActor actor,
        Guid resolverId,
        DateTime utcNow,
        string? rejectionReason = null)
    {
        // Si la máquina rechaza, el estado no cambia.
        PermissionRequestStateMachine.Validate(this, target, actor, resolverId, utcNow, rejectionReason);

        // Después de la máquina, para respetar el orden 404 → 403 → 409 → 400.
        var trimmedReason = rejectionReason?.Trim();
        if (target == PermissionRequestStatus.Rejected && trimmedReason?.Length > RejectionReasonMaxLength)
            throw new InvalidPermissionRequestDataException(
                $"El motivo del rechazo no puede exceder los {RejectionReasonMaxLength} caracteres.");

        if (target == PermissionRequestStatus.Approved)
        {
            ApproverId = resolverId;
            ResolvedAt = utcNow;
        }

        if (target == PermissionRequestStatus.Rejected)
        {
            ApproverId = resolverId;
            ResolvedAt = utcNow;
            RejectionReason = trimmedReason;
        }

        Status = target;
    }

    public void Approve(Guid approverId, DateTime utcNow)
        => TransitionTo(PermissionRequestStatus.Approved, PermissionActor.Administrator, approverId, utcNow);

    public void Reject(Guid approverId, DateTime utcNow, string? rejectionReason)
        => TransitionTo(PermissionRequestStatus.Rejected, PermissionActor.Administrator, approverId, utcNow, rejectionReason);

    public void MarkApplied(DateTime utcNow)
        => TransitionTo(PermissionRequestStatus.Applied, PermissionActor.System, Guid.Empty, utcNow);
}
