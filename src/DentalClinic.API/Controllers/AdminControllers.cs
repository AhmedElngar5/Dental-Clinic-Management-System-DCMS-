using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Admin;
using DentalClinic.Application.Interfaces;
using DentalClinic.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/users")]
[Authorize(Roles = ClinicRoles.Admin)]
public class UsersController : ControllerBase
{
    private readonly IUserManagementService _service;

    public UsersController(IUserManagementService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<IdentityUserSummary>>> List(
        [FromQuery] string? search,
        [FromQuery] string? role,
        [FromQuery] bool? isActive,
        CancellationToken ct) =>
        Ok(await _service.ListUsersAsync(search, role, isActive, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<IdentityUserSummary>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetUserByIdAsync(id, ct));

    [HttpPost]
    public async Task<ActionResult<IdentityUserSummary>> Create([FromBody] CreateUserRequest request, CancellationToken ct)
    {
        var created = await _service.CreateUserAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPatch("{id:int}/status")]
    public async Task<IActionResult> SetActive(int id, [FromBody] SetUserActiveRequest request, CancellationToken ct)
    {
        await _service.SetUserActiveAsync(id, request, ct);
        return NoContent();
    }

    [HttpPut("{id:int}/roles")]
    public async Task<IActionResult> UpdateRoles(int id, [FromBody] UpdateUserRolesRequest request, CancellationToken ct)
    {
        await _service.UpdateUserRolesAsync(id, request, ct);
        return NoContent();
    }

    [HttpPost("{id:int}/reset-password")]
    public async Task<IActionResult> ResetPassword(int id, [FromBody] AdminResetPasswordRequest request, CancellationToken ct)
    {
        await _service.ResetPasswordAsync(id, request, ct);
        return NoContent();
    }
}

[ApiController]
[Route("api/employees")]
[Authorize(Roles = ClinicRoles.Admin)]
public class EmployeesController : ControllerBase
{
    private readonly IEmployeeService _service;

    public EmployeesController(IEmployeeService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<PagedResult<EmployeeDto>>> List([FromQuery] PagedQuery query, [FromQuery] bool? isActive, CancellationToken ct) =>
        Ok(await _service.ListAsync(query, isActive, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<EmployeeDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    public async Task<ActionResult<EmployeeDto>> Create([FromBody] UpsertEmployeeRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    public async Task<ActionResult<EmployeeDto>> Update(int id, [FromBody] UpsertEmployeeRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));
}

[ApiController]
[Route("api/clinic")]
[Authorize]
public class ClinicController : ControllerBase
{
    private readonly IClinicAdminService _service;

    public ClinicController(IClinicAdminService service) => _service = service;

    [HttpGet("settings")]
    public async Task<ActionResult<ClinicSettingsDto>> GetSettings(CancellationToken ct) =>
        Ok(await _service.GetSettingsAsync(ct));

    [HttpPut("settings")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<ClinicSettingsDto>> UpdateSettings([FromBody] UpdateClinicSettingsRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateSettingsAsync(request, ct));

    [HttpGet("operatories")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<IReadOnlyList<OperatoryDto>>> ListOperatories([FromQuery] bool? isActive, CancellationToken ct) =>
        Ok(await _service.ListOperatoriesAsync(isActive, ct));

    [HttpPost("operatories")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<OperatoryDto>> CreateOperatory([FromBody] UpsertOperatoryRequest request, CancellationToken ct) =>
        Ok(await _service.CreateOperatoryAsync(request, ct));

    [HttpPut("operatories/{id:int}")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<OperatoryDto>> UpdateOperatory(int id, [FromBody] UpsertOperatoryRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateOperatoryAsync(id, request, ct));

    [HttpGet("audit-logs")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<PagedResult<AuditLogDto>>> GetAuditLogs(
        [FromQuery] PagedQuery query,
        [FromQuery] string? action,
        [FromQuery] string? entityName,
        [FromQuery] int? userId,
        CancellationToken ct) =>
        Ok(await _service.GetAuditLogsAsync(query, action, entityName, userId, ct));
}
