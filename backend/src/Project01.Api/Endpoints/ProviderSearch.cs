using Microsoft.EntityFrameworkCore;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public record ProviderQuery(
    int? CategoryId, string? Kind, string? Type, string? Q, double? Lat, double? Lng, double? RadiusKm,
    double? MinRating, double? MaxRating, bool? VerifiedOnly, string? Sort, int? Page, int? PageSize);

public static class ProviderSearch
{
    /// <summary>How much a verified provider's rating is lifted when sorting by relevance.</summary>
    public const double VerifiedBoost = 0.5;

    public record SearchResult(PagedResult<ProviderSummaryDto>? Page, IResult? Error);

    public static async Task<SearchResult> RunAsync(ProviderQuery query, AppDbContext db, CancellationToken ct)
    {
        var v = new ValidationBag();
        var hasPoint = query.Lat is not null || query.Lng is not null;
        if (hasPoint && !Geo.IsValid(query.Lat, query.Lng)) v.Add("lat", "Send a valid lat and lng.");
        if (query.RadiusKm is not null && !hasPoint) v.Add("radiusKm", "radiusKm needs lat and lng.");
        if (query.RadiusKm is < 0.5 or > 100) v.Add("radiusKm", "radiusKm must be between 0.5 and 100.");
        if (query.MinRating is < 0 or > 5) v.Add("minRating", "minRating must be 0–5.");
        if (query.MaxRating is < 0 or > 5) v.Add("maxRating", "maxRating must be 0–5.");

        var sort = (query.Sort ?? (hasPoint ? "distance" : "relevance")).ToLowerInvariant();
        if (sort == "rating") sort = "rating_desc";
        string[] sorts = ["relevance", "distance", "rating_desc", "rating_asc", "newest", "name"];
        if (!sorts.Contains(sort)) v.Add("sort", "Unknown sort.");
        if (sort == "distance" && !hasPoint) v.Add("sort", "Sorting by distance needs lat and lng.");

        CategoryKind? kind = null;
        if (query.Kind is not null)
        {
            if (Enum.TryParse<CategoryKind>(query.Kind, true, out var k)) kind = k;
            else v.Add("kind", "kind must be service, shop or craft.");
        }
        ProviderType? type = null;
        if (query.Type is not null)
        {
            if (Enum.TryParse<ProviderType>(query.Type, true, out var t)) type = t;
            else v.Add("type", "type must be shop or skill.");
        }
        if (v.HasErrors) return new SearchResult(null, v.ToResult());

        var (page, size) = Paging.Clamp(query.Page, query.PageSize);
        var q = db.Providers.AsNoTracking().AsQueryable();

        if (query.CategoryId is not null) q = q.Where(p => p.CategoryId == query.CategoryId);
        if (kind is not null) q = q.Where(p => p.Category!.Kind == kind);
        if (type is not null) q = q.Where(p => p.Type == type);
        if (query.VerifiedOnly == true) q = q.Where(p => p.IsVerified);
        if (query.MinRating is not null) q = q.Where(p => p.AverageRating >= query.MinRating);
        if (query.MaxRating is not null) q = q.Where(p => p.AverageRating <= query.MaxRating);
        if (!string.IsNullOrWhiteSpace(query.Q))
        {
            var pattern = "%" + EscapeLike(query.Q.Trim()) + "%";
            q = q.Where(p => EF.Functions.ILike(p.Name, pattern, "\\")
                             || EF.Functions.ILike(p.Area, pattern, "\\")
                             || EF.Functions.ILike(p.Description, pattern, "\\"));
        }

        var point = hasPoint ? Geo.Point(query.Lat!.Value, query.Lng!.Value) : null;
        if (point is not null && query.RadiusKm is not null)
        {
            var meters = query.RadiusKm.Value * 1000;
            q = q.Where(p => p.PublicLocation != null && p.PublicLocation.IsWithinDistance(point, meters));
        }

        var rows = q.Select(p => new
        {
            P = p,
            Cat = p.Category,
            Distance = point == null || p.PublicLocation == null ? (double?)null : p.PublicLocation.Distance(point),
            Score = p.AverageRating + (p.IsVerified ? VerifiedBoost : 0),
        });

        rows = sort switch
        {
            "distance" => rows.OrderBy(x => x.Distance == null).ThenBy(x => x.Distance).ThenBy(x => x.P.Id),
            "rating_desc" => rows.OrderByDescending(x => x.P.AverageRating).ThenByDescending(x => x.P.ReviewCount).ThenBy(x => x.P.Id),
            "rating_asc" => rows.OrderBy(x => x.P.AverageRating).ThenByDescending(x => x.P.ReviewCount).ThenBy(x => x.P.Id),
            "newest" => rows.OrderByDescending(x => x.P.CreatedAt).ThenBy(x => x.P.Id),
            "name" => rows.OrderBy(x => x.P.Name).ThenBy(x => x.P.Id),
            _ => rows.OrderByDescending(x => x.Score).ThenByDescending(x => x.P.ReviewCount).ThenBy(x => x.P.Name).ThenBy(x => x.P.Id),
        };

        var total = await q.CountAsync(ct);
        var items = await rows.Skip((page - 1) * size).Take(size).ToListAsync(ct);
        var dtos = items.Select(x => { x.P.Category = x.Cat; return x.P.ToSummary(x.Distance); }).ToList();
        return new SearchResult(new PagedResult<ProviderSummaryDto>(dtos, total, page, size), null);
    }

    private static string EscapeLike(string s) =>
        s.Replace("\\", "\\\\").Replace("%", "\\%").Replace("_", "\\_");
}
