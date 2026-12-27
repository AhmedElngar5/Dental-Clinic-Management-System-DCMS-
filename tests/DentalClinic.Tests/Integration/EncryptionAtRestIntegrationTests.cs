using System.Data;
using System.Net;
using System.Net.Http.Json;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Domain.Enums;
using DentalClinic.Infrastructure.Persistence;
using DentalClinic.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Tests.Integration;

public class EncryptionAtRestIntegrationTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public EncryptionAtRestIntegrationTests(ClinicApiFactory factory)
    {
        _factory = factory;
    }

    [Fact]
    public async Task PatientClinicalFields_ShouldBeEncryptedWithAes256GcmInRawSql_AndTransparentlyDecryptedViaApi()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");

        var createReq = new CreatePatientRequest(
            FirstName: "Salma",
            LastName: "EncryptedTest",
            DateOfBirth: new DateOnly(1995, 5, 10),
            Gender: Gender.Female,
            Phone: "+201055443322",
            AlternatePhone: null,
            Email: "salma.enc@example.com",
            NationalId: null,
            Address: "Cairo",
            EmergencyContactName: null,
            EmergencyContactPhone: null,
            Allergies: "Severe Penicillin Allergy",
            ChronicConditions: "Controlled Type 2 Diabetes",
            MedicalNotes: "Confidential pre-op anesthesia screening note");

        var createResp = await admin.PostAsJsonAsync("/api/patients", createReq);
        Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);
        var created = await createResp.Content.ReadFromJsonAsync<PatientDetailDto>();
        Assert.NotNull(created);
        Assert.Equal("Severe Penicillin Allergy", created!.Allergies);
        Assert.Equal("Controlled Type 2 Diabetes", created.ChronicConditions);
        Assert.Equal("Confidential pre-op anesthesia screening note", created.MedicalNotes);

        // Verify directly in raw SQL Server bypassing EF Core converters: database MUST hold AES-256-GCM ciphertext!
        using var scope = _factory.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var conn = db.Database.GetDbConnection();
        if (conn.State != ConnectionState.Open) await conn.OpenAsync();
        await using var cmd = conn.CreateCommand();
        cmd.CommandText = "SELECT Allergies, ChronicConditions, MedicalNotes FROM Patients WHERE Id = @id";
        var p = cmd.CreateParameter();
        p.ParameterName = "@id";
        p.Value = created.Id;
        cmd.Parameters.Add(p);

        await using var reader = await cmd.ExecuteReaderAsync();
        Assert.True(await reader.ReadAsync());
        var rawAllergies = reader.GetString(0);
        var rawChronic = reader.GetString(1);
        var rawNotes = reader.GetString(2);

        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, rawAllergies);
        Assert.DoesNotContain("Penicillin", rawAllergies);
        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, rawChronic);
        Assert.DoesNotContain("Diabetes", rawChronic);
        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, rawNotes);
        Assert.DoesNotContain("Confidential", rawNotes);
        await reader.CloseAsync();

        // Also simulate a legacy plaintext row and verify DataEncryptionStartupMigrator encrypts it in place
        await db.Database.ExecuteSqlInterpolatedAsync(
            $"UPDATE Patients SET Allergies = {"Legacy Plaintext Latex Allergy"} WHERE Id = {created.Id}");

        using (var migScope = _factory.Services.CreateScope())
        {
            var migDb = migScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var encryptor = migScope.ServiceProvider.GetRequiredService<IFieldEncryptor>();
            await DataEncryptionStartupMigrator.EncryptLegacyClinicalFieldsAsync(migDb, encryptor);
        }

        await using var checkCmd = conn.CreateCommand();
        checkCmd.CommandText = "SELECT Allergies FROM Patients WHERE Id = @id";
        var p2 = checkCmd.CreateParameter();
        p2.ParameterName = "@id";
        p2.Value = created.Id;
        checkCmd.Parameters.Add(p2);
        var migratedRaw = (string)(await checkCmd.ExecuteScalarAsync())!;
        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, migratedRaw);
        Assert.DoesNotContain("Latex", migratedRaw);

        // Verify GET API returns decrypted migrated clinical fields and HasMedicalAlerts=true
        var getResp = await admin.GetAsync($"/api/patients/{created.Id}");
        Assert.Equal(HttpStatusCode.OK, getResp.StatusCode);
        var fetched = await getResp.Content.ReadFromJsonAsync<PatientDetailDto>();
        Assert.NotNull(fetched);
        Assert.Equal("Legacy Plaintext Latex Allergy", fetched!.Allergies);
        Assert.True(fetched.HasMedicalAlerts);
    }

    [Fact]
    public async Task UnknownApiRoute_ShouldReturnJson404_InsteadOfHtml()
    {
        var client = _factory.CreateClient();
        var resp = await client.GetAsync("/api/non-existent-secret-endpoint");
        Assert.Equal(HttpStatusCode.NotFound, resp.StatusCode);
        Assert.Equal("application/json", resp.Content.Headers.ContentType?.MediaType);
    }
}
