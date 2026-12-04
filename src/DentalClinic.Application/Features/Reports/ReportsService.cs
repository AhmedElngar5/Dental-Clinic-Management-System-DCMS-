using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using Microsoft.EntityFrameworkCore;

namespace DentalClinic.Application.Features.Reports;

public sealed record DashboardSummaryDto(
    int? TotalPatients,
    int? NewPatientsThisMonth,
    int TodayTotalAppointments,
    int TodayScheduledCount,
    int TodayConfirmedCount,
    int TodayCheckedInCount,
    int TodayCompletedCount,
    int TodayCancelledCount,
    int TodayNoShowCount,
    decimal? MonthlyBilledRevenue,
    decimal? MonthlyCollectedRevenue,
    decimal? TotalOutstandingBalance);

public sealed record RevenuePointDto(
    string Period,
    decimal BilledAmount,
    decimal CollectedAmount);

public sealed record PaymentMethodBreakdownDto(
    PaymentMethod Method,
    decimal TotalAmount,
    int TransactionCount);

public sealed record RevenueReportDto(
    DateTime FromUtc,
    DateTime ToUtc,
    decimal TotalBilled,
    decimal TotalCollected,
    decimal TotalOutstanding,
    IReadOnlyList<RevenuePointDto> Series,
    IReadOnlyList<PaymentMethodBreakdownDto> ByPaymentMethod);

public sealed record DoctorPerformanceDto(
    int DoctorId,
    string DoctorCode,
    string DoctorName,
    string Specialization,
    int TotalAppointments,
    int CompletedAppointments,
    int CancelledAppointments,
    int NoShowAppointments,
    decimal NoShowRatePercent,
    int CompletedProcedures,
    decimal CompletedTreatmentValue);

public interface IReportsService
{
    Task<DashboardSummaryDto> GetDashboardAsync(CancellationToken ct = default);
    Task<RevenueReportDto> GetRevenueReportAsync(DateTime? fromUtc, DateTime? toUtc, string groupBy = "month", CancellationToken ct = default);
    Task<IReadOnlyList<DoctorPerformanceDto>> GetDoctorPerformanceAsync(DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default);
}

public class ReportsService : IReportsService
{
    private readonly IApplicationDbContext _db;
    private readonly ICurrentUserService _currentUser;
    private readonly IDateTimeProvider _dateTime;

    public ReportsService(IApplicationDbContext db, ICurrentUserService currentUser, IDateTimeProvider dateTime)
    {
        _db = db;
        _currentUser = currentUser;
        _dateTime = dateTime;
    }

    public async Task<DashboardSummaryDto> GetDashboardAsync(CancellationToken ct = default)
    {
        var now = _dateTime.UtcNow;
        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstAsync(ct);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(now, tz);

        var todayStartUtc = TimeZoneInfo.ConvertTimeToUtc(localNow.Date, tz);
        var todayEndUtc = todayStartUtc.AddDays(1);
        var monthStartUtc = TimeZoneInfo.ConvertTimeToUtc(new DateTime(localNow.Year, localNow.Month, 1), tz);

        bool canSeePatients = !_currentUser.IsInRole(ClinicRoles.Accountant) || _currentUser.IsInRole(ClinicRoles.Admin);
        bool canSeeFinancials = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Accountant);
        bool isDoctorOnly = _currentUser.IsInRole(ClinicRoles.Doctor) &&
                            !_currentUser.IsInRole(ClinicRoles.Admin) &&
                            !_currentUser.IsInRole(ClinicRoles.Receptionist);

        int? totalPatients = canSeePatients ? await _db.Patients.CountAsync(p => p.IsActive, ct) : null;
        int? newPatientsMonth = canSeePatients ? await _db.Patients.CountAsync(p => p.CreatedAtUtc >= monthStartUtc, ct) : null;

        var todayApptQuery = _db.Appointments.AsNoTracking()
            .Where(a => a.StartAtUtc >= todayStartUtc && a.StartAtUtc < todayEndUtc);

        if (isDoctorOnly && _currentUser.DoctorId.HasValue)
            todayApptQuery = todayApptQuery.Where(a => a.DoctorId == _currentUser.DoctorId.Value);

        var todayStatuses = await todayApptQuery.Select(a => a.Status).ToListAsync(ct);

        decimal? monthlyBilled = null;
        decimal? monthlyCollected = null;
        decimal? totalOutstanding = null;

        if (canSeeFinancials)
        {
            monthlyBilled = await _db.Invoices.AsNoTracking()
                .Where(i => i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Voided && i.IssuedAtUtc >= monthStartUtc)
                .SumAsync(i => (decimal?)i.TotalAmount, ct) ?? 0m;

            monthlyCollected = await _db.Payments.AsNoTracking()
                .Where(p => p.PaidAtUtc >= monthStartUtc)
                .SumAsync(p => (decimal?)p.Amount, ct) ?? 0m;

            totalOutstanding = await _db.Invoices.AsNoTracking()
                .Where(i => i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
                .SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount), ct) ?? 0m;
        }

        return new DashboardSummaryDto(
            totalPatients,
            newPatientsMonth,
            todayStatuses.Count,
            todayStatuses.Count(s => s == AppointmentStatus.Scheduled),
            todayStatuses.Count(s => s == AppointmentStatus.Confirmed),
            todayStatuses.Count(s => s == AppointmentStatus.CheckedIn),
            todayStatuses.Count(s => s == AppointmentStatus.Completed),
            todayStatuses.Count(s => s == AppointmentStatus.Cancelled),
            todayStatuses.Count(s => s == AppointmentStatus.NoShow),
            monthlyBilled,
            monthlyCollected,
            totalOutstanding);
    }

    public async Task<RevenueReportDto> GetRevenueReportAsync(DateTime? fromUtc, DateTime? toUtc, string groupBy = "month", CancellationToken ct = default)
    {
        var now = _dateTime.UtcNow;
        var start = fromUtc ?? new DateTime(now.Year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = toUtc ?? now;

        var invoices = await _db.Invoices.AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Voided && i.IssuedAtUtc >= start && i.IssuedAtUtc <= end)
            .Select(i => new { IssuedAt = i.IssuedAtUtc ?? i.CreatedAtUtc, i.TotalAmount, i.PaidAmount })
            .ToListAsync(ct);

        var payments = await _db.Payments.AsNoTracking()
            .Where(p => p.PaidAtUtc >= start && p.PaidAtUtc <= end)
            .Select(p => new { p.PaidAtUtc, p.Amount, p.PaymentMethod })
            .ToListAsync(ct);

        string FormatKey(DateTime dt) => groupBy.ToLowerInvariant() switch
        {
            "day" => dt.ToString("yyyy-MM-dd"),
            "year" => dt.ToString("yyyy"),
            _ => dt.ToString("yyyy-MM")
        };

        var billedGroups = invoices.GroupBy(i => FormatKey(i.IssuedAt)).ToDictionary(g => g.Key, g => g.Sum(x => x.TotalAmount));
        var paidGroups = payments.GroupBy(p => FormatKey(p.PaidAtUtc)).ToDictionary(g => g.Key, g => g.Sum(x => x.Amount));

        var allKeys = billedGroups.Keys.Union(paidGroups.Keys).OrderBy(k => k).ToList();
        var series = allKeys.Select(k => new RevenuePointDto(
            k,
            billedGroups.GetValueOrDefault(k, 0m),
            paidGroups.GetValueOrDefault(k, 0m))).ToList();

        var methodBreakdown = payments
            .GroupBy(p => p.PaymentMethod)
            .Select(g => new PaymentMethodBreakdownDto(g.Key, g.Sum(x => x.Amount), g.Count()))
            .OrderByDescending(x => x.TotalAmount)
            .ToList();

        var totalOutstanding = await _db.Invoices.AsNoTracking()
            .Where(i => i.Status == InvoiceStatus.Issued || i.Status == InvoiceStatus.PartiallyPaid)
            .SumAsync(i => (decimal?)(i.TotalAmount - i.PaidAmount), ct) ?? 0m;

        return new RevenueReportDto(
            start,
            end,
            invoices.Sum(i => i.TotalAmount),
            payments.Sum(p => p.Amount),
            totalOutstanding,
            series,
            methodBreakdown);
    }

    public async Task<IReadOnlyList<DoctorPerformanceDto>> GetDoctorPerformanceAsync(DateTime? fromUtc, DateTime? toUtc, CancellationToken ct = default)
    {
        var now = _dateTime.UtcNow;
        var start = fromUtc ?? new DateTime(now.Year, now.Month, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = toUtc ?? now;

        var docsQuery = _db.Doctors.AsNoTracking().Where(d => d.IsActive);
        if (_currentUser.IsInRole(ClinicRoles.Doctor) && !_currentUser.IsInRole(ClinicRoles.Admin) && _currentUser.DoctorId.HasValue)
        {
            docsQuery = docsQuery.Where(d => d.Id == _currentUser.DoctorId.Value);
        }

        var doctors = await docsQuery.OrderBy(d => d.FullName).ToListAsync(ct);
        var docIds = doctors.Select(d => d.Id).ToList();

        var appts = await _db.Appointments.AsNoTracking()
            .Where(a => docIds.Contains(a.DoctorId) && a.StartAtUtc >= start && a.StartAtUtc <= end)
            .Select(a => new { a.DoctorId, a.Status })
            .ToListAsync(ct);

        var items = await _db.TreatmentItems.AsNoTracking()
            .Where(ti => ti.AssignedDoctorId != null && docIds.Contains(ti.AssignedDoctorId.Value) &&
                         ti.Status == TreatmentItemStatus.Completed &&
                         ti.CompletedAtUtc >= start && ti.CompletedAtUtc <= end)
            .Select(ti => new { DoctorId = ti.AssignedDoctorId!.Value, Net = ti.UnitPrice - ti.DiscountAmount })
            .ToListAsync(ct);

        return doctors.Select(d =>
        {
            var docAppts = appts.Where(a => a.DoctorId == d.Id).ToList();
            var docItems = items.Where(i => i.DoctorId == d.Id).ToList();
            int total = docAppts.Count;
            int noShows = docAppts.Count(a => a.Status == AppointmentStatus.NoShow);
            decimal noShowRate = total == 0 ? 0m : Math.Round((decimal)noShows / total * 100m, 2);

            return new DoctorPerformanceDto(
                d.Id,
                d.DoctorCode,
                d.FullName,
                d.Specialization,
                total,
                docAppts.Count(a => a.Status == AppointmentStatus.Completed),
                docAppts.Count(a => a.Status == AppointmentStatus.Cancelled),
                noShows,
                noShowRate,
                docItems.Count,
                docItems.Sum(i => i.Net));
        }).ToList();
    }
}
