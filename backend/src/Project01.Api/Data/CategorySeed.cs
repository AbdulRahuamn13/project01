using Project01.Api.Domain;

namespace Project01.Api.Data;

public static class CategorySeed
{
    public static readonly Category[] All =
    [
        new() { Id = 1, Slug = "plumbing", Name = "Plumbing", Kind = CategoryKind.Service },
        new() { Id = 2, Slug = "electrical", Name = "Electrical", Kind = CategoryKind.Service },
        new() { Id = 3, Slug = "carpentry", Name = "Carpentry", Kind = CategoryKind.Service },
        new() { Id = 4, Slug = "painting", Name = "Painting", Kind = CategoryKind.Service },
        new() { Id = 5, Slug = "appliance-repair", Name = "Appliance repair", Kind = CategoryKind.Service },
        new() { Id = 6, Slug = "mobile-repair", Name = "Mobile & computer repair", Kind = CategoryKind.Service },
        new() { Id = 7, Slug = "ac-service", Name = "AC service", Kind = CategoryKind.Service },
        new() { Id = 8, Slug = "cleaning", Name = "Home cleaning", Kind = CategoryKind.Service },
        new() { Id = 9, Slug = "tailoring", Name = "Tailoring", Kind = CategoryKind.Service },
        new() { Id = 10, Slug = "beauty", Name = "Beauty & salon", Kind = CategoryKind.Service },
        new() { Id = 11, Slug = "grocery", Name = "Grocery", Kind = CategoryKind.Shop },
        new() { Id = 12, Slug = "bakery", Name = "Bakery & sweets", Kind = CategoryKind.Shop },
        new() { Id = 13, Slug = "hardware", Name = "Hardware store", Kind = CategoryKind.Shop },
        new() { Id = 14, Slug = "pharmacy", Name = "Pharmacy", Kind = CategoryKind.Shop },
        new() { Id = 15, Slug = "stationery", Name = "Stationery", Kind = CategoryKind.Shop },
        new() { Id = 16, Slug = "restaurant", Name = "Restaurant & tea shop", Kind = CategoryKind.Shop },
        new() { Id = 17, Slug = "miniatures", Name = "Miniatures & models", Kind = CategoryKind.Craft },
        new() { Id = 18, Slug = "painting-art", Name = "Painting & drawing", Kind = CategoryKind.Craft },
        new() { Id = 19, Slug = "handicrafts", Name = "Handicrafts", Kind = CategoryKind.Craft },
        new() { Id = 20, Slug = "woodwork-art", Name = "Wood carving", Kind = CategoryKind.Craft },
        new() { Id = 21, Slug = "pottery", Name = "Pottery", Kind = CategoryKind.Craft },
        new() { Id = 22, Slug = "jewellery", Name = "Handmade jewellery", Kind = CategoryKind.Craft },
        new() { Id = 23, Slug = "photography", Name = "Photography", Kind = CategoryKind.Craft },
    ];
}
