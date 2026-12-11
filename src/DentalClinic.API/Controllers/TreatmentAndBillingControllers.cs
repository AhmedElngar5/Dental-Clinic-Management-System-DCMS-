using DentalClinic.Application.Common;
using DentalClinic.Application.Features.Billing;
using DentalClinic.Application.Features.Reports;
using DentalClinic.Application.Features.TreatmentPlans;
using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Enums;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;

namespace DentalClinic.API.Controllers;

[ApiController]
[Route("api/procedures")]
[Authorize]
public class ProceduresController : ControllerBase
{
    private readonly IProcedureService _service;

    public ProceduresController(IProcedureService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<IReadOnlyList<ProcedureDto>>> List(
        [FromQuery] string? search,
        [FromQuery] ProcedureCategory? category,
        [FromQuery] bool? isActive,
        CancellationToken ct) =>
        Ok(await _service.ListAsync(search, category, isActive, ct));

    [HttpPost]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<ProcedureDto>> Create([FromBody] UpsertProcedureRequest request, CancellationToken ct) =>
        Ok(await _service.CreateAsync(request, ct));

    [HttpPut("{id:int}")]
    [Authorize(Roles = ClinicRoles.Admin)]
    public async Task<ActionResult<ProcedureDto>> Update(int id, [FromBody] UpsertProcedureRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));
}

[ApiController]
[Route("api/treatment-plans")]
[Authorize]
public class TreatmentPlansController : ControllerBase
{
    private readonly ITreatmentPlanService _service;

    public TreatmentPlansController(ITreatmentPlanService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<PagedResult<TreatmentPlanDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] int? patientId,
        [FromQuery] int? doctorId,
        [FromQuery] TreatmentPlanStatus? status,
        CancellationToken ct) =>
        Ok(await _service.ListAsync(query, patientId, doctorId, status, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<TreatmentPlanDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetByIdAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<TreatmentPlanDto>> Create([FromBody] CreateTreatmentPlanRequest request, CancellationToken ct)
    {
        var created = await _service.CreateAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPut("{id:int}")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<TreatmentPlanDto>> Update(int id, [FromBody] UpdateTreatmentPlanRequest request, CancellationToken ct) =>
        Ok(await _service.UpdateAsync(id, request, ct));

    [HttpPatch("{planId:int}/items/{itemId:int}/status")]
    [Authorize(Roles = ClinicRoles.Doctor)]
    public async Task<ActionResult<TreatmentPlanDto>> UpdateItemStatus(
        int planId,
        int itemId,
        [FromBody] UpdateTreatmentItemStatusRequest request,
        CancellationToken ct) =>
        Ok(await _service.UpdateItemStatusAsync(planId, itemId, request, ct));
}

[ApiController]
[Route("api/invoices")]
[Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant},{ClinicRoles.Receptionist},{ClinicRoles.Doctor}")]
public class InvoicesController : ControllerBase
{
    private readonly IBillingService _service;

    public InvoicesController(IBillingService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<PagedResult<InvoiceDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] int? patientId,
        [FromQuery] InvoiceStatus? status,
        CancellationToken ct) =>
        Ok(await _service.ListInvoicesAsync(query, patientId, status, ct));

    [HttpGet("{id:int}")]
    public async Task<ActionResult<InvoiceDto>> GetById(int id, CancellationToken ct) =>
        Ok(await _service.GetInvoiceByIdAsync(id, ct));

    [HttpGet("{id:int}/printable")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant},{ClinicRoles.Receptionist}")]
    public async Task<ActionResult<PrintableInvoiceDto>> Printable(int id, CancellationToken ct) =>
        Ok(await _service.GetPrintableInvoiceAsync(id, ct));

    [HttpPost]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<InvoiceDto>> Create([FromBody] CreateInvoiceRequest request, CancellationToken ct)
    {
        var created = await _service.CreateInvoiceAsync(request, ct);
        return CreatedAtAction(nameof(GetById), new { id = created.Id }, created);
    }

    [HttpPost("{id:int}/issue")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<InvoiceDto>> Issue(int id, CancellationToken ct) =>
        Ok(await _service.IssueInvoiceAsync(id, ct));

    [HttpPost("{id:int}/void")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<InvoiceDto>> Void(int id, [FromBody] VoidInvoiceRequest request, CancellationToken ct) =>
        Ok(await _service.VoidInvoiceAsync(id, request, ct));
}

[ApiController]
[Route("api/payments")]
[Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant}")]
public class PaymentsController : ControllerBase
{
    private readonly IBillingService _service;

    public PaymentsController(IBillingService service) => _service = service;

    [HttpGet]
    public async Task<ActionResult<PagedResult<PaymentDto>>> List(
        [FromQuery] PagedQuery query,
        [FromQuery] int? invoiceId,
        [FromQuery] DateTime? fromUtc,
        [FromQuery] DateTime? toUtc,
        CancellationToken ct) =>
        Ok(await _service.ListPaymentsAsync(query, invoiceId, fromUtc, toUtc, ct));

    [HttpPost]
    [Authorize(Roles = $"{ClinicRoles.Accountant},{ClinicRoles.Admin}")]
    public async Task<ActionResult<PaymentDto>> Record([FromBody] CreatePaymentRequest request, CancellationToken ct) =>
        Ok(await _service.RecordPaymentAsync(request, ct));

    [HttpPost("{id:int}/reverse")]
    [Authorize(Roles = $"{ClinicRoles.Accountant},{ClinicRoles.Admin}")]
    public async Task<ActionResult<PaymentDto>> Reverse(int id, [FromBody] ReversePaymentRequest request, CancellationToken ct) =>
        Ok(await _service.ReversePaymentAsync(id, request, ct));
}

[ApiController]
[Route("api/reports")]
[Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Receptionist},{ClinicRoles.Doctor},{ClinicRoles.Accountant}")]
public class ReportsController : ControllerBase
{
    private readonly IReportsService _service;

    public ReportsController(IReportsService service) => _service = service;

    [HttpGet("dashboard")]
    public async Task<ActionResult<DashboardSummaryDto>> Dashboard(CancellationToken ct) =>
        Ok(await _service.GetDashboardAsync(ct));

    [HttpGet("revenue")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Accountant}")]
    public async Task<ActionResult<RevenueReportDto>> Revenue(
        [FromQuery] DateTime? fromUtc,
        [FromQuery] DateTime? toUtc,
        [FromQuery] string groupBy = "month",
        CancellationToken ct = default) =>
        Ok(await _service.GetRevenueReportAsync(fromUtc, toUtc, groupBy, ct));

    [HttpGet("doctors")]
    [Authorize(Roles = $"{ClinicRoles.Admin},{ClinicRoles.Doctor}")]
    public async Task<ActionResult<IReadOnlyList<DoctorPerformanceDto>>> Doctors(
        [FromQuery] DateTime? fromUtc,
        [FromQuery] DateTime? toUtc,
        CancellationToken ct) =>
        Ok(await _service.GetDoctorPerformanceAsync(fromUtc, toUtc, ct));
}
