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
    }

    public async Task<T> WithDbAsync<T>(Func<AppDbContext, Task<T>> action)
    {
        using var scope = Services.CreateScope();
        return await action(scope.ServiceProvider.GetRequiredService<AppDbContext>());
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
public record UserResponse(Guid Id, string Phone, string? Name, Guid? ProviderId);
public record LoginResponse(string Token, UserResponse User);
public record ProviderResponse(Guid Id, string Name, int CategoryId, string CategoryName, string Area,
    string MaskedPhone, double AverageRating, int ReviewCount, string? Description);
public record Paged<T>(List<T> Items, int Total, int Page, int PageSize);
public record ReviewResponse(Guid Id, int Rating, string? Comment, string AuthorName, DateTimeOffset CreatedAt, bool IsMine);
public record CategoryResponse(int Id, string Slug, string Name, string Kind, int ProviderCount);

[CollectionDefinition("api")]
public class ApiCollection : ICollectionFixture<ApiFactory>;
