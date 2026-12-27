using System.Globalization;
using System.Net;
using System.Security.Claims;
using System.Text;
using System.Threading.RateLimiting;
using DentalClinic.API.Controllers;
using DentalClinic.API.Middleware;
using DentalClinic.API.Services;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using DentalClinic.Infrastructure.Identity;
using DentalClinic.Infrastructure.Persistence;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.AspNetCore.Http.Features;
using Microsoft.AspNetCore.HttpOverrides;
using Microsoft.AspNetCore.Localization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.AspNetCore.RateLimiting;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Localization;
using Microsoft.IdentityModel.Tokens;

namespace DentalClinic.API.Extensions;

public static class ServiceExtensions
{
    public const string CorsPolicyName = "ClinicFrontendCors";
    public const string AuthRateLimitPolicy = "auth-limit";
    public const string ChatRateLimitPolicy = "chat-limit";

    public static IServiceCollection AddApiServices(this IServiceCollection services, IConfiguration configuration)
    {
        services.AddHttpContextAccessor();
        services.AddScoped<ICurrentUserService, CurrentUserService>();

        services.AddExceptionHandler<GlobalExceptionHandler>();
        services.AddProblemDetails();

        services.AddHsts(options =>
        {
            options.MaxAge = TimeSpan.FromDays(365);
            options.IncludeSubDomains = true;
        });

        services.Configure<ForwardedHeadersOptions>(options =>
        {
            options.ForwardedHeaders = ForwardedHeaders.XForwardedFor | ForwardedHeaders.XForwardedProto;
            options.ForwardLimit = 1;
            var trustedProxies = configuration.GetSection("Server:TrustedProxies").Get<string[]>();
            if (trustedProxies is { Length: > 0 })
            {
                options.KnownIPNetworks.Clear();
                options.KnownProxies.Clear();
                foreach (var entry in trustedProxies)
                {
                    if (string.IsNullOrWhiteSpace(entry)) continue;
                    var trimmed = entry.Trim();
                    if (System.Net.IPNetwork.TryParse(trimmed, out var network))
                    {
                        options.KnownIPNetworks.Add(network);
                    }
                    else if (IPAddress.TryParse(trimmed, out var ip))
                    {
                        options.KnownProxies.Add(ip);
                    }
                }
            }
        });

        services.Configure<FormOptions>(options =>
        {
            options.MultipartBodyLengthLimit = 12 * 1024 * 1024; // 12 MB envelope for 10 MB files
        });

        var jwtSection = configuration.GetSection(JwtOptions.SectionName);
        var signingKey = jwtSection["SigningKey"];
        var jwtIssuer = jwtSection["Issuer"];
        var jwtAudience = jwtSection["Audience"];
        if (string.IsNullOrWhiteSpace(signingKey) || Encoding.UTF8.GetByteCount(signingKey) < 32)
            throw new InvalidOperationException("Jwt:SigningKey must be configured with at least 32 characters.");
        if (string.IsNullOrWhiteSpace(jwtIssuer))
            throw new InvalidOperationException("Jwt:Issuer must be configured.");
        if (string.IsNullOrWhiteSpace(jwtAudience))
            throw new InvalidOperationException("Jwt:Audience must be configured.");

        services.AddAuthentication(options =>
        {
            options.DefaultAuthenticateScheme = JwtBearerDefaults.AuthenticationScheme;
            options.DefaultChallengeScheme = JwtBearerDefaults.AuthenticationScheme;
        })
        .AddJwtBearer(options =>
        {
            options.TokenValidationParameters = new TokenValidationParameters
            {
                ValidateIssuer = true,
                ValidateAudience = true,
                ValidateLifetime = true,
                ValidateIssuerSigningKey = true,
                ValidIssuer = jwtIssuer,
                ValidAudience = jwtAudience,
                ValidAlgorithms = [SecurityAlgorithms.HmacSha256],
                IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(signingKey)),
                ClockSkew = TimeSpan.FromSeconds(30)
            };
            options.Events = new JwtBearerEvents
            {
                OnTokenValidated = async context =>
                {
                    var rawUserId = context.Principal?.FindFirstValue(ClaimTypes.NameIdentifier)
                                    ?? context.Principal?.FindFirstValue("sub");
                    if (!int.TryParse(rawUserId, out var userId))
                    {
                        context.Fail("Invalid user identifier claim.");
                        return;
                    }

                    var db = context.HttpContext.RequestServices.GetRequiredService<ApplicationDbContext>();
                    var userState = await db.Users.AsNoTracking()
                        .Where(u => u.Id == userId)
                        .Select(u => new { u.IsActive, u.SecurityStamp })
                        .FirstOrDefaultAsync(context.HttpContext.RequestAborted);

                    if (userState is null || !userState.IsActive)
                    {
                        context.Fail("User account is deactivated or no longer exists.");
                        return;
                    }

                    var tokenStamp = context.Principal?.FindFirstValue("sstamp");
                    if (string.IsNullOrEmpty(tokenStamp) ||
                        string.IsNullOrEmpty(userState.SecurityStamp) ||
                        !string.Equals(tokenStamp, userState.SecurityStamp, StringComparison.Ordinal))
                    {
                        context.Fail("Session has been invalidated due to a security update. Please sign in again.");
                    }
                }
            };
        });

        services.AddAuthorizationBuilder()
            .AddPolicy("AdminOnly", p => p.RequireRole(ClinicRoles.Admin))
            .AddPolicy("FrontDeskOrAdmin", p => p.RequireRole(ClinicRoles.Admin, ClinicRoles.Receptionist))
            .AddPolicy("DoctorOnly", p => p.RequireRole(ClinicRoles.Doctor))
            .AddPolicy("ClinicalRead", p => p.RequireRole(ClinicRoles.Admin, ClinicRoles.Doctor))
            .AddPolicy("BillingRead", p => p.RequireRole(ClinicRoles.Admin, ClinicRoles.Accountant, ClinicRoles.Receptionist, ClinicRoles.Doctor))
            .AddPolicy("BillingManage", p => p.RequireRole(ClinicRoles.Admin, ClinicRoles.Accountant));

        var origins = configuration.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? ["http://localhost:5173"];
        services.AddCors(options =>
        {
            options.AddPolicy(CorsPolicyName, policy =>
                policy.WithOrigins(origins)
                    .AllowAnyHeader()
                    .AllowAnyMethod()
                    .WithExposedHeaders("Content-Disposition"));
        });

        services.AddRateLimiter(options =>
        {
            options.RejectionStatusCode = StatusCodes.Status429TooManyRequests;
            options.OnRejected = async (context, cancellationToken) =>
            {
                if (context.Lease.TryGetMetadata(MetadataName.RetryAfter, out var retryAfter))
                {
                    context.HttpContext.Response.Headers.RetryAfter =
                        Math.Max(1, (int)Math.Ceiling(retryAfter.TotalSeconds)).ToString(CultureInfo.InvariantCulture);
                }

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status429TooManyRequests,
                    Title = "Too Many Requests",
                    Detail = "Rate limit exceeded. Please wait briefly and try again.",
                    Instance = context.HttpContext.Request.Path,
                    Type = "https://httpstatuses.io/429"
                };
                problem.Extensions["traceId"] = context.HttpContext.TraceIdentifier;
                await context.HttpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
            };

            // Global ceiling partitioned by verified authenticated user ID or trusted client IP
            options.GlobalLimiter = PartitionedRateLimiter.Create<HttpContext, string>(httpContext =>
            {
                var path = httpContext.Request.Path;
                if (path.StartsWithSegments("/health"))
                {
                    return RateLimitPartition.GetNoLimiter("health");
                }

                var partitionKey = ResolveTrustedRateLimitKey(httpContext, "global");
                return RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: partitionKey,
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 300,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0
                    });
            });

            options.AddPolicy(AuthRateLimitPolicy, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: $"auth:{httpContext.Connection.RemoteIpAddress?.ToString() ?? "local"}",
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 20,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0
                    }));

            // Partition strictly by verified JWT NameIdentifier (when authenticated) or trusted IP.
            // Never trust raw Authorization headers or client-supplied X-Chat-Session-Key values.
            options.AddPolicy(ChatRateLimitPolicy, httpContext =>
                RateLimitPartition.GetFixedWindowLimiter(
                    partitionKey: ResolveTrustedRateLimitKey(httpContext, "chat"),
                    factory: _ => new FixedWindowRateLimiterOptions
                    {
                        PermitLimit = 60,
                        Window = TimeSpan.FromMinutes(1),
                        QueueLimit = 0
                    }));
        });

        services.AddLocalization(options => options.ResourcesPath = "Resources");

        var supportedCultures = LocalizationController.SupportedCultures
            .Select(c => new CultureInfo(c))
            .ToList();

        services.Configure<RequestLocalizationOptions>(options =>
        {
            options.DefaultRequestCulture = new RequestCulture("en-US");
            options.SupportedCultures = supportedCultures;
            options.SupportedUICultures = supportedCultures;
            options.ApplyCurrentCultureToResponseHeaders = true;
            options.RequestCultureProviders =
            [
                new QueryStringRequestCultureProvider(),
                new CookieRequestCultureProvider(),
                new AcceptLanguageHeaderRequestCultureProvider()
            ];
        });

        services.AddControllers()
            .AddDataAnnotationsLocalization(options =>
            {
                options.DataAnnotationLocalizerProvider = (_, factory) =>
                    factory.Create(typeof(SharedResource));
            });

        services.Configure<ApiBehaviorOptions>(options =>
        {
            options.InvalidModelStateResponseFactory = context =>
            {
                var localizer = context.HttpContext.RequestServices
                    .GetRequiredService<IStringLocalizer<SharedResource>>();

                var errors = context.ModelState
                    .Where(kvp => kvp.Value?.Errors.Count > 0)
                    .ToDictionary(
                        kvp => kvp.Key,
                        kvp => kvp.Value!.Errors
                            .Select(e => string.IsNullOrWhiteSpace(e.ErrorMessage)
                                ? localizer["Error.Detail.ValidationFailed"].Value
                                : e.ErrorMessage)
                            .ToArray());

                var problem = new ProblemDetails
                {
                    Status = StatusCodes.Status400BadRequest,
                    Title = localizer["Error.Title.ValidationFailed"].Value,
                    Detail = localizer["Error.Detail.ValidationFailed"].Value,
                    Instance = context.HttpContext.Request.Path,
                    Type = "https://httpstatuses.io/400"
                };
                problem.Extensions["traceId"] = context.HttpContext.TraceIdentifier;
                problem.Extensions["errors"] = errors;

                return new BadRequestObjectResult(problem);
            };
        });

        services.AddOpenApi();

        return services;
    }

    private static string ResolveTrustedRateLimitKey(HttpContext httpContext, string prefix)
    {
        if (httpContext.User.Identity?.IsAuthenticated == true)
        {
            var rawUserId = httpContext.User.FindFirstValue(ClaimTypes.NameIdentifier)
                            ?? httpContext.User.FindFirstValue("sub");
            if (int.TryParse(rawUserId, out var userId))
            {
                return $"{prefix}:uid:{userId}";
            }
        }

        var ip = httpContext.Connection.RemoteIpAddress?.ToString() ?? "local";
        return $"{prefix}:ip:{ip}";
    }
}
