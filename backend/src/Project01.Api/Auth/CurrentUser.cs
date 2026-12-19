using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Auth;

public static class CurrentUser
{
    public static Guid? IdOrNull(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true) return null;
        try { return user.UserId(); } catch (UnauthorizedAccessException) { return null; }
    }

    public static Task<bool> IsAdminAsync(AppDbContext db, Guid userId, CancellationToken ct) =>
        db.Users.AnyAsync(u => u.Id == userId && u.Role == UserRole.Admin, ct);
}

/// <summary>Checks the admin role in the database on every request, so a removed admin loses access at once.</summary>
public class AdminOnlyFilter(AppDbContext db) : IEndpointFilter
{
    public async ValueTask<object?> InvokeAsync(EndpointFilterInvocationContext context, EndpointFilterDelegate next)
    {
        var id = CurrentUser.IdOrNull(context.HttpContext.User);
        if (id is null) return Results.Unauthorized();
        if (!await CurrentUser.IsAdminAsync(db, id.Value, context.HttpContext.RequestAborted))
            return Results.Problem(title: "Forbidden", detail: "Admins only.", statusCode: StatusCodes.Status403Forbidden);
        return await next(context);
    }
}

public class AdminOptions
{
    /// <summary>Phone numbers (any format) that become super admins when they sign in.</summary>
    public string[] Phones { get; set; } = [];
}
