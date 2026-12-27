using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Exceptions;
using Microsoft.Extensions.Options;

namespace DentalClinic.Infrastructure.Services;

public sealed class FileStorageOptions
{
    public const string SectionName = "FileStorage";
    public string RootPath { get; set; } = "SecureStorage";
    public long MaxFileSizeBytes { get; set; } = 10 * 1024 * 1024; // 10 MB
}

public class LocalSecureFileStorageService : IFileStorageService
{
    private static readonly Dictionary<string, (string Mime, Func<byte[], int, bool> Validator)> _allowedFormats =
        new(StringComparer.OrdinalIgnoreCase)
        {
            [".jpg"] = ("image/jpeg", IsJpeg),
            [".jpeg"] = ("image/jpeg", IsJpeg),
            [".png"] = ("image/png", IsPng),
            [".webp"] = ("image/webp", IsWebP),
            [".pdf"] = ("application/pdf", IsPdf),
            [".dcm"] = ("application/dicom", IsDicom)
        };

    private readonly FileStorageOptions _options;
    private readonly string _rootAbsolutePath;

    public LocalSecureFileStorageService(IOptions<FileStorageOptions> options)
    {
        _options = options.Value;
        _rootAbsolutePath = Path.GetFullPath(
            Path.IsPathRooted(_options.RootPath)
                ? _options.RootPath
                : Path.Combine(AppContext.BaseDirectory, _options.RootPath));
    }

    public async Task<StoredFileResult> SaveValidatedPatientFileAsync(
        int patientId,
        string originalFileName,
        string declaredContentType,
        Stream contentStream,
        long length,
        CancellationToken ct = default)
    {
        if (length <= 0)
            throw new ValidationAppException("file", "Uploaded file cannot be empty.");

        if (length > _options.MaxFileSizeBytes)
            throw new ValidationAppException("file", $"File exceeds maximum allowed size of {_options.MaxFileSizeBytes / (1024 * 1024)} MB.");

        var sanitizedName = SanitizeDisplayFileName(originalFileName);

        var ext = Path.GetExtension(sanitizedName);
        if (string.IsNullOrWhiteSpace(ext) || !_allowedFormats.TryGetValue(ext, out var formatInfo))
            throw new ValidationAppException("file", "Unsupported file extension. Allowed: .jpg, .jpeg, .png, .webp, .pdf, .dcm.");

        // Read header bytes (up to 136 bytes to verify DICOM offset 128 + 'DICM')
        var headerBuffer = new byte[136];
        if (contentStream.CanSeek)
            contentStream.Position = 0;

        int bytesRead = 0;
        while (bytesRead < headerBuffer.Length)
        {
            int read = await contentStream.ReadAsync(headerBuffer.AsMemory(bytesRead, headerBuffer.Length - bytesRead), ct);
            if (read == 0) break;
            bytesRead += read;
        }

        if (!formatInfo.Validator(headerBuffer, bytesRead))
            throw new ValidationAppException("file", $"File binary signature does not match declared '{ext}' format.");

        if (contentStream.CanSeek)
        {
            contentStream.Position = 0;
        }
        else
        {
            throw new InvalidOperationException("Upload stream must be seekable for magic-byte inspection.");
        }

        var patientFolder = GetPatientFolder(patientId);
        Directory.CreateDirectory(patientFolder);

        var storedName = $"{Guid.NewGuid():N}.bin";
        var targetPath = ResolveSafePath(patientFolder, storedName);

        await using var fs = new FileStream(targetPath, FileMode.CreateNew, FileAccess.Write, FileShare.None, 81920, useAsync: true);
        await contentStream.CopyToAsync(fs, ct);

        return new StoredFileResult(storedName, sanitizedName, formatInfo.Mime, length);
    }

    public Task<Stream> OpenReadAsync(int patientId, string storedFileName, CancellationToken ct = default)
    {
        var path = ResolveSafePath(GetPatientFolder(patientId), storedFileName);
        if (!File.Exists(path))
            throw new NotFoundException("Attachment file was not found in storage.");

        Stream stream = new FileStream(path, FileMode.Open, FileAccess.Read, FileShare.Read, 81920, useAsync: true);
        return Task.FromResult(stream);
    }

    public Task DeleteIfExistsAsync(int patientId, string storedFileName, CancellationToken ct = default)
    {
        var path = ResolveSafePath(GetPatientFolder(patientId), storedFileName);
        if (File.Exists(path))
            File.Delete(path);
        return Task.CompletedTask;
    }

    private static string SanitizeDisplayFileName(string? originalFileName)
    {
        if (string.IsNullOrWhiteSpace(originalFileName))
            return "upload";

        // Strip both POSIX '/' and Windows '\' separators regardless of host OS
        var raw = originalFileName.Replace('\\', '/');
        var leaf = raw.Split('/').LastOrDefault() ?? string.Empty;

        // Strip ASCII control characters and Unicode bidi override/isolate characters (extension spoofing)
        var filtered = new System.Text.StringBuilder(leaf.Length);
        foreach (var ch in leaf)
        {
            if (char.IsControl(ch)) continue;
            if (ch is >= '\u202A' and <= '\u202E') continue;
            if (ch is >= '\u2066' and <= '\u2069') continue;
            if (ch == '\u200E' || ch == '\u200F' || ch == '\u061C') continue;
            filtered.Append(ch);
        }

        var cleaned = filtered.ToString().Trim();
        if (string.IsNullOrWhiteSpace(cleaned))
            return "upload";

        const int maxLen = 180;
        if (cleaned.Length > maxLen)
        {
            var ext = Path.GetExtension(cleaned);
            var maxBase = Math.Max(1, maxLen - ext.Length);
            var baseName = Path.GetFileNameWithoutExtension(cleaned);
            cleaned = (baseName.Length > maxBase ? baseName[..maxBase] : baseName) + ext;
        }

        return cleaned;
    }

    private string GetPatientFolder(int patientId) =>
        Path.Combine(_rootAbsolutePath, "patients", patientId.ToString());

    private static string ResolveSafePath(string baseFolder, string fileName)
    {
        var safeFile = Path.GetFileName(fileName);
        if (string.IsNullOrWhiteSpace(safeFile) || safeFile != fileName)
            throw new ValidationAppException("fileName", "Invalid file path reference.");

        var fullBase = Path.GetFullPath(baseFolder);
        var fullTarget = Path.GetFullPath(Path.Combine(fullBase, safeFile));
        if (!fullTarget.StartsWith(fullBase + Path.DirectorySeparatorChar, StringComparison.OrdinalIgnoreCase))
            throw new ValidationAppException("fileName", "Invalid storage path traversal attempt.");

        return fullTarget;
    }

    private static bool IsJpeg(byte[] buf, int len) =>
        len >= 3 && buf[0] == 0xFF && buf[1] == 0xD8 && buf[2] == 0xFF;

    private static bool IsPng(byte[] buf, int len) =>
        len >= 8 && buf[0] == 0x89 && buf[1] == 0x50 && buf[2] == 0x4E && buf[3] == 0x47
        && buf[4] == 0x0D && buf[5] == 0x0A && buf[6] == 0x1A && buf[7] == 0x0A;

    private static bool IsWebP(byte[] buf, int len) =>
        len >= 12
        && buf[0] == 0x52 && buf[1] == 0x49 && buf[2] == 0x46 && buf[3] == 0x46 // RIFF
        && buf[8] == 0x57 && buf[9] == 0x45 && buf[10] == 0x42 && buf[11] == 0x50; // WEBP

    private static bool IsPdf(byte[] buf, int len) =>
        len >= 4 && buf[0] == 0x25 && buf[1] == 0x50 && buf[2] == 0x44 && buf[3] == 0x46; // %PDF

    private static bool IsDicom(byte[] buf, int len) =>
        len >= 132 && buf[128] == (byte)'D' && buf[129] == (byte)'I' && buf[130] == (byte)'C' && buf[131] == (byte)'M';
}
