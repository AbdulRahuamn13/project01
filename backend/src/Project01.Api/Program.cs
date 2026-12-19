using System.Text;
using Microsoft.AspNetCore.Authentication.JwtBearer;
using Microsoft.EntityFrameworkCore;
using Microsoft.Extensions.Options;
using Microsoft.Extensions.FileProviders;
using Microsoft.IdentityModel.Tokens;
using Project01.Api.Auth;
using Project01.Api.Common;
using Project01.Api.Data;
using Project01.Api.Endpoints;

var builder = WebApplication.CreateBuilder(args);
var config = builder.Configuration;

builder.Services.AddProblemDetails();
builder.Services.AddSingleton(TimeProvider.System);

builder.Services.AddDbContext<AppDbContext>(o =>
    o.UseNpgsql(config.GetConnectionString("Default"), npg => npg.UseNetTopologySuite(geographyAsDefault: true)));

builder.Services.Configure<JwtOptions>(config.GetSection("Jwt"));
builder.Services.Configure<OtpOptions>(config.GetSection("Otp"));
builder.Services.Configure<AdminOptions>(config.GetSection("Admin"));
builder.Services.Configure<StorageOptions>(config.GetSection("Storage"));

var storage = config.GetSection("Storage").Get<StorageOptions>() ?? new StorageOptions();
var uploadsRoot = Path.GetFullPath(Path.Combine(builder.Environment.ContentRootPath, storage.UploadsPath));
Directory.CreateDirectory(uploadsRoot);
builder.Services.AddSingleton<IFileStorage>(sp => new LocalFileStorage(uploadsRoot, sp.GetRequiredService<TimeProvider>()));
builder.Services.AddScoped<AdminOnlyFilter>();
builder.Services.Configure<Microsoft.AspNetCore.Http.Features.FormOptions>(o =>
    o.MultipartBodyLengthLimit = storage.MaxImageBytes + 64 * 1024);

var jwt = config.GetSection("Jwt").Get<JwtOptions>() ?? new JwtOptions();
if (Encoding.UTF8.GetByteCount(jwt.SigningKey) < 32)
    throw new InvalidOperationException(
        "Jwt:SigningKey must be at least 32 characters. Set it with the Jwt__SigningKey environment variable.");

builder.Services.AddAuthentication(JwtBearerDefaults.AuthenticationScheme)
    .AddJwtBearer(o =>
    {
        o.MapInboundClaims = false;
        o.TokenValidationParameters = new TokenValidationParameters
        {
            ValidIssuer = jwt.Issuer,
            ValidAudience = jwt.Audience,
            IssuerSigningKey = new SymmetricSecurityKey(Encoding.UTF8.GetBytes(jwt.SigningKey)),
            ValidateIssuerSigningKey = true,
            ClockSkew = TimeSpan.FromMinutes(1),
        };
    });
builder.Services.AddAuthorization();

var otpProvider = config["Otp:Provider"] ?? "Mock";
if (otpProvider.Equals("Msg91", StringComparison.OrdinalIgnoreCase))
    builder.Services.AddHttpClient<ISmsSender, Msg91SmsSender>();
else if (otpProvider.Equals("Mock", StringComparison.OrdinalIgnoreCase))
    builder.Services.AddSingleton<ISmsSender, MockSmsSender>();
else
    throw new InvalidOperationException($"Unknown Otp:Provider '{otpProvider}'. Use Mock or Msg91.");

builder.Services.AddScoped<OtpService>();
builder.Services.AddSingleton<TokenService>();

var origins = config.GetSection("Cors:AllowedOrigins").Get<string[]>() ?? [];
builder.Services.AddCors(o => o.AddDefaultPolicy(p => p.WithOrigins(origins).AllowAnyHeader().AllowAnyMethod()));

var app = builder.Build();

if (!app.Environment.IsDevelopment() && app.Services.GetRequiredService<ISmsSender>().IsMock)
    app.Logger.LogWarning("Otp:Provider is Mock outside Development: codes are only written to the log.");

if (config.GetValue("Database:MigrateOnStartup", true))
{
    using var scope = app.Services.CreateScope();
    var db = scope.ServiceProvider.GetRequiredService<AppDbContext>();
    await db.Database.MigrateAsync();
    if (app.Environment.IsDevelopment() && config.GetValue("Database:SeedSampleData", false))
        await SampleData.SeedAsync(db);
}

app.UseExceptionHandler();
app.UseStatusCodePages();
app.UseCors();
app.UseStaticFiles(new StaticFileOptions
{
    FileProvider = new PhysicalFileProvider(uploadsRoot),
    RequestPath = "/uploads",
    OnPrepareResponse = ctx =>
    {
        ctx.Context.Response.Headers["X-Content-Type-Options"] = "nosniff";
        ctx.Context.Response.Headers.CacheControl = "public, max-age=604800";
    },
});
app.UseAuthentication();
app.UseAuthorization();

app.MapGet("/api/health", () => Results.Ok(new { status = "ok" }));
app.MapAuthEndpoints();
app.MapCategoryEndpoints();
app.MapProviderEndpoints();
app.MapReviewEndpoints();
app.MapUploadEndpoints();
app.MapAdminEndpoints();

app.Run();

public partial class Program;
