using System.Net;
using System.Net.Http.Headers;
using System.Net.Http.Json;
using System.Text.Json;
using DentalClinic.API.Controllers;
using DentalClinic.Application.Features.Auth;

namespace DentalClinic.Tests.Integration;

public sealed class LocalizationIntegrationTests : IClassFixture<ClinicApiFactory>
{
    private readonly ClinicApiFactory _factory;

    public LocalizationIntegrationTests(ClinicApiFactory factory) => _factory = factory;

    [Fact]
    public async Task CultureResolution_SupportsDefaultEnglish_AcceptLanguageArabic_QueryString_And_CookiePersistence()
    {
        var client = _factory.CreateClient();

        // 1. Default culture is English LTR
        var defaultResp = await client.GetAsync("/api/localization/culture");
        Assert.Equal(HttpStatusCode.OK, defaultResp.StatusCode);
        var defaultInfo = (await defaultResp.Content.ReadFromJsonAsync<CultureInfoResponse>())!;
        Assert.Equal("en", defaultInfo.Language);
        Assert.Equal("ltr", defaultInfo.Direction);

        // 2. Accept-Language: ar-EG resolves to Arabic RTL + Arabic formatted date
        using var arReq = new HttpRequestMessage(HttpMethod.Get, "/api/localization/culture");
        arReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var arResp = await client.SendAsync(arReq);
        Assert.Equal(HttpStatusCode.OK, arResp.StatusCode);
        var arInfo = (await arResp.Content.ReadFromJsonAsync<CultureInfoResponse>())!;
        Assert.Equal("ar", arInfo.Language);
        Assert.Equal("rtl", arInfo.Direction);
        Assert.NotEqual(defaultInfo.SampleFormattedDate, arInfo.SampleFormattedDate);

        // 3. Query string ?culture=ar&ui-culture=ar resolves to Arabic RTL
        var queryResp = await client.GetAsync("/api/localization/culture?culture=ar&ui-culture=ar");
        Assert.Equal(HttpStatusCode.OK, queryResp.StatusCode);
        var queryInfo = (await queryResp.Content.ReadFromJsonAsync<CultureInfoResponse>())!;
        Assert.Equal("ar", queryInfo.Language);
        Assert.Equal("rtl", queryInfo.Direction);

        // 4. POST /api/localization/culture sets .AspNetCore.Culture cookie and persists across requests
        var setArResp = await client.PostAsJsonAsync("/api/localization/culture", new SetCultureRequest("ar"));
        Assert.Equal(HttpStatusCode.OK, setArResp.StatusCode);
        Assert.True(setArResp.Headers.TryGetValues("Set-Cookie", out var setCookies));
        var cultureCookie = setCookies.FirstOrDefault(c => c.StartsWith(".AspNetCore.Culture=", StringComparison.Ordinal));
        Assert.NotNull(cultureCookie);
        var cookiePair = cultureCookie!.Split(';')[0];

        using var persistedReq = new HttpRequestMessage(HttpMethod.Get, "/api/localization/culture");
        persistedReq.Headers.Add("Cookie", cookiePair);
        var persistedResp = await client.SendAsync(persistedReq);
        var persistedInfo = (await persistedResp.Content.ReadFromJsonAsync<CultureInfoResponse>())!;
        Assert.Equal("ar", persistedInfo.Language);
        Assert.Equal("rtl", persistedInfo.Direction);
    }

    [Fact]
    public async Task UnsupportedCulture_ReturnsLocalized400ProblemDetails()
    {
        var client = _factory.CreateClient();

        using var arReq = new HttpRequestMessage(HttpMethod.Post, "/api/localization/culture")
        {
            Content = JsonContent.Create(new SetCultureRequest("fr"))
        };
        arReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var arResp = await client.SendAsync(arReq);
        Assert.Equal(HttpStatusCode.BadRequest, arResp.StatusCode);

        var arJson = await arResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("فشل التحقق من البيانات", arJson.GetProperty("title").GetString());
        var arCultureErr = arJson.GetProperty("errors").GetProperty("culture")[0].GetString();
        Assert.Contains("غير مدعومة", arCultureErr);
    }

    [Fact]
    public async Task AuthAndValidationErrors_ReturnArabicAndEnglishMessagesPerRequestCulture_WithoutAlteringDatabaseValues()
    {
        var anon = _factory.CreateClient();

        // Arabic invalid login error
        using var arLoginReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest("admin@dentalclinic.local", "WrongPass@123"))
        };
        arLoginReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var arLoginResp = await anon.SendAsync(arLoginReq);
        Assert.Equal(HttpStatusCode.Unauthorized, arLoginResp.StatusCode);
        var arLoginJson = await arLoginResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("غير مصرح", arLoginJson.GetProperty("title").GetString());
        Assert.Equal("البريد الإلكتروني أو كلمة المرور غير صحيحة.", arLoginJson.GetProperty("detail").GetString());

        // English invalid login error
        using var enLoginReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/login")
        {
            Content = JsonContent.Create(new LoginRequest("admin@dentalclinic.local", "WrongPass@123"))
        };
        enLoginReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("en-US"));
        var enLoginResp = await anon.SendAsync(enLoginReq);
        Assert.Equal(HttpStatusCode.Unauthorized, enLoginResp.StatusCode);
        var enLoginJson = await enLoginResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("Unauthorized", enLoginJson.GetProperty("title").GetString());
        Assert.Equal("Invalid email or password.", enLoginJson.GetProperty("detail").GetString());

        // FluentValidation + ASP.NET Core Identity errors localized in Arabic
        var adminClient = await _factory.CreateAuthenticatedClientAsync("admin@dentalclinic.local");

        // Short password triggers FluentValidation in Arabic
        using var shortPwReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/change-password")
        {
            Content = JsonContent.Create(new ChangePasswordRequest("ClinicUser@2026!", "123"))
        };
        shortPwReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var shortPwResp = await adminClient.SendAsync(shortPwReq);
        Assert.Equal(HttpStatusCode.BadRequest, shortPwResp.StatusCode);
        var shortPwJson = await shortPwResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("فشل التحقق من البيانات", shortPwJson.GetProperty("title").GetString());
        var newPwMsg = shortPwJson.GetProperty("errors").GetProperty("newPassword")[0].GetString()!;
        Assert.Matches(@"[\u0600-\u06FF]", newPwMsg); // Contains real Arabic FluentValidation text

        // Wrong current password triggers ASP.NET Core Identity PasswordMismatch in Arabic
        using var mismatchReq = new HttpRequestMessage(HttpMethod.Post, "/api/auth/change-password")
        {
            Content = JsonContent.Create(new ChangePasswordRequest("WrongCurrent@123", "ValidNew@2026!"))
        };
        mismatchReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var mismatchResp = await adminClient.SendAsync(mismatchReq);
        Assert.Equal(HttpStatusCode.BadRequest, mismatchResp.StatusCode);
        var mismatchJson = await mismatchResp.Content.ReadFromJsonAsync<JsonElement>();
        Assert.Equal("كلمة المرور الحالية غير صحيحة.", mismatchJson.GetProperty("errors").GetProperty("PasswordMismatch")[0].GetString());

        // Verify stored DB role identifiers remain invariant English values ("Admin") even under Arabic request
        using var meArReq = new HttpRequestMessage(HttpMethod.Get, "/api/auth/me");
        meArReq.Headers.AcceptLanguage.Add(new StringWithQualityHeaderValue("ar-EG"));
        var meArResp = await adminClient.SendAsync(meArReq);
        Assert.Equal(HttpStatusCode.OK, meArResp.StatusCode);
        var meJson = await meArResp.Content.ReadFromJsonAsync<JsonElement>();
        var roles = meJson.GetProperty("roles").EnumerateArray().Select(e => e.GetString()).ToList();
        Assert.Contains("Admin", roles);
    }
}
