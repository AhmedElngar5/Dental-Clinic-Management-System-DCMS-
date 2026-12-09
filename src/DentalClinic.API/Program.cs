using DentalClinic.API.Extensions;
using DentalClinic.Application;
using DentalClinic.Infrastructure;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.EntityFrameworkCore;
using Scalar.AspNetCore;
using Serilog;

var builder = WebApplication.CreateBuilder(args);

builder.Host.UseSerilog((ctx, services, lc) => lc
    .ReadFrom.Configuration(ctx.Configuration)
    .Enrich.FromLogContext()
    .WriteTo.Console());

builder.Services.AddApplication();
builder.Services.AddInfrastructure(builder.Configuration);
builder.Services.AddApiServices(builder.Configuration);

var app = builder.Build();

app.UseSerilogRequestLogging();
app.UseRequestLocalization();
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

app.UseCors(ServiceExtensions.CorsPolicyName);
app.UseRateLimiter();
app.UseAuthentication();
app.UseAuthorization();

app.MapControllers();

app.MapGet("/health", () => Results.Ok(new { status = "Healthy", service = "DentalClinic.API" }))
   .AllowAnonymous();

if (hasSpaIndex)
{
    app.MapFallbackToFile("index.html").AllowAnonymous();
}

// Apply EF Core migrations & seed on startup (Development always; Production controlled via Database:* config flags)
if (!app.Environment.IsEnvironment("Testing"))
{
    var autoMigrate = app.Environment.IsDevelopment() || app.Configuration.GetValue<bool>("Database:AutoMigrateOnStartup");
    var autoSeed = app.Environment.IsDevelopment() || app.Configuration.GetValue("Database:AutoSeedOnStartup", true);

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
}

app.Run();

public partial class Program;
