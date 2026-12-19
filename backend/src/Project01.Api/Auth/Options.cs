namespace Project01.Api.Auth;

public class JwtOptions
{
    public string Issuer { get; set; } = "project01";
    public string Audience { get; set; } = "project01";
    public string SigningKey { get; set; } = "";
    public int ExpiryDays { get; set; } = 30;
}

public class OtpOptions
{
    /// <summary>"Mock" logs the code (development). "Msg91" sends a real SMS.</summary>
    public string Provider { get; set; } = "Mock";
    public int CodeLength { get; set; } = 6;
    public int ExpirySeconds { get; set; } = 300;
    public int MaxAttempts { get; set; } = 5;
    public int MaxRequestsPerHour { get; set; } = 5;
    /// <summary>Return the code in the API response. Only honoured with the Mock provider.</summary>
    public bool ExposeDevCode { get; set; }
    public Msg91Options Msg91 { get; set; } = new();
}

public class Msg91Options
{
    public string AuthKey { get; set; } = "";
    public string TemplateId { get; set; } = "";
    public string BaseUrl { get; set; } = "https://control.msg91.com";
}
