using System.Security.Claims;
using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class ReviewEndpoints
{
    public record CreateReviewBody(int? Rating, string? Comment);

    public static void MapReviewEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/providers/{id:guid}/reviews", async (Guid id, int? page, int? pageSize, HttpContext http,
            AppDbContext db, CancellationToken ct) =>
        {
            if (!await db.Providers.AnyAsync(x => x.Id == id, ct)) return Errors.NotFound("Provider not found.");
            var (p, size) = Paging.Clamp(page, pageSize);
            var me = CurrentUserOrNull(http.User);

            var query = db.Reviews.AsNoTracking().Where(r => r.ProviderId == id);
            var total = await query.CountAsync(ct);
            var rows = await query.Include(r => r.Author)
                .OrderByDescending(r => r.CreatedAt).ThenBy(r => r.Id)
                .Skip((p - 1) * size).Take(size).ToListAsync(ct);

            var items = rows.Select(r => ToDto(r, me)).ToList();
            return Results.Ok(new PagedResult<ReviewDto>(items, total, p, size));
        }).WithTags("Reviews");

        app.MapPost("/api/providers/{id:guid}/reviews", async (Guid id, CreateReviewBody body, HttpContext http,
            AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var provider = await db.Providers.FirstOrDefaultAsync(x => x.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (provider.OwnerId == userId) return Errors.BadRequest("You can't review your own listing.");

            var v = new ValidationBag();
            if (body.Rating is null or < 1 or > 5) v.Add("rating", "Choose a rating from 1 to 5.");
            v.Length("comment", body.Comment, 0, 1000, "Comment");
            if (v.HasErrors) return v.ToResult();

            if (await db.Reviews.AnyAsync(r => r.ProviderId == id && r.AuthorId == userId, ct))
                return Errors.Conflict("You have already reviewed this provider.");

            var comment = body.Comment?.Trim();
            var review = new Review
            {
                ProviderId = id,
                AuthorId = userId,
                Rating = body.Rating!.Value,
                Comment = string.IsNullOrEmpty(comment) ? null : comment,
                CreatedAt = clock.GetUtcNow(),
            };
            db.Reviews.Add(review);
            try
            {
                await db.SaveChangesAsync(ct);
            }
            catch (DbUpdateException)
            {
                // Two requests raced past the check above; the unique index caught the second.
                return Errors.Conflict("You have already reviewed this provider.");
            }

            await RatingAggregate.RefreshAsync(db, id, ct);
            review.Author = await db.Users.FindAsync([userId], ct);
            return Results.Created($"/api/reviews/{review.Id}", ToDto(review, userId));
        }).WithTags("Reviews").RequireAuthorization();

        app.MapDelete("/api/reviews/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var review = await db.Reviews.FirstOrDefaultAsync(r => r.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.AuthorId != http.User.UserId()) return Errors.Forbidden("You can only delete your own review.");

            db.Reviews.Remove(review);
            await db.SaveChangesAsync(ct);
            await RatingAggregate.RefreshAsync(db, review.ProviderId, ct);
            return Results.NoContent();
        }).WithTags("Reviews").RequireAuthorization();
    }

    private static Guid? CurrentUserOrNull(ClaimsPrincipal user)
    {
        if (user.Identity?.IsAuthenticated != true) return null;
        try { return user.UserId(); } catch (UnauthorizedAccessException) { return null; }
    }

    private static ReviewDto ToDto(Review r, Guid? me) => new(
        r.Id, r.Rating, r.Comment, r.Author is null ? "User" : Mapping.DisplayName(r.Author), r.CreatedAt,
        me is not null && r.AuthorId == me);
}

public static class RatingAggregate
{
    public static async Task RefreshAsync(AppDbContext db, Guid providerId, CancellationToken ct)
    {
        var stats = await db.Reviews.Where(r => r.ProviderId == providerId)
            .GroupBy(_ => 1)
            .Select(g => new { Count = g.Count(), Avg = g.Average(r => (double)r.Rating) })
            .FirstOrDefaultAsync(ct);

        await db.Providers.Where(p => p.Id == providerId).ExecuteUpdateAsync(s => s
            .SetProperty(p => p.ReviewCount, stats == null ? 0 : stats.Count)
            .SetProperty(p => p.AverageRating, stats == null ? 0 : stats.Avg), ct);
    }
}
