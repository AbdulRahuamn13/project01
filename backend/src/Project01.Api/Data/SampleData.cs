using Microsoft.EntityFrameworkCore;
using Project01.Api.Domain;

namespace Project01.Api.Data;

/// <summary>Fake listings so a fresh development database has something to browse. Never runs in production.</summary>
public static class SampleData
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Providers.AnyAsync(ct)) return;

        var reviewers = Enumerable.Range(1, 4)
            .Select(i => new User { Phone = $"+9190000000{i:00}", Name = new[] { "Anu", "Biju", "Chitra", "Deepak" }[i - 1] })
            .ToList();
        db.Users.AddRange(reviewers);

        (string Name, int Cat, string Area, string Desc, int[] Ratings)[] rows =
        [
            ("Ravi Plumbing Works", 1, "Nooranad", "Leak repairs, bathroom fittings and motor installation.", [5, 4, 5]),
            ("Suresh Pipe & Tap", 1, "Charummoodu", "Same-day plumbing for homes and shops.", [4, 3]),
            ("Bright Electricals", 2, "Nooranad", "House wiring, inverter and fan repairs.", [5, 5, 4, 5]),
            ("Volt Fix Services", 2, "Pandalam", "Licensed electrician, 10 years of experience.", [3]),
            ("Thomas Wood Works", 3, "Adoor", "Doors, windows and custom furniture.", [4, 5]),
            ("CoolAir AC Care", 7, "Mavelikkara", "AC service, gas refill and installation.", [4]),
            ("Mobile Doctor", 6, "Nooranad", "Phone screen and battery replacement while you wait.", [5, 4]),
            ("Fresh Mart Grocery", 11, "Nooranad", "Daily groceries, vegetables and home delivery nearby.", [4, 4, 5]),
            ("Amma's Bakery", 12, "Charummoodu", "Fresh puffs, cakes for every occasion.", [5]),
            ("Kerala Hardware Store", 13, "Pandalam", "Cement, paint, tools and plumbing parts.", []),
            ("Tiny Worlds Miniatures", 17, "Kayamkulam", "Hand-made miniature houseboats and custom scale models.", [5, 5]),
            ("Lakshmi Pottery", 21, "Mavelikkara", "Clay pots, lamps and decor made to order.", [4]),
            ("Colours by Meera", 18, "Adoor", "Portraits and wall murals in Kerala mural style.", [5, 4]),
        ];

        var n = 0;
        foreach (var (name, cat, area, desc, ratings) in rows)
        {
            n++;
            var provider = new Provider
            {
                Name = name, CategoryId = cat, Area = area, Description = desc,
                Phone = $"+9198470{n:00000}",
                CreatedAt = DateTimeOffset.UtcNow.AddDays(-n),
            };
            for (var i = 0; i < ratings.Length; i++)
            {
                provider.Reviews.Add(new Review
                {
                    Author = reviewers[i % reviewers.Count], Rating = ratings[i],
                    Comment = ratings[i] >= 4 ? "Good work, came on time." : "Okay, but took a while.",
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-i),
                });
            }
            provider.ReviewCount = ratings.Length;
            provider.AverageRating = ratings.Length == 0 ? 0 : ratings.Average();
            db.Providers.Add(provider);
        }

        await db.SaveChangesAsync(ct);
    }
}
