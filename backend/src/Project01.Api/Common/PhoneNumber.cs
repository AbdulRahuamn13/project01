using System.Text.RegularExpressions;

namespace Project01.Api.Common;

public static partial class PhoneNumber
{
    /// <summary>
    /// Normalises a phone number to E.164. Ten-digit numbers are treated as Indian (+91).
    /// Returns null when the input is not a valid number.
    /// </summary>
    public static string? Normalize(string? input)
    {
        if (string.IsNullOrWhiteSpace(input)) return null;
        var trimmed = input.Trim();
        var hasPlus = trimmed.StartsWith('+');
        var digits = NonDigits().Replace(trimmed, "");

        if (!hasPlus)
        {
            if (digits.Length == 11 && digits.StartsWith('0')) digits = digits[1..];
            if (digits.Length == 12 && digits.StartsWith("91")) return IndianMobile(digits[2..]);
            return digits.Length == 10 ? IndianMobile(digits) : null;
        }

        if (digits.StartsWith("91")) return IndianMobile(digits[2..]);
        return digits.Length is >= 8 and <= 15 ? "+" + digits : null;
    }

    private static string? IndianMobile(string tenDigits) =>
        tenDigits.Length == 10 && tenDigits[0] is >= '6' and <= '9' ? "+91" + tenDigits : null;

    /// <summary>"+919876543210" becomes "+91 98xxxxxx10".</summary>
    public static string Mask(string e164)
    {
        if (e164.StartsWith("+91") && e164.Length == 13)
            return $"+91 {e164[3..5]}xxxxxx{e164[^2..]}";
        if (e164.Length <= 6) return e164;
        return e164[..4] + new string('x', e164.Length - 6) + e164[^2..];
    }

    public static string LastFour(string e164) => e164.Length >= 4 ? e164[^4..] : e164;

    [GeneratedRegex(@"\D")]
    private static partial Regex NonDigits();
}
