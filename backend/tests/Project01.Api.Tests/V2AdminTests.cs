using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class V2AdminTests(ApiFactory factory)
{
    [Fact]
    public async Task Admin_phone_gets_admin_role_and_others_are_forbidden()
    {
        var admin = await factory.AdminAsync();
        var login = factory.AdminLogin!;
        Assert.Equal("admin", login.User.Role);
        Assert.Equal(HttpStatusCode.OK, (await admin.GetAsync("/api/admin/stats")).StatusCode);

        var (user, _) = await factory.SignInAsync(TestPhones.Next());
        Assert.Equal(HttpStatusCode.Forbidden, (await user.GetAsync("/api/admin/stats")).StatusCode);
        Assert.Equal(HttpStatusCode.Unauthorized, (await factory.CreateClient().GetAsync("/api/admin/stats")).StatusCode);
    }

    [Fact]
    public async Task Verification_request_flow_approves_provider()
    {
        var (owner, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Wants Badge", 2));
        var proof = await V2Helpers.UploadPngAsync(owner);

        var noProof = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/verification-requests",
            new { message = "Please", evidenceUrls = Array.Empty<string>() });
        Assert.Equal(HttpStatusCode.BadRequest, noProof.StatusCode);

        var sent = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/verification-requests",
            new { message = "My licence attached", evidenceUrls = new[] { proof } });
        Assert.Equal(HttpStatusCode.Created, sent.StatusCode);
        var request = await sent.Content.ReadFromJsonAsync<VerificationResponse>();

        var twice = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/verification-requests",
            new { message = "again", evidenceUrls = new[] { proof } });
        Assert.Equal(HttpStatusCode.Conflict, twice.StatusCode);

        var admin = await factory.AdminAsync();
        var pending = await admin.GetFromJsonAsync<List<VerificationResponse>>("/api/admin/verification-requests?status=pending");
        Assert.Contains(pending!, r => r.Id == request!.Id);

        var decided = await admin.PostAsJsonAsync($"/api/admin/verification-requests/{request!.Id}/decision",
            new { approve = true, note = "Licence checked" });
        Assert.Equal("approved", (await decided.Content.ReadFromJsonAsync<VerificationResponse>())!.Status);

        var view = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{provider.Id}");
        Assert.True(view!.IsVerified);

        var history = await owner.GetFromJsonAsync<List<VerificationResponse>>($"/api/providers/{provider.Id}/verification-requests");
        Assert.Equal("Licence checked", history!.Single().AdminNote);
    }

    [Fact]
    public async Task Admin_adds_verified_provider_linked_to_owner_phone()
    {
        var admin = await factory.AdminAsync();
        var ownerPhone = TestPhones.Next();
        var body = new
        {
            name = "Admin Added Bakery", categoryId = 12, type = "shop", phone = TestPhones.Next(), area = "Adoor",
            lat = 9.15, lng = 76.73, ownerPhone,
        };
        var res = await admin.PostAsJsonAsync("/api/admin/providers", body);
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = await res.Content.ReadFromJsonAsync<ProviderResponse>();
        Assert.True(created!.IsVerified);

        // The owner signs in later and finds the listing already theirs.
        var (_, ownerLogin) = await factory.SignInAsync(ownerPhone);
        Assert.Equal(created.Id, ownerLogin.User.ProviderId);
        Assert.True(ownerLogin.User.Onboarded);

        var again = await admin.PostAsJsonAsync("/api/admin/providers", body);
        Assert.Equal(HttpStatusCode.Conflict, again.StatusCode);
    }

    [Fact]
    public async Task Admin_manages_roles_and_cannot_demote_self()
    {
        var admin = await factory.AdminAsync();
        var adminLogin = factory.AdminLogin!;
        var (_, userLogin) = await factory.SignInAsync(TestPhones.Next());

        var promoted = await admin.PutAsJsonAsync($"/api/admin/users/{userLogin.User.Id}/role", new { role = "admin" });
        Assert.Equal(HttpStatusCode.OK, promoted.StatusCode);
        (await admin.PutAsJsonAsync($"/api/admin/users/{userLogin.User.Id}/role", new { role = "user" })).EnsureSuccessStatusCode();

        var self = await admin.PutAsJsonAsync($"/api/admin/users/{adminLogin.User.Id}/role", new { role = "user" });
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);
    }

    [Fact]
    public async Task Admin_adds_and_edits_categories()
    {
        var admin = await factory.AdminAsync();
        var slug = "kite-" + Guid.NewGuid().ToString("N")[..6];
        var res = await admin.PostAsJsonAsync("/api/admin/categories", new { name = $"Kites {slug}", slug, kind = "craft" });
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var cat = await res.Content.ReadFromJsonAsync<CategoryResponse>();

        var dup = await admin.PostAsJsonAsync("/api/admin/categories", new { name = "Other", slug, kind = "craft" });
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);

        var edited = await admin.PutAsJsonAsync($"/api/admin/categories/{cat!.Id}", new { name = $"Kites and toys {slug}", slug, kind = "shop" });
        Assert.Equal("shop", (await edited.Content.ReadFromJsonAsync<CategoryResponse>())!.Kind);
    }

    [Fact]
    public async Task Admin_deletes_provider()
    {
        var (_, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Spam Listing"));
        var admin = await factory.AdminAsync();
        Assert.Equal(HttpStatusCode.NoContent, (await admin.DeleteAsync($"/api/admin/providers/{provider.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NotFound, (await factory.CreateClient().GetAsync($"/api/providers/{provider.Id}")).StatusCode);
    }
}
