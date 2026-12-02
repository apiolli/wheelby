namespace Permissions.Contracts;

// Cada módulo registra sus permisos en DI como IPermissionDefinition.
// Es la inversión de dependencia que mantiene al Core independiente: lo específico (requisitos,
// documentos que se piden, términos) vive en la definición del módulo que registra el permiso.
public interface IPermissionDefinition
{
    string Code { get; }
    string Description { get; }

    // Miembros con implementación por defecto: una definición sin requisitos (DemoPermissionDefinition)
    // compila y se comporta como antes.

    // Nombre para mostrar en la interfaz y en las notificaciones.
    string DisplayName => Code;

    // Permisos que hay que tener concedidos para poder solicitar este (RF-ANF-01).
    IReadOnlyList<string> PrerequisiteCodes => [];

    // Documentos que la solicitud debe adjuntar, uno por clave (RF-VER-01).
    IReadOnlyList<PermissionAttachmentRequirement> RequiredAttachments => [];

    // Versión de los términos que hay que aceptar; null = no exige términos.
    string? TermsVersion => null;
}

// Un documento que la solicitud debe adjuntar: clave estable, etiqueta y tipos admitidos.
public sealed record PermissionAttachmentRequirement(
    string Key, string Label, IReadOnlyList<string> AllowedContentTypes);
