using DentalClinic.Application.Features.Admin;
using DentalClinic.Application.Features.Appointments;
using DentalClinic.Application.Features.Auth;
using DentalClinic.Application.Features.Billing;
using DentalClinic.Application.Features.DentalChart;
using DentalClinic.Application.Features.Doctors;
using DentalClinic.Application.Features.MedicalRecords;
using DentalClinic.Application.Features.Patients;
using DentalClinic.Application.Features.Prescriptions;
using DentalClinic.Application.Features.Reports;
using DentalClinic.Application.Features.SmartAssistant;
using DentalClinic.Application.Features.TreatmentPlans;
using FluentValidation;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Application;

public static class DependencyInjection
{
    public static IServiceCollection AddApplication(this IServiceCollection services)
    {
        services.AddValidatorsFromAssembly(typeof(DependencyInjection).Assembly);

        services.AddScoped<IAuthService, AuthService>();
        services.AddScoped<IUserManagementService, UserManagementService>();
        services.AddScoped<IEmployeeService, EmployeeService>();
        services.AddScoped<IClinicAdminService, ClinicAdminService>();
        services.AddScoped<IPatientService, PatientService>();
        services.AddScoped<IDoctorService, DoctorService>();
        services.AddScoped<IAppointmentService, AppointmentService>();
        services.AddScoped<IMedicalRecordService, MedicalRecordService>();
        services.AddScoped<IDentalChartService, DentalChartService>();
        services.AddScoped<IProcedureService, ProcedureService>();
        services.AddScoped<ITreatmentPlanService, TreatmentPlanService>();
        services.AddScoped<IPrescriptionService, PrescriptionService>();
        services.AddScoped<IBillingService, BillingService>();
        services.AddScoped<IReportsService, ReportsService>();

        // MediCare Smart Dental Assistant application services
        services.AddSingleton<IChatConversationStore, InMemoryChatConversationStore>();
        services.AddScoped<IDentalKnowledgeBase, DentalKnowledgeBase>();
        services.AddScoped<IChatFunctionRouter, ChatFunctionRouter>();
        services.AddScoped<ISmartAssistantService, SmartAssistantService>();

        return services;
    }
}
