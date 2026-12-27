using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Admin;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Features.Billing;
using DentalClinic.Application.Features.DentalChart;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.MedicalRecords;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Application.Features.Prescriptions;
using DentalClinic.Application.Features.TreatmentPlans;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using Microsoft.AspNetCore.Hosting;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Tests.Integration;

public class ComprehensiveQaAuditTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public ComprehensiveQaAuditTests(ClinicApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Auth_UnauthenticatedBlocked_Me_LogoutOwnership_And_PasswordChange()
    {
        var factory = new ClinicApiFactory();
        await factory.InitializeAsync();
        try
        {
        var anon = factory.CreateClient();

        // Unauthenticated requests to protected endpoints must return 401
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/patients")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/appointments")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/invoices")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await anon.GetAsync("/api/clinic/audit-logs")).StatusCode);

        // /api/auth/me returns current user profile + doctorId
        var docClient = await factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var meResp = await docClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.OK, meResp.StatusCode);
        var me = (await meResp.Content.ReadFromJsonAsync<IdentityUserSummary>())!;
        Assert.Equal("dr.salma@dentalclinic.local", me.Email);
        Assert.NotNull(me.DoctorId);

        // User A cannot revoke User B's refresh token via /api/auth/logout
        var recepLoginResp = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("reception@dentalclinic.local", "ClinicUser@2026!"));
        var recepAuth = (await recepLoginResp.Content.ReadFromJsonAsync<AuthResponse>())!;

        var logoutCrossUser = await docClient.PostAsJsonAsync("/api/auth/logout", new LogoutRequest(recepAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.NoContent, logoutCrossUser.StatusCode);

        var recepRefreshStillWorks = await anon.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(recepAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, recepRefreshStillWorks.StatusCode);

        // Admin creates a disposable user to test password change & deactivation without affecting seeded users
        var admin = await factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var createUserResp = await admin.PostAsJsonAsync("/api/users", new CreateUserRequest(
            "qa.staff@dentalclinic.local", "QA Staff User", "StaffPass@2026!", [ClinicRoles.Receptionist]));
        Assert.Equal(HttpStatusCode.Created, createUserResp.StatusCode);
        var qaUser = (await createUserResp.Content.ReadFromJsonAsync<IdentityUserSummary>())!;

        // Login as QA user -> change password -> old refresh token revoked -> login with new password works
        var qaLoginResp = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("qa.staff@dentalclinic.local", "StaffPass@2026!"));
        var qaAuth = (await qaLoginResp.Content.ReadFromJsonAsync<AuthResponse>())!;

        var qaClient = factory.CreateClient();
        qaClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", qaAuth.AccessToken);
        var changePwResp = await qaClient.PostAsJsonAsync("/api/auth/change-password", new ChangePasswordRequest("StaffPass@2026!", "NewStaff@2026!"));
        Assert.Equal(HttpStatusCode.NoContent, changePwResp.StatusCode);

        var revokedAfterPwChange = await anon.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(qaAuth.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, revokedAfterPwChange.StatusCode);

        var loginOldPw = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("qa.staff@dentalclinic.local", "StaffPass@2026!"));
        Assert.Equal(HttpStatusCode.Unauthorized, loginOldPw.StatusCode);

        var loginNewPw = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("qa.staff@dentalclinic.local", "NewStaff@2026!"));
        Assert.Equal(HttpStatusCode.OK, loginNewPw.StatusCode);

        // Deactivate user -> existing JWT AND login immediately blocked (401)
        var deactivateResp = await admin.PatchAsJsonAsync($"/api/users/{qaUser.Id}/status", new SetUserActiveRequest(false));
        Assert.Equal(HttpStatusCode.NoContent, deactivateResp.StatusCode);

        var activeJwtAfterDeactivate = await qaClient.GetAsync("/api/auth/me");
        Assert.Equal(HttpStatusCode.Unauthorized, activeJwtAfterDeactivate.StatusCode);

        var activeJwtPatientsAfterDeactivate = await qaClient.GetAsync("/api/patients");
        Assert.Equal(HttpStatusCode.Unauthorized, activeJwtPatientsAfterDeactivate.StatusCode);

        var deactivatedLogin = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("qa.staff@dentalclinic.local", "NewStaff@2026!"));
        Assert.Equal(HttpStatusCode.Unauthorized, deactivatedLogin.StatusCode);
        }
        finally
        {
            await factory.DisposeAsync();
        }
    }

    [Fact]
    public async Task Auth_AccountLockout_TriggersAfterFiveFailedAttempts()
    {
        var factory = new ClinicApiFactory();
        await factory.InitializeAsync();
        try
        {
            var anon = factory.CreateClient();
            var admin = await factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
            var createResp = await admin.PostAsJsonAsync("/api/users", new CreateUserRequest(
                "lockout.test@dentalclinic.local", "Lockout Test", "StaffPass@2026!", [ClinicRoles.Receptionist]));
            Assert.Equal(HttpStatusCode.Created, createResp.StatusCode);

            for (int i = 0; i < 5; i++)
            {
                var bad = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("lockout.test@dentalclinic.local", "WrongPass@123!"));
                Assert.Equal(HttpStatusCode.Unauthorized, bad.StatusCode);
            }

            var lockedOutLogin = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest("lockout.test@dentalclinic.local", "StaffPass@2026!"));
            Assert.Equal(HttpStatusCode.Unauthorized, lockedOutLogin.StatusCode);
        }
        finally
        {
            await factory.DisposeAsync();
        }
    }

    [Fact]
    public async Task Appointments_Availability_CancelFreesSlot_PastRescheduleRejected_And_RoleIsolation()
    {
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var docSalma = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var docOmar = await _factory.CreateAuthenticatedClientAsync("dr.omar@dentalclinic.local");

        var doctors = (await recep.GetFromJsonAsync<List<DoctorDto>>("/api/doctors"))!;
        var salma = doctors.First(d => d.FullName.Contains("Salma"));

        // Pick a future Monday within Salma's working schedule
        var monday = NextWeekday(DateOnly.FromDateTime(DateTime.UtcNow.Date.AddDays(14)), DayOfWeek.Monday);
        var slotsBefore = (await recep.GetFromJsonAsync<List<AvailableSlotDto>>(
            $"/api/doctors/{salma.Id}/availability?date={monday:yyyy-MM-dd}&durationMinutes=30"))!;
        Assert.NotEmpty(slotsBefore);

        var targetSlot = slotsBefore.First();

        // Book slot -> slot disappears from availability
        var bookResp = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(1, salma.Id, targetSlot.SuggestedOperatoryId, null, targetSlot.StartAtUtc, 30, "Checkup", null));
        Assert.Equal(HttpStatusCode.Created, bookResp.StatusCode);
        var appt = (await bookResp.Content.ReadFromJsonAsync<AppointmentDto>())!;

        var slotsWhileBooked = (await recep.GetFromJsonAsync<List<AvailableSlotDto>>(
            $"/api/doctors/{salma.Id}/availability?date={monday:yyyy-MM-dd}&durationMinutes=30"))!;
        Assert.DoesNotContain(slotsWhileBooked, s => s.StartAtUtc == targetSlot.StartAtUtc);

        // Rescheduling into the past must be rejected (400 BadRequest)
        var pastTime = DateTime.UtcNow.AddDays(-2);
        var pastReschedResp = await recep.PutAsJsonAsync($"/api/appointments/{appt.Id}",
            new UpdateAppointmentRequest(salma.Id, appt.OperatoryId, pastTime, 30, "Checkup", null, appt.RowVersion));
        Assert.Equal(HttpStatusCode.BadRequest, pastReschedResp.StatusCode);

        // Cross-doctor transition blocked (Dr. Omar cannot complete Dr. Salma's appointment)
        var crossDocResp = await docOmar.PatchAsJsonAsync($"/api/appointments/{appt.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.NoShow, null));
        Assert.Equal(HttpStatusCode.Forbidden, crossDocResp.StatusCode);

        // Receptionist cannot mark Completed (403 Forbidden)
        var recepCheckIn = await recep.PatchAsJsonAsync($"/api/appointments/{appt.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.CheckedIn, null));
        Assert.Equal(HttpStatusCode.OK, recepCheckIn.StatusCode);

        var recepComplete = await recep.PatchAsJsonAsync($"/api/appointments/{appt.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Completed, null));
        Assert.Equal(HttpStatusCode.Forbidden, recepComplete.StatusCode);

        // Doctor Salma can cancel? No, Doctors only Completed/NoShow -> Receptionist cancels -> slot becomes available again
        var docCancel = await docSalma.PatchAsJsonAsync($"/api/appointments/{appt.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.Cancelled, "Nope"));
        Assert.Equal(HttpStatusCode.Forbidden, docCancel.StatusCode);

        var cancelResp = await recep.DeleteAsync($"/api/appointments/{appt.Id}?reason=Patient+rescheduled");
        Assert.Equal(HttpStatusCode.OK, cancelResp.StatusCode);
        var cancelled = (await cancelResp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(AppointmentStatus.Cancelled, cancelled.Status);

        var slotsAfterCancel = (await recep.GetFromJsonAsync<List<AvailableSlotDto>>(
            $"/api/doctors/{salma.Id}/availability?date={monday:yyyy-MM-dd}&durationMinutes=30"))!;
        Assert.Contains(slotsAfterCancel, s => s.StartAtUtc == targetSlot.StartAtUtc);
    }

    [Fact]
    public async Task Clinical_DoctorTimeOff_Prescriptions_DraftValidation_And_IdorChecks()
    {
        var docSalma = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var docOmar = await _factory.CreateAuthenticatedClientAsync("dr.omar@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");

        var doctors = (await docSalma.GetFromJsonAsync<List<DoctorDto>>("/api/doctors"))!;
        var salma = doctors.First(d => d.FullName.Contains("Salma"));
        var omar = doctors.First(d => d.FullName.Contains("Omar"));

        // Invalid doctor update (negative fee / empty name) -> 400 BadRequest
        var badDocUpdate = await docSalma.PutAsJsonAsync($"/api/doctors/{salma.Id}",
            new UpdateDoctorRequest("", salma.Specialization, salma.LicenseNumber, salma.Phone, -10m, salma.ColorHex, true));
        Assert.Equal(HttpStatusCode.BadRequest, badDocUpdate.StatusCode);

        // Doctor A cannot add time-off to Doctor B
        var nextMon = NextWeekday(DateOnly.FromDateTime(DateTime.UtcNow.Date.AddDays(21)), DayOfWeek.Monday);
        var timeOffStart = new DateTime(nextMon.Year, nextMon.Month, nextMon.Day, 7, 0, 0, DateTimeKind.Utc);
        var timeOffEnd = timeOffStart.AddHours(10);

        var crossTimeOff = await docSalma.PostAsJsonAsync($"/api/doctors/{omar.Id}/time-off",
            new CreateDoctorTimeOffRequest(timeOffStart, timeOffEnd, "Unauthorized"));
        Assert.Equal(HttpStatusCode.Forbidden, crossTimeOff.StatusCode);

        // Doctor Salma adds time-off -> availability empty -> booking fails with 409 -> delete restores availability
        var addTimeOff = await docSalma.PostAsJsonAsync($"/api/doctors/{salma.Id}/time-off",
            new CreateDoctorTimeOffRequest(timeOffStart, timeOffEnd, "Dental Conference"));
        Assert.Equal(HttpStatusCode.OK, addTimeOff.StatusCode);
        var timeOff = (await addTimeOff.Content.ReadFromJsonAsync<DoctorTimeOffDto>())!;

        var slotsDuringLeave = (await recep.GetFromJsonAsync<List<AvailableSlotDto>>(
            $"/api/doctors/{salma.Id}/availability?date={nextMon:yyyy-MM-dd}&durationMinutes=30"))!;
        Assert.Empty(slotsDuringLeave);

        var bookDuringLeave = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(1, salma.Id, null, null, timeOffStart.AddHours(2), 30, "Checkup", null));
        Assert.Equal(HttpStatusCode.Conflict, bookDuringLeave.StatusCode);

        var delTimeOff = await docSalma.DeleteAsync($"/api/doctors/{salma.Id}/time-off/{timeOff.Id}");
        Assert.Equal(HttpStatusCode.NoContent, delTimeOff.StatusCode);

        var slotsAfterDeleteLeave = (await recep.GetFromJsonAsync<List<AvailableSlotDto>>(
            $"/api/doctors/{salma.Id}/availability?date={nextMon:yyyy-MM-dd}&durationMinutes=30"))!;
        Assert.NotEmpty(slotsAfterDeleteLeave);

        // Draft medical record validation & cross-doctor edit isolation
        var draftResp = await docSalma.PostAsJsonAsync("/api/medical-records", new CreateMedicalRecordRequest(
            1, null, null, "Tooth sensitivity", null, "Mild wear on #16", null, false, []));
        Assert.Equal(HttpStatusCode.Created, draftResp.StatusCode);
        var draft = (await draftResp.Content.ReadFromJsonAsync<MedicalRecordDto>())!;

        var badDraftUpdate = await docSalma.PutAsJsonAsync($"/api/medical-records/{draft.Id}",
            new UpdateMedicalRecordDraftRequest("", null, "Findings", null, false, [], draft.RowVersion));
        Assert.Equal(HttpStatusCode.BadRequest, badDraftUpdate.StatusCode);

        var omarEditSalmaDraft = await docOmar.PutAsJsonAsync($"/api/medical-records/{draft.Id}",
            new UpdateMedicalRecordDraftRequest("Hijacked", null, "Findings", null, false, [], draft.RowVersion));
        Assert.Equal(HttpStatusCode.Forbidden, omarEditSalmaDraft.StatusCode);

        // Prescriptions creation + retrieval + RBAC check
        var rxResp = await docSalma.PostAsJsonAsync("/api/prescriptions", new CreatePrescriptionRequest(
            1, draft.Id, null, "Take after meals",
            [new PrescriptionItemInput("Amoxicillin 500mg", "500mg", "Every 8 hours", 5, "15 caps", "Finish full course")]));
        Assert.Equal(HttpStatusCode.Created, rxResp.StatusCode);
        var rx = (await rxResp.Content.ReadFromJsonAsync<PrescriptionDto>())!;
        Assert.Single(rx.Items);

        var rxList = await docSalma.GetFromJsonAsync<List<PrescriptionDto>>("/api/patients/1/prescriptions");
        Assert.Contains(rxList!, p => p.Id == rx.Id);
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/patients/1/prescriptions")).StatusCode);

        // Attachment cross-patient IDOR guard (attachment uploaded to patient 1 cannot be downloaded under patient 2)
        var pngBytes = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 };
        using var form = new MultipartFormDataContent();
        var content = new ByteArrayContent(pngBytes);
        content.Headers.ContentType = MediaTypeHeaderValue.Parse("image/png");
        form.Add(content, "file", "consent.png");
        form.Add(new StringContent(((int)AttachmentCategory.ConsentForm).ToString()), "category");
        var uploadResp = await docSalma.PostAsync("/api/patients/1/attachments", form);
        Assert.Equal(HttpStatusCode.Created, uploadResp.StatusCode);
        var att = (await uploadResp.Content.ReadFromJsonAsync<PatientAttachmentDto>())!;

        var secondPatResp = await recep.PostAsJsonAsync("/api/patients", new CreatePatientRequest(
            "Hana", "Zaki", new DateOnly(1998, 2, 10), Gender.Female, "+201055511122",
            null, null, null, null, null, null, null, null, null));
        var secondPat = (await secondPatResp.Content.ReadFromJsonAsync<PatientDetailDto>())!;

        var crossPatientDownload = await docSalma.GetAsync($"/api/patients/{secondPat.Id}/attachments/{att.Id}/download");
        Assert.Equal(HttpStatusCode.NotFound, crossPatientDownload.StatusCode);

        // Dr. Omar cannot delete Dr. Salma's uploaded attachment
        var crossDocDelete = await docOmar.DeleteAsync($"/api/patients/1/attachments/{att.Id}");
        Assert.Equal(HttpStatusCode.Forbidden, crossDocDelete.StatusCode);
    }

    [Fact]
    public async Task Billing_TreatmentPlanValidation_DraftIssueVoid_Printable_And_Overview()
    {
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");

        // Create second patient
        var pat2Resp = await recep.PostAsJsonAsync("/api/patients", new CreatePatientRequest(
            "Tarek", "Adel", new DateOnly(1990, 7, 22), Gender.Male, "+201022233344",
            null, null, null, null, null, null, null, null, null));
        var pat2 = (await pat2Resp.Content.ReadFromJsonAsync<PatientDetailDto>())!;

        var procs = (await doc.GetFromJsonAsync<List<ProcedureDto>>("/api/procedures"))!;
        var evalProc = procs.First(p => !p.RequiresTooth);

        // Create treatment plan for patient 1
        var planResp = await doc.PostAsJsonAsync("/api/treatment-plans", new CreateTreatmentPlanRequest(
            1, "QA Plan", null, TreatmentPlanStatus.Approved,
            [new TreatmentItemInput(evalProc.Id, null, null, null, null, 0m, 1, null)]));
        Assert.Equal(HttpStatusCode.Created, planResp.StatusCode);
        var plan = (await planResp.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        var itemId = plan.Items[0].Id;

        // Linking patient 1's treatmentPlanId to patient 2's invoice must return 400 BadRequest (not 500)
        var crossPlanInv = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            pat2.Id, plan.Id, null, [new CustomInvoiceLineInput(null, "Exam", 1, 200m)], 0m, false, true, null, null));
        Assert.Equal(HttpStatusCode.BadRequest, crossPlanInv.StatusCode);

        // Nonexistent treatmentPlanId must return 400 BadRequest (not 500)
        var missingPlanInv = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, 999999, null, [new CustomInvoiceLineInput(null, "Exam", 1, 200m)], 0m, false, true, null, null));
        Assert.Equal(HttpStatusCode.BadRequest, missingPlanInv.StatusCode);

        // Create Draft invoice for plan item -> Issue -> Printable -> Void -> Re-bill item on new invoice
        var draftInvResp = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, plan.Id, [itemId], null, 0m, false, false, null, "Draft invoice"));
        Assert.Equal(HttpStatusCode.Created, draftInvResp.StatusCode);
        var draftInv = (await draftInvResp.Content.ReadFromJsonAsync<InvoiceDto>())!;
        Assert.Equal(InvoiceStatus.Draft, draftInv.Status);

        var issuedResp = await acct.PostAsync($"/api/invoices/{draftInv.Id}/issue", null);
        Assert.Equal(HttpStatusCode.OK, issuedResp.StatusCode);
        var issued = (await issuedResp.Content.ReadFromJsonAsync<InvoiceDto>())!;
        Assert.Equal(InvoiceStatus.Issued, issued.Status);

        // Printable invoice allowed for Accountant & Receptionist, forbidden for Doctor
        Assert.Equal(HttpStatusCode.OK, (await acct.GetAsync($"/api/invoices/{issued.Id}/printable")).StatusCode);
        Assert.Equal(HttpStatusCode.OK, (await recep.GetAsync($"/api/invoices/{issued.Id}/printable")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await doc.GetAsync($"/api/invoices/{issued.Id}/printable")).StatusCode);

        // Void unpaid invoice -> frees treatment item for re-billing
        var voidResp = await acct.PostAsJsonAsync($"/api/invoices/{issued.Id}/void", new VoidInvoiceRequest("Billed under wrong tax"));
        Assert.Equal(HttpStatusCode.OK, voidResp.StatusCode);
        var voided = (await voidResp.Content.ReadFromJsonAsync<InvoiceDto>())!;
        Assert.Equal(InvoiceStatus.Voided, voided.Status);

        var rebillResp = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, plan.Id, [itemId], null, 0m, false, true, null, "Rebilled cleanly"));
        Assert.Equal(HttpStatusCode.Created, rebillResp.StatusCode);

        // Patient Overview reflects active plans & outstanding balance for Receptionist, forbidden for Accountant
        var overviewResp = await recep.GetAsync("/api/patients/1/overview");
        Assert.Equal(HttpStatusCode.OK, overviewResp.StatusCode);
        var overview = (await overviewResp.Content.ReadFromJsonAsync<PatientOverviewDto>())!;
        Assert.True(overview.OutstandingBalance >= evalProc.DefaultPrice);
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.GetAsync("/api/patients/1/overview")).StatusCode);
    }

    [Fact]
    public async Task Admin_UsersEmployeesOperatoriesSettingsAndAuditLogs_WorkAndEnforceRbac()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");

        // Non-admins blocked from admin endpoints
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/employees")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await doc.GetAsync("/api/clinic/audit-logs")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.PutAsJsonAsync("/api/clinic/settings",
            new UpdateClinicSettingsRequest("Hack", "123", null, "Addr", null, "Africa/Cairo", 30, "EGP", 0))).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.PostAsJsonAsync("/api/clinic/operatories",
            new UpsertOperatoryRequest("CHR-99", "Hack Room"))).StatusCode);

        // Cannot deactivate last active Admin
        var admins = (await admin.GetFromJsonAsync<List<IdentityUserSummary>>("/api/users?role=Admin"))!;
        Assert.Single(admins);
        var lastAdminDeactivate = await admin.PatchAsJsonAsync($"/api/users/{admins[0].Id}/status", new SetUserActiveRequest(false));
        Assert.Equal(HttpStatusCode.Conflict, lastAdminDeactivate.StatusCode);

        // Create & update employee
        var empResp = await admin.PostAsJsonAsync("/api/employees", new UpsertEmployeeRequest(
            null, "Youssef Nader", "Sterilization Technician", "+201088899900", "youssef@brightsmile.local",
            new DateOnly(2025, 2, 1), 6500m, true));
        Assert.Equal(HttpStatusCode.Created, empResp.StatusCode);
        var emp = (await empResp.Content.ReadFromJsonAsync<EmployeeDto>())!;

        var empUpdResp = await admin.PutAsJsonAsync($"/api/employees/{emp.Id}", new UpsertEmployeeRequest(
            null, "Youssef Nader", "Lead Technician", "+201088899900", "youssef@brightsmile.local",
            new DateOnly(2025, 2, 1), 7200m, true));
        Assert.Equal(HttpStatusCode.OK, empUpdResp.StatusCode);
        Assert.Equal(7200m, (await empUpdResp.Content.ReadFromJsonAsync<EmployeeDto>())!.BaseSalary);

        // Create operatory & verify persistence
        var opResp = await admin.PostAsJsonAsync("/api/clinic/operatories", new UpsertOperatoryRequest("CHR-90", "Chair 90 - Implantology"));
        Assert.Equal(HttpStatusCode.OK, opResp.StatusCode);
        var ops = await admin.GetFromJsonAsync<List<OperatoryDto>>("/api/clinic/operatories");
        Assert.Contains(ops!, o => o.RoomCode == "CHR-90");

        // Clinic settings rejects invalid timezone & saves valid update
        var currentSettings = (await admin.GetFromJsonAsync<ClinicSettingsDto>("/api/clinic/settings"))!;
        var badTz = await admin.PutAsJsonAsync("/api/clinic/settings", new UpdateClinicSettingsRequest(
            currentSettings.ClinicName, currentSettings.Phone, currentSettings.Email, currentSettings.Address,
            currentSettings.TaxRegistrationNumber, "Invalid/Timezone", currentSettings.DefaultSlotMinutes,
            currentSettings.CurrencyCode, currentSettings.DefaultTaxRatePercent));
        Assert.Equal(HttpStatusCode.BadRequest, badTz.StatusCode);

        var okSettings = await admin.PutAsJsonAsync("/api/clinic/settings", new UpdateClinicSettingsRequest(
            currentSettings.ClinicName, currentSettings.Phone, currentSettings.Email, currentSettings.Address,
            currentSettings.TaxRegistrationNumber, currentSettings.TimeZoneId, 30, "EGP", 0m));
        Assert.Equal(HttpStatusCode.OK, okSettings.StatusCode);

        // Audit logs contain recorded admin actions
        var logs = await admin.GetFromJsonAsync<PagedResult<AuditLogDto>>("/api/clinic/audit-logs?action=OperatoryCreated");
        Assert.NotEmpty(logs!.Items);
    }

    [Fact]
    public async Task ProductionSeed_InitialAdminBootstrap_CreatesAdminWithoutDemoUsers()
    {
        var dbName = $"DentalClinic_ProdSeed_{Guid.NewGuid():N}";
        using var prodFactory = new Microsoft.AspNetCore.Mvc.Testing.WebApplicationFactory<Program>()
            .WithWebHostBuilder(builder =>
            {
                builder.UseEnvironment("Production");
                builder.UseSetting("ConnectionStrings:DefaultConnection",
                    $"Server=(localdb)\\MSSQLLocalDB;Database={dbName};Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True");
                builder.UseSetting("Jwt:SigningKey", "Prod-Seed-Test-256Bit-Jwt-Key-Do-Not-Use-In-Real-Prod-2026!");
                builder.UseSetting("Security:DataEncryptionKey", Convert.ToBase64String(System.Security.Cryptography.RandomNumberGenerator.GetBytes(32)));
                builder.UseSetting("Database:AutoMigrateOnStartup", "true");
                builder.UseSetting("Database:AutoSeedOnStartup", "true");
                builder.UseSetting("Seed:EnableDemoUsers", "false");
                builder.UseSetting("Seed:InitialAdmin:Email", "owner@clientclinic.local");
                builder.UseSetting("Seed:InitialAdmin:FullName", "Client Owner");
                builder.UseSetting("Seed:InitialAdmin:Password", "ClientAdmin@2026!");
            });

        var client = prodFactory.CreateClient();
        try
        {
            // Initial admin can log in
            var adminLogin = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("owner@clientclinic.local", "ClientAdmin@2026!"));
            Assert.Equal(HttpStatusCode.OK, adminLogin.StatusCode);
            var auth = (await adminLogin.Content.ReadFromJsonAsync<AuthResponse>())!;
            Assert.Contains(ClinicRoles.Admin, auth.User.Roles);

            // Demo users MUST NOT exist when EnableDemoUsers = false
            var demoLogin = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("dr.salma@dentalclinic.local", "ClinicUser@2026!"));
            Assert.Equal(HttpStatusCode.Unauthorized, demoLogin.StatusCode);

            // ClinicSettings & Procedures & FDI catalog were seeded
            client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
            var settings = await client.GetFromJsonAsync<ClinicSettingsDto>("/api/clinic/settings");
            Assert.NotNull(settings);
            var procs = await client.GetFromJsonAsync<List<ProcedureDto>>("/api/procedures");
            Assert.NotEmpty(procs!);
        }
        finally
        {
            using var scope = prodFactory.Services.CreateScope();
            var db = scope.ServiceProvider.GetRequiredService<DentalClinic.Infrastructure.Persistence.ApplicationDbContext>();
            await db.Database.EnsureDeletedAsync();
        }
    }

    [Fact]
    public async Task SecurityAndIntegrity_AlertSideChannel_CrossDoctorPlans_Validation_And_SecurityHeaders()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var docSalma = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var docOmar = await _factory.CreateAuthenticatedClientAsync("dr.omar@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");

        // 1. Security headers present on responses
        var healthResp = await _factory.CreateClient().GetAsync("/health");
        Assert.Equal(HttpStatusCode.OK, healthResp.StatusCode);
        Assert.Equal("nosniff", healthResp.Headers.GetValues("X-Content-Type-Options").Single());
        Assert.Equal("DENY", healthResp.Headers.GetValues("X-Frame-Options").Single());
        Assert.Equal("strict-origin-when-cross-origin", healthResp.Headers.GetValues("Referrer-Policy").Single());

        // 2. Accountant hasAlerts=true side-channel blocked (returns full patient list, masked flags)
        var acctAll = (await acct.GetFromJsonAsync<PagedResult<PatientSummaryDto>>("/api/patients?pageSize=50"))!;
        var acctAlerts = (await acct.GetFromJsonAsync<PagedResult<PatientSummaryDto>>("/api/patients?pageSize=50&hasAlerts=true"))!;
        Assert.Equal(acctAll.TotalCount, acctAlerts.TotalCount);
        Assert.All(acctAlerts.Items, p => Assert.False(p.HasMedicalAlerts));

        var docAlerts = (await docSalma.GetFromJsonAsync<PagedResult<PatientSummaryDto>>("/api/patients?pageSize=50&hasAlerts=true"))!;
        Assert.True(docAlerts.TotalCount < acctAll.TotalCount);
        Assert.All(docAlerts.Items, p => Assert.True(p.HasMedicalAlerts));

        // 3. Cross-doctor Treatment Plan & Item ownership isolation + invalid enum + billed cancellation guard
        var procs = (await docSalma.GetFromJsonAsync<List<ProcedureDto>>("/api/procedures"))!;
        var evalProc = procs.First(p => !p.RequiresTooth);

        var planResp = await docSalma.PostAsJsonAsync("/api/treatment-plans", new CreateTreatmentPlanRequest(
            1, "Salma Owned Plan", null, TreatmentPlanStatus.Approved,
            [new TreatmentItemInput(evalProc.Id, null, null, null, null, 0m, 1, null)]));
        Assert.Equal(HttpStatusCode.Created, planResp.StatusCode);
        var plan = (await planResp.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        var itemId = plan.Items[0].Id;

        // Dr. Omar cannot update or cancel Dr. Salma's plan or item
        var omarUpdatePlan = await docOmar.PutAsJsonAsync($"/api/treatment-plans/{plan.Id}",
            new UpdateTreatmentPlanRequest("Hijacked Plan", null, TreatmentPlanStatus.Cancelled, null, plan.RowVersion));
        Assert.Equal(HttpStatusCode.Forbidden, omarUpdatePlan.StatusCode);

        var omarUpdateItem = await docOmar.PatchAsJsonAsync($"/api/treatment-plans/{plan.Id}/items/{itemId}/status",
            new UpdateTreatmentItemStatusRequest(TreatmentItemStatus.Completed, null));
        Assert.Equal(HttpStatusCode.Forbidden, omarUpdateItem.StatusCode);

        // Invalid enum value rejected with 400 BadRequest
        var badItemStatus = await docSalma.PatchAsJsonAsync($"/api/treatment-plans/{plan.Id}/items/{itemId}/status",
            new UpdateTreatmentItemStatusRequest((TreatmentItemStatus)99, null));
        Assert.Equal(HttpStatusCode.BadRequest, badItemStatus.StatusCode);

        // Concurrent double-billing on the same treatment item allows only one (201 + 409, never 500)
        var t1 = acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, plan.Id, [itemId], null, 0m, false, true, null, "Race 1"));
        var t2 = acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, plan.Id, [itemId], null, 0m, false, true, null, "Race 2"));
        var raceResults = await Task.WhenAll(t1, t2);
        Assert.Equal(1, raceResults.Count(r => r.StatusCode == HttpStatusCode.Created));
        Assert.Equal(1, raceResults.Count(r => r.StatusCode == HttpStatusCode.Conflict));

        // Cannot cancel billed treatment item or plan containing active billed item (409 Conflict)
        var cancelBilledItem = await docSalma.PatchAsJsonAsync($"/api/treatment-plans/{plan.Id}/items/{itemId}/status",
            new UpdateTreatmentItemStatusRequest(TreatmentItemStatus.Cancelled, "Try cancel billed"));
        Assert.Equal(HttpStatusCode.Conflict, cancelBilledItem.StatusCode);

        var cancelBilledPlan = await docSalma.PutAsJsonAsync($"/api/treatment-plans/{plan.Id}",
            new UpdateTreatmentPlanRequest(plan.Title, null, TreatmentPlanStatus.Cancelled, null, plan.RowVersion));
        Assert.Equal(HttpStatusCode.Conflict, cancelBilledPlan.StatusCode);

        // Cancelling an unbilled plan cascades to its items and prevents billing
        var plan2Resp = await docSalma.PostAsJsonAsync("/api/treatment-plans", new CreateTreatmentPlanRequest(
            1, "Plan To Cancel", null, TreatmentPlanStatus.Approved,
            [new TreatmentItemInput(evalProc.Id, null, null, null, null, 0m, 1, null)]));
        var plan2 = (await plan2Resp.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        var cancelledPlanResp = await docSalma.PutAsJsonAsync($"/api/treatment-plans/{plan2.Id}",
            new UpdateTreatmentPlanRequest(plan2.Title, null, TreatmentPlanStatus.Cancelled, null, plan2.RowVersion));
        Assert.Equal(HttpStatusCode.OK, cancelledPlanResp.StatusCode);
        var cancelledPlan = (await cancelledPlanResp.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        Assert.All(cancelledPlan.Items, i => Assert.Equal(TreatmentItemStatus.Cancelled, i.Status));

        var billCancelledPlanItem = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, plan2.Id, [plan2.Items[0].Id], null, 0m, false, true, null, "Should fail"));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, billCancelledPlanItem.StatusCode);

        // 4. Out-of-range enums and over-length strings return 400 BadRequest (never 500)
        var badToothCond = await docSalma.PostAsJsonAsync("/api/patients/1/dental-chart/conditions",
            new RecordToothConditionRequest(36, (ToothConditionType)99, false, false, false, false, false, null, null, null));
        Assert.Equal(HttpStatusCode.BadRequest, badToothCond.StatusCode);

        var overLongNote = await docSalma.PostAsJsonAsync("/api/patients/1/dental-chart/conditions",
            new RecordToothConditionRequest(36, ToothConditionType.Caries, true, false, false, false, false, SeverityLevel.Mild, null, new string('x', 501)));
        Assert.Equal(HttpStatusCode.BadRequest, overLongNote.StatusCode);

        var badScheduleDay = await admin.PutAsJsonAsync("/api/doctors/1/schedules",
            new ReplaceDoctorSchedulesRequest([new ScheduleWindowItem((DayOfWeek)99, new TimeOnly(9, 0), new TimeOnly(17, 0), null, true)]));
        Assert.Equal(HttpStatusCode.BadRequest, badScheduleDay.StatusCode);

        var badProcCat = await admin.PostAsJsonAsync("/api/procedures",
            new UpsertProcedureRequest("D9998", "Bad Cat", (ProcedureCategory)99, 30, 100m, false, false, true));
        Assert.Equal(HttpStatusCode.BadRequest, badProcCat.StatusCode);

        var overLongRx = await docSalma.PostAsJsonAsync("/api/prescriptions",
            new CreatePrescriptionRequest(1, null, null, new string('n', 501),
                [new PrescriptionItemInput("Ibuprofen", "400mg", "q8h", 3, null, null)]));
        Assert.Equal(HttpStatusCode.BadRequest, overLongRx.StatusCode);
    }

    private static DateOnly NextWeekday(DateOnly start, DayOfWeek target)
    {
        int diff = ((int)target - (int)start.DayOfWeek + 7) % 7;
        return start.AddDays(diff);
    }
}

public class SecurityAndBusinessLogicAuditTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public SecurityAndBusinessLogicAuditTests(ClinicApiFactory factory) => _factory = factory;

    [Fact]
    public async Task BusinessLogic_PatientOverlapBlocked_InactiveDoctorBlocked_And_PatientGuards()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var docOmar = await _factory.CreateAuthenticatedClientAsync("dr.omar@dentalclinic.local");

        // 1. Invalid phone format rejected (400 BadRequest)
        var badPhoneResp = await recep.PostAsJsonAsync("/api/patients", new CreatePatientRequest(
            "Bad", "Phone", new DateOnly(1995, 5, 5), Gender.Male, "abc-not-a-phone",
            null, null, null, null, null, null, null, null, null));
        Assert.Equal(HttpStatusCode.BadRequest, badPhoneResp.StatusCode);

        // 2. Receptionist cannot deactivate a patient via PUT /api/patients/{id}
        var patBefore = (await recep.GetFromJsonAsync<PatientDetailDto>("/api/patients/1"))!;
        Assert.True(patBefore.IsActive);
        var recepTryDeactivate = await recep.PutAsJsonAsync("/api/patients/1", new UpdatePatientRequest(
            patBefore.FirstName, patBefore.LastName, patBefore.DateOfBirth, patBefore.Gender, patBefore.Phone,
            patBefore.AlternatePhone, patBefore.Email, patBefore.NationalId, patBefore.Address,
            patBefore.EmergencyContactName, patBefore.EmergencyContactPhone,
            patBefore.Allergies, patBefore.ChronicConditions, patBefore.MedicalNotes,
            false, patBefore.RowVersion));
        Assert.Equal(HttpStatusCode.OK, recepTryDeactivate.StatusCode);
        var patAfter = (await recepTryDeactivate.Content.ReadFromJsonAsync<PatientDetailDto>())!;
        Assert.True(patAfter.IsActive);

        // 3. Same patient cannot be double-booked with two different doctors at overlapping times (409 Conflict)
        var doctors = (await recep.GetFromJsonAsync<List<DoctorDto>>("/api/doctors"))!;
        var salma = doctors.First(d => d.FullName.Contains("Salma"));
        var omar = doctors.First(d => d.FullName.Contains("Omar"));

        // Both Salma (09:00-17:00 Cairo) and Omar (12:00-20:00 Cairo) work on future Wednesday at 13:00 Cairo (11:00 UTC)
        var wed = NextWeekday(DateOnly.FromDateTime(DateTime.UtcNow.Date.AddDays(28)), DayOfWeek.Wednesday);
        var sharedSlotUtc = new DateTime(wed.Year, wed.Month, wed.Day, 11, 0, 0, DateTimeKind.Utc);

        var bookSalma = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(1, salma.Id, null, null, sharedSlotUtc, 30, "Salma Visit", null));
        Assert.Equal(HttpStatusCode.Created, bookSalma.StatusCode);

        var bookOmarSamePatientSameTime = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(1, omar.Id, null, null, sharedSlotUtc, 30, "Overlap Patient Visit", null));
        Assert.Equal(HttpStatusCode.Conflict, bookOmarSamePatientSameTime.StatusCode);

        // 4. Deactivated Doctor profile cannot perform clinical actions (403 Forbidden) until reactivated
        var deactivateOmar = await admin.PutAsJsonAsync($"/api/doctors/{omar.Id}", new UpdateDoctorRequest(
            omar.FullName, omar.Specialization, omar.LicenseNumber, omar.Phone, omar.ConsultationFee, omar.ColorHex, false));
        Assert.Equal(HttpStatusCode.OK, deactivateOmar.StatusCode);

        try
        {
            var blockedRecord = await docOmar.PostAsJsonAsync("/api/medical-records", new CreateMedicalRecordRequest(
                1, null, null, "Blocked", null, "Blocked findings", null, false, []));
            Assert.Equal(HttpStatusCode.Forbidden, blockedRecord.StatusCode);

            var blockedChart = await docOmar.PostAsJsonAsync("/api/patients/1/dental-chart/conditions",
                new RecordToothConditionRequest(16, ToothConditionType.Caries, true, false, false, false, false, SeverityLevel.Mild, null, null));
            Assert.Equal(HttpStatusCode.Forbidden, blockedChart.StatusCode);

            var blockedRx = await docOmar.PostAsJsonAsync("/api/prescriptions",
                new CreatePrescriptionRequest(1, null, null, null,
                    [new PrescriptionItemInput("Paracetamol", "500mg", "q8h", 3, null, null)]));
            Assert.Equal(HttpStatusCode.Forbidden, blockedRx.StatusCode);

            var procs = (await docOmar.GetFromJsonAsync<List<ProcedureDto>>("/api/procedures"))!;
            var evalProc = procs.First(p => !p.RequiresTooth);
            var blockedPlan = await docOmar.PostAsJsonAsync("/api/treatment-plans", new CreateTreatmentPlanRequest(
                1, "Blocked Plan", null, TreatmentPlanStatus.Approved,
                [new TreatmentItemInput(evalProc.Id, null, null, null, null, 0m, 1, null)]));
            Assert.Equal(HttpStatusCode.Forbidden, blockedPlan.StatusCode);
        }
        finally
        {
            // Restore Dr. Omar active state for other tests in fixture
            await admin.PutAsJsonAsync($"/api/doctors/{omar.Id}", new UpdateDoctorRequest(
                omar.FullName, omar.Specialization, omar.LicenseNumber, omar.Phone, omar.ConsultationFee, omar.ColorHex, true));
        }
    }

    [Fact]
    public async Task SecurityStamp_RoleDemotionInvalidatesJwt_And_ConcurrentPatientCreationHasNoCodeCollisions()
    {
        var anon = _factory.CreateClient();
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");

        // 1. Create a temporary Admin user, sign in, verify Admin access
        var tempEmail = $"temp.admin.{Guid.NewGuid():N}@dentalclinic.local";
        var createRes = await admin.PostAsJsonAsync("/api/users", new CreateUserRequest(
            tempEmail, "Temp Admin", "TempAdmin@2026!", [ClinicRoles.Admin]));
        Assert.Equal(HttpStatusCode.Created, createRes.StatusCode);
        var tempUser = (await createRes.Content.ReadFromJsonAsync<IdentityUserSummary>())!;

        var loginRes = await anon.PostAsJsonAsync("/api/auth/login", new LoginRequest(tempEmail, "TempAdmin@2026!"));
        Assert.Equal(HttpStatusCode.OK, loginRes.StatusCode);
        var auth = (await loginRes.Content.ReadFromJsonAsync<AuthResponse>())!;

        var tempClient = _factory.CreateClient();
        tempClient.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth.AccessToken);
        Assert.Equal(HttpStatusCode.OK, (await tempClient.GetAsync("/api/users")).StatusCode);

        // Demote temp user from Admin -> Receptionist: existing JWT & refresh token must be invalidated immediately (401)
        var demoteRes = await admin.PutAsJsonAsync($"/api/users/{tempUser.Id}/roles",
            new UpdateUserRolesRequest([ClinicRoles.Receptionist]));
        Assert.Equal(HttpStatusCode.NoContent, demoteRes.StatusCode);

        Assert.Equal(HttpStatusCode.Unauthorized, (await tempClient.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await tempClient.GetAsync("/api/auth/me")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized,
            (await anon.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(auth.RefreshToken))).StatusCode);

        // 2. Concurrent patient registrations must all succeed (201) with distinct PatientCodes (no 500 collision)
        var tasks = Enumerable.Range(1, 3).Select(i => recep.PostAsJsonAsync("/api/patients", new CreatePatientRequest(
            $"Concurrent{i}", "Patient", new DateOnly(1993, 3, i), Gender.Male, $"+20109900112{i}",
            null, null, null, null, null, null, null, "None", null))).ToArray();

        var responses = await Task.WhenAll(tasks);
        Assert.All(responses, r => Assert.Equal(HttpStatusCode.Created, r.StatusCode));

        var createdPatients = new List<PatientDetailDto>();
        foreach (var r in responses)
        {
            createdPatients.Add((await r.Content.ReadFromJsonAsync<PatientDetailDto>())!);
        }

        Assert.Equal(3, createdPatients.Select(p => p.PatientCode).Distinct().Count());
        // ChronicConditions = "None" must NOT falsely trigger HasMedicalAlerts
        Assert.All(createdPatients, p => Assert.False(p.HasMedicalAlerts));
    }

    private static DateOnly NextWeekday(DateOnly start, DayOfWeek target)
    {
        int diff = ((int)target - (int)start.DayOfWeek + 7) % 7;
        return start.AddDays(diff);
    }
}
