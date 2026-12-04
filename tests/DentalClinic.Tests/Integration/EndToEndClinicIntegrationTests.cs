using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Features.Billing;
using DentalClinic.Application.Features.DentalChart;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.MedicalRecords;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Application.Features.Reports;
using DentalClinic.Application.Features.TreatmentPlans;
using DentalClinic.Domain.Enums;

namespace DentalClinic.Tests.Integration;

public class EndToEndClinicIntegrationTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public EndToEndClinicIntegrationTests(ClinicApiFactory factory) => _factory = factory;

    [Fact]
    public async Task Auth_RefreshTokenRotation_DetectsReplayAndRevokesFamily()
    {
        var client = _factory.CreateClient();
        var loginResp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest("admin@dentalclinic.local", "ClinicUser@2026!"));
        Assert.Equal(HttpStatusCode.OK, loginResp.StatusCode);
        var login = (await loginResp.Content.ReadFromJsonAsync<AuthResponse>())!;

        // Valid rotation
        var refreshResp = await client.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(login.RefreshToken));
        Assert.Equal(HttpStatusCode.OK, refreshResp.StatusCode);
        var rotated = (await refreshResp.Content.ReadFromJsonAsync<AuthResponse>())!;
        Assert.NotEqual(login.RefreshToken, rotated.RefreshToken);

        // Replay old token -> 401 and revokes entire family
        var replayResp = await client.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(login.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, replayResp.StatusCode);

        // Even the newly issued token is now revoked
        var afterReplayResp = await client.PostAsJsonAsync("/api/auth/refresh-token", new RefreshTokenRequest(rotated.RefreshToken));
        Assert.Equal(HttpStatusCode.Unauthorized, afterReplayResp.StatusCode);
    }

    [Fact]
    public async Task Rbac_StrictlyIsolatesClinicalAndFinancialBoundaries()
    {
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");

        // Receptionist blocked from clinical records, dental chart, audit logs, payments
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/patients/1/medical-records")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/patients/1/dental-chart")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/clinic/audit-logs")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await recep.GetAsync("/api/payments")).StatusCode);

        // Accountant blocked from clinical modules & appointment creation
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.GetAsync("/api/patients/1/medical-records")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.GetAsync("/api/patients/1/dental-chart")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.GetAsync("/api/patients/1/prescriptions")).StatusCode);

        // Doctor blocked from billing & user admin
        Assert.Equal(HttpStatusCode.Forbidden, (await doc.GetAsync("/api/users")).StatusCode);
        Assert.Equal(HttpStatusCode.Forbidden, (await doc.GetAsync("/api/payments")).StatusCode);
    }

    [Fact]
    public async Task FileUpload_RejectsSpoofedMagicBytes_AndAcceptsValidPng()
    {
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");

        // Spoofed .png with MZ header
        using var badForm = new MultipartFormDataContent();
        var badBytes = new ByteArrayContent([0x4D, 0x5A, 0x90, 0x00, 0x03]); // PE/EXE header disguised as PNG
        badBytes.Headers.ContentType = MediaTypeHeaderValue.Parse("image/png");
        badForm.Add(badBytes, "file", "evil.png");
        badForm.Add(new StringContent(((int)AttachmentCategory.XRay).ToString()), "category");

        var badResp = await doc.PostAsync("/api/patients/1/attachments", badForm);
        Assert.Equal(HttpStatusCode.BadRequest, badResp.StatusCode);

        // Valid PNG magic header
        var pngBytes = new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0x00, 0x00 };
        using var goodForm = new MultipartFormDataContent();
        var goodContent = new ByteArrayContent(pngBytes);
        goodContent.Headers.ContentType = MediaTypeHeaderValue.Parse("image/png");
        goodForm.Add(goodContent, "file", "../../xray-36.png");
        goodForm.Add(new StringContent(((int)AttachmentCategory.XRay).ToString()), "category");

        var goodResp = await doc.PostAsync("/api/patients/1/attachments", goodForm);
        Assert.Equal(HttpStatusCode.Created, goodResp.StatusCode);
        var uploaded = (await goodResp.Content.ReadFromJsonAsync<PatientAttachmentDto>())!;
        Assert.Equal("xray-36.png", uploaded.OriginalFileName); // traversal stripped

        // Receptionist cannot download clinical X-Ray
        var recepDl = await recep.GetAsync($"/api/patients/1/attachments/{uploaded.Id}/download");
        Assert.Equal(HttpStatusCode.Forbidden, recepDl.StatusCode);

        // Doctor can download with nosniff header
        var docDl = await doc.GetAsync($"/api/patients/1/attachments/{uploaded.Id}/download");
        Assert.Equal(HttpStatusCode.OK, docDl.StatusCode);
        Assert.Contains("nosniff", docDl.Headers.GetValues("X-Content-Type-Options"));
    }

    [Fact]
    public async Task Appointments_ConcurrentDoubleBooking_AllowsOnlyOne()
    {
        var recep1 = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var recep2 = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");

        var doctors = await recep1.GetFromJsonAsync<List<DoctorDto>>("/api/doctors");
        var doc1 = doctors!.First(d => d.FullName.Contains("Salma"));

        // Pick next Monday at 10:00 Cairo (08:00 UTC in winter) inside Dr. Salma's 09:00-17:00 schedule
        var nextMonday = NextWeekday(DateTime.UtcNow.Date.AddDays(2), DayOfWeek.Monday);
        var slotUtc = new DateTime(nextMonday.Year, nextMonday.Month, nextMonday.Day, 8, 0, 0, DateTimeKind.Utc);

        var req = new CreateAppointmentRequest(1, doc1.Id, null, null, slotUtc, 30, "Consultation", "Concurrent test");

        var t1 = recep1.PostAsJsonAsync("/api/appointments", req);
        var t2 = recep2.PostAsJsonAsync("/api/appointments", req);
        var responses = await Task.WhenAll(t1, t2);

        var statuses = responses.Select(r => r.StatusCode).OrderBy(s => (int)s).ToArray();
        Assert.Equal([HttpStatusCode.Created, HttpStatusCode.Conflict], statuses);
    }

    [Fact]
    public async Task ClosedLoop_ClinicalOdontogramTreatmentBillingAndReports_WorkEndToEnd()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");

        // 1. Register patient
        var patResp = await recep.PostAsJsonAsync("/api/patients", new CreatePatientRequest(
            "Sara", "Nabil", new DateOnly(1995, 5, 10), Gender.Female, "+201098765432",
            null, "sara.nabil@example.com", null, "Nasr City", null, null, "Latex", null, null));
        Assert.Equal(HttpStatusCode.Created, patResp.StatusCode);
        var patient = (await patResp.Content.ReadFromJsonAsync<PatientDetailDto>())!;

        // 2. Book & check in appointment
        var doctors = (await recep.GetFromJsonAsync<List<DoctorDto>>("/api/doctors"))!;
        var doctor = doctors.First(d => d.FullName.Contains("Salma"));
        var nextWed = NextWeekday(DateTime.UtcNow.Date.AddDays(2), DayOfWeek.Wednesday);
        var apptStart = new DateTime(nextWed.Year, nextWed.Month, nextWed.Day, 9, 0, 0, DateTimeKind.Utc);

        var apptResp = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(patient.Id, doctor.Id, null, null, apptStart, 30, "Checkup", null));
        Assert.Equal(HttpStatusCode.Created, apptResp.StatusCode);
        var rawApptJson = await apptResp.Content.ReadAsStringAsync();
        Assert.Contains("Z\"", rawApptJson);
        var appt = System.Text.Json.JsonSerializer.Deserialize<AppointmentDto>(rawApptJson, new System.Text.Json.JsonSerializerOptions(System.Text.Json.JsonSerializerDefaults.Web))!;
        Assert.Equal(DateTimeKind.Utc, appt.StartAtUtc.Kind);

        var checkInResp = await recep.PatchAsJsonAsync($"/api/appointments/{appt.Id}/status",
            new UpdateAppointmentStatusRequest(AppointmentStatus.CheckedIn, null));
        Assert.Equal(HttpStatusCode.OK, checkInResp.StatusCode);

        // 3. Doctor records finalized medical record + verifies immutability + addendum
        var mrResp = await doc.PostAsJsonAsync("/api/medical-records", new CreateMedicalRecordRequest(
            patient.Id, appt.Id, null, "Pain on lower left molar", null, "Deep MO carious lesion on tooth 36",
            "Recommend composite restoration", true,
            [new DiagnosisInput(36, "MO", "K02.1", "Dentinal caries on #36 MO", SeverityLevel.Moderate)]));
        Assert.Equal(HttpStatusCode.Created, mrResp.StatusCode);
        var mr = (await mrResp.Content.ReadFromJsonAsync<MedicalRecordDto>())!;
        Assert.Equal(MedicalRecordStatus.Finalized, mr.Status);

        var mutateFinalized = await doc.PutAsJsonAsync($"/api/medical-records/{mr.Id}",
            new UpdateMedicalRecordDraftRequest("Changed", null, "Changed", null, true, [], mr.RowVersion));
        Assert.Equal(HttpStatusCode.Conflict, mutateFinalized.StatusCode);

        var addendumResp = await doc.PostAsJsonAsync($"/api/medical-records/{mr.Id}/addenda",
            new CreateAddendumRequest("Patient advised on cold sensitivity."));
        Assert.Equal(HttpStatusCode.OK, addendumResp.StatusCode);

        // 4. Odontogram: record Caries on #36 MO -> verify timeline -> supersede with Filled
        var cond1 = await doc.PostAsJsonAsync($"/api/patients/{patient.Id}/dental-chart/conditions",
            new RecordToothConditionRequest(36, ToothConditionType.Caries, true, false, true, false, false, SeverityLevel.Moderate, mr.Id, "Baseline caries"));
        Assert.Equal(HttpStatusCode.OK, cond1.StatusCode);
        var t1Timestamp = DateTime.UtcNow;

        await Task.Delay(50);

        var cond2 = await doc.PostAsJsonAsync($"/api/patients/{patient.Id}/dental-chart/conditions",
            new RecordToothConditionRequest(36, ToothConditionType.Filled, true, false, true, false, false, null, mr.Id, "Composite placed"));
        Assert.Equal(HttpStatusCode.OK, cond2.StatusCode);

        var toothHistory = await doc.GetFromJsonAsync<ToothHistoryDto>($"/api/patients/{patient.Id}/dental-chart/teeth/36/history");
        Assert.Equal(2, toothHistory!.ConditionTimeline.Count);
        Assert.True(toothHistory.ConditionTimeline[0].IsCurrent);
        Assert.False(toothHistory.ConditionTimeline[1].IsCurrent);

        // Historical snapshot before second condition shows Caries
        var pastChart = await doc.GetFromJsonAsync<PatientDentalChartDto>(
            $"/api/patients/{patient.Id}/dental-chart?asOfUtc={Uri.EscapeDataString(t1Timestamp.ToString("O"))}");
        var tooth36Past = pastChart!.Teeth.First(t => t.Tooth.ToothNumber == 36);
        Assert.Single(tooth36Past.ActiveConditions);
        Assert.Equal(ToothConditionType.Caries, tooth36Past.ActiveConditions[0].ConditionType);

        // 5. Treatment Plan with snapshotted price
        var procs = await doc.GetFromJsonAsync<List<ProcedureDto>>("/api/procedures");
        var comp2Proc = procs!.First(p => p.Code == "D2392");
        decimal originalPrice = comp2Proc.DefaultPrice;

        var planResp = await doc.PostAsJsonAsync("/api/treatment-plans", new CreateTreatmentPlanRequest(
            patient.Id, "Restorative Plan", null, TreatmentPlanStatus.Approved,
            [new TreatmentItemInput(comp2Proc.Id, doctor.Id, 36, "MO", null, 0m, 1, null)]));
        Assert.Equal(HttpStatusCode.Created, planResp.StatusCode);
        var plan = (await planResp.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        Assert.Equal(originalPrice, plan.TotalEstimatedAmount);

        // Change catalog price; existing plan price snapshot stays unchanged
        await admin.PutAsJsonAsync($"/api/procedures/{comp2Proc.Id}", new UpsertProcedureRequest(
            comp2Proc.Code, comp2Proc.Name, comp2Proc.Category, comp2Proc.DefaultDurationMinutes, originalPrice + 500m,
            comp2Proc.RequiresTooth, comp2Proc.RequiresSurface, true));

        var planReloaded = await doc.GetFromJsonAsync<TreatmentPlanDto>($"/api/treatment-plans/{plan.Id}");
        Assert.Equal(originalPrice, planReloaded!.TotalEstimatedAmount);

        // Mark item completed -> plan auto-completes
        var itemId = plan.Items[0].Id;
        var itemDone = await doc.PatchAsJsonAsync($"/api/treatment-plans/{plan.Id}/items/{itemId}/status",
            new UpdateTreatmentItemStatusRequest(TreatmentItemStatus.Completed, "Done"));
        var updatedPlan = (await itemDone.Content.ReadFromJsonAsync<TreatmentPlanDto>())!;
        Assert.Equal(TreatmentPlanStatus.Completed, updatedPlan.Status);
        Assert.Equal(100m, updatedPlan.CompletionPercentage);

        // 6. Accountant invoices item, double-billing fails with 409, partial + full payment succeeds
        var invResp = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            patient.Id, plan.Id, [itemId], null, 0m, false, true, null, "Visit billing"));
        Assert.Equal(HttpStatusCode.Created, invResp.StatusCode);
        var inv = (await invResp.Content.ReadFromJsonAsync<InvoiceDto>())!;
        Assert.Equal(originalPrice, inv.TotalAmount);

        // Double-billing guard -> 409 Conflict
        var dupInvResp = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            patient.Id, plan.Id, [itemId], null, 0m, false, true, null, "Duplicate"));
        Assert.Equal(HttpStatusCode.Conflict, dupInvResp.StatusCode);

        // Overpayment rejected
        var overPay = await acct.PostAsJsonAsync("/api/payments", new CreatePaymentRequest(
            inv.Id, originalPrice + 100m, PaymentMethod.Cash, null, null));
        Assert.Equal(HttpStatusCode.UnprocessableEntity, overPay.StatusCode);

        // Partial then final payment
        var pay1 = await acct.PostAsJsonAsync("/api/payments", new CreatePaymentRequest(inv.Id, 600m, PaymentMethod.Cash, "RCP-1", null));
        Assert.Equal(HttpStatusCode.OK, pay1.StatusCode);

        var pay2 = await acct.PostAsJsonAsync("/api/payments", new CreatePaymentRequest(inv.Id, originalPrice - 600m, PaymentMethod.CreditCard, "TXN-2", null));
        Assert.Equal(HttpStatusCode.OK, pay2.StatusCode);

        var paidInv = await acct.GetFromJsonAsync<InvoiceDto>($"/api/invoices/{inv.Id}");
        Assert.Equal(InvoiceStatus.Paid, paidInv!.Status);
        Assert.Equal(0m, paidInv.BalanceDue);

        // 7. Reports & Dashboard role masking
        var recepDash = await recep.GetFromJsonAsync<DashboardSummaryDto>("/api/reports/dashboard");
        Assert.Null(recepDash!.MonthlyCollectedRevenue); // Receptionist cannot see revenue

        var adminDash = await admin.GetFromJsonAsync<DashboardSummaryDto>("/api/reports/dashboard");
        Assert.NotNull(adminDash!.MonthlyCollectedRevenue);
        Assert.True(adminDash.MonthlyCollectedRevenue >= originalPrice);
    }

    [Fact]
    public async Task ExtendedFlows_RescheduleEditDraftReversePaymentAndYearlyReport_WorkCleanly()
    {
        var admin = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");
        var recep = await _factory.CreateAuthenticatedClientAsync("reception@dentalclinic.local");
        var doc = await _factory.CreateAuthenticatedClientAsync("dr.salma@dentalclinic.local");
        var acct = await _factory.CreateAuthenticatedClientAsync("accountant@dentalclinic.local");

        // Edit patient demographics
        var pat = (await recep.GetFromJsonAsync<PatientDetailDto>("/api/patients/1"))!;
        var updPatResp = await recep.PutAsJsonAsync("/api/patients/1", new UpdatePatientRequest(
            pat.FirstName, pat.LastName, pat.DateOfBirth, pat.Gender, "+201200001111",
            null, pat.Email, pat.NationalId, "Maadi Degla", null, null, "IgnoredByRecep", null, null, true, pat.RowVersion));
        Assert.Equal(HttpStatusCode.OK, updPatResp.StatusCode);
        var updatedPat = (await updPatResp.Content.ReadFromJsonAsync<PatientDetailDto>())!;
        Assert.Equal("Penicillin", updatedPat.Allergies); // Receptionist cannot overwrite Allergies

        // Reschedule appointment
        var doctors = (await recep.GetFromJsonAsync<List<DoctorDto>>("/api/doctors"))!;
        var salma = doctors.First(d => d.FullName.Contains("Salma"));
        var nextThu = NextWeekday(DateTime.UtcNow.Date.AddDays(2), DayOfWeek.Thursday);
        var slot1 = new DateTime(nextThu.Year, nextThu.Month, nextThu.Day, 10, 0, 0, DateTimeKind.Utc);
        var slot2 = new DateTime(nextThu.Year, nextThu.Month, nextThu.Day, 11, 0, 0, DateTimeKind.Utc);

        var apptResp = await recep.PostAsJsonAsync("/api/appointments",
            new CreateAppointmentRequest(1, salma.Id, null, null, slot1, 30, "FollowUp", null));
        Assert.Equal(HttpStatusCode.Created, apptResp.StatusCode);
        var appt = (await apptResp.Content.ReadFromJsonAsync<AppointmentDto>())!;

        var reschedResp = await recep.PutAsJsonAsync($"/api/appointments/{appt.Id}",
            new UpdateAppointmentRequest(salma.Id, null, slot2, 45, "Crown Prep", "Moved +1h", appt.RowVersion));
        Assert.Equal(HttpStatusCode.OK, reschedResp.StatusCode);
        var moved = (await reschedResp.Content.ReadFromJsonAsync<AppointmentDto>())!;
        Assert.Equal(45, moved.DurationMinutes);

        // Accountant blocked from doctor time-off endpoint
        Assert.Equal(HttpStatusCode.Forbidden, (await acct.GetAsync($"/api/doctors/{salma.Id}/time-off")).StatusCode);

        // Draft Medical Record -> Update Draft -> Finalize
        var draftResp = await doc.PostAsJsonAsync("/api/medical-records", new CreateMedicalRecordRequest(
            1, null, null, "Initial draft complaint", null, "Examining", null, false, []));
        Assert.Equal(HttpStatusCode.Created, draftResp.StatusCode);
        var draft = (await draftResp.Content.ReadFromJsonAsync<MedicalRecordDto>())!;
        Assert.Equal(MedicalRecordStatus.Draft, draft.Status);

        var editDraftResp = await doc.PutAsJsonAsync($"/api/medical-records/{draft.Id}",
            new UpdateMedicalRecordDraftRequest("Updated complaint", null, "Detailed findings", "Note", false, [], draft.RowVersion));
        Assert.Equal(HttpStatusCode.OK, editDraftResp.StatusCode);

        var finalizeResp = await doc.PostAsync($"/api/medical-records/{draft.Id}/finalize", null);
        Assert.Equal(HttpStatusCode.OK, finalizeResp.StatusCode);

        // Invoice + Payment + Reversal + Yearly Report
        var invResp = await acct.PostAsJsonAsync("/api/invoices", new CreateInvoiceRequest(
            1, null, null, [new CustomInvoiceLineInput(null, "Consultation", 1, 500m)], 0m, false, true, null, null));
        Assert.Equal(HttpStatusCode.Created, invResp.StatusCode);
        var inv = (await invResp.Content.ReadFromJsonAsync<InvoiceDto>())!;

        var payResp = await acct.PostAsJsonAsync("/api/payments", new CreatePaymentRequest(inv.Id, 500m, PaymentMethod.Cash, "CASH-1", null));
        var pay = (await payResp.Content.ReadFromJsonAsync<PaymentDto>())!;

        var revResp = await acct.PostAsJsonAsync($"/api/payments/{pay.Id}/reverse", new ReversePaymentRequest("Wrong amount"));
        Assert.Equal(HttpStatusCode.OK, revResp.StatusCode);

        var invAfterRev = await acct.GetFromJsonAsync<InvoiceDto>($"/api/invoices/{inv.Id}");
        Assert.Equal(InvoiceStatus.Issued, invAfterRev!.Status);
        Assert.Equal(500m, invAfterRev.BalanceDue);

        var yearly = await admin.GetFromJsonAsync<RevenueReportDto>("/api/reports/revenue?groupBy=year");
        Assert.NotNull(yearly);
        Assert.NotEmpty(yearly!.Series);
    }

    private static DateTime NextWeekday(DateTime start, DayOfWeek target)
    {
        int diff = ((int)target - (int)start.DayOfWeek + 7) % 7;
        return start.AddDays(diff);
    }
}
