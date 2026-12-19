using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class AdminEndpoints
{
    public record RoleBody(string? Role);
    public record VerifiedBody(bool IsVerified);
    public record DecisionBody(bool Approve, string? Note);
    public record ResolveBody(string? Action);
    public record HiddenBody(bool Hidden);
    public record CategoryBody(string? Name, string? Slug, string? Kind);

    public static void MapAdminEndpoints(this IEndpointRouteBuilder app)
    {
        var a = app.MapGroup("/api/admin").WithTags("Admin").RequireAuthorization().AddEndpointFilter<AdminOnlyFilter>();

        a.MapGet("/stats", async (AppDbContext db, CancellationToken ct) => Results.Ok(new
        {
            users = await db.Users.CountAsync(ct),
            providers = await db.Providers.CountAsync(ct),
            verifiedProviders = await db.Providers.CountAsync(p => p.IsVerified, ct),
            reviews = await db.Reviews.CountAsync(ct),
            pendingVerifications = await db.VerificationRequests.CountAsync(v => v.Status == VerificationStatus.Pending, ct),
            openReports = await db.ReviewReports.CountAsync(r => r.Status == ReportStatus.Open, ct),
        }));

        // Users
        a.MapGet("/users", async (string? q, int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
        {
            var (p, size) = Paging.Clamp(page, pageSize);
            var query = db.Users.AsNoTracking().Include(u => u.Provider).AsQueryable();
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = "%" + q.Trim().Replace("%", "").Replace("_", "") + "%";
                query = query.Where(u => EF.Functions.ILike(u.Phone, term) || (u.Name != null && EF.Functions.ILike(u.Name, term)));
            }
            var total = await query.CountAsync(ct);
            var items = await query.OrderByDescending(u => u.CreatedAt).ThenBy(u => u.Id)
                .Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new PagedResult<AdminUserDto>(items.Select(u => u.ToAdmin()).ToList(), total, p, size));
        });

        a.MapPut("/users/{id:guid}/role", async (Guid id, RoleBody body, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            if (!Enum.TryParse<UserRole>(body.Role, true, out var role) || !Enum.IsDefined(role))
                return Errors.Validation("role", "role must be user or admin.");
            var user = await db.Users.Include(u => u.Provider).FirstOrDefaultAsync(u => u.Id == id, ct);
            if (user is null) return Errors.NotFound("User not found.");
            if (user.Id == http.User.UserId() && role != UserRole.Admin)
                return Errors.BadRequest("You can't remove your own admin role.");
            user.Role = role;
            await db.SaveChangesAsync(ct);
            return Results.Ok(user.ToAdmin());
        });

        // Providers
        a.MapGet("/providers", async (string? q, bool? verified, int? page, int? pageSize, AppDbContext db, CancellationToken ct) =>
        {
            var (p, size) = Paging.Clamp(page, pageSize);
            var query = db.Providers.AsNoTracking().Include(x => x.Category).Include(x => x.Owner).AsQueryable();
            if (verified is not null) query = query.Where(x => x.IsVerified == verified);
            if (!string.IsNullOrWhiteSpace(q))
            {
                var term = "%" + q.Trim().Replace("%", "").Replace("_", "") + "%";
                query = query.Where(x => EF.Functions.ILike(x.Name, term) || EF.Functions.ILike(x.Area, term)
                                         || EF.Functions.ILike(x.Phone, term));
            }
            var total = await query.CountAsync(ct);
            var items = await query.OrderByDescending(x => x.CreatedAt).ThenBy(x => x.Id)
                .Skip((p - 1) * size).Take(size).ToListAsync(ct);
            return Results.Ok(new PagedResult<AdminProviderDto>(items.Select(x => x.ToAdmin()).ToList(), total, p, size));
        });

        a.MapPost("/providers", async (ProviderBody body, HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var provider = new Provider { Name = "", Phone = "", Area = "", CreatedAt = clock.GetUtcNow(), IsVerified = body.IsVerified ?? true };
            var error = await ProviderInput.ApplyAsync(body, provider, db, ct);
            if (error is not null) return error;

            if (!string.IsNullOrWhiteSpace(body.OwnerPhone))
            {
                var ownerPhone = PhoneNumber.Normalize(body.OwnerPhone);
                if (ownerPhone is null) return Errors.Validation("ownerPhone", "Enter a valid mobile number.");
                var owner = await db.Users.Include(u => u.Provider).FirstOrDefaultAsync(u => u.Phone == ownerPhone, ct);
                if (owner?.Provider is not null) return Errors.Conflict("That person already has a listing.");
                if (owner is null)
                {
                    owner = new User { Phone = ownerPhone, CreatedAt = clock.GetUtcNow() };
                    db.Users.Add(owner);
                }
                owner.Onboarded = true;
                provider.Owner = owner;
            }

            db.Providers.Add(provider);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/providers/{provider.Id}",
                provider.ToDetail(ProviderEndpoints.EmptyBreakdown, http.User.UserId(), exact: true));
        });

        a.MapPut("/providers/{id:guid}/verified", async (Guid id, VerifiedBody body, AppDbContext db, CancellationToken ct) =>
        {
            var n = await db.Providers.Where(p => p.Id == id)
                .ExecuteUpdateAsync(s => s.SetProperty(p => p.IsVerified, body.IsVerified), ct);
            return n == 0 ? Errors.NotFound("Provider not found.") : Results.NoContent();
        });

        a.MapDelete("/providers/{id:guid}", async (Guid id, AppDbContext db, CancellationToken ct) =>
        {
            var provider = await db.Providers.FirstOrDefaultAsync(p => p.Id == id, ct);
            if (provider is null) return Errors.NotFound("Provider not found.");
            db.Providers.Remove(provider);
            await db.SaveChangesAsync(ct);
            return Results.NoContent();
        });

        // Verification requests
        a.MapGet("/verification-requests", async (string? status, AppDbContext db, CancellationToken ct) =>
        {
            var s = VerificationStatus.Pending;
            if (status is not null && !Enum.TryParse(status, true, out s))
                return Errors.Validation("status", "status must be pending, approved or rejected.");
            var query = db.VerificationRequests.AsNoTracking().Include(v => v.Provider).Where(v => v.Status == s);
            query = s == VerificationStatus.Pending ? query.OrderBy(v => v.CreatedAt) : query.OrderByDescending(v => v.DecidedAt);
            var list = await query.Take(200).ToListAsync(ct);
            return Results.Ok(list.Select(v => v.ToDto()));
        });

        a.MapPost("/verification-requests/{id:guid}/decision", async (Guid id, DecisionBody body, AppDbContext db,
            TimeProvider clock, CancellationToken ct) =>
        {
            var request = await db.VerificationRequests.Include(v => v.Provider).FirstOrDefaultAsync(v => v.Id == id, ct);
            if (request is null) return Errors.NotFound("Request not found.");
            if (request.Status != VerificationStatus.Pending) return Errors.Conflict("This request was already decided.");
            var note = body.Note?.Trim();
            if (note?.Length > 1000) return Errors.Validation("note", "Note can be at most 1000 characters.");

            request.Status = body.Approve ? VerificationStatus.Approved : VerificationStatus.Rejected;
            request.AdminNote = string.IsNullOrEmpty(note) ? null : note;
            request.DecidedAt = clock.GetUtcNow();
            if (body.Approve) request.Provider!.IsVerified = true;
            await db.SaveChangesAsync(ct);
            return Results.Ok(request.ToDto());
        });

        // Reports and moderation
        a.MapGet("/reports", async (string? status, AppDbContext db, CancellationToken ct) =>
        {
            var s = ReportStatus.Open;
            if (status is not null && !Enum.TryParse(status, true, out s))
                return Errors.Validation("status", "status must be open or resolved.");
            var query = db.ReportsWithDetails().Where(r => r.Status == s);
            query = s == ReportStatus.Open ? query.OrderBy(r => r.CreatedAt) : query.OrderByDescending(r => r.ResolvedAt);
            var list = await query.Take(200).ToListAsync(ct);
            return Results.Ok(list.Select(r => r.ToDto()));
        });

        a.MapPost("/reports/{id:guid}/resolve", async (Guid id, ResolveBody body, AppDbContext db, TimeProvider clock,
            CancellationToken ct) =>
        {
            var report = await db.ReportsWithDetails().FirstOrDefaultAsync(r => r.Id == id, ct);
            if (report is null) return Errors.NotFound("Report not found.");
            var now = clock.GetUtcNow();

            switch (body.Action?.ToLowerInvariant())
            {
                case "hide_review":
                    report.Review!.IsHidden = true;
                    var open = await db.ReviewReports
                        .Where(r => r.ReviewId == report.ReviewId && r.Status == ReportStatus.Open).ToListAsync(ct);
                    foreach (var r in open.Append(report).Distinct())
                    {
                        r.Status = ReportStatus.Resolved;
                        r.Resolution = ReportResolution.Hidden;
                        r.ResolvedAt = now;
                    }
                    await db.SaveChangesAsync(ct);
                    await RatingAggregate.RefreshAsync(db, report.Review.ProviderId, ct);
                    break;
                case "dismiss":
                    report.Status = ReportStatus.Resolved;
                    report.Resolution = ReportResolution.Dismissed;
                    report.ResolvedAt = now;
                    await db.SaveChangesAsync(ct);
                    break;
                default:
                    return Errors.Validation("action", "action must be hide_review or dismiss.");
            }
            return Results.Ok(report.ToDto());
        });

        a.MapPut("/reviews/{id:guid}/hidden", async (Guid id, HiddenBody body, AppDbContext db, CancellationToken ct) =>
        {
            var review = await db.Reviews.FirstOrDefaultAsync(r => r.Id == id, ct);
            if (review is null) return Errors.NotFound("Review not found.");
            review.IsHidden = body.Hidden;
            await db.SaveChangesAsync(ct);
            await RatingAggregate.RefreshAsync(db, review.ProviderId, ct);
            return Results.NoContent();
        });

        // Categories
        a.MapPost("/categories", async (CategoryBody body, AppDbContext db, CancellationToken ct) =>
        {
            var category = new Category { Name = "", Slug = "" };
            var error = await ApplyCategoryAsync(body, category, db, ct);
            if (error is not null) return error;
            category.Id = (await db.Categories.MaxAsync(c => (int?)c.Id, ct) ?? 0) + 1;
            db.Categories.Add(category);
            await db.SaveChangesAsync(ct);
            return Results.Created($"/api/categories/{category.Id}", new CategoryDto(category.Id, category.Slug, category.Name, Mapping.Lower(category.Kind), 0));
        });

        a.MapPut("/categories/{id:int}", async (int id, CategoryBody body, AppDbContext db, CancellationToken ct) =>
        {
            var category = await db.Categories.FirstOrDefaultAsync(c => c.Id == id, ct);
            if (category is null) return Errors.NotFound("Category not found.");
            var error = await ApplyCategoryAsync(body, category, db, ct);
            if (error is not null) return error;
            await db.SaveChangesAsync(ct);
            var count = await db.Providers.CountAsync(p => p.CategoryId == id, ct);
            return Results.Ok(new CategoryDto(category.Id, category.Slug, category.Name, Mapping.Lower(category.Kind), count));
        });
    }

    private static IQueryable<ReviewReport> ReportsWithDetails(this AppDbContext db) =>
        db.ReviewReports.Include(r => r.Reporter).Include(r => r.Review).ThenInclude(r => r!.Provider);

    private static async Task<IResult?> ApplyCategoryAsync(CategoryBody body, Category category, AppDbContext db, CancellationToken ct)
    {
        var v = new ValidationBag();
        v.Length("name", body.Name, 2, 100, "Name");
        var slug = body.Slug?.Trim().ToLowerInvariant() ?? "";
        if (!System.Text.RegularExpressions.Regex.IsMatch(slug, "^[a-z0-9]+(-[a-z0-9]+)*$") || slug.Length > 60)
            v.Add("slug", "Use lowercase letters, numbers and dashes.");
        if (!Enum.TryParse<CategoryKind>(body.Kind, true, out var kind) || !Enum.IsDefined(kind))
            v.Add("kind", "kind must be service, shop or craft.");
        if (v.HasErrors) return v.ToResult();
        if (await db.Categories.AnyAsync(c => c.Id != category.Id && (c.Slug == slug || c.Name.ToLower() == body.Name!.Trim().ToLower()), ct))
            return Errors.Conflict("A category with that name or slug already exists.");

        category.Name = body.Name!.Trim();
        category.Slug = slug;
        category.Kind = kind;
        return null;
    }
}
