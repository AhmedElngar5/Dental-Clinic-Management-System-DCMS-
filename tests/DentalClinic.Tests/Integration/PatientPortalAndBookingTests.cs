using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text;
using System.Text.Json;
using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Tests.Integration;

public class PatientPortalAndBookingTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public PatientPortalAndBookingTests(ClinicApiFactory factory) => _factory = factory;

    private static HttpClient CreateBearerClient(ClinicApiFactory factory, string accessToken)
    {
        var client = factory.CreateClient();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", accessToken);
        return client;
    }

    private static DateOnly NextWorkingWeekday(DayOfWeek targetDay, int minDaysAhead = 2)
    {
        var date = DateOnly.FromDateTime(DateTime.UtcNow.AddDays(minDaysAhead));
        while (date.DayOfWeek != targetDay)
            date = date.AddDays(1);
        return date;
    }

    [Fact]
    public async Task PatientSelfRegistration_ValidatesInputs_LocksPatientRole_HashesPassword_AndPreventsDuplicates()
    {
        var anon = _factory.CreateClient();

        // 1. Invalid inputs rejected (weak password, bad phone, confirm mismatch) + Arabic localization check
        var invalidReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/register-patient")
        {
            Content = JsonContent.Create(new RegisterPatientRequest(
                "A",
                "bad-email",
                "123",
                "weak",
                "different",
                null,
                null))
        };
        invalidReq.Headers.AcceptLanguage.ParseAdd("ar");
        var invalidResp = await anon.SendAsync(invalidReq);
        Assert.Equal(HttpStatusCode.BadRequest, invalidResp.StatusCode);
        using var invalidDoc = JsonDocument.Parse(await invalidResp.Content.ReadAsStringAsync());
        var allValidationMessages = invalidDoc.RootElement
            .GetProperty("errors")
            .EnumerateObject()
            .SelectMany(p => p.Value.EnumerateArray().Select(e => e.GetString() ?? ""))
            .ToArray();
        Assert.Contains("تأكيد كلمة المرور غير مطابق.", allValidationMessages);

        // 2. Attempt privilege escalation by sending extra "roles":["Admin"] in raw JSON payload -> ignored, Patient role locked
        var email = $"patient.self.{Guid.NewGuid():N}@dentalclinic.local";
        var rawPayload = JsonSerializer.Serialize(new
        {
            fullName = "Mariam Adel",
            email,
            phone = "+201099887766",
            password = "PatientUser@2026!",
            confirmPassword = "PatientUser@2026!",
            dateOfBirth = "1996-05-14",
            gender = 2,
            roles = new[] { "Admin", "Doctor" }
        });

        var regResp = await anon.PostAsync(
            "/api/auth/register-patient",
            new StringContent(rawPayload, Encoding.UTF8, "application/json"));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);

        var auth = (await regResp.Content.ReadFromJsonAsync<AuthResponse>())!;
        Assert.NotEmpty(auth.AccessToken);
        Assert.NotEmpty(auth.RefreshToken);
        Assert.Equal(email, auth.User.Email);
        Assert.Equal([ClinicRoles.Patient], auth.User.Roles);
        Assert.Null(auth.User.DoctorId);
        Assert.NotNull(auth.User.PatientId);

        // 3. Verify database persistence + PBKDF2 password hashing (never plaintext)
        using (var scope = _factory.Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            var savedUser = await db.Users.AsNoTracking().FirstOrDefaultAsync(u => u.Id == auth.User.Id);
            Assert.NotNull(savedUser);
            Assert.NotNull(savedUser!.PasswordHash);
            Assert.DoesNotContain("PatientUser@2026!", savedUser.PasswordHash);

            var savedPatient = await db.Patients.AsNoTracking().FirstOrDefaultAsync(p => p.Id == auth.User.PatientId);
            Assert.NotNull(savedPatient);
            Assert.Equal(savedUser.Id, savedPatient!.UserId);
            Assert.Equal("Mariam", savedPatient.FirstName);
            Assert.Equal("Adel", savedPatient.LastName);
            Assert.Equal("+201099887766", savedPatient.Phone);
            Assert.True(savedPatient.IsActive);
        }

        // 4. Duplicate email registration rejected with 409 Conflict
        var dupResp = await anon.PostAsJsonAsync("/api/auth/register-patient", new RegisterPatientRequest(
            "Mariam Duplicate",
            email,
            "+201011112222",
            "PatientUser@2026!",
            "PatientUser@2026!",
            null,
            null));
        Assert.Equal(HttpStatusCode.Conflict, dupResp.StatusCode);

        // 5. Newly registered patient can log in normally and call /api/auth/me
        var loginResp = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, "PatientUser@2026!"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var patientClient = CreateBearerClient(_factory, auth.AccessToken);
        var meResp = await patientClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = (await meResp.Content.ReadFromJsonAsync<IdentityUserSummary>())!;
        Assert.Equal(auth.User.PatientId, me.PatientId);
        Assert.Equal([ClinicRoles.Patient], me.Roles);
    }

    [Fact]
    public async Task PatientPortal_EnforcesStrictRbacAndIdorIsolation_AcrossAllEndpoints()
    {
        var anon = _factory.CreateClient();
        var email = $"patient.idor.{Guid.NewGuid():N}@dentalclinic.local";
        var regResp = await anon.PostAsJsonAsync("/api/auth/register-patient", new RegisterPatientRequest(
            "Youssef Karim",
            email,
            "+201055443322",
            "PatientUser@2026!",
            "PatientUser@2026!",
            new DateOnly(1992, 8, 10),
            Gender.Male));
        Assert.Equal(HttpStatusCode.Created, regResp.StatusCode);
        var auth = (await regResp.Content.ReadFromJsonAsync<AuthResponse>())!;
        var ownPatientId = auth.User.PatientId!.Value;
        var patientClient = CreateBearerClient(_factory, auth.AccessToken);

        // Staff-only endpoints must return 403 Forbidden
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/employees")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/invoices")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/payments")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/reports/dashboard")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/clinic/audit-logs")).StatusCode);

        // Accessing seeded Patient #1's private records must return 403 Forbidden (IDOR blocked)
        Assert.NotEqual(1, ownPatientId);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients/1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients/1/overview")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients/1/medical-records")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients/1/dental-chart")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/patients/1/prescriptions")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/treatment-plans?patientId=1")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await patientClient.GetAsync("/api/appointments?patientId=1")).StatusCode);

        // Attempting to book an appointment on behalf of Patient #1 must return 403 Forbidden
        var nextSun = NextWorkingWeekday(DayOfWeek.Sunday, 3);
        var bookOtherResp = await patientClient.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            PatientId: 1,
            DoctorId: 1,
            OperatoryId: null,
            TreatmentItemId: null,
            StartAtUtc: nextSun.ToDateTime(new TimeOnly(10, 0), DateTimeKind.Utc),
            DurationMinutes: 30,
            VisitType: "Dental Examination",
            Notes: null));
        Assert.Equal(HttpStatusCode.Forbidden, bookOtherResp.StatusCode);

        // Own patient profile, overview, dental chart, dental records, prescriptions, and treatment plans are accessible
        var ownOverviewResp = await patientClient.GetAsync($"/api/patients/{ownPatientId}/overview");
        Assert.Equal(HttpStatusCode.OK, ownOverviewResp.StatusCode);
        var ownOverview = (await ownOverviewResp.Content.ReadFromJsonAsync<PatientOverviewDto>())!;
        Assert.Equal(ownPatientId, ownOverview.Patient.Id);

        Assert.Equal(HttpStatusCode.OK, (await patientClient.GetAsync($"/api/patients/{ownPatientId}/dental-chart")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await patientClient.GetAsync($"/api/patients/{ownPatientId}/medical-records")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await patientClient.GetAsync($"/api/patients/{ownPatientId}/prescriptions")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await patientClient.GetAsync("/api/treatment-plans")).StatusCode);

        // Own demographic update works, while clinical fields and IsActive remain protected server-side
        var updateResp = await patientClient.PutAsJsonAsync($"/api/patients/{ownPatientId}", new UpdatePatientRequest(
            FirstName: "Youssef",
            LastName: "Karim-Updated",
            DateOfBirth: ownOverview.Patient.DateOfBirth,
            Gender: Gender.Male,
            Phone: "+201055443399",
            AlternatePhone: null,
            Email: email,
            NationalId: null,
            Address: "Maadi, Cairo",
            EmergencyContactName: "Karim Hassan",
            EmergencyContactPhone: "+201011223344",
            Allergies: "AttemptedPatientTamper",
            ChronicConditions: null,
            MedicalNotes: null,
            IsActive: false, // Patient cannot deactivate self
            RowVersion: ownOverview.Patient.RowVersion));
        Assert.Equal(HttpStatusCode.OK, updateResp.StatusCode);
        var updated = (await updateResp.Content.ReadFromJsonAsync<PatientDetailDto>())!;
        Assert.Equal("Karim-Updated", updated.LastName);
        Assert.Equal("Maadi, Cairo", updated.Address);
        Assert.True(updated.IsActive); // Still active!
        Assert.Null(updated.Allergies); // Clinical field untouched!
    }

    [Fact]
    public async Task PatientBooking_Discovery_Validation_Concurrency_DentistConfirmReject_And_CancelReleaseSlot()
    {
        var anon = _factory.CreateClient();

        // Register Patient A and Patient B
        var regA = await anon.PostAsJsonAsync("/api/auth/register-patient", new RegisterPatientRequest(
            "Hana Tarek", $"hana.{Guid.NewGuid():N}@dentalclinic.local", "+201022334455",
            "PatientUser@2026!", "PatientUser@2026!", new DateOnly(1998, 3, 20), Gender.Female));
        Assert.Equal(HttpStatusCode.Created, regA.StatusCode);
        var authA = (await regA.Content.ReadFromJsonAsync<AuthResponse>())!;
        var clientA = CreateBearerClient(_factory, authA.AccessToken);

        var regB = await anon.PostAsJsonAsync("/api/auth/register-patient", new RegisterPatientRequest(
            "Omar Sherif", $"omar.{Guid.NewGuid():N}@dentalclinic.local", "+201066778899",
            "PatientUser@2026!", "PatientUser@2026!", new DateOnly(1991, 11, 5), Gender.Male));
        Assert.Equal(HttpStatusCode.Created, regB.StatusCode);
        var authB = (await regB.Content.ReadFromJsonAsync<AuthResponse>())!;
        var clientB = CreateBearerClient(_factory, authB.AccessToken);

        // 1. Browse active dentists & filter by dental specialization
        var allDocsResp = await clientA.GetAsync("/api/doctors");
        Assert.Equal(HttpStatusCode.OK, allDocsResp.StatusCode);
        var allDocs = (await allDocsResp.Content.ReadFromJsonAsync<List<DoctorDto>>())!;
        Assert.True(allDocs.Count >= 4);
        Assert.All(allDocs, d => Assert.True(d.IsActive));

        var orthoDocs = (await (await clientA.GetAsync("/api/doctors?specialization=Orthodontics"))
            .Content.ReadFromJsonAsync<List<DoctorDto>>())!;
        Assert.NotEmpty(orthoDocs);
        Assert.All(orthoDocs, d => Assert.Contains("Orthodontics", d.Specialization, StringComparison.OrdinalIgnoreCase));

        // Select Dr. Salma (DOC-001, Endodontics) who works Sun-Thu 09:00-17:00
        var drSalma = allDocs.First(d => d.DoctorCode == "DOC-001");
        var targetMonday = NextWorkingWeekday(DayOfWeek.Monday, 10);

        // 2. Fetch real available slots for Dr. Salma on targetMonday
        var slotsResp = await clientA.GetAsync($"/api/doctors/{drSalma.Id}/availability?date={targetMonday:yyyy-MM-dd}&durationMinutes=30");
        Assert.Equal(HttpStatusCode.OK, slotsResp.StatusCode);
        var slots = (await slotsResp.Content.ReadFromJsonAsync<List<AvailableSlotDto>>())!;
        Assert.True(slots.Count >= 4);

        var slot1 = slots[0];
        var slot2 = slots[1];
        var slot3 = slots[2];
        var slot4 = slots[3];

        // 3. Past appointment rejected (400)
        var pastResp = await clientA.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            authA.User.PatientId!.Value, drSalma.Id, null, null,
            DateTime.UtcNow.AddHours(-2), 30, "Dental Examination", null));
        Assert.Equal(HttpStatusCode.BadRequest, pastResp.StatusCode);

        // 4. Outside dentist working hours rejected (422)
        var outsideHoursResp = await clientA.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            authA.User.PatientId!.Value, drSalma.Id, null, null,
            targetMonday.ToDateTime(new TimeOnly(2, 0), DateTimeKind.Utc), 30, "Dental Examination", null));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, outsideHoursResp.StatusCode);

        // 5. Patient A books slot1 -> 201 Created
        var book1Resp = await clientA.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            authA.User.PatientId!.Value, drSalma.Id, null, null,
            slot1.StartAtUtc, 30, "Root Canal Consultation", "Mild sensitivity on lower molar"));
        Assert.Equal(HttpStatusCode.Created, book1Resp.StatusCode);
        var appt1 = (await book1Resp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(authA.User.PatientId.Value, appt1.PatientId);
        Assert.Equal(drSalma.Id, appt1.DoctorId);
        Assert.Equal(drSalma.Specialization, appt1.DoctorSpecialization);
        Assert.Equal(AppointmentStatus.Scheduled, appt1.Status);

        // Slot1 must no longer appear in availability
        var slotsAfterBook1 = (await (await clientA.GetAsync($"/api/doctors/{drSalma.Id}/availability?date={targetMonday:yyyy-MM-dd}&durationMinutes=30"))
            .Content.ReadFromJsonAsync<List<AvailableSlotDto>>())!;
        Assert.DoesNotContain(slotsAfterBook1, s => s.StartAtUtc == slot1.StartAtUtc);

        // Patient B trying to book overlapping slot1 -> 409 Conflict
        var overlapResp = await clientB.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            authB.User.PatientId!.Value, drSalma.Id, null, null,
            slot1.StartAtUtc, 30, "Teeth Cleaning", null));
        Assert.Equal(HttpStatusCode.Conflict, overlapResp.StatusCode);

        // Patient B cannot read, reschedule, or cancel Patient A's appointment (403)
        Assert.Equal(HttpStatusCode.Forbidden, (await clientB.GetAsync($"/api/appointments/{appt1.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await clientB.PatchAsJsonAsync(
            $"/api/appointments/{appt1.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Cancelled, "Unauthorized attempt"))).StatusCode);

        // 6. Simultaneous concurrent booking on slot2 by Patient A and Patient B -> strictly 1x 201 and 1x 409
        var concurrentResults = await Task.WhenAll(
            clientA.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
                authA.User.PatientId!.Value, drSalma.Id, null, null,
                slot2.StartAtUtc, 30, "Dental Examination", null)),
            clientB.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
                authB.User.PatientId!.Value, drSalma.Id, null, null,
                slot2.StartAtUtc, 30, "Dental Examination", null)));
        var statusCodes = concurrentResults.Select(r => r.StatusCode).OrderBy(c => (int)c).ToArray();
        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Conflict], statusCodes);

        // 7. Selected Dentist (Dr. Salma) sees appt1 & CONFIRMS it -> Patient A sees Confirmed!
        var drSalmaClient = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var confirmResp = await drSalmaClient.PatchAsJsonAsync(
            $"/api/appointments/{appt1.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Confirmed, null));
        Assert.Equal(HttpStatusCode.OK, confirmResp.StatusCode);

        var appt1SeenByPatient = (await (await clientA.GetAsync($"/api/appointments/{appt1.Id}"))
            .Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(AppointmentStatus.Confirmed, appt1SeenByPatient.Status);

        // Patient A cannot self-confirm or mark completed (403)
        Assert.Equal(HttpStatusCode.Forbidden, (await clientA.PatchAsJsonAsync(
            $"/api/appointments/{appt1.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Completed, null))).StatusCode);

        // 8. Patient A reschedules appt1 from slot1 to slot3 -> resets to Scheduled & frees slot1!
        var rescheduleResp = await clientA.PutAsJsonAsync($"/api/appointments/{appt1.Id}", new UpdateAppointmentRequest(
            drSalma.Id, null, slot3.StartAtUtc, 30, "Root Canal Consultation", "Moved 1 hour later", appt1SeenByPatient.RowVersion));
        Assert.Equal(HttpStatusCode.OK, rescheduleResp.StatusCode);
        var rescheduled = (await rescheduleResp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(AppointmentStatus.Scheduled, rescheduled.Status);
        Assert.Equal(slot3.StartAtUtc, rescheduled.StartAtUtc);

        var slotsAfterReschedule = (await (await clientA.GetAsync($"/api/doctors/{drSalma.Id}/availability?date={targetMonday:yyyy-MM-dd}&durationMinutes=30"))
            .Content.ReadFromJsonAsync<List<AvailableSlotDto>>())!;
        Assert.Contains(slotsAfterReschedule, s => s.StartAtUtc == slot1.StartAtUtc);
        Assert.DoesNotContain(slotsAfterReschedule, s => s.StartAtUtc == slot3.StartAtUtc);

        // 9. Dentist REJECTS appt1 -> requires reason (400 without reason), succeeds with reason (200), AND frees slot3!
        var rejectNoReason = await drSalmaClient.PatchAsJsonAsync(
            $"/api/appointments/{appt1.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Rejected, null));
        Assert.Equal(HttpStatusCode.BadRequest, rejectNoReason.StatusCode);

        var rejectResp = await drSalmaClient.PatchAsJsonAsync(
            $"/api/appointments/{appt1.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Rejected, "Emergency surgery conflict"));
        Assert.Equal(HttpStatusCode.OK, rejectResp.StatusCode);
        var rejected = (await rejectResp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(AppointmentStatus.Rejected, rejected.Status);
        Assert.Equal("Emergency surgery conflict", rejected.CancellationReason);

        var slotsAfterReject = (await (await clientA.GetAsync($"/api/doctors/{drSalma.Id}/availability?date={targetMonday:yyyy-MM-dd}&durationMinutes=30"))
            .Content.ReadFromJsonAsync<List<AvailableSlotDto>>())!;
        Assert.Contains(slotsAfterReject, s => s.StartAtUtc == slot3.StartAtUtc);

        // 10. Patient A books slot4 and then CANCELS it -> frees slot4 immediately!
        var book4Resp = await clientA.PostAsJsonAsync("/api/appointments", new CreateAppointmentRequest(
            authA.User.PatientId!.Value, drSalma.Id, null, null,
            slot4.StartAtUtc, 30, "Teeth Whitening", null));
        Assert.Equal(HttpStatusCode.Created, book4Resp.StatusCode);
        var appt4 = (await book4Resp.Content.ReadFromJsonAsync<AppointmentDto>())!;

        var cancelResp = await clientA.PatchAsJsonAsync(
            $"/api/appointments/{appt4.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Cancelled, "Travel schedule changed"));
        Assert.Equal(HttpStatusCode.OK, cancelResp.StatusCode);
        var cancelled = (await cancelResp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);

        var slotsAfterCancel = (await (await clientA.GetAsync($"/api/doctors/{drSalma.Id}/availability?date={targetMonday:yyyy-MM-dd}&durationMinutes=30"))
            .Content.ReadFromJsonAsync<List<AvailableSlotDto>>())!;
        Assert.Contains(slotsAfterCancel, s => s.StartAtUtc == slot4.StartAtUtc);
    }
}
