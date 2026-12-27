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

        if (db.Database.IsSqlServer())
        {
            // Serialize concurrent startup seeding across instances and keep compatible with EnableRetryOnFailure (DCMS-076 / DB-028)
            await db.ExecuteInTransactionAsync(async innerCt =>
            {
                db.ChangeTracker.Clear();
                await db.AcquireAppLockAsync(
                    "DCMS_Startup_Seed",
                    30_000,
                    "Database startup seeding lock could not be acquired. Please retry startup.",
                    innerCt);
                await SeedCoreAsync(db, roleManager, userManager, configuration, innerCt);
                return true;
            }, ct);
        }
        else
        {
            await SeedCoreAsync(db, roleManager, userManager, configuration, ct);
        }
    }

    private static async Task SeedCoreAsync(
        ApplicationDbContext db,
        RoleManager<ApplicationRole> roleManager,
        UserManager<ApplicationUser> userManager,
        IConfiguration configuration,
        CancellationToken ct)
    {
        // 1. Seed Roles
        var roleDescriptions = new Dictionary<string, string>
        {
            [ClinicRoles.Admin] = "Dental Clinic Owner / System Administrator",
            [ClinicRoles.Receptionist] = "Dental Front Desk & Appointment Coordinator",
            [ClinicRoles.Doctor] = "Dentist / Dental Specialist",
            [ClinicRoles.Accountant] = "Dental Billing & Financial Officer",
            [ClinicRoles.Patient] = "Dental Clinic Patient (Self-Service Portal)"
        };

        foreach (var (roleName, desc) in roleDescriptions)
        {
            if (!await roleManager.RoleExistsAsync(roleName))
            {
                var roleResult = await roleManager.CreateAsync(new ApplicationRole { Name = roleName, Description = desc });
                if (!roleResult.Succeeded)
                    throw new InvalidOperationException($"Failed seeding role '{roleName}': {string.Join(", ", roleResult.Errors.Select(e => e.Description))}");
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
                ClinicName = "MediCare Dental Clinic",
                Phone = "+20 100 000 0000",
                Email = "contact@medicare-dental.local",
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

        // 4. Seed Default Dental Procedures (idempotent by CDT procedure code)
        var defaultProcedures = new[]
        {
            new Procedure { Code = "D0150", Name = "Comprehensive Oral Evaluation", Category = ProcedureCategory.Diagnostic, DefaultDurationMinutes = 30, DefaultPrice = 400m, RequiresTooth = false, RequiresSurface = false },
            new Procedure { Code = "D0210", Name = "Intraoral Periapical X-Ray", Category = ProcedureCategory.Diagnostic, DefaultDurationMinutes = 15, DefaultPrice = 200m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D1110", Name = "Teeth Cleaning (Scaling & Polishing)", Category = ProcedureCategory.Preventive, DefaultDurationMinutes = 45, DefaultPrice = 900m, RequiresTooth = false, RequiresSurface = false },
            new Procedure { Code = "D1351", Name = "Pit & Fissure Sealant", Category = ProcedureCategory.Preventive, DefaultDurationMinutes = 20, DefaultPrice = 450m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D2391", Name = "Tooth Filling — Composite Resin (1 Surface)", Category = ProcedureCategory.Restorative, DefaultDurationMinutes = 30, DefaultPrice = 1100m, RequiresTooth = true, RequiresSurface = true },
            new Procedure { Code = "D2392", Name = "Tooth Filling — Composite Resin (2+ Surfaces)", Category = ProcedureCategory.Restorative, DefaultDurationMinutes = 45, DefaultPrice = 1600m, RequiresTooth = true, RequiresSurface = true },
            new Procedure { Code = "D3310", Name = "Root Canal Treatment — Anterior", Category = ProcedureCategory.Endodontics, DefaultDurationMinutes = 60, DefaultPrice = 2800m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D3330", Name = "Root Canal Treatment — Molar", Category = ProcedureCategory.Endodontics, DefaultDurationMinutes = 90, DefaultPrice = 4200m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D4341", Name = "Periodontal Scaling & Root Planing", Category = ProcedureCategory.Periodontics, DefaultDurationMinutes = 45, DefaultPrice = 1500m, RequiresTooth = false, RequiresSurface = false },
            new Procedure { Code = "D2740", Name = "Dental Crown (Zirconia / Porcelain)", Category = ProcedureCategory.Prosthodontics, DefaultDurationMinutes = 60, DefaultPrice = 5500m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D6240", Name = "Dental Bridge (Porcelain Fused)", Category = ProcedureCategory.Prosthodontics, DefaultDurationMinutes = 60, DefaultPrice = 7500m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D7140", Name = "Simple Tooth Extraction", Category = ProcedureCategory.OralSurgery, DefaultDurationMinutes = 30, DefaultPrice = 800m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D7210", Name = "Surgical / Impacted Tooth Extraction", Category = ProcedureCategory.OralSurgery, DefaultDurationMinutes = 60, DefaultPrice = 2400m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D6010", Name = "Dental Implant Placement", Category = ProcedureCategory.Prosthodontics, DefaultDurationMinutes = 90, DefaultPrice = 14000m, RequiresTooth = true, RequiresSurface = false },
            new Procedure { Code = "D8090", Name = "Orthodontic Consultation & Braces Plan", Category = ProcedureCategory.Orthodontics, DefaultDurationMinutes = 45, DefaultPrice = 600m, RequiresTooth = false, RequiresSurface = false },
            new Procedure { Code = "D9972", Name = "In-Office Teeth Whitening", Category = ProcedureCategory.Preventive, DefaultDurationMinutes = 45, DefaultPrice = 2500m, RequiresTooth = false, RequiresSurface = false }
        };

        var existingCodes = await db.Procedures.Select(p => p.Code).ToListAsync(ct);
        var missingProcs = defaultProcedures
            .Where(p => !existingCodes.Contains(p.Code, StringComparer.OrdinalIgnoreCase))
            .ToList();
        if (missingProcs.Count > 0)
        {
            db.Procedures.AddRange(missingProcs);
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
        var doc3User = await EnsureUserAsync(userManager, "dr.nadia@dentalclinic.local", "Dr. Nadia Samir", ClinicRoles.Doctor, defaultPassword);
        var doc4User = await EnsureUserAsync(userManager, "dr.mostafa@dentalclinic.local", "Dr. Mostafa Hany", ClinicRoles.Doctor, defaultPassword);
        var demoPatientUser = await EnsureUserAsync(userManager, "patient@dentalclinic.local", "Youssef Ibrahim", ClinicRoles.Patient, defaultPassword);

        var defaultEmployees = new[]
        {
            new Employee { UserId = recepUser.Id, EmployeeCode = "EMP-001", FullName = recepUser.FullName, JobTitle = "Senior Receptionist", Phone = "+201011112222", Email = recepUser.Email, HireDate = new DateOnly(2024, 3, 1), BaseSalary = 9500m },
            new Employee { UserId = acctUser.Id, EmployeeCode = "EMP-002", FullName = acctUser.FullName, JobTitle = "Clinic Accountant", Phone = "+201033334444", Email = acctUser.Email, HireDate = new DateOnly(2024, 5, 15), BaseSalary = 12000m },
            new Employee { UserId = null, EmployeeCode = "EMP-003", FullName = "Mariam Samir", JobTitle = "Chairside Dental Assistant", Phone = "+201055556666", Email = null, HireDate = new DateOnly(2025, 1, 10), BaseSalary = 7000m }
        };

        var existingEmpCodes = await db.Employees.Select(e => e.EmployeeCode).ToListAsync(ct);
        var existingEmpUserIds = await db.Employees.Where(e => e.UserId != null).Select(e => e.UserId!.Value).ToListAsync(ct);
        var missingEmployees = defaultEmployees
            .Where(e => !existingEmpCodes.Contains(e.EmployeeCode, StringComparer.OrdinalIgnoreCase) &&
                        (!e.UserId.HasValue || !existingEmpUserIds.Contains(e.UserId.Value)))
            .ToList();
        if (missingEmployees.Count > 0)
        {
            db.Employees.AddRange(missingEmployees);
            await db.SaveChangesAsync(ct);
        }

        var op1 = await db.Operatories.OrderBy(o => o.Id).FirstAsync(ct);
        var op2 = await db.Operatories.OrderBy(o => o.Id).Skip(1).FirstOrDefaultAsync(ct) ?? op1;
        var op3 = await db.Operatories.OrderBy(o => o.Id).Skip(2).FirstOrDefaultAsync(ct) ?? op1;
        var workingDays = new[] { DayOfWeek.Saturday, DayOfWeek.Sunday, DayOfWeek.Monday, DayOfWeek.Tuesday, DayOfWeek.Wednesday, DayOfWeek.Thursday };

        var demoDentists = new[]
        {
            (User: doc1User, Code: "DOC-001", Spec: "Endodontics", License: "EG-DENT-44120", Phone: "+201077778888", Fee: 400m, Color: "#0F766E", Start: new TimeOnly(9, 0), End: new TimeOnly(17, 0), Op: op1),
            (User: doc2User, Code: "DOC-002", Spec: "Oral Surgery", License: "EG-DENT-51903", Phone: "+201099990000", Fee: 500m, Color: "#2563EB", Start: new TimeOnly(12, 0), End: new TimeOnly(20, 0), Op: op2),
            (User: doc3User, Code: "DOC-003", Spec: "Orthodontics", License: "EG-DENT-61240", Phone: "+201066554433", Fee: 450m, Color: "#7C3AED", Start: new TimeOnly(10, 0), End: new TimeOnly(18, 0), Op: op3),
            (User: doc4User, Code: "DOC-004", Spec: "General Dentistry", License: "EG-DENT-70815", Phone: "+201022334411", Fee: 350m, Color: "#047857", Start: new TimeOnly(9, 0), End: new TimeOnly(17, 0), Op: op1)
        };

        foreach (var item in demoDentists)
        {
            if (!await db.Doctors.AnyAsync(d => d.UserId == item.User.Id, ct))
            {
                var doc = new Doctor
                {
                    UserId = item.User.Id,
                    DoctorCode = item.Code,
                    FullName = item.User.FullName,
                    Specialization = item.Spec,
                    LicenseNumber = item.License,
                    Phone = item.Phone,
                    ConsultationFee = item.Fee,
                    ColorHex = item.Color,
                    IsActive = true
                };
                db.Doctors.Add(doc);
                await db.SaveChangesAsync(ct);

                foreach (var day in workingDays)
                {
                    db.DoctorSchedules.Add(new DoctorSchedule
                    {
                        DoctorId = doc.Id,
                        DayOfWeek = day,
                        StartTime = item.Start,
                        EndTime = item.End,
                        DefaultOperatoryId = item.Op.Id,
                        IsActive = true
                    });
                }
                await db.SaveChangesAsync(ct);
            }
        }

        if (!await db.Patients.AnyAsync(ct))
        {
            db.Patients.AddRange(
                new Patient
                {
                    UserId = demoPatientUser.Id,
                    PatientCode = "PAT-0001",
                    FirstName = "Youssef",
                    LastName = "Ibrahim",
                    DateOfBirth = new DateOnly(1992, 7, 14),
                    Gender = Gender.Male,
                    Phone = "+201223344556",
                    Email = "patient@dentalclinic.local",
                    Address = "Zamalek, Cairo",
                    Allergies = "Penicillin",
                    ChronicConditions = null,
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
        else
        {
            var firstPat = await db.Patients.FirstOrDefaultAsync(p => p.PatientCode == "PAT-0001", ct);
            if (firstPat is not null && firstPat.UserId is null && !await db.Patients.AnyAsync(p => p.UserId == demoPatientUser.Id, ct))
            {
                firstPat.UserId = demoPatientUser.Id;
                await db.SaveChangesAsync(ct);
            }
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
        {
            var roleRes = await userManager.AddToRoleAsync(user, role);
            if (!roleRes.Succeeded)
                throw new InvalidOperationException($"Failed assigning role '{role}' to user '{email}': {string.Join(", ", roleRes.Errors.Select(e => e.Description))}");
        }

        return user;
    }
}
