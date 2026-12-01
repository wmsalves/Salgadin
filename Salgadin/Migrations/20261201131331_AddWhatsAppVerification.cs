using System;
using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace Salgadin.Migrations
{
    /// <inheritdoc />
    public partial class AddWhatsAppVerification : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AddColumn<int>(
                name: "ExpenseId",
                table: "WhatsAppProcessedMessages",
                type: "integer",
                nullable: true);

            migrationBuilder.AddColumn<DateTime>(
                name: "VerifiedAt",
                table: "UserWhatsAppAccounts",
                type: "timestamp with time zone",
                nullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.DropColumn(
                name: "ExpenseId",
                table: "WhatsAppProcessedMessages");

            migrationBuilder.DropColumn(
                name: "VerifiedAt",
                table: "UserWhatsAppAccounts");
        }
    }
}
