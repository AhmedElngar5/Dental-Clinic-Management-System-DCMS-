using System.Globalization;
using System.Text.Json;
using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
using Microsoft.Extensions.Logging;

namespace DentalClinic.Application.Features.SmartAssistant;

/// <summary>
/// Strict allowlisted tool router for the MediCare Smart Dental Assistant.
/// Executes ONLY the 4 approved tools (SearchDentists, GetAvailableSlots, CreateAppointment,
/// GetMyAppointmentStatus) via existing authorized application services.
/// Never accepts PatientId from AI arguments or frontend input.
/// </summary>
public sealed class ChatFunctionRouter : IChatFunctionRouter
{
    private static readonly Dictionary<string, string> SpecialtyAliasMap = new(StringComparer.OrdinalIgnoreCase)
    {
        ["orthodontics"] = "Orthodontics",
        ["orthodontist"] = "Orthodontics",
        ["braces"] = "Orthodontics",
        ["تقويم"] = "Orthodontics",
        ["تقويم الأسنان"] = "Orthodontics",
        ["تقويم اسنان"] = "Orthodontics",

        ["endodontics"] = "Endodontics",
        ["endodontist"] = "Endodontics",
        ["root canal"] = "Endodontics",
        ["restorative"] = "Endodontics",
        ["عصب"] = "Endodontics",
        ["جذور"] = "Endodontics",
        ["علاج الجذور"] = "Endodontics",
        ["حشو عصب"] = "Endodontics",

        ["oral surgery"] = "Oral Surgery",
        ["surgeon"] = "Oral Surgery",
        ["surgery"] = "Oral Surgery",
        ["extraction"] = "Oral Surgery",
        ["implant"] = "Oral Surgery",
        ["implants"] = "Oral Surgery",
        ["جراحة"] = "Oral Surgery",
        ["جراحة الفم"] = "Oral Surgery",
        ["خلع"] = "Oral Surgery",
        ["زراعة"] = "Oral Surgery",

        ["prosthodontics"] = "Prosthodontics",
        ["crowns"] = "Prosthodontics",
        ["bridges"] = "Prosthodontics",
        ["تركيبات"] = "Prosthodontics",
        ["طربوش"] = "Prosthodontics",
        ["تيجان"] = "Prosthodontics",

        ["general dentistry"] = "General Dentistry",
        ["general"] = "General Dentistry",
        ["checkup"] = "General Dentistry",
        ["عام"] = "General Dentistry",
        ["اسنان عام"] = "General Dentistry",
        ["أسنان عام"] = "General Dentistry",
        ["كشف"] = "General Dentistry",

        ["periodontics"] = "Periodontics",
        ["gums"] = "Periodontics",
        ["cleaning"] = "Periodontics",
        ["لثة"] = "Periodontics",
        ["أمراض اللثة"] = "Periodontics",
        ["تنظيف"] = "Periodontics",

        ["pediatric dentistry"] = "Pediatric Dentistry",
        ["pediatric"] = "Pediatric Dentistry",
        ["kids"] = "Pediatric Dentistry",
        ["children"] = "Pediatric Dentistry",
        ["أطفال"] = "Pediatric Dentistry",
        ["اطفال"] = "Pediatric Dentistry",

        ["cosmetic dentistry"] = "Cosmetic Dentistry",
        ["cosmetic"] = "Cosmetic Dentistry",
        ["whitening"] = "Cosmetic Dentistry",
        ["veneers"] = "Cosmetic Dentistry",
        ["تجميل"] = "Cosmetic Dentistry",
        ["تبييض"] = "Cosmetic Dentistry"
    };

    private static readonly string[] EnDays = ["Sun", "Mon", "Tue", "Wed", "Thu", "Fri", "Sat"];
    private static readonly string[] ArDays = ["الأحد", "الإثنين", "الثلاثاء", "الأربعاء", "الخميس", "الجمعة", "السبت"];

    private readonly IDoctorService _doctorService;
    private readonly IAppointmentService _appointmentService;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;
    private readonly IDentalKnowledgeBase _knowledgeBase;
    private readonly IChatConversationStore _store;
    private readonly ILogger<ChatFunctionRouter> _logger;

    public ChatFunctionRouter(
        IDoctorService doctorService,
        IAppointmentService appointmentService,
        ICurrentUserService currentUser,
        IDateTimeProvider dateTime,
        IDentalKnowledgeBase knowledgeBase,
        IChatConversationStore store,
        ILogger<ChatFunctionRouter> logger)
    {
        _doctorService = doctorService;
        _appointmentService = appointmentService;
        _currentUser = currentUser;
        _dateTime = dateTime;
        _knowledgeBase = knowledgeBase;
        _store = store;
        _logger = logger;
    }

    public IReadOnlyList<GeminiFunctionDeclaration> GetApprovedToolDeclarations() =>
    [
        new GeminiFunctionDeclaration(
            AssistantToolNames.SearchDentists,
            "Search active and approved dentists in MediCare Dental Clinic by dentist name or dental specialty (e.g., Orthodontics, Endodontics, Oral Surgery, General Dentistry, Prosthodontics, Periodontics, Pediatric Dentistry, Cosmetic Dentistry).",
            new
            {
                type = "object",
                properties = new
                {
                    searchTerm = new { type = "string", description = "Optional dentist name or keyword to search." },
                    specialty = new { type = "string", description = "Optional dental specialty filter in English or Arabic." }
                }
            }),

        new GeminiFunctionDeclaration(
            AssistantToolNames.GetAvailableSlots,
            "Retrieve real available appointment time slots for a specific active dentist on a specific future clinic date (YYYY-MM-DD). Never invent slots.",
            new
            {
                type = "object",
                properties = new
                {
                    dentistId = new { type = "integer", description = "The numeric DentistId returned by SearchDentists." },
                    date = new { type = "string", description = "Requested clinic date in YYYY-MM-DD format." },
                    durationMinutes = new { type = "integer", description = "Optional duration in minutes (default 30)." }
                },
                required = new[] { "dentistId", "date" }
            }),

        new GeminiFunctionDeclaration(
            AssistantToolNames.CreateAppointment,
            "Stage a booking summary for confirmation OR create the appointment ONLY after the patient has explicitly confirmed the booking summary. Patient identity is ALWAYS resolved securely from server authentication.",
            new
            {
                type = "object",
                properties = new
                {
                    dentistId = new { type = "integer", description = "The selected DentistId." },
                    slotToken = new { type = "string", description = "Server-issued slotToken returned by GetAvailableSlots." },
                    date = new { type = "string", description = "Optional date YYYY-MM-DD if slotToken not passed." },
                    time = new { type = "string", description = "Optional 24-hour local clinic time HH:mm if slotToken not passed." },
                    service = new { type = "string", description = "Dental service / reason for visit (e.g., Dental Examination, Root Canal Treatment, Teeth Cleaning)." },
                    notes = new { type = "string", description = "Optional short non-sensitive scheduling note (max 300 chars)." }
                }
            }),

        new GeminiFunctionDeclaration(
            AssistantToolNames.GetMyAppointmentStatus,
            "Retrieve the authenticated patient's own dental appointments and current status (Scheduled, Confirmed, Checked In, Completed, Cancelled, Rejected). Never pass a patientId.",
            new
            {
                type = "object",
                properties = new
                {
                    includeHistory = new { type = "boolean", description = "Set true to include past/completed/cancelled appointments." }
                }
            })
    ];

    public async Task<ToolExecutionOutcome> ExecuteAsync(
        string toolName,
        JsonElement arguments,
        ConversationSession session,
        bool explicitUserConfirmation,
        string? clientIdempotencyKey,
        CancellationToken ct = default)
    {
        if (string.IsNullOrWhiteSpace(toolName) || !AssistantToolNames.Allowlist.Contains(toolName))
        {
            _logger.LogWarning("Rejected unauthorized or unknown assistant tool call: {ToolName}", toolName);
            return new ToolExecutionOutcome(
                false,
                toolName ?? "Unknown",
                "tool_not_allowed",
                JsonSerializer.Serialize(new { status = "error", code = "tool_not_allowed", message = "Requested tool is not permitted." }));
        }

        return toolName switch
        {
            AssistantToolNames.SearchDentists => await ExecuteSearchDentistsAsync(arguments, session, ct),
            AssistantToolNames.GetAvailableSlots => await ExecuteGetAvailableSlotsAsync(arguments, session, ct),
            AssistantToolNames.CreateAppointment => await ExecuteCreateAppointmentAsync(arguments, session, explicitUserConfirmation, clientIdempotencyKey, ct),
            AssistantToolNames.GetMyAppointmentStatus => await ExecuteGetMyAppointmentStatusAsync(arguments, session, ct),
            _ => new ToolExecutionOutcome(false, toolName, "tool_not_allowed", "{\"status\":\"error\",\"code\":\"tool_not_allowed\"}")
        };
    }

    private async Task<ToolExecutionOutcome> ExecuteSearchDentistsAsync(
        JsonElement arguments,
        ConversationSession session,
        CancellationToken ct)
    {
        var rawSearch = GetStringArg(arguments, "searchTerm");
        var rawSpecialty = GetStringArg(arguments, "specialty");

        var normalizedSpecialty = NormalizeSpecialty(rawSpecialty);
        if (string.IsNullOrWhiteSpace(normalizedSpecialty) && !string.IsNullOrWhiteSpace(rawSearch))
        {
            var mappedFromSearch = NormalizeSpecialty(rawSearch);
            if (!string.IsNullOrWhiteSpace(mappedFromSearch))
            {
                normalizedSpecialty = mappedFromSearch;
                rawSearch = null;
            }
        }

        // Strict active-only dentist query (never exposes inactive/unapproved dentists)
        var doctors = await _doctorService.ListAsync(
            search: string.IsNullOrWhiteSpace(rawSearch) ? null : rawSearch.Trim(),
            specialization: string.IsNullOrWhiteSpace(normalizedSpecialty) ? null : normalizedSpecialty,
            isActive: true,
            ct: ct);

        // Fallback broad match if rawSpecialty was a non-canonical substring
        if (doctors.Count == 0 && !string.IsNullOrWhiteSpace(rawSpecialty) && string.IsNullOrWhiteSpace(normalizedSpecialty))
        {
            doctors = await _doctorService.ListAsync(
                search: null,
                specialization: rawSpecialty.Trim(),
                isActive: true,
                ct: ct);
        }

        var snapshot = await _knowledgeBase.GetSnapshotAsync(ct);
        var isAr = session.Language == "ar";
        var dayLabels = isAr ? ArDays : EnDays;

        // Public professional information ONLY (no UserId, LicenseNumber, or private Phone)
        var cards = doctors
            .Take(10)
            .Select(d => new AssistantDentistCard(
                DentistId: d.Id,
                DoctorCode: d.DoctorCode,
                FullName: d.FullName,
                Specialization: d.Specialization,
                ConsultationFee: d.ConsultationFee,
                CurrencyCode: snapshot.CurrencyCode,
                WorkingDaysSummary: d.Schedules
                    .Where(s => s.IsActive)
                    .OrderBy(s => s.DayOfWeek)
                    .ThenBy(s => s.StartTime)
                    .Select(s => $"{dayLabels[(int)s.DayOfWeek]} {s.StartTime:HH\\:mm}–{s.EndTime:HH\\:mm}")
                    .ToList()))
            .ToList();

        session.LastDentistResults = cards;
        session.PreferredSpecialty = normalizedSpecialty ?? rawSpecialty;
        session.CurrentIntent = "SearchDentists";
        session.Stage = cards.Count > 0 ? "DentistResults" : "Idle";

        var modelJson = JsonSerializer.Serialize(new
        {
            status = cards.Count > 0 ? "ok" : "no_matches",
            count = cards.Count,
            dentists = cards.Select((c, idx) => new
            {
                index = idx + 1,
                c.DentistId,
                c.FullName,
                c.Specialization,
                c.ConsultationFee,
                c.CurrencyCode,
                c.WorkingDaysSummary
            })
        });

        return new ToolExecutionOutcome(
            Succeeded: true,
            ToolName: AssistantToolNames.SearchDentists,
            StatusCode: cards.Count > 0 ? "ok" : "no_matches",
            ResultJsonForModel: modelJson,
            FallbackNavigationUrl: "/find-dentist",
            Dentists: cards);
    }

    private async Task<ToolExecutionOutcome> ExecuteGetAvailableSlotsAsync(
        JsonElement arguments,
        ConversationSession session,
        CancellationToken ct)
    {
        var dentistId = GetIntArg(arguments, "dentistId") ?? session.SelectedDentistId;
        if (!dentistId.HasValue || dentistId.Value <= 0)
        {
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.GetAvailableSlots,
                "missing_dentist",
                JsonSerializer.Serialize(new { status = "error", code = "missing_dentist", message = "Please select a dentist first." }));
        }

        var dateRaw = GetStringArg(arguments, "date");
        DateOnly requestedDate;
        if (!string.IsNullOrWhiteSpace(dateRaw) &&
            DateOnly.TryParseExact(dateRaw.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedDate))
        {
            requestedDate = parsedDate;
        }
        else if (session.RequestedDate.HasValue)
        {
            requestedDate = session.RequestedDate.Value;
        }
        else
        {
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.GetAvailableSlots,
                "invalid_date",
                JsonSerializer.Serialize(new { status = "error", code = "invalid_date", message = "Date must be provided in YYYY-MM-DD format." }));
        }

        var snapshot = await _knowledgeBase.GetSnapshotAsync(ct);
        var tz = ResolveClinicTimeZone(snapshot.TimeZoneId);
        var todayClinic = DateOnly.FromDateTime(TimeZoneInfo.ConvertTimeFromUtc(_dateTime.UtcNow, tz));

        if (requestedDate < todayClinic)
        {
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.GetAvailableSlots,
                "past_date",
                JsonSerializer.Serialize(new { status = "error", code = "past_date", message = "Past dates cannot be booked. Please choose today or a future date." }));
        }

        DoctorDto doctor;
        try
        {
            doctor = await _doctorService.GetByIdAsync(dentistId.Value, ct);
        }
        catch (NotFoundException)
        {
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.GetAvailableSlots,
                "dentist_not_found",
                JsonSerializer.Serialize(new { status = "error", code = "dentist_not_found", message = "The requested dentist was not found or is inactive." }));
        }

        if (!doctor.IsActive)
        {
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.GetAvailableSlots,
                "dentist_inactive",
                JsonSerializer.Serialize(new { status = "error", code = "dentist_inactive", message = "The selected dentist is currently inactive." }));
        }

        var duration = GetIntArg(arguments, "durationMinutes") ?? snapshot.DefaultSlotMinutes;
        if (duration < 10 || duration > 180 || duration % 5 != 0)
            duration = snapshot.DefaultSlotMinutes;

        var rawSlots = await _doctorService.GetAvailabilityAsync(doctor.Id, requestedDate, duration, ct);
        var nowUtc = _dateTime.UtcNow;
        var slotExpiry = nowUtc.AddMinutes(10);
        var culture = session.Language == "ar" ? CultureInfo.GetCultureInfo("ar-EG") : CultureInfo.GetCultureInfo("en-US");

        var slotOptions = new List<AssistantSlotOption>();
        var offeredRecords = new List<OfferedSlotRecord>();
        var clinicDateStr = requestedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture);

        foreach (var s in rawSlots.Take(16))
        {
            var localStart = TimeZoneInfo.ConvertTimeFromUtc(s.StartAtUtc, tz);
            var displayTime = localStart.ToString("hh:mm tt", culture);
            var token = $"slot_{Guid.NewGuid():N}";

            slotOptions.Add(new AssistantSlotOption(
                SlotToken: token,
                DentistId: doctor.Id,
                StartAtUtc: s.StartAtUtc,
                EndAtUtc: s.EndAtUtc,
                DurationMinutes: duration,
                ClinicDate: clinicDateStr,
                DisplayTime: displayTime));

            offeredRecords.Add(new OfferedSlotRecord
            {
                SlotToken = token,
                DentistId = doctor.Id,
                StartAtUtc = s.StartAtUtc,
                EndAtUtc = s.EndAtUtc,
                DurationMinutes = duration,
                ClinicDate = clinicDateStr,
                DisplayTime = displayTime,
                ExpiresAtUtc = slotExpiry
            });
        }

        session.SelectedDentistId = doctor.Id;
        session.SelectedDentistName = doctor.FullName;
        session.SelectedDentistSpecialty = doctor.Specialization;
        session.RequestedDate = requestedDate;
        session.OfferedSlots = offeredRecords;
        session.PendingBooking = null;
        session.CurrentIntent = "BookAppointment";
        session.Stage = slotOptions.Count > 0 ? "SlotSelection" : "AwaitingDate";

        var dayLabels = session.Language == "ar" ? ArDays : EnDays;
        var workingDays = doctor.Schedules
            .Where(s => s.IsActive)
            .OrderBy(s => s.DayOfWeek)
            .Select(s => $"{dayLabels[(int)s.DayOfWeek]} {s.StartTime:HH\\:mm}–{s.EndTime:HH\\:mm}")
            .ToList();

        var modelJson = JsonSerializer.Serialize(new
        {
            status = slotOptions.Count > 0 ? "ok" : "no_slots",
            dentistId = doctor.Id,
            dentistName = doctor.FullName,
            specialty = doctor.Specialization,
            date = clinicDateStr,
            workingDays,
            slotCount = slotOptions.Count,
            slots = slotOptions.Select((s, idx) => new
            {
                index = idx + 1,
                s.SlotToken,
                s.DisplayTime,
                s.DurationMinutes
            })
        });

        return new ToolExecutionOutcome(
            Succeeded: true,
            ToolName: AssistantToolNames.GetAvailableSlots,
            StatusCode: slotOptions.Count > 0 ? "ok" : "no_slots",
            ResultJsonForModel: modelJson,
            FallbackNavigationUrl: "/find-dentist",
            Slots: slotOptions);
    }

    private async Task<ToolExecutionOutcome> ExecuteCreateAppointmentAsync(
        JsonElement arguments,
        ConversationSession session,
        bool explicitUserConfirmation,
        string? clientIdempotencyKey,
        CancellationToken ct)
    {
        // CRITICAL SECURITY: Patient identity ALWAYS comes from authenticated ClaimsPrincipal — NEVER from AI args!
        if (!_currentUser.UserId.HasValue)
        {
            return new ToolExecutionOutcome(
                Succeeded: false,
                ToolName: AssistantToolNames.CreateAppointment,
                StatusCode: "requires_login",
                ResultJsonForModel: JsonSerializer.Serialize(new { status = "error", code = "requires_login", message = "Patient must sign in or register before booking." }),
                RequiresLogin: true,
                FallbackNavigationUrl: "/login");
        }

        if (!_currentUser.IsInRole(ClinicRoles.Patient) || !_currentUser.PatientId.HasValue)
        {
            return new ToolExecutionOutcome(
                Succeeded: false,
                ToolName: AssistantToolNames.CreateAppointment,
                StatusCode: "patient_role_required",
                ResultJsonForModel: JsonSerializer.Serialize(new { status = "error", code = "patient_role_required", message = "Assistant self-booking is available for Patient accounts. Staff should use the Appointments page." }),
                FallbackNavigationUrl: "/appointments");
        }

        var ownPatientId = _currentUser.PatientId.Value;
        var nowUtc = _dateTime.UtcNow;
        var snapshot = await _knowledgeBase.GetSnapshotAsync(ct);
        var tz = ResolveClinicTimeZone(snapshot.TimeZoneId);

        // Check Idempotency Key FIRST (prevents duplicate appointment creation OR false "expired" on retry/double-click!)
        if (explicitUserConfirmation && !string.IsNullOrWhiteSpace(clientIdempotencyKey))
        {
            var replayed = _store.GetIdempotentBooking(ownPatientId, clientIdempotencyKey.Trim());
            if (replayed is not null)
            {
                session.PendingBooking = null;
                session.Stage = "Booked";
                return new ToolExecutionOutcome(
                    Succeeded: true,
                    ToolName: AssistantToolNames.CreateAppointment,
                    StatusCode: "booked_idempotent",
                    ResultJsonForModel: JsonSerializer.Serialize(new
                    {
                        status = "booked",
                        idempotentReplay = true,
                        appointmentId = replayed.AppointmentId,
                        dentistName = replayed.DentistName,
                        clinicDate = replayed.ClinicDate,
                        displayTime = replayed.DisplayTime,
                        appointmentStatus = replayed.Status.ToString()
                    }),
                    BookedAppointment: replayed);
            }
        }

        // Resolve requested dentist & slot either from active PendingBooking, OfferedSlots token, or live availability re-check
        PendingBookingDraft? draft = null;

        if (explicitUserConfirmation && session.PendingBooking is not null)
        {
            if (session.PendingBooking.ExpiresAtUtc <= nowUtc)
            {
                session.PendingBooking = null;
                session.Stage = "AwaitingDate";
                return new ToolExecutionOutcome(
                    false,
                    AssistantToolNames.CreateAppointment,
                    "booking_expired",
                    JsonSerializer.Serialize(new { status = "error", code = "booking_expired", message = "The selected time slot reservation expired. Please check available slots again." }),
                    FallbackNavigationUrl: "/find-dentist");
            }
            draft = session.PendingBooking;
        }
        else
        {
            var slotToken = GetStringArg(arguments, "slotToken");
            var argDentistId = GetIntArg(arguments, "dentistId") ?? session.SelectedDentistId;
            var argDate = GetStringArg(arguments, "date");
            var argTime = GetStringArg(arguments, "time");
            var argService = SanitizeService(GetStringArg(arguments, "service") ?? session.SelectedService);
            var argNotes = GetStringArg(arguments, "notes");
            if (argNotes is { Length: > 300 })
                argNotes = argNotes[..300];

            OfferedSlotRecord? matchedOffer = null;
            if (!string.IsNullOrWhiteSpace(slotToken))
            {
                matchedOffer = session.OfferedSlots.FirstOrDefault(s =>
                    string.Equals(s.SlotToken, slotToken.Trim(), StringComparison.Ordinal) &&
                    s.ExpiresAtUtc > nowUtc);
            }

            // If Gemini passed date + time instead of slotToken, verify strictly against real live availability!
            if (matchedOffer is null && argDentistId.HasValue && argDentistId.Value > 0 &&
                !string.IsNullOrWhiteSpace(argDate) && !string.IsNullOrWhiteSpace(argTime) &&
                DateOnly.TryParseExact(argDate.Trim(), "yyyy-MM-dd", CultureInfo.InvariantCulture, DateTimeStyles.None, out var parsedDate) &&
                TryParseClockTime(argTime.Trim(), out var parsedTime))
            {
                var liveSlots = await _doctorService.GetAvailabilityAsync(argDentistId.Value, parsedDate, snapshot.DefaultSlotMinutes, ct);
                var culture = session.Language == "ar" ? CultureInfo.GetCultureInfo("ar-EG") : CultureInfo.GetCultureInfo("en-US");
                foreach (var ls in liveSlots)
                {
                    var localStart = TimeZoneInfo.ConvertTimeFromUtc(ls.StartAtUtc, tz);
                    if (TimeOnly.FromDateTime(localStart) == parsedTime)
                    {
                        matchedOffer = new OfferedSlotRecord
                        {
                            SlotToken = $"slot_{Guid.NewGuid():N}",
                            DentistId = argDentistId.Value,
                            StartAtUtc = ls.StartAtUtc,
                            EndAtUtc = ls.EndAtUtc,
                            DurationMinutes = snapshot.DefaultSlotMinutes,
                            ClinicDate = parsedDate.ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                            DisplayTime = localStart.ToString("hh:mm tt", culture),
                            ExpiresAtUtc = nowUtc.AddMinutes(10)
                        };
                        break;
                    }
                }
            }

            if (matchedOffer is null)
            {
                return new ToolExecutionOutcome(
                    false,
                    AssistantToolNames.CreateAppointment,
                    "invalid_or_expired_slot",
                    JsonSerializer.Serialize(new { status = "error", code = "invalid_or_expired_slot", message = "Selected slot is invalid, unavailable, or expired. Retrieve live slots again." }),
                    FallbackNavigationUrl: "/find-dentist");
            }

            DoctorDto doctor;
            try
            {
                doctor = await _doctorService.GetByIdAsync(matchedOffer.DentistId, ct);
            }
            catch (NotFoundException)
            {
                return new ToolExecutionOutcome(
                    false,
                    AssistantToolNames.CreateAppointment,
                    "dentist_not_found",
                    JsonSerializer.Serialize(new { status = "error", code = "dentist_not_found", message = "Dentist is no longer available." }));
            }

            if (!doctor.IsActive)
            {
                return new ToolExecutionOutcome(
                    false,
                    AssistantToolNames.CreateAppointment,
                    "dentist_inactive",
                    JsonSerializer.Serialize(new { status = "error", code = "dentist_inactive", message = "Selected dentist is currently inactive." }));
            }

            draft = new PendingBookingDraft
            {
                DraftId = $"draft_{Guid.NewGuid():N}",
                IdempotencyKey = $"idem_{Guid.NewGuid():N}",
                DentistId = doctor.Id,
                DentistName = doctor.FullName,
                DentalSpecialty = doctor.Specialization,
                SlotToken = matchedOffer.SlotToken,
                StartAtUtc = matchedOffer.StartAtUtc,
                EndAtUtc = matchedOffer.EndAtUtc,
                DurationMinutes = matchedOffer.DurationMinutes,
                ClinicDate = matchedOffer.ClinicDate,
                DisplayTime = matchedOffer.DisplayTime,
                Service = argService,
                Notes = string.IsNullOrWhiteSpace(argNotes) ? null : argNotes.Trim(),
                CreatedAtUtc = nowUtc,
                ExpiresAtUtc = nowUtc.AddMinutes(10)
            };
        }

        // MANDATORY EXPLICIT CONFIRMATION GATE:
        // Never persist an appointment unless the user explicitly confirmed the staged booking summary!
        if (!explicitUserConfirmation)
        {
            session.PendingBooking = draft;
            session.SelectedDentistId = draft.DentistId;
            session.SelectedDentistName = draft.DentistName;
            session.SelectedDentistSpecialty = draft.DentalSpecialty;
            session.Stage = "AwaitingConfirmation";

            var summary = ToSummary(draft);
            return new ToolExecutionOutcome(
                Succeeded: true,
                ToolName: AssistantToolNames.CreateAppointment,
                StatusCode: "confirmation_required",
                ResultJsonForModel: JsonSerializer.Serialize(new
                {
                    status = "confirmation_required",
                    message = "Booking staged. You MUST show the summary to the patient and ask for explicit confirmation before booking.",
                    summary = new
                    {
                        summary.DentistName,
                        summary.DentalSpecialty,
                        summary.ClinicDate,
                        summary.DisplayTime,
                        summary.DurationMinutes,
                        summary.Service
                    }
                }),
                PendingBooking: summary);
        }

        // Check Idempotency Key (prevents duplicate appointment creation on double-click or network retry)
        var effectiveIdemKey = !string.IsNullOrWhiteSpace(clientIdempotencyKey)
            ? clientIdempotencyKey.Trim()
            : draft.IdempotencyKey;

        var existingIdempotent = _store.GetIdempotentBooking(ownPatientId, effectiveIdemKey);
        if (existingIdempotent is not null)
        {
            session.PendingBooking = null;
            session.Stage = "Booked";
            return new ToolExecutionOutcome(
                Succeeded: true,
                ToolName: AssistantToolNames.CreateAppointment,
                StatusCode: "booked_idempotent",
                ResultJsonForModel: JsonSerializer.Serialize(new
                {
                    status = "booked",
                    idempotentReplay = true,
                    appointmentId = existingIdempotent.AppointmentId,
                    dentistName = existingIdempotent.DentistName,
                    clinicDate = existingIdempotent.ClinicDate,
                    displayTime = existingIdempotent.DisplayTime,
                    appointmentStatus = existingIdempotent.Status.ToString()
                }),
                BookedAppointment: existingIdempotent);
        }

        // Re-verify active dentist + execute REAL SQL Server booking via existing AppointmentService!
        try
        {
            var created = await _appointmentService.CreateAsync(
                new CreateAppointmentRequest(
                    PatientId: ownPatientId,
                    DoctorId: draft.DentistId,
                    OperatoryId: null,
                    TreatmentItemId: null,
                    StartAtUtc: draft.StartAtUtc,
                    DurationMinutes: draft.DurationMinutes,
                    VisitType: draft.Service,
                    Notes: draft.Notes),
                ct);

            var culture = session.Language == "ar" ? CultureInfo.GetCultureInfo("ar-EG") : CultureInfo.GetCultureInfo("en-US");
            var localStart = TimeZoneInfo.ConvertTimeFromUtc(created.StartAtUtc, tz);

            var bookedItem = new AssistantAppointmentItem(
                AppointmentId: created.Id,
                DentistId: created.DoctorId,
                DentistName: created.DoctorName,
                DentalSpecialty: created.DoctorSpecialization,
                StartAtUtc: created.StartAtUtc,
                EndAtUtc: created.EndAtUtc,
                DurationMinutes: created.DurationMinutes,
                ClinicDate: DateOnly.FromDateTime(localStart).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                DisplayTime: localStart.ToString("hh:mm tt", culture),
                Status: created.Status,
                Service: created.VisitType,
                CancellationReason: created.CancellationReason);

            _store.RecordIdempotentBooking(ownPatientId, effectiveIdemKey, bookedItem);
            if (!string.Equals(effectiveIdemKey, draft.IdempotencyKey, StringComparison.Ordinal))
            {
                _store.RecordIdempotentBooking(ownPatientId, draft.IdempotencyKey, bookedItem);
            }

            session.PendingBooking = null;
            session.OfferedSlots.Clear();
            session.Stage = "Booked";

            return new ToolExecutionOutcome(
                Succeeded: true,
                ToolName: AssistantToolNames.CreateAppointment,
                StatusCode: "booked",
                ResultJsonForModel: JsonSerializer.Serialize(new
                {
                    status = "booked",
                    appointmentId = bookedItem.AppointmentId,
                    dentistName = bookedItem.DentistName,
                    dentalSpecialty = bookedItem.DentalSpecialty,
                    clinicDate = bookedItem.ClinicDate,
                    displayTime = bookedItem.DisplayTime,
                    service = bookedItem.Service,
                    appointmentStatus = bookedItem.Status.ToString()
                }),
                BookedAppointment: bookedItem);
        }
        catch (ConflictException ex)
        {
            session.PendingBooking = null;
            session.Stage = "AwaitingDate";
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.CreateAppointment,
                "slot_conflict",
                JsonSerializer.Serialize(new { status = "error", code = "slot_conflict", message = ex.Message }),
                FallbackNavigationUrl: "/find-dentist");
        }
        catch (DomainException ex)
        {
            session.PendingBooking = null;
            session.Stage = "AwaitingDate";
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.CreateAppointment,
                "business_rule_violation",
                JsonSerializer.Serialize(new { status = "error", code = "business_rule_violation", message = ex.Message }),
                FallbackNavigationUrl: "/find-dentist");
        }
        catch (ValidationAppException ex)
        {
            session.PendingBooking = null;
            session.Stage = "AwaitingDate";
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.CreateAppointment,
                "validation_error",
                JsonSerializer.Serialize(new { status = "error", code = "validation_error", message = ex.Message }),
                FallbackNavigationUrl: "/find-dentist");
        }
        catch (NotFoundException ex)
        {
            session.PendingBooking = null;
            session.Stage = "Idle";
            return new ToolExecutionOutcome(
                false,
                AssistantToolNames.CreateAppointment,
                "not_found",
                JsonSerializer.Serialize(new { status = "error", code = "not_found", message = ex.Message }),
                FallbackNavigationUrl: "/find-dentist");
        }
    }

    private async Task<ToolExecutionOutcome> ExecuteGetMyAppointmentStatusAsync(
        JsonElement arguments,
        ConversationSession session,
        CancellationToken ct)
    {
        // CRITICAL SECURITY: Patient identity resolved strictly from JWT ClaimsPrincipal — NEVER from AI args!
        if (!_currentUser.UserId.HasValue)
        {
            return new ToolExecutionOutcome(
                Succeeded: false,
                ToolName: AssistantToolNames.GetMyAppointmentStatus,
                StatusCode: "requires_login",
                ResultJsonForModel: JsonSerializer.Serialize(new { status = "error", code = "requires_login", message = "Authentication is required to view personal appointment status." }),
                RequiresLogin: true,
                FallbackNavigationUrl: "/login");
        }

        if (!_currentUser.IsInRole(ClinicRoles.Patient) || !_currentUser.PatientId.HasValue)
        {
            return new ToolExecutionOutcome(
                Succeeded: false,
                ToolName: AssistantToolNames.GetMyAppointmentStatus,
                StatusCode: "patient_role_required",
                ResultJsonForModel: JsonSerializer.Serialize(new { status = "error", code = "patient_role_required", message = "Personal appointment status lookup is for Patient accounts. Staff can view clinic bookings on /appointments." }),
                FallbackNavigationUrl: "/appointments");
        }

        var includeHistory = GetBoolArg(arguments, "includeHistory") ?? false;
        var ownPatientId = _currentUser.PatientId.Value;

        var paged = await _appointmentService.ListAsync(
            new PagedQuery { PageNumber = 1, PageSize = 15, SortDescending = true },
            fromUtc: null,
            toUtc: null,
            doctorId: null,
            patientId: ownPatientId,
            operatoryId: null,
            status: null,
            ct: ct);

        var snapshot = await _knowledgeBase.GetSnapshotAsync(ct);
        var tz = ResolveClinicTimeZone(snapshot.TimeZoneId);
        var nowUtc = _dateTime.UtcNow;
        var isAr = session.Language == "ar";
        var culture = isAr ? CultureInfo.GetCultureInfo("ar-EG") : CultureInfo.GetCultureInfo("en-US");

        var mapped = paged.Items
            .Select(a =>
            {
                var localStart = TimeZoneInfo.ConvertTimeFromUtc(a.StartAtUtc, tz);
                return new AssistantAppointmentItem(
                    AppointmentId: a.Id,
                    DentistId: a.DoctorId,
                    DentistName: a.DoctorName,
                    DentalSpecialty: a.DoctorSpecialization,
                    StartAtUtc: a.StartAtUtc,
                    EndAtUtc: a.EndAtUtc,
                    DurationMinutes: a.DurationMinutes,
                    ClinicDate: DateOnly.FromDateTime(localStart).ToString("yyyy-MM-dd", CultureInfo.InvariantCulture),
                    DisplayTime: localStart.ToString("hh:mm tt", culture),
                    Status: a.Status,
                    Service: a.VisitType,
                    CancellationReason: a.CancellationReason);
            })
            .ToList();

        var upcoming = mapped
            .Where(a => a.Status is AppointmentStatus.Scheduled or AppointmentStatus.Confirmed or AppointmentStatus.CheckedIn
                        && a.EndAtUtc >= nowUtc.AddMinutes(-30))
            .OrderBy(a => a.StartAtUtc)
            .ToList();

        var selected = includeHistory || upcoming.Count == 0
            ? mapped.Take(6).ToList()
            : upcoming.Take(6).ToList();

        session.CurrentIntent = "CheckStatus";
        session.Stage = "StatusView";

        // Privacy-First (Milestone 8): Format private appointment details SERVER-SIDE
        // instead of transmitting personal appointment details to Gemini.
        var directReply = FormatPrivateStatusReplyServerSide(selected, upcoming.Count, isAr);

        var sanitizedModelJson = JsonSerializer.Serialize(new
        {
            status = selected.Count > 0 ? "ok" : "empty",
            totalFound = selected.Count,
            upcomingCount = upcoming.Count,
            note = "Private appointment cards were formatted server-side for the authenticated patient."
        });

        return new ToolExecutionOutcome(
            Succeeded: true,
            ToolName: AssistantToolNames.GetMyAppointmentStatus,
            StatusCode: selected.Count > 0 ? "ok" : "empty",
            ResultJsonForModel: sanitizedModelJson,
            FallbackNavigationUrl: "/",
            Appointments: selected,
            DirectUserMessage: directReply);
    }

    private static string FormatPrivateStatusReplyServerSide(
        IReadOnlyList<AssistantAppointmentItem> items,
        int upcomingCount,
        bool isAr)
    {
        if (items.Count == 0)
        {
            return isAr
                ? "لا توجد لديك مواعيد أسنان مسجّلة حالياً. هل ترغب في تصفّح أطباء الأسنان وحجز موعد جديد؟"
                : "You don't have any dental appointments recorded yet. Would you like me to help you find a dentist and book one?";
        }

        var next = items[0];
        var statusLabel = FormatStatusLabel(next.Status, isAr);

        if (isAr)
        {
            if (upcomingCount > 0)
            {
                return $"لديك {upcomingCount} موعد قادم. أقرب موعد لك مع {next.DentistName} ({next.DentalSpecialty}) يوم {next.ClinicDate} الساعة {next.DisplayTime} لخدمة «{next.Service}»، والحالة الحالية: «{statusLabel}».";
            }
            return $"لا توجد مواعيد قادمة حالياً. آخر موعد مسجّل لديك كان مع {next.DentistName} يوم {next.ClinicDate} الساعة {next.DisplayTime} بحالة «{statusLabel}».";
        }

        if (upcomingCount > 0)
        {
            return $"You have {upcomingCount} upcoming dental appointment(s). Your next visit is with {next.DentistName} ({next.DentalSpecialty}) on {next.ClinicDate} at {next.DisplayTime} for {next.Service}. Current status: {statusLabel}.";
        }
        return $"You have no upcoming appointments right now. Your most recent appointment was with {next.DentistName} on {next.ClinicDate} at {next.DisplayTime} (Status: {statusLabel}).";
    }

    public static string FormatStatusLabel(AppointmentStatus status, bool isAr) =>
        (status, isAr) switch
        {
            (AppointmentStatus.Scheduled, true) => "مجدول (بانتظار تأكيد الطبيب)",
            (AppointmentStatus.Confirmed, true) => "مؤكد",
            (AppointmentStatus.CheckedIn, true) => "تم تسجيل الوصول",
            (AppointmentStatus.Completed, true) => "مكتمل",
            (AppointmentStatus.Cancelled, true) => "ملغي",
            (AppointmentStatus.NoShow, true) => "لم يحضر",
            (AppointmentStatus.Rejected, true) => "مرفوض",
            (AppointmentStatus.Scheduled, false) => "Scheduled (Awaiting Dentist Confirmation)",
            (AppointmentStatus.Confirmed, false) => "Confirmed",
            (AppointmentStatus.CheckedIn, false) => "Checked In",
            (AppointmentStatus.Completed, false) => "Completed",
            (AppointmentStatus.Cancelled, false) => "Cancelled",
            (AppointmentStatus.NoShow, false) => "No Show",
            (AppointmentStatus.Rejected, false) => "Rejected",
            _ => status.ToString()
        };

    public static string? NormalizeSpecialty(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return null;

        var trimmed = raw.Trim();
        if (SpecialtyAliasMap.TryGetValue(trimmed, out var exact))
            return exact;

        foreach (var (alias, canonical) in SpecialtyAliasMap)
        {
            if (trimmed.Contains(alias, StringComparison.OrdinalIgnoreCase))
                return canonical;
        }

        return null;
    }

    public static string SanitizeService(string? raw)
    {
        if (string.IsNullOrWhiteSpace(raw))
            return "Dental Examination";
        var t = raw.Trim();
        return t.Length > 80 ? t[..80] : t;
    }

    public static AssistantBookingSummary ToSummary(PendingBookingDraft d) =>
        new(
            d.DraftId,
            d.IdempotencyKey,
            d.DentistId,
            d.DentistName,
            d.DentalSpecialty,
            d.StartAtUtc,
            d.EndAtUtc,
            d.DurationMinutes,
            d.ClinicDate,
            d.DisplayTime,
            d.Service,
            d.Notes,
            d.ExpiresAtUtc);

    public static TimeZoneInfo ResolveClinicTimeZone(string timeZoneId)
    {
        try
        {
            return TimeZoneInfo.FindSystemTimeZoneById(timeZoneId);
        }
        catch
        {
            return TimeZoneInfo.Utc;
        }
    }

    private static string? GetStringArg(JsonElement args, string name)
    {
        if (args.ValueKind != JsonValueKind.Object) return null;
        foreach (var prop in args.EnumerateObject())
        {
            if (string.Equals(prop.Name, name, StringComparison.OrdinalIgnoreCase) &&
                prop.Value.ValueKind == JsonValueKind.String)
            {
                return prop.Value.GetString();
            }
        }
        return null;
    }

    private static int? GetIntArg(JsonElement args, string name)
    {
        if (args.ValueKind != JsonValueKind.Object) return null;
        foreach (var prop in args.EnumerateObject())
        {
            if (string.Equals(prop.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                if (prop.Value.ValueKind == JsonValueKind.Number && prop.Value.TryGetInt32(out var v))
                    return v;
                if (prop.Value.ValueKind == JsonValueKind.String && int.TryParse(prop.Value.GetString(), out var p))
                    return p;
            }
        }
        return null;
    }

    private static bool? GetBoolArg(JsonElement args, string name)
    {
        if (args.ValueKind != JsonValueKind.Object) return null;
        foreach (var prop in args.EnumerateObject())
        {
            if (string.Equals(prop.Name, name, StringComparison.OrdinalIgnoreCase))
            {
                if (prop.Value.ValueKind is JsonValueKind.True or JsonValueKind.False)
                    return prop.Value.GetBoolean();
            }
        }
        return null;
    }

    private static bool TryParseClockTime(string raw, out TimeOnly time)
    {
        string[] formats = ["HH:mm", "H:mm", "hh:mm tt", "h:mm tt", "HH:mm:ss"];
        return TimeOnly.TryParseExact(raw, formats, CultureInfo.InvariantCulture, DateTimeStyles.None, out time)
            || TimeOnly.TryParse(raw, CultureInfo.InvariantCulture, DateTimeStyles.None, out time);
    }
}
