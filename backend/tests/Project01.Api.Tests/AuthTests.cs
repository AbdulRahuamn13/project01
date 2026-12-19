using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class AuthTests(ApiFactory factory)
{
    [Fact]
    public async Task Otp_flow_creates_user_and_returns_token()
    {
        var phone = TestPhones.Next();
        var (client, login) = await factory.SignInAsync(phone);

        Assert.False(string.IsNullOrEmpty(login.Token));
        Assert.Equal("+91" + phone, login.User.Phone);
        Assert.Null(login.User.ProviderId);

        var me = await client.GetFromJsonAsync<UserResponse>("/api/me");
        Assert.Equal(login.User.Id, me!.Id);
    }

    [Fact]
    public async Task Signing_in_twice_returns_same_user()
    {
        var phone = TestPhones.Next();
        var (_, first) = await factory.SignInAsync(phone);
        var (_, second) = await factory.SignInAsync("+91" + phone);
        Assert.Equal(first.User.Id, second.User.Id);
    }

    [Fact]
    public async Task Wrong_code_is_rejected_and_code_locks_after_max_attempts()
    {
        var client = factory.CreateClient();
        var phone = TestPhones.Next();
        var otp = await (await client.PostAsJsonAsync("/api/auth/otp/request", new { phone }))
            .Content.ReadFromJsonAsync<OtpResponse>();
        var wrong = otp!.DevCode == "000000" ? "111111" : "000000";

        for (var i = 0; i < 5; i++)
        {
            var res = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = wrong });
            Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        }

        // Even the right code no longer works after five wrong tries.
        var locked = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = otp.DevCode });
        Assert.Equal(HttpStatusCode.BadRequest, locked.StatusCode);
    }

    [Fact]
    public async Task Code_cannot_be_used_twice()
    {
        var client = factory.CreateClient();
        var phone = TestPhones.Next();
        var otp = await (await client.PostAsJsonAsync("/api/auth/otp/request", new { phone }))
            .Content.ReadFromJsonAsync<OtpResponse>();

        var ok = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = otp!.DevCode });
        Assert.Equal(HttpStatusCode.OK, ok.StatusCode);
        var again = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = otp.DevCode });
        Assert.Equal(HttpStatusCode.BadRequest, again.StatusCode);
    }

    [Fact]
    public async Task Requesting_a_new_code_invalidates_the_old_one()
    {
        var client = factory.CreateClient();
        var phone = TestPhones.Next();
        var first = await (await client.PostAsJsonAsync("/api/auth/otp/request", new { phone }))
            .Content.ReadFromJsonAsync<OtpResponse>();
        var second = await (await client.PostAsJsonAsync("/api/auth/otp/request", new { phone }))
            .Content.ReadFromJsonAsync<OtpResponse>();

        if (first!.DevCode != second!.DevCode)
        {
            var old = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = first.DevCode });
            Assert.Equal(HttpStatusCode.BadRequest, old.StatusCode);
        }
        var current = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = second.DevCode });
        Assert.Equal(HttpStatusCode.OK, current.StatusCode);
    }

    [Fact]
    public async Task Otp_requests_are_rate_limited_per_number()
    {
        var client = factory.CreateClient();
        var phone = TestPhones.Next();
        for (var i = 0; i < 5; i++)
            (await client.PostAsJsonAsync("/api/auth/otp/request", new { phone })).EnsureSuccessStatusCode();

        var res = await client.PostAsJsonAsync("/api/auth/otp/request", new { phone });
        Assert.Equal(HttpStatusCode.TooManyRequests, res.StatusCode);
    }

    [Fact]
    public async Task Invalid_phone_is_a_validation_error()
    {
        var res = await factory.CreateClient().PostAsJsonAsync("/api/auth/otp/request", new { phone = "123" });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Me_requires_sign_in_and_updates_name()
    {
        var anon = await factory.CreateClient().GetAsync("/api/me");
        Assert.Equal(HttpStatusCode.Unauthorized, anon.StatusCode);

        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await client.PutAsJsonAsync("/api/me", new { name = "  Ravi  " });
        var me = await res.Content.ReadFromJsonAsync<UserResponse>();
        Assert.Equal("Ravi", me!.Name);
    }
}
