using System.Globalization;
using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Extensions.Localization;

namespace DentalClinic.API.Controllers;

public sealed record SetCultureRequest(string Culture);

public sealed record CultureInfoResponse(
    string Culture,
    string UiCulture,
    string Language,
    string Direction,
    string[] SupportedCultures,
    string SampleFormattedDate,
    string SampleFormattedNumber);

[ApiController]
[Route("api/localization")]
public sealed class LocalizationController : ControllerBase
{
    public static readonly string[] SupportedCultures = ["en", "en-US", "ar", "ar-EG"];

    private readonly IStringLocalizer<SharedResource> _localizer;

    public LocalizationController(IStringLocalizer<SharedResource> localizer)
    {
        _localizer = localizer;
    }

    [HttpGet("culture")]
    [AllowAnonymous]
    public ActionResult<CultureInfoResponse> GetCurrentCulture()
    {
        var current = CultureInfo.CurrentCulture;
        var currentUi = CultureInfo.CurrentUICulture;
        var isRtl = currentUi.TextInfo.IsRightToLeft;
        var lang = currentUi.TwoLetterISOLanguageName.Equals("ar", StringComparison.OrdinalIgnoreCase)
            ? "ar"
            : "en";

        var sampleDate = new DateTime(2026, 12, 9, 14, 30, 0, DateTimeKind.Utc);
        return Ok(new CultureInfoResponse(
            Culture: current.Name,
            UiCulture: currentUi.Name,
            Language: lang,
            Direction: isRtl ? "rtl" : "ltr",
            SupportedCultures: SupportedCultures,
            SampleFormattedDate: sampleDate.ToString("f", current),
            SampleFormattedNumber: 12450.50m.ToString("N2", current)));
    }

    [HttpPost("culture")]
    [AllowAnonymous]
    public ActionResult<CultureInfoResponse> SetCulture([FromBody] SetCultureRequest request)
    {
        var requested = request?.Culture?.Trim();
        if (string.IsNullOrWhiteSpace(requested) ||
            !SupportedCultures.Contains(requested, StringComparer.OrdinalIgnoreCase))
        {
            throw new ValidationAppException("culture", _localizer["Error.Detail.UnsupportedCulture"].Value);
        }

        // Normalize short codes to full regional cultures for rich date/number formatting
        var normalized = requested.StartsWith("ar", StringComparison.OrdinalIgnoreCase)
            ? "ar-EG"
            : "en-US";

        var cultureInfo = new CultureInfo(normalized);
        var cookieValue = CookieRequestCultureProvider.MakeCookieValue(
            new RequestCulture(cultureInfo, cultureInfo));

        Response.Cookies.Append(
            CookieRequestCultureProvider.DefaultCookieName,
            cookieValue,
            new CookieOptions
            {
                Expires = DateTimeOffset.UtcNow.AddYears(1),
                IsEssential = true,
                HttpOnly = false,
                SameSite = SameSiteMode.Lax,
                Secure = Request.IsHttps,
                Path = "/"
            });

        var isRtl = cultureInfo.TextInfo.IsRightToLeft;
        var sampleDate = new DateTime(2026, 12, 9, 14, 30, 0, DateTimeKind.Utc);

        return Ok(new CultureInfoResponse(
            Culture: cultureInfo.Name,
            UiCulture: cultureInfo.Name,
            Language: isRtl ? "ar" : "en",
            Direction: isRtl ? "rtl" : "ltr",
            SupportedCultures: SupportedCultures,
            SampleFormattedDate: sampleDate.ToString("f", cultureInfo),
            SampleFormattedNumber: 12450.50m.ToString("N2", cultureInfo)));
    }
}
