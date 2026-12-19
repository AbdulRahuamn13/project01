using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class V2ReviewTests(ApiFactory factory)
{
    [Fact]
    public async Task Review_with_photos_owner_reply_and_edit()
    {
        var (owner, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Reply Shop"));
        var (author, _) = await factory.SignInAsync(TestPhones.Next());
        var photo = await V2Helpers.UploadPngAsync(author);

        var created = await (await author.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews",
            new { rating = 3, comment = "Slow", imageUrls = new[] { photo } })).Content.ReadFromJsonAsync<ReviewResponse>();
        Assert.Equal([photo], created!.ImageUrls);

        var reply = await owner.PostAsJsonAsync($"/api/reviews/{created.Id}/reply", new { text = "Sorry, we'll do better." });
        Assert.Equal("Sorry, we'll do better.", (await reply.Content.ReadFromJsonAsync<ReviewResponse>())!.OwnerReply!.Text);

        // Only the owner can reply.
        Assert.Equal(HttpStatusCode.Forbidden,
            (await author.PostAsJsonAsync($"/api/reviews/{created.Id}/reply", new { text = "me too" })).StatusCode);

        var edited = await author.PutAsJsonAsync($"/api/reviews/{created.Id}", new { rating = 5, comment = "Fixed now" });
        Assert.Equal(5, (await edited.Content.ReadFromJsonAsync<ReviewResponse>())!.Rating);
        var view = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{provider.Id}");
        Assert.Equal(5, view!.AverageRating);
        Assert.Equal(1, view.RatingBreakdown!["5"]);

        var photos = await factory.CreateClient()
            .GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{provider.Id}/reviews?withImages=true");
        Assert.Equal(0, photos!.Total); // the edit removed the photo
    }

    [Fact]
    public async Task Review_photos_must_be_uploads_and_at_most_four()
    {
        var (_, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Photo Limit Shop"));
        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        var photo = await V2Helpers.UploadPngAsync(u);

        var tooMany = await u.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews",
            new { rating = 4, imageUrls = Enumerable.Repeat(photo, 5).ToArray() });
        Assert.Equal(HttpStatusCode.BadRequest, tooMany.StatusCode);

        var outside = await u.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews",
            new { rating = 4, imageUrls = new[] { "https://evil.example/a.jpg" } });
        Assert.Equal(HttpStatusCode.BadRequest, outside.StatusCode);
    }

    [Fact]
    public async Task Reviews_sort_highest_and_lowest()
    {
        var (_, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Sort Reviews Shop"));
        foreach (var rating in new[] { 3, 1, 5 })
        {
            var (u, _) = await factory.SignInAsync(TestPhones.Next());
            await u.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews", new { rating });
        }
        var anon = factory.CreateClient();
        var high = await anon.GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{provider.Id}/reviews?sort=highest");
        Assert.Equal([5, 3, 1], high!.Items.Select(r => r.Rating));
        var low = await anon.GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{provider.Id}/reviews?sort=lowest");
        Assert.Equal([1, 3, 5], low!.Items.Select(r => r.Rating));
    }

    [Fact]
    public async Task Report_hide_by_admin_removes_review_from_list_and_rating()
    {
        var (_, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Moderated Shop"));
        var (good, _) = await factory.SignInAsync(TestPhones.Next());
        var (bad, _) = await factory.SignInAsync(TestPhones.Next());
        await good.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews", new { rating = 5 });
        var abusive = await (await bad.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews",
            new { rating = 1, comment = "abusive words" })).Content.ReadFromJsonAsync<ReviewResponse>();

        // Authors can't report themselves; others report once.
        Assert.Equal(HttpStatusCode.BadRequest,
            (await bad.PostAsJsonAsync($"/api/reviews/{abusive!.Id}/report", new { reason = "test" })).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,
            (await good.PostAsJsonAsync($"/api/reviews/{abusive.Id}/report", new { reason = "Abusive language" })).StatusCode);
        Assert.Equal(HttpStatusCode.Conflict,
            (await good.PostAsJsonAsync($"/api/reviews/{abusive.Id}/report", new { reason = "Again" })).StatusCode);

        var admin = await factory.AdminAsync();
        var reports = await admin.GetFromJsonAsync<List<ReportResponse>>("/api/admin/reports?status=open");
        var report = reports!.Single(r => r.ReviewId == abusive.Id);

        var resolved = await admin.PostAsJsonAsync($"/api/admin/reports/{report.Id}/resolve", new { action = "hide_review" });
        var body = await resolved.Content.ReadFromJsonAsync<ReportResponse>();
        Assert.Equal("hidden", body!.Resolution);

        var view = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{provider.Id}");
        Assert.Equal(1, view!.ReviewCount);
        Assert.Equal(5, view.AverageRating);
        var list = await factory.CreateClient().GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{provider.Id}/reviews");
        Assert.DoesNotContain(list!.Items, r => r.Id == abusive.Id);

        // Unhide brings it back.
        (await admin.PutAsJsonAsync($"/api/admin/reviews/{abusive.Id}/hidden", new { hidden = false })).EnsureSuccessStatusCode();
        view = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{provider.Id}");
        Assert.Equal(2, view!.ReviewCount);
    }

    [Fact]
    public async Task Merchant_stats_count_unreplied_reviews()
    {
        var (owner, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Stats Shop"));
        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        await u.PostAsJsonAsync($"/api/providers/{provider.Id}/reviews", new { rating = 4 });

        var stats = await owner.GetFromJsonAsync<Dictionary<string, System.Text.Json.JsonElement>>("/api/me/provider/stats");
        Assert.Equal(1, stats!["reviewCount"].GetInt32());
        Assert.Equal(1, stats["unrepliedReviews"].GetInt32());
        Assert.Equal(1, stats["reviewsLast30Days"].GetInt32());
        Assert.False(stats["isVerified"].GetBoolean());
    }
}
