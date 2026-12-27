using System.Text.Json;
using DentalClinic.Domain.Enums;

namespace DentalClinic.Application.Features.SmartAssistant;

public sealed class GeminiOptions
{
    public const string SectionName = "Gemini";

    public string ApiKey { get; set; } = string.Empty;
    public string Model { get; set; } = "gemini-3.5-flash-lite";
    public string ApiMode { get; set; } = "Interactions"; // "Interactions" or "GenerateContent"
    public string BaseUrl { get; set; } = "https://generativelanguage.googleapis.com";
    public int TimeoutSeconds { get; set; } = 25;
    public int MaxOutputTokens { get; set; } = 512;
    public int MaxConversationTurns { get; set; } = 12;
    public int ConversationTtlMinutes { get; set; } = 30;
    public int MaxToolRounds { get; set; } = 4;
    public bool EnableGoogleSearchGrounding { get; set; } = false;
}

/// <summary>
/// Server-authoritative assistant mode resolved strictly from ClaimsPrincipal.
/// Never trusted from frontend JavaScript, request payloads, or Gemini arguments.
/// </summary>
public enum AssistantRoleMode
{
    Guest = 0,
    Patient = 1,
    Doctor = 2,
    Disabled = 3
}

public static class AssistantToolNames
{
    // Patient / Public tools
    public const string SearchDentists = "SearchDentists";
    public const string GetAvailableSlots = "GetAvailableSlots";
    public const string CreateAppointment = "CreateAppointment";
    public const string GetMyAppointmentStatus = "GetMyAppointmentStatus";

    // Doctor read-only tools
    public const string GetMySchedule = "GetMySchedule";
    public const string GetMyAppointments = "GetMyAppointments";
    public const string GetMyAppointmentDetails = "GetMyAppointmentDetails";

    public static readonly IReadOnlySet<string> GuestAllowlist = new HashSet<string>(StringComparer.Ordinal)
    {
        SearchDentists,
        GetAvailableSlots
    };

    public static readonly IReadOnlySet<string> PatientAllowlist = new HashSet<string>(StringComparer.Ordinal)
    {
        SearchDentists,
        GetAvailableSlots,
        CreateAppointment,
        GetMyAppointmentStatus
    };

    public static readonly IReadOnlySet<string> DoctorAllowlist = new HashSet<string>(StringComparer.Ordinal)
    {
        GetMySchedule,
        GetMyAppointments,
        GetMyAppointmentDetails
    };

    public static readonly IReadOnlySet<string> DisabledAllowlist = new HashSet<string>(StringComparer.Ordinal);

    public static readonly IReadOnlySet<string> Allowlist = new HashSet<string>(StringComparer.Ordinal)
    {
        SearchDentists,
        GetAvailableSlots,
        CreateAppointment,
        GetMyAppointmentStatus,
        GetMySchedule,
        GetMyAppointments,
        GetMyAppointmentDetails
    };

    public static IReadOnlySet<string> GetAllowlistForRole(AssistantRoleMode role) =>
        role switch
        {
            AssistantRoleMode.Guest => GuestAllowlist,
            AssistantRoleMode.Patient => PatientAllowlist,
            AssistantRoleMode.Doctor => DoctorAllowlist,
            _ => DisabledAllowlist
        };
}

public sealed record ChatStructuredAction(
    string Type,
    int? DentistId = null,
    string? Date = null,
    string? SlotToken = null,
    string? Service = null,
    string? Notes = null,
    string? Specialty = null,
    string? IdempotencyKey = null,
    string? Filter = null,
    int? AppointmentId = null);

public sealed record ChatTurnRequest(
    string? ConversationId,
    string? Message,
    string? Language = null,
    ChatStructuredAction? Action = null);

public sealed record AssistantDentistCard(
    int DentistId,
    string DoctorCode,
    string FullName,
    string Specialization,
    decimal ConsultationFee,
    string CurrencyCode,
    IReadOnlyList<string> WorkingDaysSummary);

public sealed record AssistantSlotOption(
    string SlotToken,
    int DentistId,
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    int DurationMinutes,
    string ClinicDate,
    string DisplayTime);

public sealed record AssistantBookingSummary(
    string DraftId,
    string IdempotencyKey,
    int DentistId,
    string DentistName,
    string DentalSpecialty,
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    int DurationMinutes,
    string ClinicDate,
    string DisplayTime,
    string Service,
    string? Notes,
    DateTime ExpiresAtUtc);

public sealed record AssistantAppointmentItem(
    int AppointmentId,
    int DentistId,
    string DentistName,
    string DentalSpecialty,
    DateTime StartAtUtc,
    DateTime EndAtUtc,
    int DurationMinutes,
    string ClinicDate,
    string DisplayTime,
    AppointmentStatus Status,
    string Service,
    string? CancellationReason);

public sealed record AssistantDoctorScheduleSummary(
    string ClinicDate,
    int TotalCount,
    int PendingCount,
    int ConfirmedCount,
    int CheckedInCount,
    int CompletedCount,
    int CancelledCount,
    IReadOnlyList<string> WorkingHours);

public sealed record AssistantDoctorAppointmentItem(
    int AppointmentId,
    string ClinicDate,
    string StartTimeDisplay,
    string EndTimeDisplay,
    int DurationMinutes,
    AppointmentStatus Status,
    string Service,
    string? OperatoryName,
    string PatientDisplayName,
    bool HasNotes);

public sealed record AssistantDoctorAppointmentDetail(
    int AppointmentId,
    string ClinicDate,
    string StartTimeDisplay,
    string EndTimeDisplay,
    int DurationMinutes,
    AppointmentStatus Status,
    string Service,
    string? OperatoryName,
    string PatientDisplayName,
    string PatientCode,
    string? Notes,
    string? CancellationReason);

public sealed record ChatSessionInfoDto(
    string RoleMode,
    bool IsEnabled,
    string Language,
    string WelcomeMessage,
    IReadOnlyList<string> QuickSuggestions);

public sealed record ChatTurnResponse(
    string ConversationId,
    string Language,
    string Reply,
    string Stage,
    string EngineMode,
    bool GeminiDegraded,
    bool RequiresLogin,
    string? FallbackNavigationUrl,
    IReadOnlyList<AssistantDentistCard>? Dentists,
    IReadOnlyList<AssistantSlotOption>? Slots,
    AssistantBookingSummary? PendingBooking,
    AssistantAppointmentItem? BookedAppointment,
    IReadOnlyList<AssistantAppointmentItem>? Appointments,
    IReadOnlyList<string> QuickSuggestions,
    string RoleMode = "Guest",
    AssistantDoctorScheduleSummary? DoctorScheduleSummary = null,
    IReadOnlyList<AssistantDoctorAppointmentItem>? DoctorAppointments = null,
    AssistantDoctorAppointmentDetail? DoctorAppointmentDetail = null);

public sealed record ChatHealthDto(
    bool GeminiConfigured,
    string Model,
    string ApiMode,
    bool FallbackAvailable);

// ── Internal Server-Side Conversation State (NEVER trusted from client) ────
public sealed class ChatHistoryMessage
{
    public string Role { get; set; } = "user"; // "user" | "assistant"
    public string Text { get; set; } = string.Empty;
    public DateTime TimestampUtc { get; set; }
}

public sealed class OfferedSlotRecord
{
    public string SlotToken { get; set; } = string.Empty;
    public int DentistId { get; set; }
    public DateTime StartAtUtc { get; set; }
    public DateTime EndAtUtc { get; set; }
    public int DurationMinutes { get; set; }
    public string ClinicDate { get; set; } = string.Empty;
    public string DisplayTime { get; set; } = string.Empty;
    public DateTime ExpiresAtUtc { get; set; }
}

public sealed class PendingBookingDraft
{
    public string DraftId { get; set; } = string.Empty;
    public string IdempotencyKey { get; set; } = string.Empty;
    public int DentistId { get; set; }
    public string DentistName { get; set; } = string.Empty;
    public string DentalSpecialty { get; set; } = string.Empty;
    public string SlotToken { get; set; } = string.Empty;
    public DateTime StartAtUtc { get; set; }
    public DateTime EndAtUtc { get; set; }
    public int DurationMinutes { get; set; }
    public string ClinicDate { get; set; } = string.Empty;
    public string DisplayTime { get; set; } = string.Empty;
    public string Service { get; set; } = "Dental Examination";
    public string? Notes { get; set; }
    public DateTime CreatedAtUtc { get; set; }
    public DateTime ExpiresAtUtc { get; set; }
}

public sealed class ConversationSession
{
    public string ConversationId { get; set; } = string.Empty;
    public int? OwnerUserId { get; set; }
    public string? OwnerGuestKey { get; set; }
    public AssistantRoleMode RoleMode { get; set; } = AssistantRoleMode.Guest;
    public string Language { get; set; } = "en";
    public string CurrentIntent { get; set; } = "General";
    public string Stage { get; set; } = "Idle";
    public string? PreferredSpecialty { get; set; }
    public int? SelectedDentistId { get; set; }
    public string? SelectedDentistName { get; set; }
    public string? SelectedDentistSpecialty { get; set; }
    public DateOnly? RequestedDate { get; set; }
    public string SelectedService { get; set; } = "Dental Examination";
    public List<AssistantDentistCard> LastDentistResults { get; set; } = [];
    public List<OfferedSlotRecord> OfferedSlots { get; set; } = [];
    public PendingBookingDraft? PendingBooking { get; set; }
    public List<int> LastDoctorAppointmentIds { get; set; } = [];
    public string? GeminiPreviousInteractionId { get; set; }
    public List<ChatHistoryMessage> History { get; set; } = [];
    public DateTime CreatedAtUtc { get; set; }
    public DateTime UpdatedAtUtc { get; set; }
}

// ── Gemini Provider Abstraction ────────────────────────────────────────────
public sealed record GeminiFunctionDeclaration(
    string Name,
    string Description,
    object ParametersSchema);

public sealed record GeminiFunctionCall(
    string CallId,
    string Name,
    JsonElement Arguments);

public sealed record GeminiFunctionResultInput(
    string CallId,
    string Name,
    string ResultJson);

public sealed record GeminiTurnInput(
    string SystemInstruction,
    string? UserMessage,
    string? PreviousInteractionId,
    IReadOnlyList<ChatHistoryMessage> History,
    IReadOnlyList<GeminiFunctionDeclaration> Tools,
    IReadOnlyList<GeminiFunctionResultInput>? FunctionResults = null,
    IReadOnlyList<GeminiFunctionCall>? PreviousModelCalls = null);

public sealed record GeminiTurnResult(
    bool Succeeded,
    string? InteractionId,
    string? Text,
    IReadOnlyList<GeminiFunctionCall> FunctionCalls,
    bool IsRateLimited = false,
    bool IsTimeout = false,
    string? ErrorCode = null);

public interface IGeminiChatClient
{
    bool IsConfigured { get; }
    string ActiveModel { get; }
    string ActiveApiMode { get; }
    Task<GeminiTurnResult> SendTurnAsync(GeminiTurnInput input, CancellationToken ct = default);
}

// ── Knowledge Base, Conversation Store, Router & Main Service ──────────────
public sealed record ClinicKnowledgeSnapshot(
    string ClinicName,
    string ClinicPhone,
    string ClinicAddress,
    string TimeZoneId,
    string CurrencyCode,
    int DefaultSlotMinutes,
    IReadOnlyList<string> ActiveSpecialties,
    IReadOnlyList<string> ActiveProcedureNames,
    DateTime LoadedAtUtc);

public interface IDentalKnowledgeBase
{
    Task<ClinicKnowledgeSnapshot> GetSnapshotAsync(CancellationToken ct = default);
    string BuildApprovedKnowledgeContext(ClinicKnowledgeSnapshot snapshot, string language);
    string? TryMatchApprovedFaq(string normalizedMessage, ClinicKnowledgeSnapshot snapshot, string language);
    void Invalidate();
}

public interface IChatConversationStore
{
    Task<IDisposable> AcquireSessionLockAsync(string? conversationId, CancellationToken ct = default);
    ConversationSession GetOrCreate(
        string? conversationId,
        int? ownerUserId,
        string? ownerGuestKey,
        AssistantRoleMode roleMode,
        string defaultLanguage,
        DateTime utcNow);
    void Save(ConversationSession session, DateTime utcNow);
    bool Delete(string conversationId, int? ownerUserId, string? ownerGuestKey);
    AssistantAppointmentItem? GetIdempotentBooking(int patientId, string idempotencyKey);
    void RecordIdempotentBooking(int patientId, string idempotencyKey, AssistantAppointmentItem appointment);
}

public sealed record ToolExecutionOutcome(
    bool Succeeded,
    string ToolName,
    string StatusCode,
    string ResultJsonForModel,
    bool RequiresLogin = false,
    string? FallbackNavigationUrl = null,
    IReadOnlyList<AssistantDentistCard>? Dentists = null,
    IReadOnlyList<AssistantSlotOption>? Slots = null,
    AssistantBookingSummary? PendingBooking = null,
    AssistantAppointmentItem? BookedAppointment = null,
    IReadOnlyList<AssistantAppointmentItem>? Appointments = null,
    string? DirectUserMessage = null,
    AssistantDoctorScheduleSummary? DoctorScheduleSummary = null,
    IReadOnlyList<AssistantDoctorAppointmentItem>? DoctorAppointments = null,
    AssistantDoctorAppointmentDetail? DoctorAppointmentDetail = null);

public interface IChatFunctionRouter
{
    IReadOnlyList<GeminiFunctionDeclaration> GetApprovedToolDeclarations(AssistantRoleMode roleMode);
    Task<ToolExecutionOutcome> ExecuteAsync(
        string toolName,
        JsonElement arguments,
        ConversationSession session,
        AssistantRoleMode roleMode,
        bool explicitUserConfirmation,
        string? clientIdempotencyKey,
        CancellationToken ct = default);
}

public interface ISmartAssistantService
{
    ChatSessionInfoDto GetSessionInfo(string? requestedLanguage = null);
    Task<ChatTurnResponse> ProcessTurnAsync(ChatTurnRequest request, string? guestKey, CancellationToken ct = default);
    bool ClearConversation(string conversationId, string? guestKey);
    ChatHealthDto GetHealth();
}
