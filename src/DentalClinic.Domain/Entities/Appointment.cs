using DentalClinic.Domain.Common;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;

namespace DentalClinic.Domain.Entities;

public class Appointment : ConcurrencyAuditableEntity
{
    public int PatientId { get; set; }
    public Patient Patient { get; set; } = null!;
    public int DoctorId { get; set; }
    public Doctor Doctor { get; set; } = null!;
    public int? OperatoryId { get; set; }
    public Operatory? Operatory { get; set; }
    public int? TreatmentItemId { get; set; }
    public TreatmentItem? TreatmentItem { get; set; }

    public DateTime StartAtUtc { get; set; }
    public DateTime EndAtUtc { get; set; }
    public int DurationMinutes { get; set; }
    public AppointmentStatus Status { get; set; } = AppointmentStatus.Scheduled;
    public string VisitType { get; set; } = "Consultation";
    public string? Notes { get; set; }
    public string? CancellationReason { get; set; }
    public DateTime? CheckedInAtUtc { get; set; }
    public DateTime? CompletedAtUtc { get; set; }
    public int CreatedByUserId { get; set; }

    public MedicalRecord? MedicalRecord { get; set; }

    public bool IsActiveSlot => Status is not (AppointmentStatus.Cancelled or AppointmentStatus.NoShow or AppointmentStatus.Rejected);
    public bool IsTerminal => Status is AppointmentStatus.Completed or AppointmentStatus.Cancelled or AppointmentStatus.NoShow or AppointmentStatus.Rejected;

    public void TransitionTo(AppointmentStatus newStatus, string? cancellationReason, DateTime utcNow)
    {
        if (Status == newStatus)
            return;

        if (IsTerminal)
            throw new ConflictException($"Appointment #{Id} is already in terminal status '{Status}' and cannot transition to '{newStatus}'.");

        bool allowed = (Status, newStatus) switch
        {
            (AppointmentStatus.Scheduled, AppointmentStatus.Confirmed) => true,
            (AppointmentStatus.Scheduled, AppointmentStatus.CheckedIn) => true,
            (AppointmentStatus.Scheduled, AppointmentStatus.Cancelled) => true,
            (AppointmentStatus.Scheduled, AppointmentStatus.Rejected) => true,
            (AppointmentStatus.Scheduled, AppointmentStatus.NoShow) => true,

            (AppointmentStatus.Confirmed, AppointmentStatus.CheckedIn) => true,
            (AppointmentStatus.Confirmed, AppointmentStatus.Cancelled) => true,
            (AppointmentStatus.Confirmed, AppointmentStatus.Rejected) => true,
            (AppointmentStatus.Confirmed, AppointmentStatus.NoShow) => true,

            (AppointmentStatus.CheckedIn, AppointmentStatus.Completed) => true,
            (AppointmentStatus.CheckedIn, AppointmentStatus.Cancelled) => true,
            _ => false
        };

        if (!allowed)
            throw new DomainException($"Invalid appointment status transition from '{Status}' to '{newStatus}'.");

        if ((newStatus == AppointmentStatus.Cancelled || newStatus == AppointmentStatus.Rejected) &&
            string.IsNullOrWhiteSpace(cancellationReason))
            throw new ValidationAppException("cancellationReason", "A reason is required when cancelling or rejecting an appointment.");

        if (cancellationReason is { } rawReason && rawReason.Trim().Length > 300)
            throw new ValidationAppException("cancellationReason", "Cancellation or rejection reason cannot exceed 300 characters.");

        Status = newStatus;
        if (newStatus == AppointmentStatus.CheckedIn) CheckedInAtUtc = utcNow;
        if (newStatus == AppointmentStatus.Completed) CompletedAtUtc = utcNow;
        if (newStatus == AppointmentStatus.Cancelled || newStatus == AppointmentStatus.Rejected)
            CancellationReason = cancellationReason!.Trim();
        UpdatedAtUtc = utcNow;
    }
}
