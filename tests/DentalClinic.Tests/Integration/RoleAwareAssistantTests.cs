using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Domain.Enums;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.Extensions.DependencyInjection;
using Microsoft.Extensions.DependencyInjection.Extensions;

namespace DentalClinic.Tests.Integration;

public class RoleAwareAssistantTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public RoleAwareAssistantTests(ClinicApiFactory factory) => _factory = factory;

    private static DateOnly NextWorkingWeekday(DayOfWeek targetDay, int minDaysAhead = 4)
    {
        var date = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(minDaysAhead));
        while (date.DayOfWeek != targetDay)
            date = date.AddDays(1);
        return date;
    }

    private static async Task<HttpClient> LoginClientAsync(WebApplicationFactory<Program> factory, string email, string password = "ClinicUser@2026!")
    {
        var client = factory.CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        resp.EnsureSuccessStatusCode();
        var auth = await resp.Content.ReadFromJsonAsync<AuthResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }

    private async Task<(HttpClient Client, int PatientId)> RegisterPatientAsync(string prefix)
    {
        var anon = _factory.CreateClient();
        var email = $"{prefix}.{Guid.NewGuid():N}@dentalclinic.local";
        var resp = await anon.PostAsJsonAsync("/api/auth/register-patient", new RegisterPatientRequest(
            FullName: $"RoleTest {prefix}",
            Email: email,
            Phone: $"+2010{Random.Shared.Next(10000000, 99999999)}",
            Password: "PatientUser@2026!",
            ConfirmPassword: "PatientUser@2026!",
            DateOfBirth: new DateOnly(1993, 6, 12),
            Gender: Gender.Male));
        resp.EnsureSuccessStatusCode();
        var auth = await resp.Content.ReadFromJsonAsync<AuthResponse>();
        var client = _factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return (client, auth.User.PatientId!.Value);
    }

    [Fact]
    public async Task SessionInfo_ReturnsExactRoleMode_BilingualGreetings_AndRoleSpecificSuggestions()
    {
        // 1. Guest (EN & AR)
        var guest = _factory.CreateClient();
        var guestEn = await guest.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=en");
        Assert.NotNull(guestEn);
        Assert.Equal("Guest", guestEn!.RoleMode);
        Assert.True(guestEn.IsEnabled);
        Assert.Contains("register or log in", guestEn.WelcomeMessage, StringComparison.OrdinalIgnoreCase);
        Assert.DoesNotContain(guestEn.QuickSuggestions, s => s.Contains("Check my appointments", StringComparison.OrdinalIgnoreCase));

        var guestAr = await guest.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=ar");
        Assert.Equal("Guest", guestAr!.RoleMode);
        Assert.Contains("تعمل حساب أو تسجل دخول", guestAr.WelcomeMessage);

        // 2. Patient (EN & AR)
        var (patient, _) = await RegisterPatientAsync("sesspat");
        var patEn = await patient.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=en");
        Assert.Equal("Patient", patEn!.RoleMode);
        Assert.True(patEn.IsEnabled);
        Assert.Contains("personal assistant", patEn.WelcomeMessage, StringComparison.OrdinalIgnoreCase);
        Assert.Contains(patEn.QuickSuggestions, s => s.Contains("Book an appointment", StringComparison.OrdinalIgnoreCase));

        var patAr = await patient.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=ar");
        Assert.Equal("Patient", patAr!.RoleMode);
        Assert.Contains("مساعدك الشخصي", patAr.WelcomeMessage);

        // 3. Doctor (EN & AR)
        var doctor = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var docEn = await doctor.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=en");
        Assert.Equal("Doctor", docEn!.RoleMode);
        Assert.True(docEn.IsEnabled);
        Assert.Contains("Welcome, Doctor!", docEn.WelcomeMessage);
        Assert.Contains(docEn.QuickSuggestions, s => s.Contains("Today's appointments", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(docEn.QuickSuggestions, s => s.Contains("Book an appointment", StringComparison.OrdinalIgnoreCase));
        Assert.DoesNotContain(docEn.QuickSuggestions, s => s.Contains("Find a dentist", StringComparison.OrdinalIgnoreCase));

        var docAr = await doctor.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=ar");
        Assert.Equal("Doctor", docAr!.RoleMode);
        Assert.Contains("أهلاً دكتور!", docAr.WelcomeMessage);
        Assert.Contains(docAr.QuickSuggestions, s => s.Contains("مواعيدي النهارده"));
        Assert.DoesNotContain(docAr.QuickSuggestions, s => s.Contains("حجز موعد"));

        // 4. Admin -> Disabled
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var adminInfo = await admin.GetFromJsonAsync<ChatSessionInfoDto>("/api/chat/session-info?lang=en");
        Assert.Equal("Disabled", adminInfo!.RoleMode);
        Assert.False(adminInfo.IsEnabled);
        Assert.Empty(adminInfo.QuickSuggestions);
    }

    [Fact]
    public async Task DoctorMode_ReadOnlyTools_WorkForOwnAppointments_AndStrictlyBlockOtherDoctorsData()
    {
        var (patient, _) = await RegisterPatientAsync("docown");
        var doctors = await patient.GetFromJsonAsync<List<DoctorDto>>("/api/doctors?isActive=true");
        var salma = doctors!.First(d => d.FullName.Contains("Salma", StringComparison.OrdinalIgnoreCase));
        var nadia = doctors!.First(d => d.FullName.Contains("Nadia", StringComparison.OrdinalIgnoreCase));

        // Book 1 appointment with Dr. Salma and 1 with Dr. Nadia on a clean future Monday
        var targetMonday = NextWorkingWeekday(DayOfWeek.Monday, minDaysAhead: 18);
        var dateStr = targetMonday.ToString("yyyy-MM-dd");

        var salmaSlots = await patient.GetFromJsonAsync<List<AvailableSlotDto>>($"/api/doctors/{salma.Id}/availability?date={dateStr}&durationMinutes=30");
        var nadiaSlots = await patient.GetFromJsonAsync<List<AvailableSlotDto>>($"/api/doctors/{nadia.Id}/availability?date={dateStr}&durationMinutes=30");

        var apptSalmaResp = await patient.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            0, salma.Id, null, null, salmaSlots!.First().StartAtUtc, 30, "Root Canal Treatment", "Salma patient note"));
        apptSalmaResp.EnsureSuccessStatusCode();
        var apptSalma = await apptSalmaResp.Content.ReadFromJsonAsync<AppointmentDto>();

        var apptNadiaResp = await patient.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            0, nadia.Id, null, null, nadiaSlots!.First().StartAtUtc, 30, "Orthodontic Treatment", "Nadia private note"));
        apptNadiaResp.EnsureSuccessStatusCode();
        var apptNadia = await apptNadiaResp.Content.ReadFromJsonAsync<AppointmentDto>();

        var drSalma = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");

        // 1. GetMySchedule on targetMonday -> sees ONLY Salma's appointment, never Nadia's
        var schedResp = await drSalma.PostAsJsonAsync("/api/chat/message", new ChatTurnRequest(
            null, $"What is my schedule on {dateStr}?", "en"));
        schedResp.EnsureSuccessStatusCode();
        var schedTurn = await schedResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.NotNull(schedTurn);
        Assert.Equal("Doctor", schedTurn!.RoleMode);
        Assert.NotNull(schedTurn.DoctorScheduleSummary);
        Assert.Equal(dateStr, schedTurn.DoctorScheduleSummary!.ClinicDate);
        Assert.NotNull(schedTurn.DoctorAppointments);
        Assert.Contains(schedTurn.DoctorAppointments!, a => a.AppointmentId == apptSalma!.Id);
        Assert.DoesNotContain(schedTurn.DoctorAppointments!, a => a.AppointmentId == apptNadia!.Id);

        // 2. GetMyAppointments (Arabic Egyptian query for pending requests)
        var pendingResp = await drSalma.PostAsJsonAsync("/api/chat/message", new ChatTurnRequest(
            schedTurn.ConversationId, "الحجوزات المعلقة", "ar"));
        pendingResp.EnsureSuccessStatusCode();
        var pendingTurn = await pendingResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("ar", pendingTurn!.Language);
        Assert.NotNull(pendingTurn.DoctorAppointments);
        Assert.Contains(pendingTurn.DoctorAppointments!, a => a.AppointmentId == apptSalma!.Id);
        Assert.DoesNotContain(pendingTurn.DoctorAppointments!, a => a.AppointmentId == apptNadia!.Id);

        // 3. GetMyAppointmentDetails for OWN appointment -> ALLOWED
        var ownDetailResp = await drSalma.PostAsJsonAsync("/api/chat/message", new ChatTurnRequest(
            schedTurn.ConversationId, null, "en",
            new ChatStructuredAction("doctor_appointment_details", AppointmentId: apptSalma!.Id)));
        ownDetailResp.EnsureSuccessStatusCode();
        var ownDetailTurn = await ownDetailResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.NotNull(ownDetailTurn?.DoctorAppointmentDetail);
        Assert.Equal(apptSalma.Id, ownDetailTurn!.DoctorAppointmentDetail!.AppointmentId);
        Assert.Equal("Salma patient note", ownDetailTurn.DoctorAppointmentDetail.Notes);

        // 4. GetMyAppointmentDetails for ANOTHER DOCTOR's appointment -> STRICTLY BLOCKED!
        var otherDetailResp = await drSalma.PostAsJsonAsync("/api/chat/message", new ChatTurnRequest(
            schedTurn.ConversationId, null, "en",
            new ChatStructuredAction("doctor_appointment_details", AppointmentId: apptNadia!.Id)));
        otherDetailResp.EnsureSuccessStatusCode();
        var otherDetailTurn = await otherDetailResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Null(otherDetailTurn!.DoctorAppointmentDetail);
        Assert.DoesNotContain("Nadia private note", otherDetailTurn.Reply);

        // 5. Manipulated DentistId targeting Dr. Nadia -> STRICTLY BLOCKED!
        var spoofedSchedResp = await drSalma.PostAsJsonAsync("/api/chat/message", new ChatTurnRequest(
            schedTurn.ConversationId, null, "en",
            new ChatStructuredAction("doctor_schedule", DentistId: nadia.Id, Date: dateStr)));
        spoofedSchedResp.EnsureSuccessStatusCode();
        var spoofedSchedTurn = await spoofedSchedResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Null(spoofedSchedTurn!.DoctorAppointments);
        Assert.Null(spoofedSchedTurn.DoctorScheduleSummary);
    }

    [Fact]
    public async Task DoctorMode_BlocksBookingWritesAndPatientTools_AndOnlyExposesDoctorToolsToGemini()
    {
        var capturingGemini = new CapturingScriptedGeminiClient();
        using var customFactory = _factory.WithWebHostBuilder(b =>
            b.ConfigureServices(s =>
            {
                s.RemoveAll<IGeminiChatClient>();
                s.AddSingleton<IGeminiChatClient>(capturingGemini);
            }));

        var drSalma = await LoginClientAsync(customFactory, "dr.salma@dentalclinic.local");

        // 1. Doctor asks to cancel an appointment -> read-only guardrail blocks BEFORE Gemini
        var cancelAttempt = await (await drSalma.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, "Cancel appointment #1", "en"))).Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Doctor", cancelAttempt!.RoleMode);
        Assert.Contains("read-only", cancelAttempt.Reply, StringComparison.OrdinalIgnoreCase);

        // 2. Doctor tries structured patient booking action -> rejected by per-role allowlist
        var bookAttempt = await (await drSalma.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, null, "en", new ChatStructuredAction("quick_search_dentists", Specialty: "Orthodontics"))))
            .Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Null(bookAttempt!.Dentists);

        // 3. Scripted Gemini tries to invoke patient-only CreateAppointment while user is Doctor -> strictly blocked!
        capturingGemini.Enqueue(new GeminiTurnResult(true, "doc_i1", null,
            [new GeminiFunctionCall("c_bad", AssistantToolNames.CreateAppointment, JsonDocument.Parse("{}").RootElement.Clone())]));
        capturingGemini.Enqueue(new GeminiTurnResult(true, "doc_i2", "Booking is not allowed in Doctor mode.", []));

        var gemResp = await (await drSalma.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, "Check my daily summary", "en"))).Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Doctor", gemResp!.RoleMode);
        Assert.Null(gemResp.BookedAppointment);
        Assert.Null(gemResp.PendingBooking);

        // Verify ONLY the 3 read-only Doctor tools were declared to Gemini!
        Assert.NotEmpty(capturingGemini.CapturedInputs);
        var declaredNames = capturingGemini.CapturedInputs[0].Tools.Select(t => t.Name).ToHashSet();
        Assert.Equal(3, declaredNames.Count);
        Assert.Contains(AssistantToolNames.GetMySchedule, declaredNames);
        Assert.Contains(AssistantToolNames.GetMyAppointments, declaredNames);
        Assert.Contains(AssistantToolNames.GetMyAppointmentDetails, declaredNames);
        Assert.DoesNotContain(AssistantToolNames.CreateAppointment, declaredNames);
        Assert.DoesNotContain(AssistantToolNames.SearchDentists, declaredNames);
    }

    [Fact]
    public async Task Security_PatientAndGuestBlockedFromDoctorTools_ManipulatedRoleIgnored_CrossRoleIdor403_AndAdminDisabled()
    {
        var (patient, _) = await RegisterPatientAsync("secrole");
        var guest = _factory.CreateClient();
        guest.DefaultRequestHeaders.Add("X-Chat-Session-Key", $"guest-sec-{Guid.NewGuid():N}");

        // 1. Patient trying Doctor-only tools -> blocked
        var patDocTool = await (await patient.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, null, "en", new ChatStructuredAction("doctor_schedule"))))
            .Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Patient", patDocTool!.RoleMode);
        Assert.Null(patDocTool.DoctorScheduleSummary);
        Assert.Null(patDocTool.DoctorAppointments);

        // 2. Guest trying Doctor-only tools -> blocked
        var guestDocTool = await (await guest.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, null, "en", new ChatStructuredAction("doctor_appointments", Filter: "today"))))
            .Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Guest", guestDocTool!.RoleMode);
        Assert.Null(guestDocTool.DoctorAppointments);

        // 3. Guest asking to book in Arabic -> redirected to login/register
        var guestBookAr = await (await guest.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, "عايز أحجز موعد", "ar")))
            .Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Guest", guestBookAr!.RoleMode);
        Assert.True(guestBookAr.RequiresLogin);

        // 4. Manipulated frontend role in raw JSON body -> completely ignored; backend enforces Patient!
        var spoofedJson = JsonSerializer.Serialize(new
        {
            conversationId = (string?)null,
            message = "Show me my schedule today",
            language = "en",
            role = "Doctor",
            roleMode = "Doctor"
        });
        var spoofedResp = await patient.PostAsync("/api/chat/message", new StringContent(spoofedJson, Encoding.UTF8, "application/json"));
        spoofedResp.EnsureSuccessStatusCode();
        var spoofedTurn = await spoofedResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Patient", spoofedTurn!.RoleMode);
        Assert.Null(spoofedTurn.DoctorScheduleSummary);

        // 5. Cross-role / cross-user conversation IDOR -> Doctor trying Patient's conversationId gets 403 Forbidden!
        var drSalma = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var crossRolePost = await drSalma.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(spoofedTurn.ConversationId, "Today's appointments", "en"));
        Assert.Equal(HttpStatusCode.Forbidden, crossRolePost.StatusCode);

        // 6. Expired / unknown conversationId -> gracefully opens fresh session (200 OK)
        var expiredResp = await drSalma.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest("conv_expired_nonexistent_999999", "Today's schedule summary", "en"));
        expiredResp.EnsureSuccessStatusCode();
        var expiredTurn = await expiredResp.Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.NotEqual("conv_expired_nonexistent_999999", expiredTurn!.ConversationId);
        Assert.Equal("Doctor", expiredTurn.RoleMode);

        // 7. Admin Assistant remains Disabled and makes ZERO Gemini calls!
        var zeroCallGemini = new CapturingScriptedGeminiClient();
        using var adminFactory = _factory.WithWebHostBuilder(b =>
            b.ConfigureServices(s =>
            {
                s.RemoveAll<IGeminiChatClient>();
                s.AddSingleton<IGeminiChatClient>(zeroCallGemini);
            }));
        var admin = await LoginClientAsync(adminFactory, "admin@dentalclinic.local");
        var adminTurn = await (await admin.PostAsJsonAsync("/api/chat/message",
            new ChatTurnRequest(null, "Show me clinic summary", "en"))).Content.ReadFromJsonAsync<ChatTurnResponse>();
        Assert.Equal("Disabled", adminTurn!.RoleMode);
        Assert.Equal("Disabled", adminTurn.Stage);
        Assert.Empty(zeroCallGemini.CapturedInputs);
    }

    private sealed class CapturingScriptedGeminiClient : IGeminiChatClient
    {
        private readonly Queue<GeminiTurnResult> _queue = new();
        public List<GeminiTurnInput> CapturedInputs { get; } = [];
        public bool IsConfigured => true;
        public string ActiveModel => "gemini-3.5-flash-lite";
        public string ActiveApiMode => "Interactions";

        public void Enqueue(GeminiTurnResult result) => _queue.Enqueue(result);

        public Task<GeminiTurnResult> SendTurnAsync(GeminiTurnInput input, CancellationToken ct = default)
        {
            CapturedInputs.Add(input);
            if (_queue.Count == 0)
                return Task.FromResult(new GeminiTurnResult(false, null, null, [], ErrorCode: "QueueEmpty"));
            return Task.FromResult(_queue.Dequeue());
        }
    }
}
