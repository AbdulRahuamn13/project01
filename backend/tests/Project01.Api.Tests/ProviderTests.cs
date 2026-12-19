using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class ProviderTests(ApiFactory factory)
{
    private static object NewListing(string name, int categoryId = 1, string? area = "Nooranad") =>
        new { name, categoryId, phone = TestPhones.Next(), area, description = "Test listing" };

    [Fact]
    public async Task Categories_are_listed_without_sign_in()
    {
        var cats = await factory.CreateClient().GetFromJsonAsync<List<CategoryResponse>>("/api/categories");
        Assert.Contains(cats!, c => c.Slug == "plumbing" && c.Kind == "service");
        Assert.Contains(cats!, c => c.Slug == "miniatures" && c.Kind == "craft");
        Assert.Contains(cats!, c => c.Kind == "shop");
    }

    [Fact]
    public async Task Creating_a_listing_needs_sign_in()
    {
        var res = await factory.CreateClient().PostAsJsonAsync("/api/providers", NewListing("Anon Works"));
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task Signed_in_user_creates_one_listing_and_sees_it_on_me()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await client.PostAsJsonAsync("/api/providers", NewListing("Unique Plumbing One"));
        Assert.Equal(HttpStatusCode.Created, res.StatusCode);
        var created = await res.Content.ReadFromJsonAsync<ProviderResponse>();
        Assert.Equal("Plumbing", created!.CategoryName);
        Assert.Contains("xxxxxx", created.MaskedPhone);

        var me = await client.GetFromJsonAsync<UserResponse>("/api/me");
        Assert.Equal(created.Id, me!.ProviderId);

        var second = await client.PostAsJsonAsync("/api/providers", NewListing("Second Listing"));
        Assert.Equal(HttpStatusCode.Conflict, second.StatusCode);
    }

    [Fact]
    public async Task Invalid_listing_returns_field_errors()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await client.PostAsJsonAsync("/api/providers",
            new { name = "A", categoryId = 999, phone = "12", area = "" });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        var body = await res.Content.ReadAsStringAsync();
        foreach (var field in new[] { "name", "categoryId", "phone", "area" })
            Assert.Contains($"\"{field}\"", body);
    }

    [Fact]
    public async Task Full_phone_is_only_shown_to_signed_in_users()
    {
        var (owner, _) = await factory.SignInAsync(TestPhones.Next());
        var created = await (await owner.PostAsJsonAsync("/api/providers", NewListing("Phone Check Electricals", 2)))
            .Content.ReadFromJsonAsync<ProviderResponse>();

        var anon = await factory.CreateClient().GetAsync($"/api/providers/{created!.Id}/phone");
        Assert.Equal(HttpStatusCode.Unauthorized, anon.StatusCode);

        var (viewer, _) = await factory.SignInAsync(TestPhones.Next());
        var phone = await viewer.GetFromJsonAsync<Dictionary<string, string>>($"/api/providers/{created.Id}/phone");
        Assert.StartsWith("+91", phone!["phone"]);
    }

    [Fact]
    public async Task List_filters_by_category_and_search_text()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var (a, _) = await factory.SignInAsync(TestPhones.Next());
        var (b, _) = await factory.SignInAsync(TestPhones.Next());
        await a.PostAsJsonAsync("/api/providers", NewListing($"Pottery {tag}", 21));
        await b.PostAsJsonAsync("/api/providers", NewListing($"Bakery {tag}", 12));

        var anon = factory.CreateClient();
        var all = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}");
        Assert.Equal(2, all!.Total);

        var pottery = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&categoryId=21");
        Assert.Single(pottery!.Items);
        Assert.Equal("Pottery", pottery.Items[0].CategoryName);

        // LIKE wildcards in the search box are treated as plain text.
        var wildcard = await anon.GetFromJsonAsync<Paged<ProviderResponse>>("/api/providers?q=%25%25%25zz");
        Assert.Equal(0, wildcard!.Total);
    }

    [Fact]
    public async Task Unknown_provider_is_404()
    {
        var res = await factory.CreateClient().GetAsync($"/api/providers/{Guid.NewGuid()}");
        Assert.Equal(HttpStatusCode.NotFound, res.StatusCode);
    }
}
