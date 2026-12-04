using DentalClinic.Domain.Common;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Domain.Entities;

public class ToothCatalog
{
    public byte ToothNumber { get; set; }
    public byte Quadrant { get; set; }
    public byte PositionInQuadrant { get; set; }
    public DentitionType DentitionType { get; set; }
    public DentalArch Arch { get; set; }
    public string Name { get; set; } = string.Empty;
    public bool IsPosterior { get; set; }
}

public class MedicalRecord : ConcurrencyAuditableEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public int? AppointmentId { get; set; }
    public Appointment? Appointment { get; set; }

    public DateTime VisitDateUtc { get; set; }
    public string ChiefComplaint { get; set; } = string.Empty;
    public string? MedicalHistoryUpdate { get; set; }
    public string ExaminationFindings { get; set; } = string.Empty;
    public string? ClinicalNotes { get; set; }
    public MedicalRecordStatus Status { get; set; } = MedicalRecordStatus.Draft;
    public DateTime? FinalizedAtUtc { get; set; }

    public ICollection<Diagnosis> Diagnoses { get; set; } = [];
    public ICollection<MedicalRecordAddendum> Addenda { get; set; } = [];
    public ICollection<ToothCondition> ToothConditions { get; set; } = [];
    public ICollection<PatientAttachment> Attachments { get; set; } = [];
    public ICollection<Prescription> Prescriptions { get; set; } = [];

    public void EnsureMutable()
    {
        if (Status == MedicalRecordStatus.Finalized)
            throw new ConflictException($"Medical record #{Id} is finalized and immutable. Append an addendum instead.");
    }

    public void FinalizeRecord(DateTime utcNow)
    {
        if (Status == MedicalRecordStatus.Finalized)
            return;

        Status = MedicalRecordStatus.Finalized;
        FinalizedAtUtc = utcNow;
        UpdatedAtUtc = utcNow;
    }
}

public class MedicalRecordAddendum : BaseEntity
{
    public int MedicalRecordId { get; set; }
    public MedicalRecord MedicalRecord { get; set; } = null!;
    public int AuthorDoctorId { get; set; }
    public Doctor AuthorDoctor { get; set; } = null!;
    public string AddendumNote { get; set; } = string.Empty;
    public DateTime CreatedAtUtc { get; set; }
}

public class Diagnosis : BaseEntity
{
    public int MedicalRecordId { get; set; }
    public MedicalRecord MedicalRecord { get; set; } = null!;
    public byte? ToothNumber { get; set; }
    public ToothCatalog? Tooth { get; set; }
    public string? Surfaces { get; set; }
    public string? Code { get; set; }
    public string Description { get; set; } = string.Empty;
    public SeverityLevel Severity { get; set; } = SeverityLevel.Moderate;
    public DateTime CreatedAtUtc { get; set; }
}

public class ToothCondition : BaseEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public byte ToothNumber { get; set; }
    public ToothCatalog Tooth { get; set; } = null!;
    public int? MedicalRecordId { get; set; }
    public MedicalRecord? MedicalRecord { get; set; }
    public int RecordedByDoctorId { get; set; }
    public Doctor RecordedByDoctor { get; set; } = null!;

    public ToothConditionType ConditionType { get; set; }
    public bool SurfaceMesial { get; set; }
    public bool SurfaceDistal { get; set; }
    public bool SurfaceOcclusalIncisal { get; set; }
    public bool SurfaceBuccalFacial { get; set; }
    public bool SurfaceLingualPalatal { get; set; }
    public SeverityLevel? Severity { get; set; }
    public string? Notes { get; set; }

    public bool IsCurrent { get; set; } = true;
    public DateTime RecordedAtUtc { get; set; }
    public DateTime? SupersededAtUtc { get; set; }
    public int? SupersededById { get; set; }
    public ToothCondition? SupersededBy { get; set; }

    public bool HasAnySurface =>
        SurfaceMesial || SurfaceDistal || SurfaceOcclusalIncisal || SurfaceBuccalFacial || SurfaceLingualPalatal;

    public bool SurfacesOverlap(ToothCondition other)
    {
        if (!HasAnySurface || !other.HasAnySurface)
            return true; // Whole-tooth conditions supersede previous whole-tooth/overlapping entries on the tooth

        return (SurfaceMesial && other.SurfaceMesial)
            || (SurfaceDistal && other.SurfaceDistal)
            || (SurfaceOcclusalIncisal && other.SurfaceOcclusalIncisal)
            || (SurfaceBuccalFacial && other.SurfaceBuccalFacial)
            || (SurfaceLingualPalatal && other.SurfaceLingualPalatal);
    }

    public void Supersede(int replacementId, DateTime utcNow)
    {
        IsCurrent = false;
        SupersededAtUtc = utcNow;
        SupersededById = replacementId;
    }
}

public class Prescription : BaseEntity
{
    public string PrescriptionNumber { get; set; } = string.Empty;
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public int? MedicalRecordId { get; set; }
    public MedicalRecord? MedicalRecord { get; set; }
    public int? AppointmentId { get; set; }
    public Appointment? Appointment { get; set; }
    public DateTime IssuedAtUtc { get; set; }
    public string? Notes { get; set; }

    public ICollection<PrescriptionItem> Items { get; set; } = [];
}

public class PrescriptionItem : BaseEntity
{
    public int PrescriptionId { get; set; }
    public Prescription Prescription { get; set; } = null!;
    public string MedicationName { get; set; } = string.Empty;
    public string Dosage { get; set; } = string.Empty;
    public string Frequency { get; set; } = string.Empty;
    public int DurationDays { get; set; }
    public string? Quantity { get; set; }
    public string? Instructions { get; set; }
}
