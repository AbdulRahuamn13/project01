using Microsoft.EntityFrameworkCore;
using Project01.Api.Data;

namespace Project01.Api.Endpoints;

public static class CategoryEndpoints
{
    public static void MapCategoryEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/categories", async (AppDbContext db, CancellationToken ct) =>
        {
            var rows = await db.Categories
                .OrderBy(c => c.Name)
                .Select(c => new { c.Id, c.Slug, c.Name, c.Kind, Count = c.Providers.Count })
                .ToListAsync(ct);
            return Results.Ok(rows.Select(c => new CategoryDto(c.Id, c.Slug, c.Name, Mapping.KindName(c.Kind), c.Count)));
        }).WithTags("Categories");
    }
}
