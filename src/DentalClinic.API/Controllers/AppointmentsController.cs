using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/appointments")]
[Authorize]
public class AppointmentsController : ControllerBase
{
    private readonly IAppointmentService _service;

    public AppointmentsController(IAppointmentService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<PagedResult<AppointmentDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] DateTime? fromUtc,
        [FromQuery] DateTime? toUtc,
        [FromQuery] int? doctorId,
        [FromQuery] int? patientId,
        [FromQuery] int? operatoryId,
        [FromQuery] AppointmentStatus? status,
        CancellationToken ct) =>
        Ok(await _service.ListAsync(query, fromUtc, toUtc, doctorId, patientId, operatoryId, status, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<AppointmentDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Patient}")]
    public async Task<ActionResult<AppointmentDto>> Create([FromBody] CreateAppointmentRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Patient}")]
    public async Task<ActionResult<AppointmentDto>> Update(int id, [FromBody] UpdateAppointmentRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));

    [HttpPatch("{id:int}/status")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
    public async Task<ActionResult<AppointmentDto>> UpdateStatus(int id, [FromBody] UpdateAppointmentStatusRequest request, CancellationToken ct) =>
        Ok(await _service.TransitionStatusAsync(id, request, ct));

    [HttpDelete("{id:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Patient}")]
    public async Task<ActionResult<AppointmentDto>> Cancel(int id, [FromQuery] string? reason, CancellationToken ct) =>
        Ok(await _service.TransitionStatusAsync(
            id,
            new UpdateAppointmentStatusRequest(AppointmentStatus.Cancelled, string.IsNullOrWhiteSpace(reason) ? "Cancelled by user" : reason),
            ct));
}
