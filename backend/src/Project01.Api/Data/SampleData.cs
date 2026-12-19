using Microsoft.EntityFrameworkCore;
using Project01.Api.Common;
using Project01.Api.Domain;

namespace Project01.Api.Data;

/// <summary>Fake listings around Nooranad so a fresh development database has something to browse. Never runs in production.</summary>
public static class SampleData
{
    public static async Task SeedAsync(AppDbContext db, CancellationToken ct = default)
    {
        if (await db.Providers.AnyAsync(ct)) return;

        var reviewers = Enumerable.Range(1, 4)
            .Select(i => new User
            {
                Phone = $"+9190000000{i:00}", Name = new[] { "Anu", "Biju", "Chitra", "Deepak" }[i - 1], Onboarded = true,
            })
            .ToList();
        db.Users.AddRange(reviewers);

        (string Name, int Cat, ProviderType Type, string Area, double Lat, double Lng, bool Verified, string Desc, int[] Ratings)[] rows =
        [
            ("Ravi Plumbing Works", 1, ProviderType.Skill, "Nooranad", 9.1795, 76.6312, true, "Leak repairs, bathroom fittings and motor installation.", [5, 4, 5]),
            ("Suresh Pipe & Tap", 1, ProviderType.Skill, "Charummoodu", 9.1612, 76.6024, false, "Same-day plumbing for homes and shops.", [4, 3]),
            ("Bright Electricals", 2, ProviderType.Shop, "Nooranad", 9.1823, 76.6355, true, "House wiring, inverter and fan repairs.", [5, 5, 4, 5]),
            ("Volt Fix Services", 2, ProviderType.Skill, "Pandalam", 9.2231, 76.6781, false, "Licensed electrician, 10 years of experience.", [3]),
            ("Thomas Wood Works", 3, ProviderType.Shop, "Adoor", 9.1557, 76.7350, false, "Doors, windows and custom furniture.", [4, 5]),
            ("CoolAir AC Care", 7, ProviderType.Shop, "Mavelikkara", 9.2502, 76.5470, true, "AC service, gas refill and installation.", [4]),
            ("Mobile Doctor", 6, ProviderType.Shop, "Nooranad", 9.1781, 76.6290, false, "Phone screen and battery replacement while you wait.", [5, 4]),
            ("Fresh Mart Grocery", 11, ProviderType.Shop, "Nooranad", 9.1809, 76.6330, true, "Daily groceries, vegetables and home delivery nearby.", [4, 4, 5]),
            ("Amma's Bakery", 12, ProviderType.Shop, "Charummoodu", 9.1630, 76.6051, false, "Fresh puffs, cakes for every occasion.", [5]),
            ("Kerala Hardware Store", 13, ProviderType.Shop, "Pandalam", 9.2245, 76.6802, false, "Cement, paint, tools and plumbing parts.", []),
            ("Tiny Worlds Miniatures", 17, ProviderType.Skill, "Kayamkulam", 9.1748, 76.5012, false, "Hand-made miniature houseboats and custom scale models.", [5, 5]),
            ("Lakshmi Pottery", 21, ProviderType.Skill, "Mavelikkara", 9.2489, 76.5511, true, "Clay pots, lamps and decor made to order.", [4]),
            ("Colours by Meera", 18, ProviderType.Skill, "Adoor", 9.1571, 76.7322, false, "Portraits and wall murals in Kerala mural style.", [5, 4]),
        ];

        var n = 0;
        foreach (var r in rows)
        {
            n++;
            var provider = new Provider
            {
                Name = r.Name, CategoryId = r.Cat, Type = r.Type, Area = r.Area, Description = r.Desc,
                Address = r.Type == ProviderType.Shop ? $"Main Road, {r.Area}" : null,
                Location = Geo.Point(r.Lat, r.Lng), PublicLocation = Geo.PublicPoint(r.Type, r.Lat, r.Lng),
                IsVerified = r.Verified,
                Phone = $"+9198470{n:00000}",
                CreatedAt = DateTimeOffset.UtcNow.AddDays(-n),
            };
            for (var i = 0; i < r.Ratings.Length; i++)
            {
                provider.Reviews.Add(new Review
                {
                    Author = reviewers[i % reviewers.Count], Rating = r.Ratings[i],
                    Comment = r.Ratings[i] >= 4 ? "Good work, came on time." : "Okay, but took a while.",
                    CreatedAt = DateTimeOffset.UtcNow.AddDays(-i),
                });
            }
            provider.ReviewCount = r.Ratings.Length;
            provider.AverageRating = r.Ratings.Length == 0 ? 0 : r.Ratings.Average();
            db.Providers.Add(provider);
        }

        await db.SaveChangesAsync(ct);
    }
}
