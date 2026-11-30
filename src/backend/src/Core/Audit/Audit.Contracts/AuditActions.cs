namespace Audit.Contracts;

public static class AuditActions
{
    public const string PermissionRequestApproved = "permission.request-approved";
    public const string PermissionRequestRejected = "permission.request-rejected";
    public const string DocumentUploaded = "document.uploaded";
    public const string DocumentDeleted = "document.deleted";
    public const string UserRoleChanged = "user.role-changed";
    public const string UserDisabled = "user.disabled";
    public const string UserEnabled = "user.enabled";
    public const string UserPasswordReset = "user.password-reset";
    public const string UserPasswordResetForced = "user.password-reset-forced";
    public const string UserPasswordChanged = "user.password-changed";
}
