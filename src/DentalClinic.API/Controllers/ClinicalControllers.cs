using DentalClinic.Application.Common;
using DentalClinic.Application.Features.DentalChart;
using DentalClinic.Application.Features.MedicalRecords;
using DentalClinic.Application.Features.Prescriptions;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Exceptions;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/medical-records")]
[Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
public class MedicalRecordsController : ControllerBase
{
    private readonly IMedicalRecordService _service;

    public MedicalRecordsController(IMedicalRecordService service) => _service = service;

    [HttpGet]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<PagedResult<MedicalRecordDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] int? patientId,
        [FromQuery] int? doctorId,
        CancellationToken ct) =>
        Ok(await _service.ListAsync(query, patientId, doctorId, ct));

    [HttpGet("~/api/patients/{patientId:int}/medical-records")]
    public async Task<ActionResult<IReadOnlyList<MedicalRecordDto>>> GetByPatient(int patientId, CancellationToken ct) =>
        Ok(await _service.GetByPatientAsync(patientId, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<MedicalRecordDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<MedicalRecordDto>> Create([FromBody] CreateMedicalRecordRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<MedicalRecordDto>> UpdateDraft(int id, [FromBody] UpdateMedicalRecordDraftRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateDraftAsync(id, request, ct));

    [HttpPost("{id:int}/finalize")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<MedicalRecordDto>> FinalizeRecord(int id, CancellationToken ct) =>
        Ok(await _service.FinalizeAsync(id, ct));

    [HttpPost("{id:int}/addenda")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<MedicalRecordAddendumDto>> AddAddendum(int id, [FromBody] CreateAddendumRequest request, CancellationToken ct) =>
        Ok(await _service.AddAddendumAsync(id, request, ct));
}

[ApiController]
[Route("api")]
[Authorize]
public class DentalChartController : ControllerBase
{
    private readonly IDentalChartService _service;

    public DentalChartController(IDentalChartService service) => _service = service;

    [HttpGet("dental-chart/catalog")]
    public async Task<ActionResult<IReadOnlyList<ToothCatalogDto>>> GetCatalog(CancellationToken ct) =>
        Ok(await _service.GetCatalogAsync(ct));

    [HttpGet("patients/{patientId:int}/dental-chart")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
    public async Task<ActionResult<PatientDentalChartDto>> GetPatientChart(int patientId, [FromQuery] DateTime? asOfUtc, CancellationToken ct) =>
        Ok(await _service.GetPatientChartAsync(patientId, asOfUtc, ct));

    [HttpPost("patients/{patientId:int}/dental-chart/conditions")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<ToothConditionDto>> RecordCondition(int patientId, [FromBody] RecordToothConditionRequest request, CancellationToken ct) =>
        Ok(await _service.RecordConditionAsync(patientId, request, ct));

    [HttpGet("patients/{patientId:int}/dental-chart/teeth/{toothNumber:int}/history")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
    public async Task<ActionResult<ToothHistoryDto>> GetToothHistory(int patientId, int toothNumber, CancellationToken ct)
    {
        if (toothNumber is < byte.MinValue or > byte.MaxValue)
            throw new DomainException($"Tooth number '{toothNumber}' is not a valid ISO 3950 / FDI tooth code.");
        return Ok(await _service.GetToothHistoryAsync(patientId, (byte)toothNumber, ct));
    }
}

[ApiController]
[Route("api/prescriptions")]
[Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor},{ClinicRoles.Patient}")]
public class PrescriptionsController : ControllerBase
{
    private readonly IPrescriptionService _service;

    public PrescriptionsController(IPrescriptionService service) => _service = service;

    [HttpGet]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<PagedResult<PrescriptionDto>>> List([FromQuery] PagedQuery query, [FromQuery] int? patientId, CancellationToken ct) =>
        Ok(await _service.ListAsync(query, patientId, ct));

    [HttpGet("~/api/patients/{patientId:int}/prescriptions")]
    public async Task<ActionResult<IReadOnlyList<PrescriptionDto>>> GetByPatient(int patientId, CancellationToken ct) =>
        Ok(await _service.GetByPatientAsync(patientId, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<PrescriptionDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<PrescriptionDto>> Create([FromBody] CreatePrescriptionRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }
}
