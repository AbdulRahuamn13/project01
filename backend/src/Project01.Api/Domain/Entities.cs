namespace Project01.Api.Domain;

public enum CategoryKind
{
    Service,
    Shop,
    Craft
}

public class User
{
    public Guid Id { get; set; } = Guid.NewGuid();
    public required string Phone { get; set; }
    public string? Name { get; set; }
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
    public required string Phone { get; set; }
    public required string Area { get; set; }
    public string Description { get; set; } = "";
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;

    // Kept in sync whenever a review is added or removed, so lists can sort cheaply.
    public double AverageRating { get; set; }
    public int ReviewCount { get; set; }

    public List<Review> Reviews { get; set; } = [];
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
    public DateTimeOffset CreatedAt { get; set; } = DateTimeOffset.UtcNow;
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
