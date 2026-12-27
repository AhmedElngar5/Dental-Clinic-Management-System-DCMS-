using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Diagnostics;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Localization;

namespace DentalClinic.API.Middleware;

public sealed class GlobalExceptionHandler : IExceptionHandler
{
    private static readonly IReadOnlyDictionary<string, string> MessageResourceMap =
        new Dictionary<string, string>(StringComparer.Ordinal)
        {
            ["One or more validation errors occurred."] = "Error.Detail.ValidationFailed",
            ["Invalid email or password."] = "Msg.InvalidEmailOrPassword",
            ["Invalid credentials."] = "Msg.InvalidCredentials",
            ["Your account is deactivated. Contact the clinic administrator."] = "Msg.AccountDeactivated",
            ["Account temporarily locked due to repeated failed attempts. Try again later."] = "Msg.AccountLockedOut",
            ["Invalid refresh token."] = "Msg.InvalidRefreshToken",
            ["Refresh token has expired."] = "Msg.RefreshTokenExpired",
            ["Refresh token reuse detected. Session family has been revoked."] = "Msg.RefreshTokenReuse",
            ["User account is inactive or no longer exists."] = "Msg.UserInactiveOrMissing",
            ["Appointments cannot be scheduled in the past."] = "Msg.PastAppointment",
            ["Appointments cannot be booked in the past."] = "Msg.PastAppointment",
            ["Appointments cannot be rescheduled into the past."] = "Msg.PastAppointment",
            ["Password confirmation does not match."] = "Msg.PasswordConfirmMismatch",
            ["Passwords do not match."] = "Msg.PasswordConfirmMismatch",
            ["Date of birth cannot be in the future."] = "Msg.DobInFuture",
            ["A rejection reason is required when rejecting an appointment."] = "Msg.RejectionReasonRequired",
            ["A cancellation reason is required when cancelling an appointment."] = "Msg.CancellationReasonRequired",
            ["Patients may only access their own appointments."] = "Msg.PatientOwnAppointmentsOnly",
            ["Patients may only book appointments for themselves."] = "Msg.PatientBookSelfOnly",
            ["Patients may only cancel their own appointments."] = "Msg.PatientCancelSelfOnly",
            ["Patients may only reschedule their own appointments."] = "Msg.PatientOwnAppointmentsOnly",
            ["Patients may only manage their own appointments."] = "Msg.PatientOwnAppointmentsOnly",
            ["Patients may only access their own dental records."] = "Msg.PatientOwnRecordsOnly",
            ["Patients may only access their own dental chart."] = "Msg.PatientOwnRecordsOnly",
            ["Patients may only access their own dental treatment plans."] = "Msg.PatientOwnRecordsOnly",
            ["Patients may only access their own prescriptions."] = "Msg.PatientOwnRecordsOnly",
            ["Patients may only view their own prescriptions."] = "Msg.PatientOwnRecordsOnly",
            ["Patients may only access their own profile."] = "Msg.PatientOwnProfileOnly",
            ["Patients may only access their own profile and records."] = "Msg.PatientOwnProfileOnly",
            ["Duration must be a multiple of 5 minutes."] = "Msg.DurationMultipleOf5",
            ["Phone number must be 7-20 digits and may include +, spaces, hyphens, or parentheses."] = "Msg.InvalidPhoneFormat",
            ["Phone number must contain 7 to 20 valid phone characters."] = "Msg.InvalidPhoneFormat",
            ["At least one medication item is required."] = "Msg.MedicationItemRequired",
            ["At least one procedure item is required."] = "Msg.ProcedureItemRequired",
            ["At least one role is required."] = "Msg.AtLeastOneRoleRequired",
            ["Cannot remove Admin role from the last active clinic Admin."] = "Msg.CannotRemoveLastAdmin",
            ["An invoice must contain at least one treatment item or custom line."] = "Msg.InvoiceRequiresItem",
            ["An invoice must contain at least one treatment item or custom line item."] = "Msg.InvoiceRequiresItem",
            ["Discount cannot be negative."] = "Msg.NegativeDiscount",
            ["Void reason is required."] = "Msg.VoidReasonRequired",
            ["Void reason is required and cannot exceed 300 characters."] = "Msg.VoidReasonRequired",
            ["Void reason is required and cannot exceed 500 characters."] = "Msg.VoidReasonRequired",
            ["Appointment cannot span multiple calendar days."] = "Msg.AppointmentSpansMultipleDays",
            ["Appointment cannot span across midnight in clinic local time."] = "Msg.AppointmentSpansMultipleDays",
            ["Schedules list is required."] = "Msg.SchedulesRequired",
            ["Addendum text is required and cannot exceed 2000 characters."] = "Msg.AddendumRequired",
            ["Chief complaint is required and cannot exceed 500 characters."] = "Msg.ChiefComplaintRequired",
            ["Examination findings are required and cannot exceed 2000 characters."] = "Msg.ExamFindingsRequired",
            ["Examination findings are required and cannot exceed 4000 characters."] = "Msg.ExamFindingsRequired"
        };

    private static readonly HashSet<string> IdentityErrorCodes = new(StringComparer.Ordinal)
    {
        "PasswordMismatch",
        "PasswordTooShort",
        "PasswordRequiresNonAlphanumeric",
        "PasswordRequiresDigit",
        "PasswordRequiresLower",
        "PasswordRequiresUpper",
        "DuplicateEmail",
        "DuplicateUserName"
    };

    private readonly ILogger<GlobalExceptionHandler> _logger;
    private readonly IHostEnvironment _env;
    private readonly IStringLocalizer<SharedResource> _localizer;

    public GlobalExceptionHandler(
        ILogger<GlobalExceptionHandler> logger,
        IHostEnvironment env,
        IStringLocalizer<SharedResource> localizer)
    {
        _logger = logger;
        _env = env;
        _localizer = localizer;
    }

    public async ValueTask<bool> TryHandleAsync(
        HttpContext httpContext,
        Exception exception,
        CancellationToken cancellationToken)
    {
        if (exception is OperationCanceledException && httpContext.RequestAborted.IsCancellationRequested)
        {
            _logger.LogInformation("Client aborted request {Method} {Path}", httpContext.Request.Method, httpContext.Request.Path);
            if (!httpContext.Response.HasStarted)
            {
                httpContext.Response.StatusCode = 499;
            }
            return true;
        }

        var (status, title, detail, errors) = exception switch
        {
            ValidationAppException valEx => (
                StatusCodes.Status400BadRequest,
                _localizer["Error.Title.ValidationFailed"].Value,
                LocalizeMessage(valEx.Message),
                LocalizeValidationErrors(valEx.Errors)),

            BadHttpRequestException badHttpEx => (
                badHttpEx.StatusCode,
                badHttpEx.StatusCode == StatusCodes.Status413PayloadTooLarge
                    ? "Payload Too Large"
                    : _localizer["Error.Title.ValidationFailed"].Value,
                badHttpEx.StatusCode == StatusCodes.Status413PayloadTooLarge
                    ? "Request payload exceeds the maximum allowed size."
                    : (_env.IsDevelopment() ? badHttpEx.Message : _localizer["Error.Detail.ValidationFailed"].Value),
                (IReadOnlyDictionary<string, string[]>?)null),

            UnauthorizedException unauthEx => (
                StatusCodes.Status401Unauthorized,
                _localizer["Error.Title.Unauthorized"].Value,
                LocalizeMessage(unauthEx.Message),
                (IReadOnlyDictionary<string, string[]>?)null),

            UnauthorizedAccessException => (
                StatusCodes.Status401Unauthorized,
                _localizer["Error.Title.Unauthorized"].Value,
                _localizer["Msg.InvalidCredentials"].Value,
                (IReadOnlyDictionary<string, string[]>?)null),

            ForbiddenException forbEx => (
                StatusCodes.Status403Forbidden,
                _localizer["Error.Title.Forbidden"].Value,
                LocalizeMessage(forbEx.Message),
                (IReadOnlyDictionary<string, string[]>?)null),

            NotFoundException notFoundEx => (
                StatusCodes.Status404NotFound,
                _localizer["Error.Title.NotFound"].Value,
                LocalizeMessage(notFoundEx.Message),
                (IReadOnlyDictionary<string, string[]>?)null),

            ConflictException confEx => (
                StatusCodes.Status409Conflict,
                _localizer["Error.Title.Conflict"].Value,
                LocalizeMessage(confEx.Message),
                (IReadOnlyDictionary<string, string[]>?)null),

            DbUpdateConcurrencyException => (
                StatusCodes.Status409Conflict,
                _localizer["Error.Title.Conflict"].Value,
                "The record was modified concurrently by another request. Please refresh and try again.",
                (IReadOnlyDictionary<string, string[]>?)null),

            DbUpdateException dbEx when dbEx.InnerException is SqlException sqlEx && (sqlEx.Number is 2601 or 2627) => (
                StatusCodes.Status409Conflict,
                _localizer["Error.Title.Conflict"].Value,
                "A record with the same unique value already exists.",
                (IReadOnlyDictionary<string, string[]>?)null),

            DomainException domEx => (
                StatusCodes.Status422UnprocessableEntity,
                _localizer["Error.Title.BusinessRuleViolation"].Value,
                LocalizeMessage(domEx.Message),
                (IReadOnlyDictionary<string, string[]>?)null),

            _ => (
                StatusCodes.Status500InternalServerError,
                _localizer["Error.Title.InternalServerError"].Value,
                _env.IsDevelopment()
                    ? exception.Message
                    : _localizer["Error.Detail.Unexpected"].Value,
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

    private string LocalizeMessage(string message)
    {
        if (string.IsNullOrWhiteSpace(message))
            return message;

        if (MessageResourceMap.TryGetValue(message, out var key))
        {
            var localized = _localizer[key];
            if (!localized.ResourceNotFound)
                return localized.Value;
        }

        return message;
    }

    private IReadOnlyDictionary<string, string[]> LocalizeValidationErrors(
        IReadOnlyDictionary<string, string[]> errors)
    {
        var localized = new Dictionary<string, string[]>(errors.Count, StringComparer.Ordinal);
        foreach (var (field, messages) in errors)
        {
            if (IdentityErrorCodes.Contains(field))
            {
                var identityRes = _localizer[$"Identity.{field}"];
                if (!identityRes.ResourceNotFound)
                {
                    localized[field] = [identityRes.Value];
                    continue;
                }
            }

            localized[field] = messages.Select(LocalizeMessage).Distinct().ToArray();
        }

        return localized;
    }
}
