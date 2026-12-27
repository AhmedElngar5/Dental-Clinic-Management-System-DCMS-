using DentalClinic.API.Extensions;
using DentalClinic.Application;
using DentalClinic.Infrastructure;
using DentalClinic.Infrastructure.Persistence;
using DentalClinic.Infrastructure.Security;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((ctx, services, lc) => lc
    .ReadFrom.Configuration(ctx.Configuration)
    .Enrich.FromLogContext()
    .WriteTo.Console());

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration, builder.Environment.EnvironmentName);
builder.Services.AddApiServices(builder.Configuration);

var app = builder.Build();

app.UseForwardedHeaders();
app.UseSerilogRequestLogging();
app.UseRequestLocalization();
app.UseCors(ServiceExtensions.CorsPolicyName);
app.UseExceptionHandler();

if (app.Environment.IsDevelopment())
{
    app.MapOpenApi();
    app.MapScalarApiReference(options =>
    {
        options.WithTitle("Dental Clinic Management System (DCMS) API");
    });
}

if (!app.Environment.IsEnvironment("Testing") && app.Configuration.GetValue("Server:EnableHttpsRedirection", true))
{
    if (!app.Environment.IsDevelopment())
    {
        app.UseHsts();
    }
    app.UseHttpsRedirection();
}

app.Use(async (context, next) =>
{
    context.Response.OnStarting(() =>
    {
        context.Response.Headers.TryAdd("X-Content-Type-Options", "nosniff");
        context.Response.Headers.TryAdd("X-Frame-Options", "DENY");
        context.Response.Headers.TryAdd("Referrer-Policy", "strict-origin-when-cross-origin");
        context.Response.Headers.TryAdd("Permissions-Policy", "camera=(), microphone=(), geolocation=()");
        context.Response.Headers.TryAdd("Cross-Origin-Opener-Policy", "same-origin");
        context.Response.Headers.TryAdd("Cross-Origin-Resource-Policy", "same-origin");

        // Keep Scalar / OpenAPI docs functional in Development; enforce strict CSP everywhere else
        var path = context.Request.Path.Value ?? string.Empty;
        var isDevDocs = app.Environment.IsDevelopment() &&
                        (path.StartsWith("/scalar", StringComparison.OrdinalIgnoreCase) ||
                         path.StartsWith("/openapi", StringComparison.OrdinalIgnoreCase));
        if (!isDevDocs)
        {
            context.Response.Headers.TryAdd(
                "Content-Security-Policy",
                "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src 'self' https://fonts.gstatic.com data:; img-src 'self' data: blob:; connect-src 'self'; object-src 'none'; frame-ancestors 'none'; base-uri 'self'; form-action 'self'");
        }

        // Prevent mobile/desktop browsers from caching stale SPA index.html across deployments
        var contentType = context.Response.ContentType ?? string.Empty;
        if (contentType.StartsWith("text/html", StringComparison.OrdinalIgnoreCase))
        {
            context.Response.Headers["Cache-Control"] = "no-cache, no-store, must-revalidate";
            context.Response.Headers["Pragma"] = "no-cache";
            context.Response.Headers["Expires"] = "0";
        }
        return Task.CompletedTask;
    });
    await next();
});

var wwwrootPath = Path.Combine(app.Environment.ContentRootPath, "wwwroot");
var hasSpaIndex = Directory.Exists(wwwrootPath) && File.Exists(Path.Combine(wwwrootPath, "index.html"));
if (hasSpaIndex)
{
    app.UseDefaultFiles();
    app.UseStaticFiles();
}

app.UseAuthentication();
app.UseRateLimiter();
app.UseAuthorization();

app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "Healthy", service = "DentalClinic.API" }))
   .AllowAnonymous();

// Return clean JSON 404 (application/json ProblemDetails shape) for unmatched /api/* endpoints instead of SPA HTML
app.Map("/api/{**slug}", (HttpContext ctx) => Results.Json(
        new
        {
            type = "https://httpstatuses.io/404",
            title = "API endpoint not found.",
            status = StatusCodes.Status404NotFound,
            detail = "The requested API endpoint does not exist.",
            instance = ctx.Request.Path.Value,
            traceId = ctx.TraceIdentifier
        },
        contentType: "application/json",
        statusCode: StatusCodes.Status404NotFound))
   .AllowAnonymous();

if (hasSpaIndex)
{
    app.MapFallbackToFile("index.html").AllowAnonymous();
}

// Apply EF Core migrations, seed, and encrypt any legacy clinical rows on startup
if (!app.Environment.IsEnvironment("Testing"))
{
    var autoMigrate = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Database:AutoMigrateOnStartup");
    var autoSeed = app.Configuration.GetValue("Database:AutoSeedOnStartup", app.Environment.IsDevelopment());

    if (autoMigrate)
    {
        using var scope = app.Services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        if (db.Database.IsSqlServer())
        {
            await db.Database.MigrateAsync();
        }
    }

    if (autoSeed)
    {
        await DatabaseSeeder.SeedAsync(app.Services, app.Configuration);
    }

    using (var encScope = app.Services.CreateScope())
    {
        var db = encScope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var encryptor = encScope.ServiceProvider.GetRequiredService<IFieldEncryptor>();
        await DataEncryptionStartupMigrator.EncryptLegacyClinicalFieldsAsync(db, encryptor);
    }
}

app.Run();

public partial class Program;
