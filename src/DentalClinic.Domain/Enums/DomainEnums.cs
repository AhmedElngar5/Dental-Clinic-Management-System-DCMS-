namespace DentalClinic.Domain.Enums;

public enum Gender : byte
{
    Male = 1,
    Female = 2
}

public enum AppointmentStatus : byte
{
    Scheduled = 1,
    Confirmed = 2,
    CheckedIn = 3,
    Completed = 4,
    Cancelled = 5,
    NoShow = 6,
    Rejected = 7
}

public enum MedicalRecordStatus : byte
{
    Draft = 1,
    Finalized = 2
}

public enum SeverityLevel : byte
{
    Mild = 1,
    Moderate = 2,
    Severe = 3
}

public enum DentitionType : byte
{
    Permanent = 1,
    Deciduous = 2
}

public enum DentalArch : byte
{
    Maxillary = 1,
    Mandibular = 2
}

public enum ToothConditionType : byte
{
    Healthy = 1,
    Caries = 2,
    Filled = 3,
    Crown = 4,
    Bridge = 5,
    Implant = 6,
    RootCanal = 7,
    Fractured = 8,
    Missing = 9,
    Extracted = 10,
    Impacted = 11,
    Sealant = 12,
    Abscess = 13
}

public enum ProcedureCategory : byte
{
    Diagnostic = 1,
    Preventive = 2,
    Restorative = 3,
    Endodontics = 4,
    Prosthodontics = 5,
    OralSurgery = 6,
    Periodontics = 7,
    Orthodontics = 8
}

public enum TreatmentPlanStatus : byte
{
    Draft = 1,
    Proposed = 2,
    Approved = 3,
    InProgress = 4,
    Completed = 5,
    Cancelled = 6
}

public enum TreatmentItemStatus : byte
{
    Planned = 1,
    InProgress = 2,
    Completed = 3,
    Cancelled = 4
}

public enum InvoiceStatus : byte
{
    Draft = 1,
    Issued = 2,
    PartiallyPaid = 3,
    Paid = 4,
    Voided = 5
}

public enum PaymentMethod : byte
{
    Cash = 1,
    CreditCard = 2,
    DebitCard = 3,
    BankTransfer = 4,
    MobileWallet = 5,
    Insurance = 6
}

public enum AttachmentCategory : byte
{
    XRay = 1,
    Panoramic = 2,
    CBCT = 3,
    LabReport = 4,
    ConsentForm = 5,
    IdDocument = 6,
    Other = 7
}
