using System.Net.Http.Json;
using Microsoft.Extensions.Options;

namespace Project01.Api.Auth;

public interface ISmsSender
{
    bool IsMock { get; }
    Task SendOtpAsync(string phoneE164, string code, CancellationToken ct);
}

/// <summary>Development sender: writes the code to the log instead of sending an SMS.</summary>
public class MockSmsSender(ILogger<MockSmsSender> logger) : ISmsSender
{
    public bool IsMock => true;

    public Task SendOtpAsync(string phoneE164, string code, CancellationToken ct)
    {
        logger.LogInformation("[MockSms] OTP for {Phone}: {Code}", phoneE164, code);
        return Task.CompletedTask;
    }
}

/// <summary>
/// Sends the OTP through MSG91's flow API. Configure Otp:Msg91:AuthKey and Otp:Msg91:TemplateId
/// (the template needs an "otp" variable). Keys belong in environment variables or user secrets, never in git.
/// </summary>
public class Msg91SmsSender(HttpClient http, IOptions<OtpOptions> options, ILogger<Msg91SmsSender> logger) : ISmsSender
{
    public bool IsMock => false;

    public async Task SendOtpAsync(string phoneE164, string code, CancellationToken ct)
    {
        var o = options.Value.Msg91;
        if (string.IsNullOrWhiteSpace(o.AuthKey) || string.IsNullOrWhiteSpace(o.TemplateId))
            throw new InvalidOperationException("MSG91 is selected but Otp:Msg91:AuthKey or TemplateId is not set.");

        using var req = new HttpRequestMessage(HttpMethod.Post, $"{o.BaseUrl.TrimEnd('/')}/api/v5/flow");
        req.Headers.Add("authkey", o.AuthKey);
        req.Content = JsonContent.Create(new
        {
            template_id = o.TemplateId,
            recipients = new[] { new { mobiles = phoneE164.TrimStart('+'), otp = code } }
        });
        using var res = await http.SendAsync(req, ct);
        if (!res.IsSuccessStatusCode)
        {
            logger.LogError("MSG91 send failed with status {Status}", (int)res.StatusCode);
            throw new InvalidOperationException("Could not send the SMS.");
        }
    }
}
