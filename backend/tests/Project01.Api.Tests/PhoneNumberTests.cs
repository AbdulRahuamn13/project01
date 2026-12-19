using Project01.Api.Common;

namespace Project01.Api.Tests;

public class PhoneNumberTests
{
    [Theory]
    [InlineData("9876543210", "+919876543210")]
    [InlineData("98765 43210", "+919876543210")]
    [InlineData("09876543210", "+919876543210")]
    [InlineData("919876543210", "+919876543210")]
    [InlineData("+91 98765-43210", "+919876543210")]
    [InlineData("+447911123456", "+447911123456")]
    public void Normalizes_valid_numbers(string input, string expected) =>
        Assert.Equal(expected, PhoneNumber.Normalize(input));

    [Theory]
    [InlineData(null)]
    [InlineData("")]
    [InlineData("12345")]
    [InlineData("1234567890")] // Indian mobiles start with 6-9
    [InlineData("+91123")]
    [InlineData("abc")]
    public void Rejects_invalid_numbers(string? input) => Assert.Null(PhoneNumber.Normalize(input));

    [Fact]
    public void Masks_indian_number() => Assert.Equal("+91 98xxxxxx10", PhoneNumber.Mask("+919876543210"));
}
