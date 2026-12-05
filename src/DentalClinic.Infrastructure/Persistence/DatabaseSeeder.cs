using DentalClinic.Domain.Constants;
using DentalClinic.Domain.Entities;
using DentalClinic.Domain.Enums;
using DentalClinic.Infrastructure.Identity;
using Microsoft.AspNetCore.Identity;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Configuration;
using Microsoft.Extensions.DependencyInjection;

namespace DentalClinic.Infrastructure.Persistence;

public static class DatabaseSeeder
{
    public static async Task SeedAsync(IServiceProvider services, IConfiguration configuration, CancellationToken ct = default)
    {
        using var scope = services.CreateScope();
        var db = scope.ServiceProvider.GetRequiredService<ApplicationDbContext>();
        var roleManager = scope.ServiceProvider.GetRequiredService<RoleManager<ApplicationRole>>();
        var userManager = scope.ServiceProvider.GetRequiredService<UserManager<ApplicationUser>>();

        // 1. Seed Roles
        var roleDescriptions = new Dictionary<string, string>
        {
            [ClinicRoles.Admin] = "Clinic Owner / System Administrator",
            [ClinicRoles.Receptionist] = "Front Desk & Appointment Coordinator",
            [ClinicRoles.Doctor] = "Dentist / Clinical Specialist",
            [ClinicRoles.Accountant] = "Billing & Financial Officer"
        };

        foreach (var (roleName, desc) in roleDescriptions)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                await roleManager.CreateAsync(new ApplicationRole { Name = roleName, Description = desc });
            }
        }

        // 2. Seed FDI Tooth Catalog (52 teeth)
        if (!await db.ToothCatalog.AnyAsync(ct))
        {
            var teeth = FdiToothCatalog.All.Select(t => new ToothCatalog
            {
                ToothNumber = t.ToothNumber,
                Quadrant = t.Quadrant,
                PositionInQuadrant = t.PositionInQuadrant,
                DentitionType = t.DentitionType,
                Arch = t.Arch,
                Name = t.Name,
                IsPosterior = t.IsPosterior
            });
            db.ToothCatalog.AddRange(teeth);
            await db.SaveChangesAsync(ct);
        }

        // 3. Seed ClinicSettings & Operatories
        var clinic = await db.ClinicSettings.OrderBy(c => c.Id).FirstOrDefaultAsync(ct);
        if (clinic is null)
        {
            clinic = new ClinicSettings
            {
                ClinicName = "BrightSmile Dental Center",
                Phone = "+20 100 000 0000",
                Email = "contact@brightsmile.local",
                Address = "14 El-Tahrir St, Dokki, Giza, Egypt",
                TaxRegistrationNumber = "TAX-100-200-300",
                TimeZoneId = "Africa/Cairo",
                DefaultSlotMinutes = 30,
                CurrencyCode = "EGP",
                DefaultTaxRatePercent = 0m
            };
            db.ClinicSettings.Add(clinic);
            await db.SaveChangesAsync(ct);
        }

        if (!await db.Operatories.AnyAsync(ct))
        {
            db.Operatories.AddRange(
                new Operatory { ClinicSettingsId = clinic.Id, RoomCode = "CHR-01", Name = "Chair 1 - General Dentistry", IsActive = true },
                new Operatory { ClinicSettingsId = clinic.Id, RoomCode = "CHR-02", Name = "Chair 2 - Endodontics", IsActive = true },
                new Operatory { ClinicSettingsId = clinic.Id, RoomCode = "CHR-03", Name = "Chair 3 - Oral Surgery", IsActive = true }
            );
            await db.SaveChangesAsync(ct);
        }

        // 4. Seed Default Dental Procedures
        if (!await db.Procedures.AnyAsync(ct))
        {
            db.Procedures.AddRange(
                new Procedure { Code = "D0150", Name = "Comprehensive Oral Evaluation", Category = ProcedureCategory.Diagnostic, DefaultDurationMinutes = 30, DefaultPrice = 400m, RequiresTooth = false, RequiresSurface = false },
                new Procedure { Code = "D0210", Name = "Intraoral Periapical X-Ray", Category = ProcedureCategory.Diagnostic, DefaultDurationMinutes = 15, DefaultPrice = 200m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D1110", Name = "Adult Prophylaxis (Scaling & Polishing)", Category = ProcedureCategory.Preventive, DefaultDurationMinutes = 45, DefaultPrice = 900m, RequiresTooth = false, RequiresSurface = false },
                new Procedure { Code = "D1351", Name = "Pit & Fissure Sealant", Category = ProcedureCategory.Preventive, DefaultDurationMinutes = 20, DefaultPrice = 450m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D2391", Name = "Composite Resin Restoration (1 Surface)", Category = ProcedureCategory.Restorative, DefaultDurationMinutes = 30, DefaultPrice = 1100m, RequiresTooth = true, RequiresSurface = true },
                new Procedure { Code = "D2392", Name = "Composite Resin Restoration (2+ Surfaces)", Category = ProcedureCategory.Restorative, DefaultDurationMinutes = 45, DefaultPrice = 1600m, RequiresTooth = true, RequiresSurface = true },
                new Procedure { Code = "D3310", Name = "Endodontic Root Canal Therapy - Anterior", Category = ProcedureCategory.Endodontics, DefaultDurationMinutes = 60, DefaultPrice = 2800m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D3330", Name = "Endodontic Root Canal Therapy - Molar", Category = ProcedureCategory.Endodontics, DefaultDurationMinutes = 90, DefaultPrice = 4200m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D2740", Name = "Zirconia / Porcelain Full Crown", Category = ProcedureCategory.Prosthodontics, DefaultDurationMinutes = 60, DefaultPrice = 5500m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D7140", Name = "Simple Tooth Extraction", Category = ProcedureCategory.OralSurgery, DefaultDurationMinutes = 30, DefaultPrice = 800m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D7210", Name = "Surgical / Impacted Tooth Extraction", Category = ProcedureCategory.OralSurgery, DefaultDurationMinutes = 60, DefaultPrice = 2400m, RequiresTooth = true, RequiresSurface = false },
                new Procedure { Code = "D6010", Name = "Endosseous Dental Implant Placement", Category = ProcedureCategory.Prosthodontics, DefaultDurationMinutes = 90, DefaultPrice = 14000m, RequiresTooth = true, RequiresSurface = false }
            );
            await db.SaveChangesAsync(ct);
        }

        // 5. Optional Production Initial Admin Bootstrap (only when no Admin exists yet & explicitly configured)
        var initialAdminEmail = configuration["Seed:InitialAdmin:Email"];
        var initialAdminPassword = configuration["Seed:InitialAdmin:Password"];
        var initialAdminName = configuration["Seed:InitialAdmin:FullName"];
        if (!string.IsNullOrWhiteSpace(initialAdminEmail) && !string.IsNullOrWhiteSpace(initialAdminPassword))
        {
            var existingAdmins = await userManager.GetUsersInRoleAsync(ClinicRoles.Admin);
            if (existingAdmins.Count == 0)
            {
                await EnsureUserAsync(
                    userManager,
                    initialAdminEmail.Trim(),
                    string.IsNullOrWhiteSpace(initialAdminName) ? "Clinic Administrator" : initialAdminName.Trim(),
                    ClinicRoles.Admin,
                    initialAdminPassword);
            }
        }

        // 6. Optional Demo Users / Doctors / Sample Patient (Development or explicitly enabled)
        var seedDemo = configuration.GetValue<bool>("Seed:EnableDemoUsers");
        if (!seedDemo)
            return;

        var defaultPassword = configuration["Seed:DefaultPassword"];
        if (string.IsNullOrWhiteSpace(defaultPassword))
            return;

        await EnsureUserAsync(userManager, "admin@dentalclinic.local", "Dr. Ahmed Mansour (Admin)", ClinicRoles.Admin, defaultPassword);
        var recepUser = await EnsureUserAsync(userManager, "reception@dentalclinic.local", "Nourhan Hassan", ClinicRoles.Receptionist, defaultPassword);
        var acctUser = await EnsureUserAsync(userManager, "accountant@dentalclinic.local", "Karim Adel", ClinicRoles.Accountant, defaultPassword);
        var doc1User = await EnsureUserAsync(userManager, "dr.salma@dentalclinic.local", "Dr. Salma El-Sayed", ClinicRoles.Doctor, defaultPassword);
        var doc2User = await EnsureUserAsync(userManager, "dr.omar@dentalclinic.local", "Dr. Omar Tarek", ClinicRoles.Doctor, defaultPassword);

        if (!await db.Employees.AnyAsync(ct))
        {
            db.Employees.AddRange(
                new Employee { UserId = recepUser.Id, EmployeeCode = "EMP-001", FullName = recepUser.FullName, JobTitle = "Senior Receptionist", Phone = "+201011112222", Email = recepUser.Email, HireDate = new DateOnly(2024, 3, 1), BaseSalary = 9500m },
                new Employee { UserId = acctUser.Id, EmployeeCode = "EMP-002", FullName = acctUser.FullName, JobTitle = "Clinic Accountant", Phone = "+201033334444", Email = acctUser.Email, HireDate = new DateOnly(2024, 5, 15), BaseSalary = 12000m },
                new Employee { UserId = null, EmployeeCode = "EMP-003", FullName = "Mariam Samir", JobTitle = "Chairside Dental Assistant", Phone = "+201055556666", Email = null, HireDate = new DateOnly(2025, 1, 10), BaseSalary = 7000m }
            );
            await db.SaveChangesAsync(ct);
        }

        if (!await db.Doctors.AnyAsync(ct))
        {
            var op1 = await db.Operatories.OrderBy(o => o.Id).FirstAsync(ct);
            var op2 = await db.Operatories.OrderBy(o => o.Id).Skip(1).FirstAsync(ct);

            var d1 = new Doctor
            {
                UserId = doc1User.Id,
                DoctorCode = "DOC-001",
                FullName = doc1User.FullName,
                Specialization = "Endodontics & Restorative Dentistry",
                LicenseNumber = "EG-DENT-44120",
                Phone = "+201077778888",
                ConsultationFee = 400m,
                ColorHex = "#0D9488",
                IsActive = true
            };
            var d2 = new Doctor
            {
                UserId = doc2User.Id,
                DoctorCode = "DOC-002",
                FullName = doc2User.FullName,
                Specialization = "Oral Surgery & Prosthodontics",
                LicenseNumber = "EG-DENT-51903",
                Phone = "+201099990000",
                ConsultationFee = 500m,
                ColorHex = "#2563EB",
                IsActive = true
            };
            db.Doctors.AddRange(d1, d2);
            await db.SaveChangesAsync(ct);

            var workingDays = new[] { DayOfWeek.Saturday, DayOfWeek.Sunday, DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday };
            foreach (var day in workingDays)
            {
                db.DoctorSchedules.Add(new DoctorSchedule
                {
                    DoctorId = d1.Id,
                    DayOfWeek = day,
                    StartTime = new TimeOnly(9, 0),
                    EndTime = new TimeOnly(17, 0),
                    DefaultOperatoryId = op1.Id,
                    IsActive = true
                });
                db.DoctorSchedules.Add(new DoctorSchedule
                {
                    DoctorId = d2.Id,
                    DayOfWeek = day,
                    StartTime = new TimeOnly(12, 0),
                    EndTime = new TimeOnly(20, 0),
                    DefaultOperatoryId = op2.Id,
                    IsActive = true
                });
            }
            await db.SaveChangesAsync(ct);
        }

        if (!await db.Patients.AnyAsync(ct))
        {
            db.Patients.AddRange(
                new Patient
                {
                    PatientCode = "PAT-0001",
                    FirstName = "Youssef",
                    LastName = "Ibrahim",
                    DateOfBirth = new DateOnly(1992, 7, 14),
                    Gender = Gender.Male,
                    Phone = "+201223344556",
                    Email = "youssef.ibrahim@example.com",
                    Address = "Zamalek, Cairo",
                    Allergies = "Penicillin",
                    ChronicConditions = "None",
                    IsActive = true
                },
                new Patient
                {
                    PatientCode = "PAT-0002",
                    FirstName = "Hana",
                    LastName = "Mahmoud",
                    DateOfBirth = new DateOnly(2017, 4, 22),
                    Gender = Gender.Female,
                    Phone = "+201112233445",
                    Address = "Maadi, Cairo",
                    EmergencyContactName = "Mahmoud Ali (Father)",
                    EmergencyContactPhone = "+201112233445",
                    IsActive = true
                }
            );
            await db.SaveChangesAsync(ct);
        }
    }

    private static async Task<ApplicationUser> EnsureUserAsync(
        UserManager<ApplicationUser> userManager,
        string email,
        string fullName,
        string role,
        string password)
    {
        var user = await userManager.FindByEmailAsync(email);
        if (user is null)
        {
            user = new ApplicationUser
            {
                UserName = email,
                Email = email,
                EmailConfirmed = true,
                FullName = fullName,
                IsActive = true,
                CreatedAtUtc = DateTime.UtcNow
            };
            var res = await userManager.CreateAsync(user, password);
            if (!res.Succeeded)
                throw new InvalidOperationException($"Failed seeding user '{email}': {string.Join(", ", res.Errors.Select(e => e.Description))}");
        }

        if (!await userManager.IsInRoleAsync(user, role))
            await userManager.AddToRoleAsync(user, role);

        return user;
    }
}
