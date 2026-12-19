using NetTopologySuite.Geometries;

namespace Project01.Api.Domain;

public enum CategoryKind { Service, Shop, Craft }

public enum UserRole { User, Admin }

/// <summary>Shop: has a shop with a public address and exact pin. Skill: shares a skill without a shop.</summary>
public enum ProviderType { Shop, Skill }

public enum VerificationStatus { Pending, Approved, Rejected }

public enum ReportStatus { Open, Resolved }

public enum ReportResolution { Hidden, Dismissed }

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Phone { get; set; }
    public string? Name { get; set; }
    public string? ProfileImageUrl { get; set; }
    public UserRole Role { get; set; } = UserRole.User;
    public bool Onboarded { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public Provider? Provider { get; set; }
}

public class Category
{
    public int Id { get; set; }
    public required string Slug { get; set; }
    public required string Name { get; set; }
    public CategoryKind Kind { get; set; }
    public List<Provider> Providers { get; set; } = [];
}

public class Provider
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid? OwnerId { get; set; }
    public User? Owner { get; set; }
    public required string Name { get; set; }
    public int CategoryId { get; set; }
    public Category? Category { get; set; }
    public ProviderType Type { get; set; } = ProviderType.Shop;
    public required string Phone { get; set; }
    public required string Area { get; set; }
    public string? Address { get; set; }
    public string Description { get; set; } = "";
    public string? ProfileImageUrl { get; set; }

    /// <summary>WGS84 point (X = longitude, Y = latitude), stored as PostGIS geography.</summary>
    public Point? Location { get; set; }

    /// <summary>
    /// The point used for every public search: exact for shops, rounded to about 1 km for skill providers,
    /// so distance and radius searches can't be used to find a skill provider's home.
    /// </summary>
    public Point? PublicLocation { get; set; }

    public bool IsVerified { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Kept in sync whenever a review is added, edited, hidden or removed, so lists can sort cheaply.
    public double AverageRating { get; set; }
    public int ReviewCount { get; set; }

    public List<Review> Reviews { get; set; } = [];
    public List<ProviderImage> Images { get; set; } = [];
    public List<VerificationRequest> VerificationRequests { get; set; } = [];
}

public class ProviderImage
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public required string Url { get; set; }
    public string? Caption { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
}

public class Review
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public Provider? Provider { get; set; }
    public Guid AuthorId { get; set; }
    public User? Author { get; set; }
    public int Rating { get; set; }
    public string? Comment { get; set; }
    public List<string> ImageUrls { get; set; } = [];
    public string? OwnerReply { get; set; }
    public DateTimeOffset? OwnerReplyAt { get; set; }
    public bool IsHidden { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? UpdatedAt { get; set; }
    public List<ReviewReport> Reports { get; set; } = [];
}

public class ReviewReport
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ReviewId { get; set; }
    public Review? Review { get; set; }
    public Guid ReporterId { get; set; }
    public User? Reporter { get; set; }
    public required string Reason { get; set; }
    public ReportStatus Status { get; set; } = ReportStatus.Open;
    public ReportResolution? Resolution { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? ResolvedAt { get; set; }
}

public class VerificationRequest
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public Guid ProviderId { get; set; }
    public Provider? Provider { get; set; }
    public string Message { get; set; } = "";
    public List<string> EvidenceUrls { get; set; } = [];
    public VerificationStatus Status { get; set; } = VerificationStatus.Pending;
    public string? AdminNote { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset? DecidedAt { get; set; }
}

public class OtpChallenge
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Phone { get; set; }
    public required string CodeHash { get; set; }
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
    public DateTimeOffset ExpiresAt { get; set; }
    public int Attempts { get; set; }
    public bool Consumed { get; set; }
}
