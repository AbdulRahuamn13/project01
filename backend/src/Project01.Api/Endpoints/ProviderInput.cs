using Microsoft.EntityFrameworkCore;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public record ProviderBody(
    string? Name, int? CategoryId, string? Type, string? Phone, string? Area, string? Address,
    string? Description, double? Lat, double? Lng, string? ProfileImageUrl,
    bool? IsVerified = null, string? OwnerPhone = null);

public static class ProviderInput
{
    /// <summary>Validates the body and copies it onto the provider. Returns an error result or null.</summary>
    public static async Task<IResult?> ApplyAsync(ProviderBody body, Provider target, AppDbContext db, CancellationToken ct)
    {
        var v = new ValidationBag();
        v.Length("name", body.Name, 2, 100, "Name");
        v.Length("area", body.Area, 2, 100, "Area");
        v.Length("description", body.Description, 0, 1000, "Description");
        v.Length("address", body.Address, 0, 200, "Address");

        var phone = PhoneNumber.Normalize(body.Phone);
        if (phone is null) v.Add("phone", "Enter a valid mobile number.");

        ProviderType? type = body.Type?.ToLowerInvariant() switch
        {
            "shop" => ProviderType.Shop,
            "skill" => ProviderType.Skill,
            _ => null
        };
        if (type is null) v.Add("type", "Choose shop or skill.");

        if (!Geo.IsValid(body.Lat, body.Lng)) v.Add("location", "Location is required. Pick it on the map.");

        if (!string.IsNullOrWhiteSpace(body.ProfileImageUrl) && !UploadUrls.IsOwnUpload(body.ProfileImageUrl))
            v.Add("profileImageUrl", "Upload the image first.");

        Category? category = null;
        if (body.CategoryId is null) v.Add("categoryId", "Choose a category.");
        else
        {
            category = await db.Categories.FirstOrDefaultAsync(c => c.Id == body.CategoryId, ct);
            if (category is null) v.Add("categoryId", "Choose a valid category.");
        }
        if (v.HasErrors) return v.ToResult();

        var address = body.Address?.Trim();
        target.Name = body.Name!.Trim();
        target.CategoryId = category!.Id;
        target.Category = category;
        target.Type = type!.Value;
        target.Phone = phone!;
        target.Area = body.Area!.Trim();
        target.Address = string.IsNullOrEmpty(address) ? null : address;
        target.Description = body.Description?.Trim() ?? "";
        target.Location = Geo.Point(body.Lat!.Value, body.Lng!.Value);
        target.PublicLocation = Geo.PublicPoint(target.Type, body.Lat.Value, body.Lng.Value);
        target.ProfileImageUrl = string.IsNullOrWhiteSpace(body.ProfileImageUrl) ? null : body.ProfileImageUrl;
        return null;
    }

    public static async Task<IReadOnlyDictionary<string, int>> BreakdownAsync(AppDbContext db, Guid providerId, CancellationToken ct)
    {
        var counts = await db.Reviews.Where(r => r.ProviderId == providerId && !r.IsHidden)
            .GroupBy(r => r.Rating).Select(g => new { g.Key, Count = g.Count() }).ToListAsync(ct);
        return Enumerable.Range(1, 5).ToDictionary(i => i.ToString(), i => counts.FirstOrDefault(c => c.Key == i)?.Count ?? 0);
    }

    public static Task<Provider?> LoadFullAsync(AppDbContext db, Guid id, CancellationToken ct) =>
        db.Providers.Include(p => p.Category).Include(p => p.Images).Include(p => p.Owner)
            .AsSplitQuery().FirstOrDefaultAsync(p => p.Id == id, ct);
}
