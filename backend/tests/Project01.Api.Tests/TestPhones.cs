namespace Project01.Api.Tests;

public static class TestPhones
{
    private static int _n = Random.Shared.Next(10_000_000, 90_000_000);
    public static string Next() => "9" + Interlocked.Increment(ref _n).ToString("D9");
}
