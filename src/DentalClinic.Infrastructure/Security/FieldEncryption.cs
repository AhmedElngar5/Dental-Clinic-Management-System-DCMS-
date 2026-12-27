using System.Security.Cryptography;
using System.Text;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.EntityFrameworkCore.Infrastructure;
using Microsoft.EntityFrameworkCore.Storage.ValueConversion;
using Microsoft.Extensions.Configuration;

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

    public static AesGcmFieldEncryptor CreateFromConfiguration(IConfiguration configuration)
    {
        var rawKey = configuration["Security:DataEncryptionKey"];
        var envName = configuration["ASPNETCORE_ENVIRONMENT"]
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
                // Allow a high-entropy passphrase (>= 32 chars) hashed to 256 bits via SHA-256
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
            // Fallback only if Jwt:SigningKey is configured as a strong >=32-char secret on the server
            var jwtKey = configuration["Jwt:SigningKey"];
            if (!string.IsNullOrWhiteSpace(jwtKey) && jwtKey.Length >= 32)
            {
                var derived = HKDF.DeriveKey(
                    HashAlgorithmName.SHA256,
                    Encoding.UTF8.GetBytes(jwtKey),
                    KeyBytes,
                    salt: Encoding.UTF8.GetBytes("MediCare.DCMS.FieldEncryption.Salt.v1"),
                    info: Encoding.UTF8.GetBytes("AES-256-GCM-ClinicalFields"));
                return new AesGcmFieldEncryptor(derived);
            }

            throw new InvalidOperationException("Security:DataEncryptionKey must be configured in Production.");
        }

        // Local Development / Automated Testing deterministic key derivation (never used in Production when DataEncryptionKey is set)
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
        if (IsEncrypted(plaintext)) return plaintext;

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
/// One-time idempotent startup upgrade that encrypts any legacy plaintext clinical columns in place
/// so 100% of stored sensitive medical values use AES-256-GCM ciphertext at rest.
/// </summary>
public static class DataEncryptionStartupMigrator
{
    public static async Task EncryptLegacyClinicalFieldsAsync(
        ApplicationDbContext db,
        IFieldEncryptor encryptor,
        CancellationToken ct = default)
    {
        if (!db.Database.IsSqlServer())
            return;

        // 1. Patients (Allergies, ChronicConditions, MedicalNotes)
        var legacyPatients = await db.Patients
            .FromSqlRaw(
                """
                SELECT * FROM Patients
                WHERE (Allergies IS NOT NULL AND Allergies <> '' AND Allergies NOT LIKE 'enc:v1:%')
                   OR (ChronicConditions IS NOT NULL AND ChronicConditions <> '' AND ChronicConditions NOT LIKE 'enc:v1:%')
                   OR (MedicalNotes IS NOT NULL AND MedicalNotes <> '' AND MedicalNotes NOT LIKE 'enc:v1:%')
                """)
            .IgnoreQueryFilters()
            .ToListAsync(ct);

        foreach (var p in legacyPatients)
        {
            if (!string.IsNullOrEmpty(p.Allergies)) db.Entry(p).Property(x => x.Allergies).IsModified = true;
            if (!string.IsNullOrEmpty(p.ChronicConditions)) db.Entry(p).Property(x => x.ChronicConditions).IsModified = true;
            if (!string.IsNullOrEmpty(p.MedicalNotes)) db.Entry(p).Property(x => x.MedicalNotes).IsModified = true;
        }

        // 2. MedicalRecords
        var legacyRecords = await db.MedicalRecords
            .FromSqlRaw(
                """
                SELECT * FROM MedicalRecords
                WHERE (ChiefComplaint <> '' AND ChiefComplaint NOT LIKE 'enc:v1:%')
                   OR (MedicalHistoryUpdate IS NOT NULL AND MedicalHistoryUpdate <> '' AND MedicalHistoryUpdate NOT LIKE 'enc:v1:%')
                   OR (ExaminationFindings <> '' AND ExaminationFindings NOT LIKE 'enc:v1:%')
                   OR (ClinicalNotes IS NOT NULL AND ClinicalNotes <> '' AND ClinicalNotes NOT LIKE 'enc:v1:%')
                """)
            .IgnoreQueryFilters()
            .ToListAsync(ct);

        foreach (var m in legacyRecords)
        {
            db.Entry(m).Property(x => x.ChiefComplaint).IsModified = true;
            if (!string.IsNullOrEmpty(m.MedicalHistoryUpdate)) db.Entry(m).Property(x => x.MedicalHistoryUpdate).IsModified = true;
            db.Entry(m).Property(x => x.ExaminationFindings).IsModified = true;
            if (!string.IsNullOrEmpty(m.ClinicalNotes)) db.Entry(m).Property(x => x.ClinicalNotes).IsModified = true;
        }

        // 3. MedicalRecordAddenda
        var legacyAddenda = await db.MedicalRecordAddenda
            .FromSqlRaw("SELECT * FROM MedicalRecordAddenda WHERE AddendumNote <> '' AND AddendumNote NOT LIKE 'enc:v1:%'")
            .ToListAsync(ct);
        foreach (var a in legacyAddenda)
            db.Entry(a).Property(x => x.AddendumNote).IsModified = true;

        // 4. Diagnoses
        var legacyDiagnoses = await db.Diagnoses
            .FromSqlRaw("SELECT * FROM Diagnoses WHERE Description <> '' AND Description NOT LIKE 'enc:v1:%'")
            .ToListAsync(ct);
        foreach (var d in legacyDiagnoses)
            db.Entry(d).Property(x => x.Description).IsModified = true;

        // 5. ToothConditions
        var legacyConditions = await db.ToothConditions
            .FromSqlRaw("SELECT * FROM ToothConditions WHERE Notes IS NOT NULL AND Notes <> '' AND Notes NOT LIKE 'enc:v1:%'")
            .ToListAsync(ct);
        foreach (var c in legacyConditions)
            db.Entry(c).Property(x => x.Notes).IsModified = true;

        // 6. Prescriptions
        var legacyPrescriptions = await db.Prescriptions
            .FromSqlRaw("SELECT * FROM Prescriptions WHERE Notes IS NOT NULL AND Notes <> '' AND Notes NOT LIKE 'enc:v1:%'")
            .ToListAsync(ct);
        foreach (var rx in legacyPrescriptions)
            db.Entry(rx).Property(x => x.Notes).IsModified = true;

        if (db.ChangeTracker.HasChanges())
        {
            await db.SaveChangesAsync(ct);
        }
    }
}
