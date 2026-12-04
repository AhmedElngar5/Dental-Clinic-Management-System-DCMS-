using DentalClinic.Domain.Common;

namespace DentalClinic.Domain.Entities;

public class ClinicSettings : AuditableEntity
{
    public string ClinicName { get; set; } = "BrightSmile Dental Clinic";
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public string Address { get; set; } = string.Empty;
    public string? TaxRegistrationNumber { get; set; }
    public string TimeZoneId { get; set; } = "Africa/Cairo";
    public int DefaultSlotMinutes { get; set; } = 30;
    public string CurrencyCode { get; set; } = "EGP";
    public decimal DefaultTaxRatePercent { get; set; } = 0m;

    public ICollection<Operatory> Operatories { get; set; } = [];
}

public class Operatory : AuditableEntity
{
    public int ClinicSettingsId { get; set; }
    public ClinicSettings ClinicSettings { get; set; } = null!;
    public string Name { get; set; } = string.Empty;
    public string RoomCode { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;

    public ICollection<Appointment> Appointments { get; set; } = [];
}

public class Employee : AuditableEntity
{
    public int? UserId { get; set; }
    public string EmployeeCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string JobTitle { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public string? Email { get; set; }
    public DateOnly HireDate { get; set; }
    public decimal BaseSalary { get; set; }
    public bool IsActive { get; set; } = true;
}

public class Doctor : AuditableEntity
{
    public int UserId { get; set; }
    public string DoctorCode { get; set; } = string.Empty;
    public string FullName { get; set; } = string.Empty;
    public string Specialization { get; set; } = string.Empty;
    public string LicenseNumber { get; set; } = string.Empty;
    public string Phone { get; set; } = string.Empty;
    public decimal ConsultationFee { get; set; }
    public string ColorHex { get; set; } = "#0D9488";
    public bool IsActive { get; set; } = true;

    public ICollection<DoctorSchedule> Schedules { get; set; } = [];
    public ICollection<DoctorTimeOff> TimeOffs { get; set; } = [];
    public ICollection<Appointment> Appointments { get; set; } = [];
    public ICollection<MedicalRecord> MedicalRecords { get; set; } = [];
    public ICollection<TreatmentPlan> TreatmentPlans { get; set; } = [];
    public ICollection<Prescription> Prescriptions { get; set; } = [];
}

public class DoctorSchedule : BaseEntity
{
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public DayOfWeek DayOfWeek { get; set; }
    public TimeOnly StartTime { get; set; }
    public TimeOnly EndTime { get; set; }
    public int? DefaultOperatoryId { get; set; }
    public Operatory? DefaultOperatory { get; set; }
    public bool IsActive { get; set; } = true;
}

public class DoctorTimeOff : BaseEntity
{
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public DateTime StartAtUtc { get; set; }
    public DateTime EndAtUtc { get; set; }
    public string Reason { get; set; } = string.Empty;
    public bool IsApproved { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; }
}

public class RefreshToken : BaseEntity
{
    public int UserId { get; set; }
    public string TokenHash { get; set; } = string.Empty;
    public Guid TokenFamilyId { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public string? CreatedByIp { get; set; }
    public DateTime? RevokedAtUtc { get; set; }
    public string? ReplacedByTokenHash { get; set; }

    public bool IsExpired(DateTime utcNow) => utcNow >= ExpiresAtUtc;
    public bool IsRevoked => RevokedAtUtc.HasValue;
    public bool IsActive(DateTime utcNow) => !IsRevoked && !IsExpired(utcNow);
}

public class AuditLog
{
    public long Id { get; set; }
    public int? UserId { get; set; }
    public string Action { get; set; } = string.Empty;
    public string EntityName { get; set; } = string.Empty;
    public string? EntityId { get; set; }
    public string? OldValuesJson { get; set; }
    public string? NewValuesJson { get; set; }
    public string? IpAddress { get; set; }
    public string? CorrelationId { get; set; }
    public DateTime TimestampUtc { get; set; }
}
