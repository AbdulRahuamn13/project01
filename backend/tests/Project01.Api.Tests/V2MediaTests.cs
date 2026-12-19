using System.Net;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

[Collection("api")]
public class V2MediaTests(ApiFactory factory)
{
    [Fact]
    public async Task Upload_accepts_images_and_serves_them()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var url = await V2Helpers.UploadPngAsync(client);
        Assert.StartsWith("/uploads/", url);
        Assert.EndsWith(".png", url);

        var served = await factory.CreateClient().GetAsync(url);
        Assert.Equal(HttpStatusCode.OK, served.StatusCode);
        Assert.Equal("nosniff", served.Headers.GetValues("X-Content-Type-Options").Single());
    }

    [Fact]
    public async Task Upload_rejects_non_images_and_anonymous_users()
    {
        var anon = await V2Helpers.UploadAsync(factory.CreateClient(), V2Helpers.PngBytes);
        Assert.Equal(HttpStatusCode.Unauthorized, anon.StatusCode);

        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var html = await V2Helpers.UploadAsync(client, "<html><script>alert(1)</script></html>"u8.ToArray(), "x.png");
        Assert.Equal(HttpStatusCode.BadRequest, html.StatusCode);
    }

    [Fact]
    public async Task Upload_rejects_files_over_five_megabytes()
    {
        var (client, _) = await factory.SignInAsync(TestPhones.Next());
        var big = new byte[5 * 1024 * 1024 + 10];
        V2Helpers.PngBytes.CopyTo(big, 0);
        var res = await V2Helpers.UploadAsync(client, big);
        Assert.Equal(HttpStatusCode.BadRequest, res.StatusCode);
    }

    [Fact]
    public async Task Owner_manages_gallery_images_and_outside_urls_are_refused()
    {
        var (owner, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Gallery Shop", 17, "skill"));
        var url = await V2Helpers.UploadPngAsync(owner);

        var added = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/images", new { url, caption = "Houseboat model" });
        Assert.Equal(HttpStatusCode.Created, added.StatusCode);
        var image = await added.Content.ReadFromJsonAsync<ImageResponse>();

        var outside = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/images", new { url = "https://evil.example/x.png" });
        Assert.Equal(HttpStatusCode.BadRequest, outside.StatusCode);

        var detail = await factory.CreateClient().GetFromJsonAsync<ProviderResponse>($"/api/providers/{provider.Id}");
        Assert.Equal("Houseboat model", detail!.Images!.Single().Caption);

        var (other, _) = await factory.SignInAsync(TestPhones.Next());
        Assert.Equal(HttpStatusCode.Forbidden,
            (await other.DeleteAsync($"/api/providers/{provider.Id}/images/{image!.Id}")).StatusCode);
        Assert.Equal(HttpStatusCode.NoContent,
            (await owner.DeleteAsync($"/api/providers/{provider.Id}/images/{image.Id}")).StatusCode);
    }

    [Fact]
    public async Task Gallery_is_capped_at_twelve_images()
    {
        var (owner, provider) = await V2Helpers.CreateProviderAsync(factory, Listings.New("Full Gallery"));
        var url = await V2Helpers.UploadPngAsync(owner);
        for (var i = 0; i < 12; i++)
            (await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/images", new { url })).EnsureSuccessStatusCode();
        var thirteenth = await owner.PostAsJsonAsync($"/api/providers/{provider.Id}/images", new { url });
        Assert.Equal(HttpStatusCode.BadRequest, thirteenth.StatusCode);
    }
}
