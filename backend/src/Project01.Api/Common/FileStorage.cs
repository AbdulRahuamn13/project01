namespace Project01.Api.Common;

public class StorageOptions
{
    /// <summary>Folder for uploaded images. Relative paths are resolved from the app's content root.</summary>
    public string UploadsPath { get; set; } = "uploads";
    public long MaxImageBytes { get; set; } = 5 * 1024 * 1024;
}

public interface IFileStorage
{
    /// <summary>Saves the file and returns its public URL (starting with /uploads/).</summary>
    Task<string> SaveAsync(Stream content, string extension, CancellationToken ct);
}

/// <summary>Stores files on the local disk. Swap for cloud storage (S3, Azure Blob) by implementing IFileStorage.</summary>
public class LocalFileStorage(string rootPath, TimeProvider clock) : IFileStorage
{
    public string RootPath => rootPath;

    public async Task<string> SaveAsync(Stream content, string extension, CancellationToken ct)
    {
        var now = clock.GetUtcNow();
        var relativeDir = Path.Combine(now.Year.ToString("D4"), now.Month.ToString("D2"));
        var dir = Path.Combine(rootPath, relativeDir);
        Directory.CreateDirectory(dir);
        var fileName = $"{Guid.NewGuid():N}{extension}";
        await using (var fs = File.Create(Path.Combine(dir, fileName)))
            await content.CopyToAsync(fs, ct);
        return $"/uploads/{now.Year:D4}/{now.Month:D2}/{fileName}";
    }
}

public static class ImageSniffer
{
    /// <summary>Returns the file extension for JPEG, PNG or WebP content, or null for anything else.</summary>
    public static string? DetectExtension(ReadOnlySpan<byte> header)
    {
        if (header.Length >= 3 && header[0] == 0xFF && header[1] == 0xD8 && header[2] == 0xFF) return ".jpg";
        if (header.Length >= 8 && header[..8].SequenceEqual(new byte[] { 0x89, 0x50, 0x4E, 0x47, 0x0D, 0x0A, 0x1A, 0x0A }))
            return ".png";
        if (header.Length >= 12 && header[..4].SequenceEqual("RIFF"u8) && header[8..12].SequenceEqual("WEBP"u8))
            return ".webp";
        return null;
    }
}

public static class UploadUrls
{
    /// <summary>Only URLs this API handed out are accepted in request bodies.</summary>
    public static bool IsOwnUpload(string? url) =>
        url is not null && url.Length <= 300 && url.StartsWith("/uploads/", StringComparison.Ordinal)
        && !url.Contains("..", StringComparison.Ordinal) && !url.Contains('\\') && !url.Contains("//", StringComparison.Ordinal)
        && url.IndexOfAny(['?', '#', ' ']) < 0;
}
