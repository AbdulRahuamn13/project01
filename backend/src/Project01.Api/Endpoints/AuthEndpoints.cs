using Microsoft.EntityFrameworkCore;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public static class AuthEndpoints
{
    public record OtpRequestBody(string? Phone);
    public record OtpVerifyBody(string? Phone, string? Code);
    public record UpdateMeBody(string? Name);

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
            TimeProvider clock, CancellationToken ct) =>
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
                await db.SaveChangesAsync(ct);
            }

            return Results.Ok(new { token = tokens.Create(user), user = user.ToDto() });
        });

        var me = app.MapGroup("/api/me").WithTags("Me").RequireAuthorization();

        me.MapGet("", async (HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var user = await db.Users.Include(u => u.Provider)
                .FirstOrDefaultAsync(u => u.Id == http.User.UserId(), ct);
            return user is null ? Results.Unauthorized() : Results.Ok(user.ToDto());
        });

        me.MapPut("", async (UpdateMeBody body, HttpContext http, AppDbContext db, CancellationToken ct) =>
        {
            var user = await db.Users.Include(u => u.Provider)
                .FirstOrDefaultAsync(u => u.Id == http.User.UserId(), ct);
            if (user is null) return Results.Unauthorized();

            var name = body.Name?.Trim();
            if (string.IsNullOrEmpty(name)) name = null;
            else if (name.Length > 100) return Errors.Validation("name", "Name can be at most 100 characters.");

            user.Name = name;
            await db.SaveChangesAsync(ct);
            return Results.Ok(user.ToDto());
        });
    }

    public static UserDto ToDto(this User u) => new(u.Id, u.Phone, u.Name, u.Provider?.Id);
}
