using Microsoft.EntityFrameworkCore.Migrations;

#nullable disable

namespace DentalClinic.Infrastructure.Persistence.Migrations
{
    /// <inheritdoc />
    public partial class WidenEncryptedClinicalColumns : Migration
    {
        /// <inheritdoc />
        protected override void Up(MigrationBuilder migrationBuilder)
        {
            migrationBuilder.AlterColumn<string>(
                name: "Allergies",
                table: "Patients",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ChronicConditions",
                table: "Patients",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "MedicalNotes",
                table: "Patients",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(1000)",
                oldMaxLength: 1000,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ChiefComplaint",
                table: "MedicalRecords",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500);

            migrationBuilder.AlterColumn<string>(
                name: "MedicalHistoryUpdate",
                table: "MedicalRecords",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(1000)",
                oldMaxLength: 1000,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ExaminationFindings",
                table: "MedicalRecords",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(2000)",
                oldMaxLength: 2000);

            migrationBuilder.AlterColumn<string>(
                name: "ClinicalNotes",
                table: "MedicalRecords",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(4000)",
                oldMaxLength: 4000,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "AddendumNote",
                table: "MedicalRecordAddenda",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(2000)",
                oldMaxLength: 2000);

            migrationBuilder.AlterColumn<string>(
                name: "Description",
                table: "Diagnoses",
                type: "nvarchar(max)",
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500);

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "ToothConditions",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "Prescriptions",
                type: "nvarchar(max)",
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(500)",
                oldMaxLength: 500,
                oldNullable: true);
        }

        /// <inheritdoc />
        protected override void Down(MigrationBuilder migrationBuilder)
        {
            // Safety guard (DCMS-029 / DB-002): prevent silent truncation or GCM tag corruption if encrypted
            // ciphertext or values longer than the legacy plaintext max lengths exist in any widened column.
            migrationBuilder.Sql(
                """
                IF EXISTS (
                    SELECT 1 FROM [Patients]
                    WHERE ([Allergies] IS NOT NULL AND ([Allergies] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([Allergies]) > 1000))
                       OR ([ChronicConditions] IS NOT NULL AND ([ChronicConditions] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([ChronicConditions]) > 1000))
                       OR ([MedicalNotes] IS NOT NULL AND ([MedicalNotes] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([MedicalNotes]) > 2000))
                )
                OR EXISTS (
                    SELECT 1 FROM [MedicalRecords]
                    WHERE ([ChiefComplaint] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([ChiefComplaint]) > 1000)
                       OR ([MedicalHistoryUpdate] IS NOT NULL AND ([MedicalHistoryUpdate] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([MedicalHistoryUpdate]) > 2000))
                       OR ([ExaminationFindings] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([ExaminationFindings]) > 4000)
                       OR ([ClinicalNotes] IS NOT NULL AND ([ClinicalNotes] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([ClinicalNotes]) > 8000))
                )
                OR EXISTS (
                    SELECT 1 FROM [MedicalRecordAddenda]
                    WHERE [AddendumNote] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([AddendumNote]) > 4000
                )
                OR EXISTS (
                    SELECT 1 FROM [Diagnoses]
                    WHERE [Description] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([Description]) > 1000
                )
                OR EXISTS (
                    SELECT 1 FROM [ToothConditions]
                    WHERE [Notes] IS NOT NULL AND ([Notes] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([Notes]) > 1000)
                )
                OR EXISTS (
                    SELECT 1 FROM [Prescriptions]
                    WHERE [Notes] IS NOT NULL AND ([Notes] LIKE N'enc:v1:%' COLLATE Latin1_General_BIN2 OR DATALENGTH([Notes]) > 1000)
                )
                BEGIN
                    ;THROW 50001, 'Decrypt encrypted clinical columns before downgrading column lengths.', 1;
                END
                """);

            migrationBuilder.AlterColumn<string>(
                name: "Allergies",
                table: "Patients",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ChronicConditions",
                table: "Patients",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "MedicalNotes",
                table: "Patients",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ChiefComplaint",
                table: "MedicalRecords",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "MedicalHistoryUpdate",
                table: "MedicalRecords",
                type: "nvarchar(1000)",
                maxLength: 1000,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "ExaminationFindings",
                table: "MedicalRecords",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "ClinicalNotes",
                table: "MedicalRecords",
                type: "nvarchar(4000)",
                maxLength: 4000,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "AddendumNote",
                table: "MedicalRecordAddenda",
                type: "nvarchar(2000)",
                maxLength: 2000,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "Description",
                table: "Diagnoses",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: false,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)");

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "ToothConditions",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);

            migrationBuilder.AlterColumn<string>(
                name: "Notes",
                table: "Prescriptions",
                type: "nvarchar(500)",
                maxLength: 500,
                nullable: true,
                oldClrType: typeof(string),
                oldType: "nvarchar(max)",
                oldNullable: true);
        }
    }
}
