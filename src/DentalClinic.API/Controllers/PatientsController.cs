using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/patients")]
[Authorize]
public class PatientsController : ControllerBase
{
    private readonly IPatientService _service;

    public PatientsController(IPatientService service) => _service = service;

    [HttpGet]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<PagedResult<PatientSummaryDto>>> Search(
        [FromQuery] PagedQuery query,
        [FromQuery] Gender? gender,
        [FromQuery] bool? isActive,
        [FromQuery] bool? hasAlerts,
        CancellationToken ct) =>
        Ok(await _service.SearchAsync(query, gender, isActive, hasAlerts, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<PatientDetailDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpGet("{id:int}/overview")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
    public async Task<ActionResult<PatientOverviewDto>> GetOverview(int id, CancellationToken ct) =>
        Ok(await _service.GetOverviewAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist}")]
    public async Task<ActionResult<PatientDetailDto>> Create([FromBody] CreatePatientRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
    public async Task<ActionResult<PatientDetailDto>> Update(int id, [FromBody] UpdatePatientRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));

    [HttpGet("{id:int}/attachments")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<IReadOnlyList<PatientAttachmentDto>>> ListAttachments(int id, CancellationToken ct) =>
        Ok(await _service.ListAttachmentsAsync(id, ct));

    [HttpPost("{id:int}/attachments")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor}")]
    [RequestSizeLimit(12 * 1024 * 1024)]
    public async Task<ActionResult<PatientAttachmentDto>> UploadAttachment(
        int id,
        [FromForm] AttachmentCategory category,
        [FromForm] int? medicalRecordId,
        [FromForm] string? notes,
        IFormFile file,
        CancellationToken ct)
    {
        if (file is null)
            return BadRequest(new ProblemDetails { Title = "Validation Failed", Detail = "No file was uploaded.", Status = 400 });

        await using var stream = file.OpenReadStream();
        var result = await _service.UploadAttachmentAsync(
            id, category, medicalRecordId, notes, file.FileName, file.ContentType, stream, file.Length, ct);

        return CreatedAtAction(nameof(ListAttachments), new { id }, result);
    }

    [HttpGet("{id:int}/attachments/{attachmentId:int}/download")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor}")]
    public async Task<IActionResult> DownloadAttachment(int id, int attachmentId, CancellationToken ct)
    {
        var (stream, contentType, fileName) = await _service.DownloadAttachmentAsync(id, attachmentId, ct);
        Response.Headers.XContentTypeOptions = "nosniff";
        return File(stream, contentType, fileName);
    }

    [HttpDelete("{id:int}/attachments/{attachmentId:int}")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<IActionResult> DeleteAttachment(int id, int attachmentId, CancellationToken ct)
    {
        await _service.DeleteAttachmentAsync(id, attachmentId, ct);
        return NoContent();
    }
}
