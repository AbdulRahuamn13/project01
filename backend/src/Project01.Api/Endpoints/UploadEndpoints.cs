using Microsoft.Extensions.Options;
using Project01.Api.Common;

namespace Project01.Api.Endpoints;

public static class UploadEndpoints
{
    public static void MapUploadEndpoints(this IEndpointRouteBuilder app)
    {
        app.MapPost("/api/uploads", async (IFormFile? file, IFileStorage storage, IOptions<StorageOptions> options,
            CancellationToken ct) =>
        {
            if (file is null || file.Length == 0) return Errors.Validation("file", "Choose an image to upload.");
            if (file.Length > options.Value.MaxImageBytes)
                return Errors.Validation("file", "Images can be at most 5 MB.");

            await using var stream = file.OpenReadStream();
            var header = new byte[12];
            var read = await stream.ReadAtLeastAsync(header, header.Length, throwOnEndOfStream: false, ct);
            var ext = ImageSniffer.DetectExtension(header.AsSpan(0, read));
            if (ext is null) return Errors.Validation("file", "Only JPEG, PNG or WebP images are allowed.");

            stream.Position = 0;
            var url = await storage.SaveAsync(stream, ext, ct);
            return Results.Created(url, new { url });
        })
        .WithTags("Uploads")
        .RequireAuthorization()
        .DisableAntiforgery();
    }
}
