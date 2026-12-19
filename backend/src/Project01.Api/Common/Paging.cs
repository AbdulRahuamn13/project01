namespace Project01.Api.Common;

public record PagedResult<T>(IReadOnlyList<T> Items, int Total, int Page, int PageSize);

public static class Paging
{
    public static (int Page, int PageSize) Clamp(int? page, int? pageSize, int defaultSize = 20, int max = 50)
    {
        var p = page is null or < 1 ? 1 : page.Value;
        var s = pageSize is null or < 1 ? defaultSize : Math.Min(pageSize.Value, max);
        return (p, s);
    }
}
