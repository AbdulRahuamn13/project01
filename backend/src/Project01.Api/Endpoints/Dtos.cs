using Project01.Api.Common;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public record UserDto(Guid Id, string Phone, string? Name, string? ProfileImageUrl, string Role, bool Onboarded, Guid? ProviderId);

public record CategoryDto(int Id, string Slug, string Name, string Kind, int ProviderCount);

public record LocationDto(double Lat, double Lng, bool Approximate);

public record ProviderImageDto(Guid Id, string Url, string? Caption);

public record ProviderSummaryDto(
    Guid Id, string Name, int CategoryId, string CategoryName, string CategoryKind, string Type, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount, bool IsVerified, string? ProfileImageUrl,
    LocationDto? Location, double? DistanceKm);

public record ProviderDetailDto(
    Guid Id, string Name, int CategoryId, string CategoryName, string CategoryKind, string Type, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount, bool IsVerified, string? ProfileImageUrl,
    LocationDto? Location, double? DistanceKm,
    string Description, DateTimeOffset CreatedAt, string? Address, IReadOnlyList<ProviderImageDto> Images,
    IReadOnlyDictionary<string, int> RatingBreakdown, bool IsMine);

public record AdminProviderDto(
    Guid Id, string Name, int CategoryId, string CategoryName, string CategoryKind, string Type, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount, bool IsVerified, string? ProfileImageUrl,
    LocationDto? Location, double? DistanceKm,
    string? OwnerPhone, string? Address, LocationDto? ExactLocation, DateTimeOffset CreatedAt);

public record OwnerReplyDto(string Text, DateTimeOffset CreatedAt);

public record ReviewDto(
    Guid Id, int Rating, string? Comment, string AuthorName, string? AuthorImageUrl,
    DateTimeOffset CreatedAt, DateTimeOffset? UpdatedAt, bool IsMine,
    IReadOnlyList<string> ImageUrls, OwnerReplyDto? OwnerReply);

public record VerificationRequestDto(
    Guid Id, Guid ProviderId, string ProviderName, string Status, string Message, IReadOnlyList<string> EvidenceUrls,
    string? AdminNote, DateTimeOffset CreatedAt, DateTimeOffset? DecidedAt);

public record ReportDto(
    Guid Id, Guid ReviewId, Guid ProviderId, string ProviderName, int ReviewRating, string? ReviewComment,
    IReadOnlyList<string> ReviewImageUrls, bool ReviewHidden, string ReporterPhone, string Reason,
    string Status, string? Resolution, DateTimeOffset CreatedAt);

public record AdminUserDto(Guid Id, string Phone, string? Name, string Role, Guid? ProviderId, DateTimeOffset CreatedAt);

public static class Mapping
{
    public static string Lower<T>(T value) where T : Enum => value.ToString().ToLowerInvariant();

    public static double RoundRating(double r) => Math.Round(r, 1);

    public static double? RoundKm(double? meters) => meters is null ? null : Math.Round(meters.Value / 1000d, 1);

    /// <summary>Public location: exact for shops, rounded for skill providers.</summary>
    public static LocationDto? PublicLocation(Provider p)
    {
        if (p.Location is null) return null;
        return p.Type == ProviderType.Skill
            ? new LocationDto(Geo.Approximate(p.Location.Y), Geo.Approximate(p.Location.X), true)
            : new LocationDto(p.Location.Y, p.Location.X, false);
    }

    public static LocationDto? ExactLocation(Provider p) =>
        p.Location is null ? null : new LocationDto(p.Location.Y, p.Location.X, false);

    public static ProviderSummaryDto ToSummary(this Provider p, double? distanceMeters = null) => new(
        p.Id, p.Name, p.CategoryId, p.Category?.Name ?? "", p.Category is null ? "" : Lower(p.Category.Kind),
        Lower(p.Type), p.Area, PhoneNumber.Mask(p.Phone), RoundRating(p.AverageRating), p.ReviewCount,
        p.IsVerified, p.ProfileImageUrl, PublicLocation(p), RoundKm(distanceMeters));

    /// <param name="exact">True for the owner's own panel and admins: exact location and address.</param>
    public static ProviderDetailDto ToDetail(this Provider p, IReadOnlyDictionary<string, int> breakdown, Guid? viewerId,
        bool exact = false)
    {
        var showAddress = exact || p.Type == ProviderType.Shop;
        return new ProviderDetailDto(
            p.Id, p.Name, p.CategoryId, p.Category?.Name ?? "", p.Category is null ? "" : Lower(p.Category.Kind),
            Lower(p.Type), p.Area, PhoneNumber.Mask(p.Phone), RoundRating(p.AverageRating), p.ReviewCount,
            p.IsVerified, p.ProfileImageUrl, exact ? ExactLocation(p) : PublicLocation(p), null,
            p.Description, p.CreatedAt, showAddress ? p.Address : null,
            p.Images.OrderBy(i => i.CreatedAt).Select(i => new ProviderImageDto(i.Id, i.Url, i.Caption)).ToList(),
            breakdown, viewerId is not null && p.OwnerId == viewerId);
    }

    public static AdminProviderDto ToAdmin(this Provider p) => new(
        p.Id, p.Name, p.CategoryId, p.Category?.Name ?? "", p.Category is null ? "" : Lower(p.Category.Kind),
        Lower(p.Type), p.Area, PhoneNumber.Mask(p.Phone), RoundRating(p.AverageRating), p.ReviewCount,
        p.IsVerified, p.ProfileImageUrl, PublicLocation(p), null,
        p.Owner?.Phone, p.Address, ExactLocation(p), p.CreatedAt);

    public static string DisplayName(User u) =>
        string.IsNullOrWhiteSpace(u.Name) ? $"User {PhoneNumber.LastFour(u.Phone)}" : u.Name!;

    public static UserDto ToDto(this User u) =>
        new(u.Id, u.Phone, u.Name, u.ProfileImageUrl, Lower(u.Role), u.Onboarded, u.Provider?.Id);

    public static AdminUserDto ToAdmin(this User u) =>
        new(u.Id, u.Phone, u.Name, Lower(u.Role), u.Provider?.Id, u.CreatedAt);

    public static ReviewDto ToDto(this Review r, Guid? viewerId) => new(
        r.Id, r.Rating, r.Comment, r.Author is null ? "User" : DisplayName(r.Author), r.Author?.ProfileImageUrl,
        r.CreatedAt, r.UpdatedAt, viewerId is not null && r.AuthorId == viewerId, r.ImageUrls,
        r.OwnerReply is null ? null : new OwnerReplyDto(r.OwnerReply, r.OwnerReplyAt ?? r.CreatedAt));

    public static VerificationRequestDto ToDto(this VerificationRequest v) => new(
        v.Id, v.ProviderId, v.Provider?.Name ?? "", Lower(v.Status), v.Message, v.EvidenceUrls,
        v.AdminNote, v.CreatedAt, v.DecidedAt);

    public static ReportDto ToDto(this ReviewReport r) => new(
        r.Id, r.ReviewId, r.Review?.ProviderId ?? Guid.Empty, r.Review?.Provider?.Name ?? "",
        r.Review?.Rating ?? 0, r.Review?.Comment, r.Review?.ImageUrls ?? [], r.Review?.IsHidden ?? false,
        r.Reporter?.Phone ?? "", r.Reason, Lower(r.Status), r.Resolution is null ? null : Lower(r.Resolution.Value),
        r.CreatedAt);
}
