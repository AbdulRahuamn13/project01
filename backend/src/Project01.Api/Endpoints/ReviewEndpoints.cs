using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class ReviewEndpoints
{
    public const int MaxReviewImages = 4;

    public record ReviewBody(int? Rating, string? Comment, List<string>? ImageUrls);
    public record ReplyBody(string? Text);
    public record ReportBody(string? Reason);

    public static void MapReviewEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapGet("/api/providers/{id:guid}/reviews", async (Guid id, string? sort, bool? withImages, int? page,
            int? pageSize, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            if (!await db.Providers.AnyAsync(x => x.Id == id, ct)) return Errors.NotFound("Provider not found.");
            var (p, size) = Paging.Clamp(page, pageSize);
            var me = CurrentUser.IdOrNull(http.User);

            var query = db.Reviews.AsNoTracking().Where(r => r.ProviderId == id && !r.IsHidden);
            if (withImages == true) query = query.Where(r => r.ImageUrls.Count > 0);
            var total = await query.CountAsync(ct);

            var ordered = sort?.ToLowerInvariant() switch
            {
                "highest" => query.OrderByDescending(r => r.Rating).ThenByDescending(r => r.CreatedAt),
                "lowest" => query.OrderBy(r => r.Rating).ThenByDescending(r => r.CreatedAt),
                _ => query.OrderByDescending(r => r.CreatedAt),
            };
            var rows = await ordered.ThenBy(r => r.Id).Include(r => r.Author)
                .Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new PagedResult<ReviewDto>(rows.Select(r => r.ToDto(me)).ToList(), total, p, size));
        }).WithTags("Reviews");

        app.MapPost("/api/providers/{id:guid}/reviews", async (Guid id, ReviewBody body, HttpContext http,
            AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var provider = await db.Providers.FirstOrDefaultAsync(x => x.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (provider.OwnerId == userId) return Errors.BadRequest("You can't review your own listing.");

            var error = Validate(body);
            if (error is not null) return error;

            if (await db.Reviews.AnyAsync(r => r.ProviderId == id && r.AuthorId == userId, ct))
                return Errors.Conflict("You have already reviewed this provider.");

            var review = new Review { ProviderId = id, AuthorId = userId, CreatedAt = clock.GetUtcNow() };
            Apply(body, review);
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
            return Results.Created($"/api/reviews/{review.Id}", review.ToDto(userId));
        }).WithTags("Reviews").RequireAuthorization();

        var r = app.MapGroup("/api/reviews/{id:guid}").WithTags("Reviews").RequireAuthorization();

        r.MapPut("", async (Guid id, ReviewBody body, HttpContext http, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var review = await db.Reviews.Include(x => x.Author).FirstOrDefaultAsync(x => x.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.AuthorId != userId) return Errors.Forbidden("You can only edit your own review.");

            var error = Validate(body);
            if (error is not null) return error;
            Apply(body, review);
            review.UpdatedAt = clock.GetUtcNow();
            await db.SaveChangesAsync(ct);
            await RatingAggregate.RefreshAsync(db, review.ProviderId, ct);
            return Results.Ok(review.ToDto(userId));
        });

        r.MapDelete("", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var review = await db.Reviews.FirstOrDefaultAsync(x => x.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.AuthorId != http.User.UserId()) return Errors.Forbidden("You can only delete your own review.");

            db.Reviews.Remove(review);
            await db.SaveChangesAsync(ct);
            await RatingAggregate.RefreshAsync(db, review.ProviderId, ct);
            return Results.NoContent();
        });

        r.MapPost("/reply", async (Guid id, ReplyBody body, HttpContext http, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var review = await db.Reviews.Include(x => x.Provider).Include(x => x.Author).FirstOrDefaultAsync(x => x.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.Provider!.OwnerId != userId) return Errors.Forbidden("Only the listing's owner can reply.");
            var text = body.Text?.Trim();
            if (string.IsNullOrEmpty(text) || text.Length > 1000)
                return Errors.Validation("text", "Reply must be 1–1000 characters.");

            review.OwnerReply = text;
            review.OwnerReplyAt = clock.GetUtcNow();
            await db.SaveChangesAsync(ct);
            return Results.Ok(review.ToDto(userId));
        });

        r.MapDelete("/reply", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var review = await db.Reviews.Include(x => x.Provider).FirstOrDefaultAsync(x => x.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.Provider!.OwnerId != http.User.UserId()) return Errors.Forbidden("Only the listing's owner can reply.");
            review.OwnerReply = null;
            review.OwnerReplyAt = null;
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        r.MapPost("/report", async (Guid id, ReportBody body, HttpContext http, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var review = await db.Reviews.FirstOrDefaultAsync(x => x.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            if (review.AuthorId == userId) return Errors.BadRequest("You can't report your own review.");
            var reason = body.Reason?.Trim();
            if (reason is null || reason.Length is < 3 or > 500)
                return Errors.Validation("reason", "Tell us why in 3–500 characters.");
            if (await db.ReviewReports.AnyAsync(x => x.ReviewId == id && x.ReporterId == userId, ct))
                return Errors.Conflict("You have already reported this review.");

            db.ReviewReports.Add(new ReviewReport { ReviewId = id, ReporterId = userId, Reason = reason, CreatedAt = clock.GetUtcNow() });
            try { await db.SaveChangesAsync(ct); }
            catch (DbUpdateException) { return Errors.Conflict("You have already reported this review."); }
            return Results.NoContent();
        });
    }

    private static IResult? Validate(ReviewBody body)
    {
        var v = new ValidationBag();
        if (body.Rating is null or < 1 or > 5) v.Add("rating", "Choose a rating from 1 to 5.");
        v.Length("comment", body.Comment, 0, 1000, "Comment");
        var images = body.ImageUrls ?? [];
        if (images.Count > MaxReviewImages) v.Add("imageUrls", $"Add up to {MaxReviewImages} photos.");
        else if (!images.All(UploadUrls.IsOwnUpload)) v.Add("imageUrls", "Upload the photos first.");
        return v.HasErrors ? v.ToResult() : null;
    }

    private static void Apply(ReviewBody body, Review review)
    {
        var comment = body.Comment?.Trim();
        review.Rating = body.Rating!.Value;
        review.Comment = string.IsNullOrEmpty(comment) ? null : comment;
        review.ImageUrls = body.ImageUrls?.Distinct().ToList() ?? [];
    }
}

public static class RatingAggregate
{
    /// <summary>Recomputes the cached average and count. Hidden reviews don't count.</summary>
    public static async Task RefreshAsync(AppDbContext db, Guid providerId, CancellationToken ct)
    {
        var stats = await db.Reviews.Where(r => r.ProviderId == providerId && !r.IsHidden)
            .GroupBy(_ => 1)
            .Select(g => new { Count = g.Count(), Avg = g.Average(r => (double)r.Rating) })
            .FirstOrDefaultAsync(ct);

        await db.Providers.Where(p => p.Id == providerId).ExecuteUpdateAsync(s => s
            .SetProperty(p => p.ReviewCount, stats == null ? 0 : stats.Count)
            .SetProperty(p => p.AverageRating, stats == null ? 0 : stats.Avg), ct);
    }
}
