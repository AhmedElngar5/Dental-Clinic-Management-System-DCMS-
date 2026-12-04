using DentalClinic.Application.Features.Doctors;
using DentalClinic.Domain.Constants;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/doctors")]
[Authorize]
public class DoctorsController : ControllerBase
{
    private readonly IDoctorService _service;

    public DoctorsController(IDoctorService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<DoctorDto>>> List(
        [FromQuery] string? search,
        [FromQuery] string? specialization,
        [FromQuery] bool? isActive,
        CancellationToken ct) =>
        Ok(await _service.ListAsync(search, specialization, isActive, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<DoctorDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<DoctorDto>> Create([FromBody] CreateDoctorRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<DoctorDto>> Update(int id, [FromBody] UpdateDoctorRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));

    [HttpPut("{id:int}/schedules")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<IReadOnlyList<DoctorScheduleDto>>> ReplaceSchedules(
        int id,
        [FromBody] ReplaceDoctorSchedulesRequest request,
        CancellationToken ct) =>
        Ok(await _service.ReplaceSchedulesAsync(id, request, ct));

    [HttpGet("{id:int}/time-off")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor},{ClinicRoles.Receptionist}")]
    public async Task<ActionResult<IReadOnlyList<DoctorTimeOffDto>>> ListTimeOff(int id, [FromQuery] DateTime? fromUtc, CancellationToken ct) =>
        Ok(await _service.ListTimeOffsAsync(id, fromUtc, ct));

    [HttpPost("{id:int}/time-off")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<DoctorTimeOffDto>> CreateTimeOff(int id, [FromBody] CreateDoctorTimeOffRequest request, CancellationToken ct) =>
        Ok(await _service.CreateTimeOffAsync(id, request, ct));

    [HttpDelete("{id:int}/time-off/{timeOffId:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<IActionResult> DeleteTimeOff(int id, int timeOffId, CancellationToken ct)
    {
        await _service.DeleteTimeOffAsync(id, timeOffId, ct);
        return NoContent();
    }

    [HttpGet("{id:int}/availability")]
    public async Task<ActionResult<IReadOnlyList<AvailableSlotDto>>> GetAvailability(
        int id,
        [FromQuery] DateOnly date,
        [FromQuery] int? durationMinutes,
        CancellationToken ct) =>
        Ok(await _service.GetAvailabilityAsync(id, date, durationMinutes, ct));
}
