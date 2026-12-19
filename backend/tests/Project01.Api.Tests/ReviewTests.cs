using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class ReviewTests(ApiFactory factory)
{
    private async Task<(HttpClient Owner, Guid ProviderId)> CreateProviderAsync(string name)
    {
        var (owner, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await owner.PostAsJsonAsync("/api/providers",
            new { name, categoryId = 3, phone = TestPhones.Next(), area = "Adoor", description = "" });
        res.EnsureSuccessStatusCode();
        return (owner, (await res.Content.ReadFromJsonAsync<ProviderResponse>())!.Id);
    }

    [Fact]
    public async Task Reviews_update_average_and_count()
    {
        var (_, id) = await CreateProviderAsync("Rating Carpentry");
        var (u1, _) = await factory.SignInAsync(TestPhones.Next());
        var (u2, _) = await factory.SignInAsync(TestPhones.Next());

        Assert.Equal(HttpStatusCode.Created,
            (await u1.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 5, comment = "Great" })).StatusCode);
        Assert.Equal(HttpStatusCode.Created,
            (await u2.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 4 })).StatusCode);

        var provider = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{id}");
        Assert.Equal(2, provider!.ReviewCount);
        Assert.Equal(4.5, provider.AverageRating);
    }

    [Fact]
    public async Task Writing_a_review_needs_sign_in()
    {
        var (_, id) = await CreateProviderAsync("Anon Review Target");
        var res = await factory.CreateClient().PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 5 });
        Assert.Equal(HttpStatusCode.Unauthorized, res.StatusCode);
    }

    [Fact]
    public async Task One_review_per_user_and_no_self_reviews()
    {
        var (owner, id) = await CreateProviderAsync("Duplicate Review Target");
        var self = await owner.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 5 });
        Assert.Equal(HttpStatusCode.BadRequest, self.StatusCode);

        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        (await u.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 3 })).EnsureSuccessStatusCode();
        var dup = await u.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 4 });
        Assert.Equal(HttpStatusCode.Conflict, dup.StatusCode);
    }

    [Theory]
    [InlineData(0)]
    [InlineData(6)]
    public async Task Rating_must_be_one_to_five(int rating)
    {
        var (_, id) = await CreateProviderAsync($"Bad Rating {rating}");
        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await u.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating });
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Author_name_falls_back_and_is_mine_is_set_for_author_only()
    {
        var (_, id) = await CreateProviderAsync("Author Name Target");
        var phone = TestPhones.Next();
        var (u, _) = await factory.SignInAsync(phone);
        (await u.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 4, comment = "ok" })).EnsureSuccessStatusCode();

        var mine = await u.GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{id}/reviews");
        Assert.True(mine!.Items.Single().IsMine);
        Assert.Equal($"User {phone[^4..]}", mine.Items.Single().AuthorName);

        var anon = await factory.CreateClient().GetFromJsonAsync<Paged<ReviewResponse>>($"/api/providers/{id}/reviews");
        Assert.False(anon!.Items.Single().IsMine);
    }

    [Fact]
    public async Task Only_the_author_can_delete_and_rating_is_recomputed()
    {
        var (_, id) = await CreateProviderAsync("Delete Review Target");
        var (author, _) = await factory.SignInAsync(TestPhones.Next());
        var review = await (await author.PostAsJsonAsync($"/api/providers/{id}/reviews", new { rating = 2 }))
            .Content.ReadFromJsonAsync<ReviewResponse>();

        var (other, _) = await factory.SignInAsync(TestPhones.Next());
        Assert.Equal(HttpStatusCode.Forbidden, (await other.DeleteAsync($"/api/reviews/{review!.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent, (await author.DeleteAsync($"/api/reviews/{review.Id}")).StatusCode);

        var provider = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{id}");
        Assert.Equal(0, provider!.ReviewCount);
        Assert.Equal(0, provider.AverageRating);
    }

    [Fact]
    public async Task List_sorts_by_rating_by_default()
    {
        var tag = Guid.NewGuid().ToString("N")[..8];
        var (_, low) = await CreateProviderAsync($"Low {tag}");
        var (_, high) = await CreateProviderAsync($"High {tag}");
        var (u, _) = await factory.SignInAsync(TestPhones.Next());
        await u.PostAsJsonAsync($"/api/providers/{low}/reviews", new { rating = 2 });
        await u.PostAsJsonAsync($"/api/providers/{high}/reviews", new { rating = 5 });

        var list = await factory.CreateClient().GetFromJsonAsync<Paged<ProviderResponse>>($"/api/providers?q={tag}");
        Assert.Equal(high, list!.Items[0].Id);
        Assert.Equal(low, list.Items[1].Id);
    }
}
