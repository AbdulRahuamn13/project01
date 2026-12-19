using Microsoft.EntityFrameworkCore;
using Project01.Api.Domain;

namespace Project01.Api.Data;

public class AppDbContext(DbContextOptions<AppDbContext> options) : DbContext(options)
{
    public DbSet<User> Users => Set<User>();
    public DbSet<Category> Categories => Set<Category>();
    public DbSet<Provider> Providers => Set<Provider>();
    public DbSet<Review> Reviews => Set<Review>();
    public DbSet<OtpChallenge> OtpChallenges => Set<OtpChallenge>();
    public DbSet<ProviderImage> ProviderImages => Set<ProviderImage>();
    public DbSet<ReviewReport> ReviewReports => Set<ReviewReport>();
    public DbSet<VerificationRequest> VerificationRequests => Set<VerificationRequest>();

    protected override void OnModelCreating(ModelBuilder b)
    {
        b.HasPostgresExtension("postgis");

        b.Entity<User>(e =>
        {
            e.Property(x => x.Phone).HasMaxLength(20);
            e.HasIndex(x => x.Phone).IsUnique();
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.ProfileImageUrl).HasMaxLength(300);
            e.Property(x => x.Role).HasConversion<string>().HasMaxLength(20).HasDefaultValue(UserRole.User);
        });

        b.Entity<Category>(e =>
        {
            e.Property(x => x.Slug).HasMaxLength(60);
            e.HasIndex(x => x.Slug).IsUnique();
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Kind).HasConversion<string>().HasMaxLength(20);
            e.HasData(CategorySeed.All);
        });

        b.Entity<Provider>(e =>
        {
            e.Property(x => x.Name).HasMaxLength(100);
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.Area).HasMaxLength(100);
            e.Property(x => x.Description).HasMaxLength(1000);
            e.Property(x => x.Address).HasMaxLength(200);
            e.Property(x => x.ProfileImageUrl).HasMaxLength(300);
            e.Property(x => x.Type).HasConversion<string>().HasMaxLength(20).HasDefaultValue(ProviderType.Shop);
            e.Property(x => x.Location).HasColumnType("geography (point, 4326)");
            e.Property(x => x.PublicLocation).HasColumnType("geography (point, 4326)");
            e.HasIndex(x => x.PublicLocation).HasMethod("gist");
            e.HasMany(x => x.Images).WithOne().HasForeignKey(i => i.ProviderId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Owner).WithOne(u => u.Provider).HasForeignKey<Provider>(x => x.OwnerId)
                .OnDelete(DeleteBehavior.SetNull);
            e.HasIndex(x => x.OwnerId).IsUnique();
            e.HasOne(x => x.Category).WithMany(c => c.Providers).HasForeignKey(x => x.CategoryId)
                .OnDelete(DeleteBehavior.Restrict);
            e.HasIndex(x => new { x.CategoryId, x.AverageRating });
        });

        b.Entity<Review>(e =>
        {
            e.Property(x => x.Comment).HasMaxLength(1000);
            e.Property(x => x.OwnerReply).HasMaxLength(1000);
            e.HasOne(x => x.Provider).WithMany(p => p.Reviews).HasForeignKey(x => x.ProviderId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Author).WithMany().HasForeignKey(x => x.AuthorId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.ProviderId, x.AuthorId }).IsUnique();
            e.ToTable(t => t.HasCheckConstraint("CK_Review_Rating", "\"Rating\" BETWEEN 1 AND 5"));
        });

        b.Entity<ProviderImage>(e =>
        {
            e.Property(x => x.Url).HasMaxLength(300);
            e.Property(x => x.Caption).HasMaxLength(200);
        });

        b.Entity<ReviewReport>(e =>
        {
            e.Property(x => x.Reason).HasMaxLength(500);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.Property(x => x.Resolution).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Review).WithMany(r => r.Reports).HasForeignKey(x => x.ReviewId).OnDelete(DeleteBehavior.Cascade);
            e.HasOne(x => x.Reporter).WithMany().HasForeignKey(x => x.ReporterId).OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => new { x.ReviewId, x.ReporterId }).IsUnique();
            e.HasIndex(x => x.Status);
        });

        b.Entity<VerificationRequest>(e =>
        {
            e.Property(x => x.Message).HasMaxLength(1000);
            e.Property(x => x.AdminNote).HasMaxLength(1000);
            e.Property(x => x.Status).HasConversion<string>().HasMaxLength(20);
            e.HasOne(x => x.Provider).WithMany(p => p.VerificationRequests).HasForeignKey(x => x.ProviderId)
                .OnDelete(DeleteBehavior.Cascade);
            e.HasIndex(x => x.Status);
        });

        b.Entity<OtpChallenge>(e =>
        {
            e.Property(x => x.Phone).HasMaxLength(20);
            e.Property(x => x.CodeHash).HasMaxLength(128);
            e.HasIndex(x => new { x.Phone, x.CreatedAt });
        });
    }
}
