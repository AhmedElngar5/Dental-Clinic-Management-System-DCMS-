using System.Buffers.Binary;
using System.Security.Cryptography;
using DentalClinic.Infrastructure.Identity;
using DentalClinic.Infrastructure.Security;
using Microsoft.AspNetCore.Identity;
using Microsoft.Extensions.Options;

namespace DentalClinic.Tests.Unit;

public class FieldEncryptionAndHashingTests
{
    [Fact]
    public void AesGcmFieldEncryptor_ShouldEncryptWithUniqueNonces_AndRoundTripArabicAndEnglish()
    {
        var key = RandomNumberGenerator.GetBytes(32);
        var encryptor = new AesGcmFieldEncryptor(key);

        var plaintext = "Penicillin allergy — حساسية شديدة من البنسلين";
        var cipher1 = encryptor.Encrypt(plaintext);
        var cipher2 = encryptor.Encrypt(plaintext);

        Assert.NotNull(cipher1);
        Assert.NotNull(cipher2);
        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, cipher1);
        Assert.StartsWith(AesGcmFieldEncryptor.Prefix, cipher2);
        Assert.NotEqual(cipher1, cipher2); // each encryption must use a fresh random 96-bit nonce
        Assert.DoesNotContain("Penicillin", cipher1);
        Assert.DoesNotContain("البنسلين", cipher1);

        Assert.Equal(plaintext, encryptor.Decrypt(cipher1));
        Assert.Equal(plaintext, encryptor.Decrypt(cipher2));
        Assert.Null(encryptor.Encrypt(null));
        Assert.Equal(string.Empty, encryptor.Encrypt(string.Empty));
        Assert.Equal("Legacy Plaintext", encryptor.Decrypt("Legacy Plaintext"));
    }

    [Fact]
    public void AesGcmFieldEncryptor_ShouldRejectTamperedCiphertext_AndWrongKey()
    {
        var key1 = RandomNumberGenerator.GetBytes(32);
        var key2 = RandomNumberGenerator.GetBytes(32);
        var encryptor1 = new AesGcmFieldEncryptor(key1);
        var encryptor2 = new AesGcmFieldEncryptor(key2);

        var cipher = encryptor1.Encrypt("Sensitive clinical diagnosis")!;

        // Wrong key must fail GCM tag authentication
        Assert.ThrowsAny<CryptographicException>(() => encryptor2.Decrypt(cipher));

        // Flipping a single bit in ciphertext/tag must fail authentication
        var raw = Convert.FromBase64String(cipher[AesGcmFieldEncryptor.Prefix.Length..]);
        raw[^1] ^= 0xFF;
        var tampered = AesGcmFieldEncryptor.Prefix + Convert.ToBase64String(raw);
        Assert.ThrowsAny<CryptographicException>(() => encryptor1.Decrypt(tampered));
    }

    [Fact]
    public void PasswordHasher_ShouldUseOwasp210kPbkdf2HmacSha512_AndVerifyLegacyHashes()
    {
        var user = new ApplicationUser { UserName = "test@dental.local", Email = "test@dental.local" };

        var owaspHasher = new PasswordHasher<ApplicationUser>(Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
            IterationCount = 210_000
        }));

        var hash = owaspHasher.HashPassword(user, "ClinicUser@2026!");
        var bytes = Convert.FromBase64String(hash);

        // Identity V3 binary layout: [0]=0x01, [1..4]=PRF (2 = HMACSHA512), [5..8]=IterationCount (big-endian)
        Assert.Equal((byte)0x01, bytes[0]);
        Assert.Equal(2u, BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(1, 4)));
        Assert.Equal(210_000u, BinaryPrimitives.ReadUInt32BigEndian(bytes.AsSpan(5, 4)));

        Assert.Equal(
            PasswordVerificationResult.Success,
            owaspHasher.VerifyHashedPassword(user, hash, "ClinicUser@2026!"));

        // Verify backward compatibility with existing 100k-iteration Identity V3 hashes
        var legacyHasher = new PasswordHasher<ApplicationUser>(Options.Create(new PasswordHasherOptions
        {
            CompatibilityMode = PasswordHasherCompatibilityMode.IdentityV3,
            IterationCount = 100_000
        }));
        var legacyHash = legacyHasher.HashPassword(user, "ClinicUser@2026!");
        Assert.Equal(
            PasswordVerificationResult.SuccessRehashNeeded,
            owaspHasher.VerifyHashedPassword(user, legacyHash, "ClinicUser@2026!"));
    }
}
