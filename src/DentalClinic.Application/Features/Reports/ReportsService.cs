using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using DentalClinic.Domain.Exceptions;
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
    decimal? TotalOutstandingBalance,
    int TodayRejectedCount = 0);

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
        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(now, tz);

        var todayLocal = DateTime.SpecifyKind(localNow.Date, DateTimeKind.Unspecified);
        if (tz.IsInvalidTime(todayLocal)) todayLocal = todayLocal.AddHours(1);
        var tomorrowLocal = DateTime.SpecifyKind(localNow.Date.AddDays(1), DateTimeKind.Unspecified);
        if (tz.IsInvalidTime(tomorrowLocal)) tomorrowLocal = tomorrowLocal.AddHours(1);

        var todayStartUtc = TimeZoneInfo.ConvertTimeToUtc(todayLocal, tz);
        var todayEndUtc = TimeZoneInfo.ConvertTimeToUtc(tomorrowLocal, tz);
        var monthLocal = DateTime.SpecifyKind(new DateTime(localNow.Year, localNow.Month, 1), DateTimeKind.Unspecified);
        if (tz.IsInvalidTime(monthLocal)) monthLocal = monthLocal.AddHours(1);
        var monthStartUtc = TimeZoneInfo.ConvertTimeToUtc(monthLocal, tz);

        bool canSeePatients = !_currentUser.IsInRole(ClinicRoles.Accountant) || _currentUser.IsInRole(ClinicRoles.Admin);
        bool canSeeFinancials = _currentUser.IsInRole(ClinicRoles.Admin) || _currentUser.IsInRole(ClinicRoles.Accountant);
        bool isDoctorOnly = _currentUser.IsInRole(ClinicRoles.Doctor) &&
                            !_currentUser.IsInRole(ClinicRoles.Admin) &&
                            !_currentUser.IsInRole(ClinicRoles.Receptionist);

        int? totalPatients = canSeePatients ? await _db.Patients.CountAsync(p => p.IsActive, ct) : null;
        int? newPatientsMonth = canSeePatients ? await _db.Patients.CountAsync(p => p.IsActive && p.CreatedAtUtc >= monthStartUtc, ct) : null;

        var todayApptQuery = _db.Appointments.AsNoTracking()
            .Where(a => a.StartAtUtc >= todayStartUtc && a.StartAtUtc < todayEndUtc);

        if (isDoctorOnly)
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            todayApptQuery = todayApptQuery.Where(a => a.DoctorId == ownDoctorId);
        }

        // Aggregate status counts in SQL rather than materializing every row
        var statusCounts = await todayApptQuery
            .GroupBy(a => a.Status)
            .Select(g => new { Status = g.Key, Count = g.Count() })
            .ToDictionaryAsync(x => x.Status, x => x.Count, ct);

        int totalToday = statusCounts.Values.Sum();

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
            totalToday,
            statusCounts.GetValueOrDefault(AppointmentStatus.Scheduled),
            statusCounts.GetValueOrDefault(AppointmentStatus.Confirmed),
            statusCounts.GetValueOrDefault(AppointmentStatus.CheckedIn),
            statusCounts.GetValueOrDefault(AppointmentStatus.Completed),
            statusCounts.GetValueOrDefault(AppointmentStatus.Cancelled),
            statusCounts.GetValueOrDefault(AppointmentStatus.NoShow),
            monthlyBilled,
            monthlyCollected,
            totalOutstanding,
            statusCounts.GetValueOrDefault(AppointmentStatus.Rejected));
    }

    public async Task<RevenueReportDto> GetRevenueReportAsync(DateTime? fromUtc, DateTime? toUtc, string groupBy = "month", CancellationToken ct = default)
    {
        var normalizedGroupBy = string.IsNullOrWhiteSpace(groupBy) ? "month" : groupBy.Trim().ToLowerInvariant();
        if (normalizedGroupBy is not ("day" or "month" or "year"))
            throw new ValidationAppException("groupBy", "Allowed groupBy values are: day, month, year.");

        var now = _dateTime.UtcNow;
        var start = fromUtc.HasValue ? NormalizeUtc(fromUtc.Value) : new DateTime(now.Year, 1, 1, 0, 0, 0, DateTimeKind.Utc);
        var end = toUtc.HasValue ? NormalizeUtc(toUtc.Value) : now;

        if (start > end)
            throw new ValidationAppException("fromUtc", "Start date must be on or before end date.");
        if ((end - start).TotalDays > 1830)
            throw new ValidationAppException("toUtc", "Report date range cannot exceed 5 years (1830 days).");

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);

        var invoices = await _db.Invoices.AsNoTracking()
            .Where(i => i.Status != InvoiceStatus.Draft && i.Status != InvoiceStatus.Voided && i.IssuedAtUtc >= start && i.IssuedAtUtc <= end)
            .Select(i => new { IssuedAt = i.IssuedAtUtc ?? i.CreatedAtUtc, i.TotalAmount, i.PaidAmount })
            .ToListAsync(ct);

        var payments = await _db.Payments.AsNoTracking()
            .Where(p => p.PaidAtUtc >= start && p.PaidAtUtc <= end)
            .Select(p => new { p.PaidAtUtc, p.Amount, p.PaymentMethod })
            .ToListAsync(ct);

        string FormatKey(DateTime utcDt)
        {
            var localDt = TimeZoneInfo.ConvertTimeFromUtc(DateTime.SpecifyKind(utcDt, DateTimeKind.Utc), tz);
            return normalizedGroupBy switch
            {
                "day" => localDt.ToString("yyyy-MM-dd"),
                "year" => localDt.ToString("yyyy"),
                _ => localDt.ToString("yyyy-MM")
            };
        }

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
        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct)
            ?? throw new NotFoundException("ClinicSettings", 1);
        var tz = TimeZoneInfo.FindSystemTimeZoneById(settings.TimeZoneId);
        var localNow = TimeZoneInfo.ConvertTimeFromUtc(now, tz);
        var defaultMonthLocal = DateTime.SpecifyKind(new DateTime(localNow.Year, localNow.Month, 1), DateTimeKind.Unspecified);
        if (tz.IsInvalidTime(defaultMonthLocal)) defaultMonthLocal = defaultMonthLocal.AddHours(1);

        var start = fromUtc.HasValue ? NormalizeUtc(fromUtc.Value) : TimeZoneInfo.ConvertTimeToUtc(defaultMonthLocal, tz);
        var end = toUtc.HasValue ? NormalizeUtc(toUtc.Value) : now;

        if (start > end)
            throw new ValidationAppException("fromUtc", "Start date must be on or before end date.");
        if ((end - start).TotalDays > 1830)
            throw new ValidationAppException("toUtc", "Report date range cannot exceed 5 years (1830 days).");

        var docsQuery = _db.Doctors.AsNoTracking().Where(d => d.IsActive);
        if (_currentUser.IsInRole(ClinicRoles.Doctor) && !_currentUser.IsInRole(ClinicRoles.Admin))
        {
            var ownDoctorId = _currentUser.DoctorId
                ?? throw new ForbiddenException("Your account is not linked to an active doctor profile.");
            docsQuery = docsQuery.Where(d => d.Id == ownDoctorId);
        }

        var doctors = await docsQuery.OrderBy(d => d.FullName).ToListAsync(ct);
        var docIds = doctors.Select(d => d.Id).ToList();

        var apptAgg = await _db.Appointments.AsNoTracking()
            .Where(a => docIds.Contains(a.DoctorId) && a.StartAtUtc >= start && a.StartAtUtc <= end)
            .GroupBy(a => a.DoctorId)
            .Select(g => new
            {
                DoctorId = g.Key,
                Total = g.Count(),
                Completed = g.Count(a => a.Status == AppointmentStatus.Completed),
                Cancelled = g.Count(a => a.Status == AppointmentStatus.Cancelled),
                NoShow = g.Count(a => a.Status == AppointmentStatus.NoShow)
            })
            .ToDictionaryAsync(x => x.DoctorId, ct);

        var itemAgg = await _db.TreatmentItems.AsNoTracking()
            .Where(ti => ti.AssignedDoctorId != null && docIds.Contains(ti.AssignedDoctorId.Value) &&
                         ti.Status == TreatmentItemStatus.Completed &&
                         ti.CompletedAtUtc >= start && ti.CompletedAtUtc <= end)
            .GroupBy(ti => ti.AssignedDoctorId!.Value)
            .Select(g => new
            {
                DoctorId = g.Key,
                Count = g.Count(),
                Value = g.Sum(ti => ti.UnitPrice > ti.DiscountAmount ? ti.UnitPrice - ti.DiscountAmount : 0m)
            })
            .ToDictionaryAsync(x => x.DoctorId, ct);

        return doctors.Select(d =>
        {
            apptAgg.TryGetValue(d.Id, out var aStats);
            itemAgg.TryGetValue(d.Id, out var iStats);
            int total = aStats?.Total ?? 0;
            int noShows = aStats?.NoShow ?? 0;
            decimal noShowRate = total == 0 ? 0m : Math.Round((decimal)noShows / total * 100m, 2);

            return new DoctorPerformanceDto(
                d.Id,
                d.DoctorCode,
                d.FullName,
                d.Specialization,
                total,
                aStats?.Completed ?? 0,
                aStats?.Cancelled ?? 0,
                noShows,
                noShowRate,
                iStats?.Count ?? 0,
                iStats?.Value ?? 0m);
        }).ToList();
    }

    private static DateTime NormalizeUtc(DateTime value) =>
        value.Kind switch
        {
            DateTimeKind.Utc => value,
            DateTimeKind.Local => value.ToUniversalTime(),
            _ => DateTime.SpecifyKind(value, DateTimeKind.Utc)
        };
}
