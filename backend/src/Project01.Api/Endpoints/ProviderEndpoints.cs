using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class ProviderEndpoints
{
    public record CreateProviderBody(string? Name, int? CategoryId, string? Phone, string? Area, string? Description);

    public static void MapProviderEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/providers").WithTags("Providers");

        g.MapGet("", async (int? categoryId, string? q, string? sort, int? page, int? pageSize,
            AppDbContext db, CancellationToken ct) =>
        {
            var (p, size) = Paging.Clamp(page, pageSize);
            var query = db.Providers.AsNoTracking().Include(x => x.Category).AsQueryable();

            if (categoryId is not null) query = query.Where(x => x.CategoryId == categoryId);
            if (!string.IsNullOrWhiteSpace(q))
            {
                var pattern = "%" + EscapeLike(q.Trim()) + "%";
                query = query.Where(x => EF.Functions.ILike(x.Name, pattern, "\\")
                                         || EF.Functions.ILike(x.Area, pattern, "\\")
                                         || EF.Functions.ILike(x.Description, pattern, "\\"));
            }

            query = (sort?.ToLowerInvariant()) switch
            {
                "newest" => query.OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id),
                "name" => query.OrderBy(x => x.Name).ThenBy(x => x.Id),
                _ => query.OrderByDescending(x => x.AverageRating).ThenByDescending(x => x.ReviewCount)
                    .ThenBy(x => x.Name).ThenBy(x => x.Id),
            };

            var total = await query.CountAsync(ct);
            var items = await query.Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new PagedResult<ProviderSummaryDto>(items.Select(x => x.ToSummary()).ToList(), total, p, size));
        });

        g.MapGet("/{id:guid}", async (Guid id, AppDbContext db, CancellationToken ct) =>
        {
            var provider = await db.Providers.AsNoTracking().Include(x => x.Category)
                .FirstOrDefaultAsync(x => x.Id == id, ct);
            return provider is null ? Errors.NotFound("Provider not found.") : Results.Ok(provider.ToDetail());
        });

        g.MapGet("/{id:guid}/phone", async (Guid id, AppDbContext db, CancellationToken ct) =>
        {
            var phone = await db.Providers.Where(x => x.Id == id).Select(x => x.Phone).FirstOrDefaultAsync(ct);
            return phone is null ? Errors.NotFound("Provider not found.") : Results.Ok(new { phone });
        }).RequireAuthorization();

        g.MapPost("", async (CreateProviderBody body, HttpContext http, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            if (await db.Providers.AnyAsync(x => x.OwnerId == userId, ct))
                return Errors.Conflict("You already have a listing.");

            var v = new ValidationBag();
            v.Length("name", body.Name, 2, 100, "Name");
            v.Length("area", body.Area, 2, 100, "Area");
            v.Length("description", body.Description, 0, 1000, "Description");
            var phone = PhoneNumber.Normalize(body.Phone);
            if (phone is null) v.Add("phone", "Enter a valid mobile number.");
            Category? category = null;
            if (body.CategoryId is null) v.Add("categoryId", "Choose a category.");
            else
            {
                category = await db.Categories.FindAsync([body.CategoryId.Value], ct);
                if (category is null) v.Add("categoryId", "Choose a valid category.");
            }
            if (v.HasErrors) return v.ToResult();

            var provider = new Provider
            {
                OwnerId = userId,
                Name = body.Name!.Trim(),
                CategoryId = category!.Id,
                Category = category,
                Phone = phone!,
                Area = body.Area!.Trim(),
                Description = body.Description?.Trim() ?? "",
                CreatedAt = clock.GetUtcNow(),
            };
            db.Providers.Add(provider);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/providers/{provider.Id}", provider.ToDetail());
        }).RequireAuthorization();
    }

    private static string EscapeLike(string s) =>
        s.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
