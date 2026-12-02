using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Permissions.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class PermissionRequestAttachmentsAndTerms : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<DateTime>(
                name: "TermsAcceptedAt",
                schema: "permissions",
                table: "PermissionRequests",
                type: "timestamp with time zone",
                nullable: true);

            migrationBuilder.AddColumn<string>(
                name: "TermsVersion",
                schema: "permissions",
                table: "PermissionRequests",
                type: "character varying(50)",
                maxLength: 50,
                nullable: true);

            migrationBuilder.CreateTable(
                name: "PermissionRequestAttachments",
                schema: "permissions",
                columns: table => new
                {
                    Key = table.Column<string>(type: "character varying(50)", maxLength: 50, nullable: false),
                    PermissionRequestId = table.Column<Guid>(type: "uuid", nullable: false),
                    DocumentId = table.Column<Guid>(type: "uuid", nullable: false)
                },
                constraints: table =>
                {
                    table.PrimaryKey("PK_PermissionRequestAttachments", x => new { x.PermissionRequestId, x.Key });
                    table.ForeignKey(
                        name: "FK_PermissionRequestAttachments_PermissionRequests_PermissionR~",
                        column: x => x.PermissionRequestId,
                        principalSchema: "permissions",
                        principalTable: "PermissionRequests",
                        principalColumn: "Id",
                        onDelete: ReferentialAction.Cascade);
                });
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropTable(
                name: "PermissionRequestAttachments",
                schema: "permissions");

            migrationBuilder.DropColumn(
                name: "TermsAcceptedAt",
                schema: "permissions",
                table: "PermissionRequests");

            migrationBuilder.DropColumn(
                name: "TermsVersion",
                schema: "permissions",
                table: "PermissionRequests");
        }
    }
}
