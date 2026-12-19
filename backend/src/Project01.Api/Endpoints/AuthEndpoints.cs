using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class AuthEndpoints
{
    public record OtpRequestBody(string? Phone);
    public record OtpVerifyBody(string? Phone, string? Code);
    public record UpdateMeBody(string? Name, string? ProfileImageUrl);
    public record OnboardingBody(string? As);

    public static void MapAuthEndpoints(this IEndpointRouteBuilder app)
    {
        var auth = app.MapGroup("/api/auth").WithTags("Auth");

        auth.MapPost("/otp/request", async (OtpRequestBody body, OtpService otp, CancellationToken ct) =>
        {
            var phone = PhoneNumber.Normalize(body.Phone);
            if (phone is null) return Errors.Validation("phone", "Enter a valid mobile number.");

            var result = await otp.RequestAsync(phone, ct);
            if (result.Status == OtpRequestStatus.RateLimited)
                return Errors.TooManyRequests("Too many codes requested for this number. Try again in an hour.");

            return Results.Ok(new { phone, expiresInSeconds = result.ExpiresInSeconds, devCode = result.DevCode });
        });

        auth.MapPost("/otp/verify", async (OtpVerifyBody body, OtpService otp, AppDbContext db, TokenService tokens,
            IOptions<AdminOptions> admin, TimeProvider clock, CancellationToken ct) =>
        {
            var phone = PhoneNumber.Normalize(body.Phone);
            if (phone is null) return Errors.Validation("phone", "Enter a valid mobile number.");
            if (string.IsNullOrWhiteSpace(body.Code)) return Errors.Validation("code", "Enter the code we sent you.");

            if (await otp.VerifyAsync(phone, body.Code, ct) != OtpVerifyStatus.Ok)
                return Errors.Validation("code", "That code is wrong or has expired.");

            var user = await db.Users.Include(u => u.Provider).FirstOrDefaultAsync(u => u.Phone == phone, ct);
            if (user is null)
            {
                user = new User { Phone = phone, CreatedAt = clock.GetUtcNow() };
                db.Users.Add(user);
            }

            // Phones listed in Admin:Phones are super admins.
            if (admin.Value.Phones.Select(PhoneNumber.Normalize).Contains(phone))
            {
                user.Role = UserRole.Admin;
                user.Onboarded = true;
            }
            await db.SaveChangesAsync(ct);

            return Results.Ok(new { token = tokens.Create(user), user = user.ToDto() });
        });

        var me = app.MapGroup("/api/me").WithTags("Me").RequireAuthorization();

        me.MapGet("", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var user = await LoadMe(db, http, ct);
            return user is null ? Results.Unauthorized() : Results.Ok(user.ToDto());
        });

        me.MapPut("", async (UpdateMeBody body, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var user = await LoadMe(db, http, ct);
            if (user is null) return Results.Unauthorized();

            var name = body.Name?.Trim();
            if (string.IsNullOrEmpty(name)) name = null;
            else if (name.Length > 100) return Errors.Validation("name", "Name can be at most 100 characters.");

            var image = string.IsNullOrWhiteSpace(body.ProfileImageUrl) ? null : body.ProfileImageUrl;
            if (image is not null && !UploadUrls.IsOwnUpload(image))
                return Errors.Validation("profileImageUrl", "Upload the image first.");

            user.Name = name;
            user.ProfileImageUrl = image;
            await db.SaveChangesAsync(ct);
            return Results.Ok(user.ToDto());
        });

        me.MapPost("/onboarding", async (OnboardingBody body, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var user = await LoadMe(db, http, ct);
            if (user is null) return Results.Unauthorized();
            if (!string.Equals(body.As, "user", StringComparison.OrdinalIgnoreCase))
                return Errors.Validation("as", "Use \"user\" here. Providers finish onboarding by creating a listing.");
            user.Onboarded = true;
            await db.SaveChangesAsync(ct);
            return Results.Ok(user.ToDto());
        });

        me.MapGet("/provider", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var id = await db.Providers.Where(p => p.OwnerId == userId).Select(p => (Guid?)p.Id).FirstOrDefaultAsync(ct);
            if (id is null) return Errors.NotFound("You don't have a listing yet.");
            var provider = (await ProviderInput.LoadFullAsync(db, id.Value, ct))!;
            var breakdown = await ProviderInput.BreakdownAsync(db, provider.Id, ct);
            return Results.Ok(provider.ToDetail(breakdown, userId, exact: true));
        });

        me.MapGet("/provider/stats", async (HttpContext http, AppDbContext db, TimeProvider clock, CancellationToken ct) =>
        {
            var userId = http.User.UserId();
            var provider = await db.Providers.AsNoTracking().FirstOrDefaultAsync(p => p.OwnerId == userId, ct);
            if (provider is null) return Errors.NotFound("You don't have a listing yet.");

            var since = clock.GetUtcNow().AddDays(-30);
            var visible = db.Reviews.Where(r => r.ProviderId == provider.Id && !r.IsHidden);
            return Results.Ok(new
            {
                averageRating = Mapping.RoundRating(provider.AverageRating),
                reviewCount = provider.ReviewCount,
                ratingBreakdown = await ProviderInput.BreakdownAsync(db, provider.Id, ct),
                reviewsLast30Days = await visible.CountAsync(r => r.CreatedAt >= since, ct),
                unrepliedReviews = await visible.CountAsync(r => r.OwnerReply == null, ct),
                isVerified = provider.IsVerified,
                pendingVerification = await db.VerificationRequests.AnyAsync(
                    v => v.ProviderId == provider.Id && v.Status == VerificationStatus.Pending, ct),
            });
        });
    }

    private static Task<User?> LoadMe(AppDbContext db, HttpContext http, CancellationToken ct) =>
        db.Users.Include(u => u.Provider).FirstOrDefaultAsync(u => u.Id == http.User.UserId(), ct);
}
