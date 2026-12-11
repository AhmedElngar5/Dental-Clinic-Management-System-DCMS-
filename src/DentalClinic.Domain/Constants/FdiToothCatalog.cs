using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Domain.Constants;

public static class ClinicRoles
{
    public const string Admin = "Admin";
    public const string Receptionist = "Receptionist";
    public const string Doctor = "Doctor";
    public const string Accountant = "Accountant";
    public const string Patient = "Patient";

    public static readonly string[] Staff = [Admin, Receptionist, Doctor, Accountant];
    public static readonly string[] All = [Admin, Receptionist, Doctor, Accountant, Patient];
}

public static class DentalDomainCatalog
{
    public static readonly string[] Specialties =
    [
        "General Dentistry",
        "Orthodontics",
        "Endodontics",
        "Periodontics",
        "Oral Surgery",
        "Pediatric Dentistry",
        "Prosthodontics",
        "Cosmetic Dentistry"
    ];

    public static readonly string[] Services =
    [
        "Dental Examination",
        "Teeth Cleaning",
        "Tooth Filling",
        "Root Canal Treatment",
        "Tooth Extraction",
        "Dental Crowns",
        "Dental Bridges",
        "Orthodontic Treatment",
        "Dental Implants",
        "Teeth Whitening"
    ];
}

public sealed record FdiToothDefinition(
    byte ToothNumber,
    byte Quadrant,
    byte PositionInQuadrant,
    DentitionType DentitionType,
    DentalArch Arch,
    string Name,
    bool IsPosterior);

public static class FdiToothCatalog
{
    private static readonly IReadOnlyDictionary<byte, FdiToothDefinition> _definitions = BuildCatalog();

    public static IReadOnlyCollection<FdiToothDefinition> All => _definitions.Values.ToArray();

    public static bool IsValidTooth(byte toothNumber) => _definitions.ContainsKey(toothNumber);

    public static FdiToothDefinition GetRequired(byte toothNumber)
    {
        if (!_definitions.TryGetValue(toothNumber, out var def))
        {
            throw new DomainException($"Tooth number '{toothNumber}' is not a valid ISO 3950 / FDI tooth code.");
        }

        return def;
    }

    /// <summary>
    /// Validates surface notation (M, O/I, D, B/F, L/P) against posterior vs anterior tooth anatomy.
    /// Returns normalized uppercase surface code string (e.g., "MOD", "MI") or null.
    /// </summary>
    public static string? NormalizeAndValidateSurfaces(
        byte toothNumber,
        bool mesial,
        bool distal,
        bool occlusalIncisal,
        bool buccalFacial,
        bool lingualPalatal)
    {
        var def = GetRequired(toothNumber);
        var chars = new List<char>(5);
        if (mesial) chars.Add('M');
        if (occlusalIncisal) chars.Add(def.IsPosterior ? 'O' : 'I');
        if (distal) chars.Add('D');
        if (buccalFacial) chars.Add('B');
        if (lingualPalatal) chars.Add('L');
        return chars.Count == 0 ? null : new string(chars.ToArray());
    }

    public static (bool Mesial, bool Distal, bool OcclusalIncisal, bool BuccalFacial, bool LingualPalatal, string? Normalized)
        ParseSurfaces(byte toothNumber, string? surfaces)
    {
        var def = GetRequired(toothNumber);
        if (string.IsNullOrWhiteSpace(surfaces))
            return (false, false, false, false, false, null);

        bool m = false, d = false, oi = false, bf = false, lp = false;
        foreach (var ch in surfaces.Trim().ToUpperInvariant())
        {
            switch (ch)
            {
                case 'M': m = true; break;
                case 'D': d = true; break;
                case 'O':
                    if (!def.IsPosterior)
                        throw new DomainException($"Anterior FDI tooth '{toothNumber}' uses Incisal ('I'), not Occlusal ('O').");
                    oi = true;
                    break;
                case 'I':
                    if (def.IsPosterior)
                        throw new DomainException($"Posterior FDI tooth '{toothNumber}' uses Occlusal ('O'), not Incisal ('I').");
                    oi = true;
                    break;
                case 'B':
                case 'F': bf = true; break;
                case 'L':
                case 'P': lp = true; break;
                case ' ':
                case ',':
                case '-':
                    break;
                default:
                    throw new DomainException($"Invalid dental surface flag '{ch}'. Allowed: M, O, I, D, B/F, L/P.");
            }
        }

        var normalized = NormalizeAndValidateSurfaces(toothNumber, m, d, oi, bf, lp);
        return (m, d, oi, bf, lp, normalized);
    }

    private static Dictionary<byte, FdiToothDefinition> BuildCatalog()
    {
        var map = new Dictionary<byte, FdiToothDefinition>(52);
        var permNames = new[]
        {
            "Central Incisor", "Lateral Incisor", "Canine",
            "First Premolar", "Second Premolar",
            "First Molar", "Second Molar", "Third Molar"
        };
        var decNames = new[]
        {
            "Central Incisor", "Lateral Incisor", "Canine",
            "First Molar", "Second Molar"
        };

        var quadrants = new (byte Q, DentitionType Dent, DentalArch Arch, string Label, byte MaxPos)[]
        {
            (1, DentitionType.Permanent, DentalArch.Maxillary,  "Permanent Maxillary Right", 8),
            (2, DentitionType.Permanent, DentalArch.Maxillary,  "Permanent Maxillary Left", 8),
            (3, DentitionType.Permanent, DentalArch.Mandibular, "Permanent Mandibular Left", 8),
            (4, DentitionType.Permanent, DentalArch.Mandibular, "Permanent Mandibular Right", 8),
            (5, DentitionType.Deciduous, DentalArch.Maxillary,  "Deciduous Maxillary Right", 5),
            (6, DentitionType.Deciduous, DentalArch.Maxillary,  "Deciduous Maxillary Left", 5),
            (7, DentitionType.Deciduous, DentalArch.Mandibular, "Deciduous Mandibular Left", 5),
            (8, DentitionType.Deciduous, DentalArch.Mandibular, "Deciduous Mandibular Right", 5),
        };

        foreach (var (q, dent, arch, label, maxPos) in quadrants)
        {
            for (byte pos = 1; pos <= maxPos; pos++)
            {
                byte code = (byte)(q * 10 + pos);
                string toothName = dent == DentitionType.Permanent
                    ? $"{label} {permNames[pos - 1]}"
                    : $"{label} {decNames[pos - 1]}";
                bool isPosterior = pos >= 4;
                map[code] = new FdiToothDefinition(code, q, pos, dent, arch, toothName, isPosterior);
            }
        }

        return map;
    }
}
