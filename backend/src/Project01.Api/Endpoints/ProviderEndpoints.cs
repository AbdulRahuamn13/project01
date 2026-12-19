using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class ProviderEndpoints
{
    public const int MaxImages = 12;

    public record ImageBody(string? Url, string? Caption);
    public record VerificationBody(string? Message, List<string>? EvidenceUrls);

    public static void MapProviderEndpoints(this IEndpointRouteBuilder app)
    {
        var g = app.MapGroup("/api/providers").WithTags("Providers");

        g.MapGet("", async ([AsParameters] ProviderQuery query, AppDbContext db, CancellationToken ct) =>
        {
            var result = await ProviderSearch.RunAsync(query, db, ct);
            return result.Error ?? Results.Ok(result.Page);
        });

        g.MapGet("/{id:guid}", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var provider = await ProviderInput.LoadFullAsync(db, id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            var breakdown = await ProviderInput.BreakdownAsync(db, id, ct);
            return Results.Ok(provider.ToDetail(breakdown, CurrentUser.IdOrNull(http.User)));
        });

        g.MapGet("/{id:guid}/phone", async (Guid id, AppDbContext db, CancellationToken ct) =>
        {
            var phone = await db.Providers.Where(x => x.Id == id).Select(x => x.Phone).FirstOrDefaultAsync(ct);
            return phone is null ? Errors.NotFound("Provider not found.") : Results.Ok(new { phone });
        }).RequireAuthorization();

        g.MapPost("", async (ProviderBody body, HttpContext http, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var user = await db.Users.FirstOrDefaultAsync(u => u.Id == userId, ct);
            if (user is null) return Results.Unauthorized();
            if (await db.Providers.AnyAsync(x => x.OwnerId == userId, ct))
                return Errors.Conflict("You already have a listing.");

            var provider = new Provider { Name = "", Phone = "", Area = "", OwnerId = userId, CreatedAt = clock.GetUtcNow() };
            var error = await ProviderInput.ApplyAsync(body, provider, db, ct);
            if (error is not null) return error;

            db.Providers.Add(provider);
            user.Onboarded = true;
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/providers/{provider.Id}",
                provider.ToDetail(EmptyBreakdown, userId, exact: true));
        }).RequireAuthorization();

        g.MapPut("/{id:guid}", async (Guid id, ProviderBody body, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var provider = await ProviderInput.LoadFullAsync(db, id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            var userId = http.User.UserId();
            if (!await CanManageAsync(provider, userId, db, ct)) return Errors.Forbidden("This isn't your listing.");

            var error = await ProviderInput.ApplyAsync(body, provider, db, ct);
            if (error is not null) return error;
            await db.SaveChangesAsync(ct);
            return Results.Ok(provider.ToDetail(await ProviderInput.BreakdownAsync(db, id, ct), userId, exact: true));
        }).RequireAuthorization();

        g.MapPost("/{id:guid}/images", async (Guid id, ImageBody body, HttpContext http, AppDbContext db,
            TimeProvider clock, CancellationToken ct) =>
        {
            var provider = await db.Providers.Include(p => p.Images).FirstOrDefaultAsync(p => p.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (!await CanManageAsync(provider, http.User.UserId(), db, ct)) return Errors.Forbidden("This isn't your listing.");
            if (!UploadUrls.IsOwnUpload(body.Url)) return Errors.Validation("url", "Upload the image first.");
            var caption = body.Caption?.Trim();
            if (caption?.Length > 200) return Errors.Validation("caption", "Caption can be at most 200 characters.");
            if (provider.Images.Count >= MaxImages)
                return Errors.Validation("url", $"You can add up to {MaxImages} photos.");

            var image = new ProviderImage
            {
                ProviderId = id, Url = body.Url!, Caption = string.IsNullOrEmpty(caption) ? null : caption,
                CreatedAt = clock.GetUtcNow(),
            };
            db.ProviderImages.Add(image);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/providers/{id}/images/{image.Id}", new ProviderImageDto(image.Id, image.Url, image.Caption));
        }).RequireAuthorization();

        g.MapDelete("/{id:guid}/images/{imageId:guid}", async (Guid id, Guid imageId, HttpContext http, AppDbContext db,
            CancellationToken ct) =>
        {
            var provider = await db.Providers.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (!await CanManageAsync(provider, http.User.UserId(), db, ct)) return Errors.Forbidden("This isn't your listing.");
            var deleted = await db.ProviderImages.Where(i => i.Id == imageId && i.ProviderId == id).ExecuteDeleteAsync(ct);
            return deleted == 0 ? Errors.NotFound("Photo not found.") : Results.NoContent();
        }).RequireAuthorization();

        g.MapPost("/{id:guid}/verification-requests", async (Guid id, VerificationBody body, HttpContext http,
            AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var provider = await db.Providers.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (provider.OwnerId != http.User.UserId()) return Errors.Forbidden("This isn't your listing.");
            if (provider.IsVerified) return Errors.Conflict("Your listing is already verified.");
            if (await db.VerificationRequests.AnyAsync(v => v.ProviderId == id && v.Status == VerificationStatus.Pending, ct))
                return Errors.Conflict("You already have a request waiting for review.");

            var v = new ValidationBag();
            v.Length("message", body.Message, 0, 1000, "Message");
            var evidence = body.EvidenceUrls ?? [];
            if (evidence.Count is < 1 or > 5) v.Add("evidenceUrls", "Add 1 to 5 photos as proof.");
            else if (!evidence.All(UploadUrls.IsOwnUpload)) v.Add("evidenceUrls", "Upload the photos first.");
            if (v.HasErrors) return v.ToResult();

            var request = new VerificationRequest
            {
                ProviderId = id, Provider = provider, Message = body.Message?.Trim() ?? "",
                EvidenceUrls = evidence, CreatedAt = clock.GetUtcNow(),
            };
            db.VerificationRequests.Add(request);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/providers/{id}/verification-requests/{request.Id}", request.ToDto());
        }).RequireAuthorization();

        g.MapGet("/{id:guid}/verification-requests", async (Guid id, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var provider = await db.Providers.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            if (!await CanManageAsync(provider, http.User.UserId(), db, ct)) return Errors.Forbidden("This isn't your listing.");
            var list = await db.VerificationRequests.Include(v => v.Provider).Where(v => v.ProviderId == id)
                .OrderByDescending(v => v.CreatedAt).ToListAsync(ct);
            return Results.Ok(list.Select(v => v.ToDto()));
        }).RequireAuthorization();
    }

    public static readonly IReadOnlyDictionary<string, int> EmptyBreakdown =
        Enumerable.Range(1, 5).ToDictionary(i => i.ToString(), _ => 0);

    public static async Task<bool> CanManageAsync(Provider provider, Guid userId, AppDbContext db, CancellationToken ct) =>
        provider.OwnerId == userId || await CurrentUser.IsAdminAsync(db, userId, ct);
}
