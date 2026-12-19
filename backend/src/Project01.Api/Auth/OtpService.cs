using System.Security.Cryptography;
using System.Text;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Auth;

public enum OtpRequestStatus { Sent, RateLimited }
public enum OtpVerifyStatus { Ok, Invalid }

public record OtpRequestResult(OtpRequestStatus Status, string? DevCode, int ExpiresInSeconds);

public class OtpService(AppDbContext db, ISmsSender sms, IOptions<OtpOptions> options, TimeProvider clock)
{
    private OtpOptions O => options.Value;

    public async Task<OtpRequestResult> RequestAsync(string phone, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var hourAgo = now.AddHours(-1);
        var recent = await db.OtpChallenges.CountAsync(c => c.Phone == phone && c.CreatedAt > hourAgo, ct);
        if (recent >= O.MaxRequestsPerHour)
            return new OtpRequestResult(OtpRequestStatus.RateLimited, null, 0);

        // Only the newest code is valid.
        await db.OtpChallenges.Where(c => c.Phone == phone && !c.Consumed)
            .ExecuteUpdateAsync(s => s.SetProperty(c => c.Consumed, true), ct);

        var code = GenerateCode(O.CodeLength);
        db.OtpChallenges.Add(new OtpChallenge
        {
            Phone = phone,
            CodeHash = Hash(phone, code),
            CreatedAt = now,
            ExpiresAt = now.AddSeconds(O.ExpirySeconds),
        });
        await db.SaveChangesAsync(ct);
        await sms.SendOtpAsync(phone, code, ct);

        var devCode = sms.IsMock && O.ExposeDevCode ? code : null;
        return new OtpRequestResult(OtpRequestStatus.Sent, devCode, O.ExpirySeconds);
    }

    public async Task<OtpVerifyStatus> VerifyAsync(string phone, string code, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var challenge = await db.OtpChallenges
            .Where(c => c.Phone == phone && !c.Consumed)
            .OrderByDescending(c => c.CreatedAt)
            .FirstOrDefaultAsync(ct);

        if (challenge is null || challenge.ExpiresAt <= now || challenge.Attempts >= O.MaxAttempts)
            return OtpVerifyStatus.Invalid;

        challenge.Attempts++;
        var ok = CryptographicOperations.FixedTimeEquals(
            Encoding.UTF8.GetBytes(challenge.CodeHash),
            Encoding.UTF8.GetBytes(Hash(phone, code.Trim())));
        if (ok) challenge.Consumed = true;
        await db.SaveChangesAsync(ct);
        return ok ? OtpVerifyStatus.Ok : OtpVerifyStatus.Invalid;
    }

    private static string GenerateCode(int length)
    {
        var max = (int)Math.Pow(10, length);
        return RandomNumberGenerator.GetInt32(0, max).ToString(new string('0', length));
    }

    private static string Hash(string phone, string code) =>
        Convert.ToHexString(SHA256.HashData(Encoding.UTF8.GetBytes($"{phone}:{code}")));
}
