using System.Net.Http.Headers;
using System.Net.Http.Json;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Tests.Integration;

public class ClinicApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    public string DatabaseName { get; } = $"DentalClinic_Test_{Guid.NewGuid():N}";
    public string StorageRoot { get; } = Path.Combine(Path.GetTempPath(), $"dcms-test-storage-{Guid.NewGuid():N}");

    private string ConnectionString =>
        $"Server=(localdb)\\MSSQLLocalDB;Database={DatabaseName};Trusted_Connection=True;MultipleActiveResultSets=true;TrustServerCertificate=True";

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:DefaultConnection", ConnectionString);
        builder.UseSetting("Jwt:Issuer", "DentalClinic.API");
        builder.UseSetting("Jwt:Audience", "DentalClinic.Client");
        builder.UseSetting("Jwt:SigningKey", "Integration-Test-256Bit-Jwt-Key-Do-Not-Use-In-Prod-2026!");
        builder.UseSetting("Jwt:AccessTokenMinutes", "30");
        builder.UseSetting("Jwt:RefreshTokenDays", "7");
        builder.UseSetting("FileStorage:RootPath", StorageRoot);
        builder.UseSetting("Seed:EnableDemoUsers", "true");
        builder.UseSetting("Seed:DefaultPassword", "ClinicUser@2026!");
    }

    public async Task InitializeAsync()
    {
        using var scope = Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        await db.Database.MigrateAsync();
        await DatabaseSeeder.SeedAsync(Services, Services.GetRequiredService<IConfiguration>());
    }

    public new async Task DisposeAsync()
    {
        using (var scope = Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
            await db.Database.EnsureDeletedAsync();
        }

        if (Directory.Exists(StorageRoot))
            Directory.Delete(StorageRoot, recursive: true);

        await base.DisposeAsync();
    }

    public async Task<HttpClient> CreateAuthenticatedClientAsync(string email, string password = "ClinicUser@2026!")
    {
        var client = CreateClient();
        var resp = await client.PostAsJsonAsync("/api/auth/login", new LoginRequest(email, password));
        resp.EnsureSuccessStatusCode();
        var auth = await resp.Content.ReadFromJsonAsync<AuthResponse>();
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", auth!.AccessToken);
        return client;
    }
}
