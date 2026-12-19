using Project01.Api.Common;
using Project01.Api.Domain;

namespace Project01.Api.Endpoints;

public record UserDto(Guid Id, string Phone, string? Name, Guid? ProviderId);

public record CategoryDto(int Id, string Slug, string Name, string Kind, int ProviderCount);

public record ProviderSummaryDto(
    Guid Id, string Name, int CategoryId, string CategoryName, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount);

public record ProviderDetailDto(
    Guid Id, string Name, int CategoryId, string CategoryName, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount,
    string Description, DateTimeOffset CreatedAt);

public record ReviewDto(Guid Id, int Rating, string? Comment, string AuthorName, DateTimeOffset CreatedAt, bool IsMine);

public static class Mapping
{
    public static string KindName(CategoryKind kind) => kind.ToString().ToLowerInvariant();

    public static double RoundRating(double r) => Math.Round(r, 1);

    public static ProviderSummaryDto ToSummary(this Provider p) => new(
        p.Id, p.Name, p.CategoryId, p.Category?.Name ?? "", p.Area,
        PhoneNumber.Mask(p.Phone), RoundRating(p.AverageRating), p.ReviewCount);

    public static ProviderDetailDto ToDetail(this Provider p) => new(
        p.Id, p.Name, p.CategoryId, p.Category?.Name ?? "", p.Area,
        PhoneNumber.Mask(p.Phone), RoundRating(p.AverageRating), p.ReviewCount,
        p.Description, p.CreatedAt);

    public static string DisplayName(User u) =>
        string.IsNullOrWhiteSpace(u.Name) ? $"User {PhoneNumber.LastFour(u.Phone)}" : u.Name!;
}
