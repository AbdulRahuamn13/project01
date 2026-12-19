using NetTopologySuite;
using NetTopologySuite.Geometries;

namespace Project01.Api.Common;

public static class Geo
{
    private static readonly GeometryFactory Factory = NtsGeometryServices.Instance.CreateGeometryFactory(srid: 4326);

    public static Point Point(double lat, double lng) => Factory.CreatePoint(new Coordinate(lng, lat));

    public static bool IsValid(double? lat, double? lng) =>
        lat is >= -90 and <= 90 && lng is >= -180 and <= 180 && !(lat == 0 && lng == 0);

    public static Point PublicPoint(Domain.ProviderType type, double lat, double lng) =>
        type == Domain.ProviderType.Skill ? Point(Approximate(lat), Approximate(lng)) : Point(lat, lng);

    /// <summary>Rounds to two decimals (about 1.1 km) so a skill provider's home isn't pinpointed.</summary>
    public static double Approximate(double value) => Math.Round(value, 2, MidpointRounding.AwayFromZero);
}
