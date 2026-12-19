using System.Net.Http.Headers;
using System.Net.Http.Json;
using Microsoft.AspNetCore.Hosting;
using Microsoft.AspNetCore.Mvc.Testing;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.DependencyInjection;
using Npgsql;
using Project01.Api.Data;

namespace Project01.Api.Tests;

/// <summary>
/// Runs the API against a throwaway PostgreSQL database. Point TEST_DATABASE_URL at a server
/// (default: localhost, postgres/postgres — the docker-compose database).
/// </summary>
public class ApiFactory : WebApplicationFactory<Program>, IAsyncLifetime
{
    private readonly string _connectionString;
    public const string AdminPhone = "9000012345";
    public string UploadsPath { get; } = Path.Combine(Path.GetTempPath(), $"project01_uploads_{Guid.NewGuid():N}");

    public ApiFactory()
    {
        var baseCs = Environment.GetEnvironmentVariable("TEST_DATABASE_URL")
                     ?? "Host=localhost;Port=5432;Username=postgres;Password=postgres";
        _connectionString = new NpgsqlConnectionStringBuilder(baseCs)
        {
            Database = $"project01_test_{Guid.NewGuid():N}"
        }.ConnectionString;
    }

    protected override void ConfigureWebHost(IWebHostBuilder builder)
    {
        builder.UseEnvironment("Testing");
        builder.UseSetting("ConnectionStrings:Default", _connectionString);
        builder.UseSetting("Jwt:SigningKey", "test-signing-key-0123456789abcdef0123456789");
        builder.UseSetting("Otp:Provider", "Mock");
        builder.UseSetting("Otp:ExposeDevCode", "true");
        builder.UseSetting("Otp:MaxRequestsPerHour", "5");
        builder.UseSetting("Database:MigrateOnStartup", "true");
        builder.UseSetting("Database:SeedSampleData", "false");
        builder.UseSetting("Admin:Phones:0", AdminPhone);
        builder.UseSetting("Storage:UploadsPath", UploadsPath);
    }

    public Task InitializeAsync() => Task.CompletedTask;

    public new async Task DisposeAsync()
    {
        using (var scope = Services.CreateScope())
        {
            var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
            await db.Database.EnsureDeletedAsync();
        }
        await base.DisposeAsync();
        if (Directory.Exists(UploadsPath)) Directory.Delete(UploadsPath, recursive: true);
    }

    public async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> action)
    {
        using var scope = Services.CreateScope();
        return await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
    }

    private HttpClient? _admin;
    private readonly SemaphoreSlim _adminLock = new(1, 1);
    public LoginResponse? AdminLogin { get; private set; }

    /// <summary>One shared admin session, so tests don't hit the OTP rate limit for the admin number.</summary>
    public async Task<HttpClient> AdminAsync()
    {
        await _adminLock.WaitAsync();
        try
        {
            if (_admin is null) (_admin, AdminLogin) = await SignInAsync(AdminPhone);
            return _admin;
        }
        finally { _adminLock.Release(); }
    }

    /// <summary>Signs in through the real OTP flow and returns a client carrying the token.</summary>
    public async Task<(HttpClient Client, LoginResponse Login)> SignInAsync(string phone)
    {
        var client = CreateClient();
        var req = await client.PostAsJsonAsync("/api/auth/otp/request", new { phone });
        req.EnsureSuccessStatusCode();
        var otp = await req.Content.ReadFromJsonAsync<OtpResponse>();
        var verify = await client.PostAsJsonAsync("/api/auth/otp/verify", new { phone, code = otp!.DevCode });
        verify.EnsureSuccessStatusCode();
        var login = (await verify.Content.ReadFromJsonAsync<LoginResponse>())!;
        client.DefaultRequestHeaders.Authorization = new AuthenticationHeaderValue("Bearer", login.Token);
        return (client, login);
    }
}

public record OtpResponse(string Phone, int ExpiresInSeconds, string? DevCode);
public record UserResponse(Guid Id, string Phone, string? Name, string? ProfileImageUrl, string Role, bool Onboarded, Guid? ProviderId);
public record LoginResponse(string Token, UserResponse User);
public record LocationResponse(double Lat, double Lng, bool Approximate);
public record ImageResponse(Guid Id, string Url, string? Caption);
public record ProviderResponse(Guid Id, string Name, int CategoryId, string CategoryName, string CategoryKind, string Type,
    string Area, string MaskedPhone, double AverageRating, int ReviewCount, bool IsVerified, string? ProfileImageUrl,
    LocationResponse? Location, double? DistanceKm, string? Description, string? Address, List<ImageResponse>? Images,
    Dictionary<string, int>? RatingBreakdown, bool IsMine);
public record Paged<T>(List<T> Items, int Total, int Page, int PageSize);
public record OwnerReplyResponse(string Text, DateTimeOffset CreatedAt);
public record ReviewResponse(Guid Id, int Rating, string? Comment, string AuthorName, DateTimeOffset CreatedAt, bool IsMine,
    List<string> ImageUrls, OwnerReplyResponse? OwnerReply);
public record VerificationResponse(Guid Id, Guid ProviderId, string ProviderName, string Status, string Message,
    List<string> EvidenceUrls, string? AdminNote);
public record ReportResponse(Guid Id, Guid ReviewId, Guid ProviderId, string ProviderName, bool ReviewHidden,
    string Reason, string Status, string? Resolution);

/// <summary>Builds listing bodies. Default spot is Nooranad.</summary>
public static class Listings
{
    public static object New(string name, int categoryId = 1, string type = "shop", double lat = 9.18, double lng = 76.63,
        string area = "Nooranad", string? address = null) =>
        new { name, categoryId, type, phone = TestPhones.Next(), area, address, description = "Test listing", lat, lng };
}
public record CategoryResponse(int Id, string Slug, string Name, string Kind, int ProviderCount);

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFactory>;
