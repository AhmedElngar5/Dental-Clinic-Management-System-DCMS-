using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Middleware;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private readonly ILogger<GlobalExceptionHandler> _logger;
    private readonly IHostEnvironment _env;

    public GlobalExceptionHandler(ILogger<GlobalExceptionHandler> logger, IHostEnvironment env)
    {
        _logger = logger;
        _env = env;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        var (status, title, detail, errors) = exception switch
        {
            ValidationAppException valEx => (
                StatusCodes.Status400BadRequest,
                "Validation Failed",
                valEx.Message,
                valEx.Errors),

            UnauthorizedException unauthEx => (
                StatusCodes.Status401Unauthorized,
                "Unauthorized",
                unauthEx.Message,
                (IReadOnlyDictionary<string, string[]>?)null),

            ForbiddenException forbEx => (
                StatusCodes.Status403Forbidden,
                "Forbidden",
                forbEx.Message,
                (IReadOnlyDictionary<string, string[]>?)null),

            NotFoundException notFoundEx => (
                StatusCodes.Status404NotFound,
                "Resource Not Found",
                notFoundEx.Message,
                (IReadOnlyDictionary<string, string[]>?)null),

            ConflictException confEx => (
                StatusCodes.Status409Conflict,
                "Conflict",
                confEx.Message,
                (IReadOnlyDictionary<string, string[]>?)null),

            DomainException domEx => (
                StatusCodes.Status422UnprocessableEntity,
                "Business Rule Violation",
                domEx.Message,
                (IReadOnlyDictionary<string, string[]>?)null),

            _ => (
                StatusCodes.Status500InternalServerError,
                "Internal Server Error",
                _env.IsDevelopment() ? exception.Message : "An unexpected error occurred while processing the request.",
                (IReadOnlyDictionary<string, string[]>?)null)
        };

        if (status >= 500)
        {
            _logger.LogError(exception, "Unhandled exception on {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
        }
        else
        {
            _logger.LogWarning("Handled {ExceptionType} ({Status}) on {Method} {Path}", exception.GetType().Name, status, httpContext.Request.Method, httpContext.Request.Path);
        }

        httpContext.Response.StatusCode = status;

        var problem = new ProblemDetails
        {
            Status = status,
            Title = title,
            Detail = detail,
            Instance = httpContext.Request.Path,
            Type = $"https://httpstatuses.io/{status}"
        };
        problem.Extensions["traceId"] = httpContext.TraceIdentifier;

        if (errors is not null)
        {
            problem.Extensions["errors"] = errors;
        }

        await httpContext.Response.WriteAsJsonAsync(problem, cancellationToken);
        return true;
    }
}
