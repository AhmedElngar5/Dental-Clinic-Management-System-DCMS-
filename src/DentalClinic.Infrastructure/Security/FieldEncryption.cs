using System.Data;
using System.Security.Cryptography;
using System.Text;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.Logging;

namespace DentalClinic.Infrastructure.Security;

public interface IFieldEncryptor
{
    string KeyFingerprint { get; }
    bool IsEncrypted(string? value);
    string? Encrypt(string? plaintext);
    string? Decrypt(string? storedValue);
}

/// <summary>
/// Industry-standard AES-256-GCM authenticated field-level encryption at rest.
/// Format: "enc:v1:&lt;Base64(12-byte random CSPRNG nonce || 16-byte GCM auth tag || UTF-8 ciphertext)&gt;".
/// Preserves null/empty semantics so SQL NULL/empty checks continue working cleanly, and
/// transparently reads legacy unencrypted rows until migrated.
/// </summary>
public sealed class AesGcmFieldEncryptor : IFieldEncryptor
{
    public const string Prefix = "enc:v1:";
    private const int KeyBytes = 32;   // 256-bit AES key
    private const int NonceBytes = 12; // NIST SP 800-38D recommended GCM nonce length
    private const int TagBytes = 16;   // 128-bit authentication tag

    private readonly byte[] _key;
    public string KeyFingerprint { get; }

    public AesGcmFieldEncryptor(byte[] key)
    {
        if (key is null || key.Length != KeyBytes)
            throw new ArgumentException($"AES-256-GCM requires exactly {KeyBytes} bytes (256 bits).", nameof(key));

        _key = (byte[])key.Clone();
        KeyFingerprint = Convert.ToHexString(SHA256.HashData(_key))[..16];
    }

    public static AesGcmFieldEncryptor CreateFromConfiguration(IConfiguration configuration, string? environmentName = null)
    {
        var rawKey = configuration["Security:DataEncryptionKey"];
        var envName = !string.IsNullOrWhiteSpace(environmentName)
            ? environmentName
            : configuration["ASPNETCORE_ENVIRONMENT"]
              ?? configuration["environment"]
              ?? Environment.GetEnvironmentVariable("ASPNETCORE_ENVIRONMENT")
              ?? "Production";
        var isProduction = envName.Equals("Production", StringComparison.OrdinalIgnoreCase);

        if (!string.IsNullOrWhiteSpace(rawKey))
        {
            byte[] decoded;
            try
            {
                decoded = Convert.FromBase64String(rawKey.Trim());
            }
            catch (FormatException)
            {
                if (isProduction)
                {
                    throw new InvalidOperationException("Security:DataEncryptionKey in Production must be a valid 32-byte Base64-encoded key.");
                }

                // Allow a high-entropy passphrase (>= 32 chars) in non-Production only
                if (rawKey.Trim().Length < 32)
                    throw new InvalidOperationException("Security:DataEncryptionKey must be a valid 32-byte Base64 key or a secret string of at least 32 characters.");
                decoded = SHA256.HashData(Encoding.UTF8.GetBytes(rawKey.Trim()));
            }

            if (decoded.Length != KeyBytes)
                throw new InvalidOperationException("Security:DataEncryptionKey decoded length must be exactly 32 bytes (256 bits).");

            return new AesGcmFieldEncryptor(decoded);
        }

        if (isProduction)
        {
            // Strict cryptographic key separation: never fall back to Jwt:SigningKey in Production
            throw new InvalidOperationException("Security:DataEncryptionKey must be explicitly configured with a 32-byte Base64 key in Production.");
        }

        // Local Development / Automated Testing deterministic key derivation (never used in Production)
        var devSeed = configuration["Jwt:SigningKey"];
        if (string.IsNullOrWhiteSpace(devSeed))
            devSeed = "DCMS-Local-Dev-And-Test-Only-Encryption-Seed-v1";

        var devKey = HKDF.DeriveKey(
            HashAlgorithmName.SHA256,
            Encoding.UTF8.GetBytes(devSeed),
            KeyBytes,
            salt: Encoding.UTF8.GetBytes("MediCare.DCMS.DevSalt.v1"),
            info: Encoding.UTF8.GetBytes("AES-256-GCM-DevClinicalFields"));

        return new AesGcmFieldEncryptor(devKey);
    }

    public bool IsEncrypted(string? value) =>
        !string.IsNullOrEmpty(value) && value.StartsWith(Prefix, StringComparison.Ordinal);

    public string? Encrypt(string? plaintext)
    {
        if (plaintext is null) return null;
        if (plaintext.Length == 0) return string.Empty;

        var plainBytes = Encoding.UTF8.GetBytes(plaintext);
        var nonce = RandomNumberGenerator.GetBytes(NonceBytes);
        var cipherBytes = new byte[plainBytes.Length];
        var tag = new byte[TagBytes];

        using var aes = new AesGcm(_key, TagBytes);
        aes.Encrypt(nonce, plainBytes, cipherBytes, tag);

        var payload = new byte[NonceBytes + TagBytes + cipherBytes.Length];
        Buffer.BlockCopy(nonce, 0, payload, 0, NonceBytes);
        Buffer.BlockCopy(tag, 0, payload, NonceBytes, TagBytes);
        Buffer.BlockCopy(cipherBytes, 0, payload, NonceBytes + TagBytes, cipherBytes.Length);

        return Prefix + Convert.ToBase64String(payload);
    }

    public string? Decrypt(string? storedValue)
    {
        if (storedValue is null) return null;
        if (storedValue.Length == 0) return string.Empty;
        if (!IsEncrypted(storedValue)) return storedValue; // Backward-compatible read of legacy plaintext rows

        var payload = Convert.FromBase64String(storedValue[Prefix.Length..]);
        if (payload.Length < NonceBytes + TagBytes)
            throw new CryptographicException("Encrypted field payload is malformed or truncated.");

        var nonce = payload.AsSpan(0, NonceBytes);
        var tag = payload.AsSpan(NonceBytes, TagBytes);
        var cipherBytes = payload.AsSpan(NonceBytes + TagBytes);
        var plainBytes = new byte[cipherBytes.Length];

        using var aes = new AesGcm(_key, TagBytes);
        aes.Decrypt(nonce, cipherBytes, tag, plainBytes);

        return Encoding.UTF8.GetString(plainBytes);
    }
}

internal sealed class EncryptedStringConverter : ValueConverter<string, string>
{
    public EncryptedStringConverter(IFieldEncryptor encryptor)
        : base(
            v => encryptor.Encrypt(v) ?? string.Empty,
            v => encryptor.Decrypt(v) ?? string.Empty)
    { }
}

internal sealed class NullableEncryptedStringConverter : ValueConverter<string?, string?>
{
    public NullableEncryptedStringConverter(IFieldEncryptor encryptor)
        : base(
            v => encryptor.Encrypt(v),
            v => encryptor.Decrypt(v))
    { }
}

/// <summary>
/// Ensures EF Core's compiled model cache respects distinct encryption keys across test/host instances.
/// </summary>
internal sealed class EncryptedModelCacheKeyFactory : IModelCacheKeyFactory
{
    public object Create(DbContext context, bool designTime) =>
        context is ApplicationDbContext appDb
            ? (context.GetType(), designTime, appDb.EncryptionKeyFingerprint)
            : (context.GetType(), designTime);
}

/// <summary>
/// Idempotent batched startup upgrade that encrypts any legacy plaintext clinical columns in place
/// using targeted parameterized SQL updates so UpdatedAtUtc is never mutated on finalized records,
/// case-sensitive binary prefix matching is enforced, and concurrent instances serialize cleanly.
/// </summary>
public static class DataEncryptionStartupMigrator
{
    private const int BatchSize = 200;
    private const string LockResource = "DCMS_Startup_EncryptionBackfill";

    private sealed record TableSpec(string TableName, string[] Columns);

    private static readonly TableSpec[] ClinicalTables =
    [
        new("Patients", ["Allergies", "ChronicConditions", "MedicalNotes"]),
        new("MedicalRecords", ["ChiefComplaint", "MedicalHistoryUpdate", "ExaminationFindings", "ClinicalNotes"]),
        new("MedicalRecordAddenda", ["AddendumNote"]),
        new("Diagnoses", ["Description"]),
        new("ToothConditions", ["Notes"]),
        new("Prescriptions", ["Notes"])
    ];

    public static async Task EncryptLegacyClinicalFieldsAsync(
        ApplicationDbContext db,
        IFieldEncryptor encryptor,
        CancellationToken ct = default)
    {
        ArgumentNullException.ThrowIfNull(db);
        ArgumentNullException.ThrowIfNull(encryptor);

        if (!db.Database.IsSqlServer())
            return;

        var logger = db.GetService<ILoggerFactory>()?.CreateLogger("DataEncryptionStartupMigrator");
        if (!string.Equals(db.EncryptionKeyFingerprint, "none", StringComparison.Ordinal) &&
            !string.Equals(db.EncryptionKeyFingerprint, encryptor.KeyFingerprint, StringComparison.Ordinal))
        {
            logger?.LogWarning(
                "Encryption migrator key fingerprint ({MigratorFp}) differs from DbContext key fingerprint ({DbFp}). Using supplied encryptor.",
                encryptor.KeyFingerprint,
                db.EncryptionKeyFingerprint);
        }

        var conn = db.Database.GetDbConnection();
        var openedHere = conn.State != ConnectionState.Open;
        if (openedHere)
        {
            await db.Database.OpenConnectionAsync(ct);
        }

        var lockAcquired = false;
        try
        {
            lockAcquired = await TryAcquireSessionLockAsync(conn, ct);
            if (!lockAcquired)
            {
                logger?.LogWarning("Could not acquire {LockResource} within timeout; skipping encryption backfill on this instance.", LockResource);
                return;
            }

            foreach (var table in ClinicalTables)
            {
                await MigrateTableAsync(conn, table, encryptor, logger, ct);
            }
        }
        finally
        {
            if (lockAcquired)
            {
                await ReleaseSessionLockSafelyAsync(conn);
            }
            if (openedHere && conn.State == ConnectionState.Open)
            {
                await db.Database.CloseConnectionAsync();
            }
        }
    }

    private static async Task MigrateTableAsync(
        System.Data.Common.DbConnection conn,
        TableSpec spec,
        IFieldEncryptor encryptor,
        ILogger? logger,
        CancellationToken ct)
    {
        var selectCols = string.Join(", ", spec.Columns.Select(c => $"[{c}]"));
        var whereClauses = string.Join(" OR ", spec.Columns.Select(c =>
            $"([{c}] IS NOT NULL AND [{c}] <> N'' AND [{c}] COLLATE Latin1_General_BIN2 NOT LIKE N'enc:v1:%')"));
        var selectSql = $"SELECT TOP ({BatchSize}) [Id], {selectCols} FROM [{spec.TableName}] WHERE [Id] > @lastId AND ({whereClauses}) ORDER BY [Id];";

        int lastId = 0;
        while (true)
        {
            var batch = new List<(int Id, string?[] Values)>(BatchSize);
            await using (var selectCmd = conn.CreateCommand())
            {
                selectCmd.CommandText = selectSql;
                var lastIdParam = new SqlParameter("@lastId", SqlDbType.Int) { Value = lastId };
                selectCmd.Parameters.Add(lastIdParam);

                await using var reader = await selectCmd.ExecuteReaderAsync(ct);
                while (await reader.ReadAsync(ct))
                {
                    var id = reader.GetInt32(0);
                    var vals = new string?[spec.Columns.Length];
                    for (int i = 0; i < spec.Columns.Length; i++)
                    {
                        vals[i] = reader.IsDBNull(i + 1) ? null : reader.GetString(i + 1);
                    }
                    batch.Add((id, vals));
                }
            }

            if (batch.Count == 0)
                break;

            foreach (var row in batch)
            {
                lastId = row.Id;
                for (int i = 0; i < spec.Columns.Length; i++)
                {
                    var original = row.Values[i];
                    if (string.IsNullOrEmpty(original) || encryptor.IsEncrypted(original))
                        continue;

                    var colName = spec.Columns[i];
                    try
                    {
                        var encrypted = encryptor.Encrypt(original)!;
                        await using var updateCmd = conn.CreateCommand();
                        updateCmd.CommandText =
                            $"UPDATE [{spec.TableName}] SET [{colName}] = @enc " +
                            $"WHERE [Id] = @id AND [{colName}] COLLATE Latin1_General_BIN2 = @orig COLLATE Latin1_General_BIN2;";
                        updateCmd.Parameters.Add(new SqlParameter("@enc", SqlDbType.NVarChar, -1) { Value = encrypted });
                        updateCmd.Parameters.Add(new SqlParameter("@id", SqlDbType.Int) { Value = row.Id });
                        updateCmd.Parameters.Add(new SqlParameter("@orig", SqlDbType.NVarChar, -1) { Value = original });
                        await updateCmd.ExecuteNonQueryAsync(ct);
                    }
                    catch (Exception ex)
                    {
                        // Never log clinical plaintext; isolate row failures so remaining rows still migrate
                        logger?.LogError(
                            "Failed encrypting legacy clinical field {Table}.{Column} for RowId={RowId} ({ExceptionType}).",
                            spec.TableName, colName, row.Id, ex.GetType().Name);
                    }
                }
            }

            if (batch.Count < BatchSize)
                break;
        }
    }

    private static async Task<bool> TryAcquireSessionLockAsync(System.Data.Common.DbConnection conn, CancellationToken ct)
    {
        await using var cmd = conn.CreateCommand();
        cmd.CommandText =
            "EXEC @Result = sp_getapplock @Resource = @Resource, @LockMode = 'Exclusive', @LockOwner = 'Session', @LockTimeout = 30000;";
        var resultParam = new SqlParameter("@Result", SqlDbType.Int) { Direction = ParameterDirection.Output };
        cmd.Parameters.Add(resultParam);
        cmd.Parameters.Add(new SqlParameter("@Resource", SqlDbType.NVarChar, 255) { Value = LockResource });
        await cmd.ExecuteNonQueryAsync(ct);
        var code = resultParam.Value is int i ? i : -999;
        return code >= 0;
    }

    private static async Task ReleaseSessionLockSafelyAsync(System.Data.Common.DbConnection conn)
    {
        try
        {
            if (conn.State != ConnectionState.Open) return;
            await using var cmd = conn.CreateCommand();
            cmd.CommandText =
                "EXEC sp_releaseapplock @Resource = @Resource, @LockOwner = 'Session';";
            cmd.Parameters.Add(new SqlParameter("@Resource", SqlDbType.NVarChar, 255) { Value = LockResource });
            await cmd.ExecuteNonQueryAsync(CancellationToken.None);
        }
        catch
        {
            // Connection teardown releases session locks automatically if release fails
        }
    }
}
