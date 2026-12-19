using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class V2ProviderTests(ApiFactory factory)
{
    // Spots measured from a searcher at Nooranad (9.18, 76.63).
    private const double Lat = 9.18, Lng = 76.63;

    [Fact]
    public async Task Radius_search_returns_nearest_first_with_distance()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        await V2Helpers.CreateProviderAsync(factory, Listings.New($"Far {tag}", lat: 9.25, lng: 76.55));   // ~11.6 km
        await V2Helpers.CreateProviderAsync(factory, Listings.New($"Near {tag}", lat: 9.185, lng: 76.63)); // ~0.6 km
        await V2Helpers.CreateProviderAsync(factory, Listings.New($"Mid {tag}", lat: 9.20, lng: 76.66));  // ~4 km

        var anon = factory.CreateClient();
        var within5 = await anon.GetFromJsonAsync<Paged<ProviderResponse>>(
            $"/api/providers?q={tag}&lat={Lat}&lng={Lng}&radiusKm=5");
        Assert.Equal([$"Near {tag}", $"Mid {tag}"], within5!.Items.Select(i => i.Name));
        Assert.InRange(within5.Items[0].DistanceKm!.Value, 0.4, 0.8);

        var all = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&lat={Lat}&lng={Lng}");
        Assert.Equal(3, all!.Total);
        Assert.Equal($"Far {tag}", all.Items[2].Name);
        Assert.InRange(all.Items[2].DistanceKm!.Value, 10, 13);
    }

    [Fact]
    public async Task Radius_without_position_is_rejected()
    {
        var res = await factory.CreateClient().GetAsync("/api/providers?radiusKm=5");
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        var sort = await factory.CreateClient().GetAsync("/api/providers?sort=distance");
        Assert.Equal(HttpStatusCode.BadRequest, sort.StatusCode);
    }

    [Fact]
    public async Task Location_is_required()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await client.PostAsJsonAsync("/api/providers",
            new { name = "No Location", categoryId = 1, type = "shop", phone = TestPhones.Next(), area = "Adoor" });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
        Assert.Contains("\"location\"", await res.Content.ReadAsStringAsync());
    }

    [Fact]
    public async Task Skill_providers_show_only_approximate_location_and_no_address()
    {
        var (owner, created) = await V2Helpers.CreateProviderAsync(factory,
            Listings.New("Home Tailor", 9, "skill", lat: 9.183456, lng: 76.634567, address: "House 12, Lane 3"));

        var publicView = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{created.Id}");
        Assert.Equal("skill", publicView!.Type);
        Assert.True(publicView.Location!.Approximate);
        Assert.Equal(9.18, publicView.Location.Lat);
        Assert.Equal(76.63, publicView.Location.Lng);
        Assert.Null(publicView.Address);

        // Searching from the provider's exact home doesn't give it away: distance is measured to the rounded spot.
        var near = await factory.CreateClient().GetFromJsonAsync<Paged<ProviderResponse>>(
            "/api/providers?q=Home%20Tailor&lat=9.183456&lng=76.634567");
        var hit = near!.Items.First(i => i.Id == created.Id);
        Assert.InRange(hit.DistanceKm!.Value, 0.4, 0.8);

        // The owner's own panel shows the exact spot.
        var mine = await owner.GetFromJsonAsync<ProviderResponse>("/api/me/provider");
        Assert.False(mine!.Location!.Approximate);
        Assert.Equal(9.183456, mine.Location.Lat, 5);
        Assert.Equal("House 12, Lane 3", mine.Address);
        Assert.True(mine.IsMine);
    }

    [Fact]
    public async Task Shops_show_exact_location_and_address()
    {
        var (_, created) = await V2Helpers.CreateProviderAsync(factory,
            Listings.New("Corner Shop", 11, "shop", lat: 9.183456, lng: 76.634567, address: "Main Road"));
        var view = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{created.Id}");
        Assert.False(view!.Location!.Approximate);
        Assert.Equal(9.183456, view.Location.Lat, 5);
        Assert.Equal("Main Road", view.Address);
    }

    [Fact]
    public async Task Filters_by_type_kind_rating_and_sorts_lowest_first()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var (_, shop) = await V2Helpers.CreateProviderAsync(factory, Listings.New($"Shop {tag}", 11, "shop"));
        var (_, skill) = await V2Helpers.CreateProviderAsync(factory, Listings.New($"Skill {tag}", 17, "skill"));
        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        await u.PostAsJsonAsync($"/api/providers/{shop.Id}/reviews", new { rating = 2 });
        await u.PostAsJsonAsync($"/api/providers/{skill.Id}/reviews", new { rating = 5 });

        var anon = factory.CreateClient();
        var skills = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&type=skill");
        Assert.Equal(skill.Id, skills!.Items.Single().Id);

        var crafts = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&kind=craft");
        Assert.Equal(skill.Id, crafts!.Items.Single().Id);

        var good = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&minRating=4");
        Assert.Equal(skill.Id, good!.Items.Single().Id);

        var lowest = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&sort=rating_asc");
        Assert.Equal(shop.Id, lowest!.Items[0].Id);
    }

    [Fact]
    public async Task Verified_providers_rank_higher_by_relevance()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var (_, plain) = await V2Helpers.CreateProviderAsync(factory, Listings.New($"Plain {tag}"));
        var (_, verified) = await V2Helpers.CreateProviderAsync(factory, Listings.New($"Verified {tag}"));
        var (u1, _) = await factory.SignInAsync(TestPhones.Next());
        await u1.PostAsJsonAsync($"/api/providers/{plain.Id}/reviews", new { rating = 5 });
        await u1.PostAsJsonAsync($"/api/providers/{verified.Id}/reviews", new { rating = 5 });
        var (u2, _) = await factory.SignInAsync(TestPhones.Next());
        await u2.PostAsJsonAsync($"/api/providers/{plain.Id}/reviews", new { rating = 5 });
        await u2.PostAsJsonAsync($"/api/providers/{verified.Id}/reviews", new { rating = 5 });
        var (u3, _) = await factory.SignInAsync(TestPhones.Next());
        await u3.PostAsJsonAsync($"/api/providers/{verified.Id}/reviews", new { rating = 4 }); // 4.67 average

        var admin = await factory.AdminAsync();
        (await admin.PutAsJsonAsync($"/api/admin/providers/{verified.Id}/verified", new { isVerified = true })).EnsureSuccessStatusCode();

        var anon = factory.CreateClient();
        var relevance = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}");
        Assert.Equal(verified.Id, relevance!.Items[0].Id); // 4.67 + 0.5 boost beats a plain 5.0
        Assert.True(relevance.Items[0].IsVerified);

        var byRating = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&sort=rating_desc");
        Assert.Equal(plain.Id, byRating!.Items[0].Id);

        var onlyVerified = await anon.GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}&verifiedOnly=true");
        Assert.Equal(verified.Id, onlyVerified!.Items.Single().Id);
    }

    [Fact]
    public async Task Owner_edits_listing_and_others_cannot()
    {
        var (owner, created) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Before Edit"));
        var res = await owner.PutAsJsonAsync($"/api/providers/{created.Id}", Listings.New("After Edit", 2, "skill"));
        var updated = await res.Content.ReadFromJsonAsync<ProviderResponse>();
        Assert.Equal("After Edit", updated!.Name);
        Assert.Equal("skill", updated.Type);

        var (other, _) = await factory.SignInAsync(TestPhones.Next());
        var forbidden = await other.PutAsJsonAsync($"/api/providers/{created.Id}", Listings.New("Hijack"));
        Assert.Equal(HttpStatusCode.Forbidden, forbidden.StatusCode);
    }

    [Fact]
    public async Task Creating_a_listing_onboards_the_user()
    {
        var (client, login) = await factory.SignInAsync(TestPhones.Next());
        Assert.False(login.User.Onboarded);
        (await client.PostAsJsonAsync("/api/providers", Listings.New("Onboard Me"))).EnsureSuccessStatusCode();
        var me = await client.GetFromJsonAsync<UserResponse>("/api/me");
        Assert.True(me!.Onboarded);
        Assert.NotNull(me.ProviderId);
    }

    [Fact]
    public async Task Choosing_user_onboarding_marks_onboarded()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await client.PostAsJsonAsync("/api/me/onboarding", new { @as = "user" });
        var me = await res.Content.ReadFromJsonAsync<UserResponse>();
        Assert.True(me!.Onboarded);
        Assert.Equal("user", me.Role);
    }
}
