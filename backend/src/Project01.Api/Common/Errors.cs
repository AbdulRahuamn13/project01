namespace Project01.Api.Common;

public static class Errors
{
    public static IResult Validation(string field, string message) =>
        Results.ValidationProblem(new Dictionary<string, string[]> { [field] = [message] });

    public static IResult Validation(Dictionary<string, string[]> errors) => Results.ValidationProblem(errors);

    public static IResult BadRequest(string detail) =>
        Results.Problem(title: "Bad request", detail: detail, statusCode: StatusCodes.Status400BadRequest);

    public static IResult Conflict(string detail) =>
        Results.Problem(title: "Conflict", detail: detail, statusCode: StatusCodes.Status409Conflict);

    public static IResult NotFound(string detail = "Not found.") =>
        Results.Problem(title: "Not found", detail: detail, statusCode: StatusCodes.Status404NotFound);

    public static IResult Forbidden(string detail) =>
        Results.Problem(title: "Forbidden", detail: detail, statusCode: StatusCodes.Status403Forbidden);

    public static IResult TooManyRequests(string detail) =>
        Results.Problem(title: "Too many requests", detail: detail, statusCode: StatusCodes.Status429TooManyRequests);
}

public class ValidationBag
{
    private readonly Dictionary<string, List<string>> _errors = new();

    public void Add(string field, string message)
    {
        if (!_errors.TryGetValue(field, out var list)) _errors[field] = list = [];
        list.Add(message);
    }

    public void Length(string field, string? value, int min, int max, string label)
    {
        var len = value?.Trim().Length ?? 0;
        if (len < min || len > max)
            Add(field, min > 0 ? $"{label} must be {min}–{max} characters." : $"{label} can be at most {max} characters.");
    }

    public bool HasErrors => _errors.Count > 0;

    public IResult ToResult() => Results.ValidationProblem(_errors.ToDictionary(k => k.Key, v => v.Value.ToArray()));
}
