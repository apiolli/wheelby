using SharedKernel.Exceptions;

namespace Permissions.Domain.PermissionRequests.Exceptions;

// 400: datos inválidos al crear la solicitud (código mal formado, ids vacíos, fecha no UTC)
// o al rechazarla (motivo de más de 500 caracteres).
public sealed class InvalidPermissionRequestDataException(string message)
    : BadRequestException(message);
