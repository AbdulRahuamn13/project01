using System.Net.Http.Headers;
using System.Net.Http.Json;

namespace Project01.Api.Tests;

public static class V2Helpers
{
    // Smallest valid PNG header plus padding: enough for the server's content check.
    public static readonly byte[] PngBytes =
    [
        0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A, 0, 0, 0, 0x0D, 0x49, 0x48, 0x44, 0x52, 0, 0, 0, 1, 0, 0, 0, 1,
    ];

    public static async Task<HttpResponseMessage> UploadAsync(HttpClient client, byte[] bytes, string fileName = "photo.png",
        string contentType = "image/png")
    {
        using var form = new MultipartFormDataContent();
        var file = new ByteArrayContent(bytes);
        file.Headers.ContentType = new MediaTypeHeaderValue(contentType);
        form.Add(file, "file", fileName);
        return await client.PostAsync("/api/uploads", form);
    }

    public static async Task<string> UploadPngAsync(HttpClient client)
    {
        var res = await UploadAsync(client, PngBytes);
        res.EnsureSuccessStatusCode();
        return (await res.Content.ReadFromJsonAsync<Dictionary<string, string>>())!["url"];
    }

    public static async Task<(HttpClient Owner, ProviderResponse Provider)> CreateProviderAsync(ApiFactory factory, object body)
    {
        var (owner, _) = await factory.SignInAsync(TestPhones.Next());
        var res = await owner.PostAsJsonAsync("/api/providers", body);
        res.EnsureSuccessStatusCode();
        return (owner, (await res.Content.ReadFromJsonAsync<ProviderResponse>())!);
    }
}
