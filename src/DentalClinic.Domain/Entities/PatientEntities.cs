using DentalClinic.Domain.Common;
using DentalClinic.Domain.Enums;

namespace DentalClinic.Domain.Entities;

public class Patient : ConcurrencyAuditableEntity
{
    public int? UserId { get; set; }
    public string PatientCode { get; set; } = string.Empty;
    public string FirstName { get; set; } = string.Empty;
    public string LastName { get; set; } = string.Empty;
    public DateOnly DateOfBirth { get; set; }
    public Gender Gender { get; set; }
    public string Phone { get; set; } = string.Empty;
    public string? AlternatePhone { get; set; }
    public string? Email { get; set; }
    public string? NationalId { get; set; }
    public string? Address { get; set; }
    public string? EmergencyContactName { get; set; }
    public string? EmergencyContactPhone { get; set; }
    public string? Allergies { get; set; }
    public string? ChronicConditions { get; set; }
    public string? MedicalNotes { get; set; }
    public bool IsActive { get; set; } = true;

    public string FullName => string.IsNullOrWhiteSpace(LastName) || LastName.Trim() == "-"
        ? FirstName.Trim()
        : $"{FirstName} {LastName}".Trim();
    public bool HasMedicalAlerts => IsMeaningfulAlert(Allergies) || IsMeaningfulAlert(ChronicConditions);

    private static bool IsMeaningfulAlert(string? value)
    {
        if (string.IsNullOrWhiteSpace(value)) return false;
        var trimmed = value.Trim();
        return !trimmed.Equals("none", StringComparison.OrdinalIgnoreCase)
            && !trimmed.Equals("n/a", StringComparison.OrdinalIgnoreCase)
            && !trimmed.Equals("nil", StringComparison.OrdinalIgnoreCase)
            && trimmed != "-";
    }

    public ICollection<PatientAttachment> Attachments { get; set; } = [];
    public ICollection<Appointment> Appointments { get; set; } = [];
    public ICollection<MedicalRecord> MedicalRecords { get; set; } = [];
    public ICollection<ToothCondition> ToothConditions { get; set; } = [];
    public ICollection<TreatmentPlan> TreatmentPlans { get; set; } = [];
    public ICollection<Prescription> Prescriptions { get; set; } = [];
    public ICollection<Invoice> Invoices { get; set; } = [];
}

public class PatientAttachment : BaseEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int? MedicalRecordId { get; set; }
    public MedicalRecord? MedicalRecord { get; set; }
    public int UploadedByUserId { get; set; }
    public AttachmentCategory Category { get; set; }
    public string OriginalFileName { get; set; } = string.Empty;
    public string StoredFileName { get; set; } = string.Empty;
    public string ContentType { get; set; } = string.Empty;
    public long FileSizeBytes { get; set; }
    public string? Notes { get; set; }
    public bool IsDeleted { get; set; }
    public DateTime UploadedAtUtc { get; set; }
}
