using Microsoft.AspNetCore.Identity;

namespace DentalClinic.Infrastructure.Identity;

public class ApplicationUser : IdentityUser<int>
{
    public string FullName { get; set; } = string.Empty;
    public bool IsActive { get; set; } = true;
    public DateTime CreatedAtUtc { get; set; }
}

public class ApplicationRole : IdentityRole<int>
{
    public string? Description { get; set; }
}
