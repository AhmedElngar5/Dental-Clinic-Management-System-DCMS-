using System.Text;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Caching.Memory;

namespace DentalClinic.Application.Features.SmartAssistant;

/// <summary>
/// Lightweight cached knowledge retrieval layer over approved MediCare clinic data
/// (ClinicSettings, active dental specialties, active dental procedures, booking policies,
/// and verified bilingual FAQs) — zero external search grounding or vector DB overhead.
/// </summary>
public sealed class DentalKnowledgeBase : IDentalKnowledgeBase
{
    private const string CacheKey = "dcms_assistant_knowledge_snapshot";
    private readonly IApplicationDbContext _db;
    private readonly IMemoryCache _cache;
    private readonly IDateTimeProvider _dateTime;

    public DentalKnowledgeBase(IApplicationDbContext db, IMemoryCache cache, IDateTimeProvider dateTime)
    {
        _db = db;
        _cache = cache;
        _dateTime = dateTime;
    }

    public async Task<ClinicKnowledgeSnapshot> GetSnapshotAsync(CancellationToken ct = default)
    {
        if (_cache.TryGetValue<ClinicKnowledgeSnapshot>(CacheKey, out var cached) && cached is not null)
        {
            return cached;
        }

        var settings = await _db.ClinicSettings.AsNoTracking().OrderBy(c => c.Id).FirstOrDefaultAsync(ct);

        var activeSpecialties = await _db.Doctors.AsNoTracking()
            .Where(d => d.IsActive)
            .Select(d => d.Specialization)
            .Distinct()
            .OrderBy(s => s)
            .ToListAsync(ct);

        var activeProcedures = await _db.Procedures.AsNoTracking()
            .Where(p => p.IsActive)
            .OrderBy(p => p.Category)
            .ThenBy(p => p.Name)
            .Select(p => p.Name)
            .Take(100)
            .ToListAsync(ct);

        var snapshot = new ClinicKnowledgeSnapshot(
            ClinicName: settings?.ClinicName ?? "MediCare Dental Clinic",
            ClinicPhone: settings?.Phone ?? string.Empty,
            ClinicAddress: settings?.Address ?? string.Empty,
            TimeZoneId: settings?.TimeZoneId ?? "Africa/Cairo",
            CurrencyCode: settings?.CurrencyCode ?? "EGP",
            DefaultSlotMinutes: settings?.DefaultSlotMinutes ?? 30,
            ActiveSpecialties: activeSpecialties,
            ActiveProcedureNames: activeProcedures,
            LoadedAtUtc: _dateTime.UtcNow);

        _cache.Set(CacheKey, snapshot, new MemoryCacheEntryOptions
        {
            AbsoluteExpirationRelativeToNow = TimeSpan.FromMinutes(5),
            Size = 1
        });
        return snapshot;
    }

    public void Invalidate() => _cache.Remove(CacheKey);

    public string BuildApprovedKnowledgeContext(ClinicKnowledgeSnapshot snapshot, string language)
    {
        var sb = new StringBuilder();
        sb.AppendLine($"Clinic Name: {snapshot.ClinicName}");
        if (!string.IsNullOrWhiteSpace(snapshot.ClinicAddress))
            sb.AppendLine($"Clinic Address: {snapshot.ClinicAddress}");
        if (!string.IsNullOrWhiteSpace(snapshot.ClinicPhone))
            sb.AppendLine($"Clinic Phone: {snapshot.ClinicPhone}");
        sb.AppendLine($"Clinic Timezone: {snapshot.TimeZoneId} | Currency: {snapshot.CurrencyCode} | Default Appointment Duration: {snapshot.DefaultSlotMinutes} minutes");
        sb.AppendLine($"Active Dental Specialties in DB: {(snapshot.ActiveSpecialties.Count > 0 ? string.Join(", ", snapshot.ActiveSpecialties) : string.Join(", ", DentalDomainCatalog.Specialties))}");
        sb.AppendLine($"Dental Services Offered: {string.Join(", ", DentalDomainCatalog.Services)}");
        if (snapshot.ActiveProcedureNames.Count > 0)
            sb.AppendLine($"Registered Clinical Procedures: {string.Join(", ", snapshot.ActiveProcedureNames)}");

        sb.AppendLine("Approved Booking & Clinic Policies:");
        sb.AppendLine("- Patients can self-register on /register, browse active dentists on /find-dentist, and book or manage appointments.");
        sb.AppendLine("- Appointments must be in the future, within the dentist's working hours, and free of overlaps.");
        sb.AppendLine("- New bookings start as 'Scheduled' and await dentist confirmation ('Confirmed') or rejection ('Rejected').");
        sb.AppendLine("- Patients can reschedule or cancel their own Scheduled/Confirmed appointments from 'My Appointments', immediately releasing the slot.");
        sb.AppendLine("- Patients can view their own read-only ISO 3950 Dental Chart, Dental Visit Records, Treatment Plans, and Prescriptions under 'My Dental Records'.");
        sb.AppendLine($"Preferred Response Language: {(language == "ar" ? "Arabic (Egyptian Arabic natural tone for conversational replies, clear Arabic for dental terms)" : "English")}");
        return sb.ToString();
    }

    public string? TryMatchApprovedFaq(string normalizedMessage, ClinicKnowledgeSnapshot snapshot, string language)
    {
        var isAr = language == "ar";

        // Clinic location / phone / contact FAQ
        if (ContainsAny(normalizedMessage, "address", "location", "where", "phone", "contact", "عنوان", "فين", "مكان", "تليفون", "رقم العيادة", "تواصل"))
        {
            return isAr
                ? $"عيادة {snapshot.ClinicName} — العنوان: {snapshot.ClinicAddress}، رقم التواصل: {snapshot.ClinicPhone}. تقدر كمان تحجز موعدك مباشرة من هنا أو من صفحة «اختر طبيب أسنان»."
                : $"{snapshot.ClinicName} is located at {snapshot.ClinicAddress}. Phone: {snapshot.ClinicPhone}. You can also book directly here or on the Find a Dentist page.";
        }

        // Dental specialties / services FAQ
        if (ContainsAny(normalizedMessage, "services", "specialties", "what do you offer", "procedures", "خدمات", "تخصصات", "بتعملوا ايه", "بتعالجوا"))
        {
            var specs = snapshot.ActiveSpecialties.Count > 0
                ? string.Join("، ", snapshot.ActiveSpecialties)
                : string.Join("، ", DentalDomainCatalog.Specialties);
            var enSpecs = snapshot.ActiveSpecialties.Count > 0
                ? string.Join(", ", snapshot.ActiveSpecialties)
                : string.Join(", ", DentalDomainCatalog.Specialties);
            return isAr
                ? $"عيادة {snapshot.ClinicName} متخصصة بالكامل في طب الأسنان، والتخصصات النشطة حالياً لدينا: {specs}. ونقدم خدمات مثل: فحص الأسنان، تنظيف الجير، الحشو، علاج الجذور، الخلع، التيجان والجسور، التقويم، زراعة الأسنان، وتبييض الأسنان. تحب أبحث لك عن دكتور في تخصص معين؟"
                : $"{snapshot.ClinicName} is dedicated exclusively to dentistry. Active specialties currently available: {enSpecs}. Services include dental examination, teeth cleaning, fillings, root canal treatment, extractions, crowns/bridges, orthodontics, implants, and whitening. Would you like me to search for a dentist?";
        }

        // Cancellation / rescheduling policy FAQ
        if (ContainsAny(normalizedMessage, "cancel policy", "how to cancel", "reschedule policy", "إلغاء", "الغاء", "تعديل الموعد", "تأجيل"))
        {
            return isAr
                ? "يمكنك إعادة جدولة أو إلغاء أي موعد بحالة «مجدول» أو «مؤكد» مباشرة من صفحة «مواعيدي السنية» مع كتابة السبب، ويتم تحرير الخانة الزمنية فوراً."
                : "You can reschedule or cancel any Scheduled or Confirmed appointment directly from your 'My Appointments' dashboard with a reason, and the time slot is released immediately.";
        }

        // Registration / account help FAQ
        if (ContainsAny(normalizedMessage, "how to register", "create account", "sign up", "اسجل", "أعمل حساب", "حساب جديد", "تسجيل مريض"))
        {
            return isAr
                ? "يمكن لأي مريض جديد إنشاء حساب مجاناً من صفحة تسجيل المرضى (/register) بالاسم والبريد الإلكتروني ورقم الهاتف وكلمة المرور، وبعدها تقدر تختار طبيب الأسنان وتحجز موعدك مباشرة."
                : "New dental patients can self-register at /register using their full name, email, phone number, and password — then browse active dentists and book live available slots right away.";
        }

        return null;
    }

    private static bool ContainsAny(string text, params string[] terms) =>
        terms.Any(t => text.Contains(t, StringComparison.OrdinalIgnoreCase));
}
