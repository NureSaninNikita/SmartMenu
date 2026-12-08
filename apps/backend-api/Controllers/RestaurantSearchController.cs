using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("restaurants/search")]
public sealed class RestaurantSearchController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<RestaurantSearchPage>> Search(
        [FromQuery] string? city,
        [FromQuery] decimal? latitude,
        [FromQuery] decimal? longitude,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var selectedCity = city?.Trim();
        if (selectedCity?.Length > 150 || latitude.HasValue != longitude.HasValue ||
            latitude is < -90 or > 90 || longitude is < -180 or > 180 ||
            page < 1 || pageSize is < 1 or > 100 ||
            page - 1 > int.MaxValue / pageSize)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Некоректні параметри пошуку закладів."
            });

        var query = db.Restaurants.AsNoTracking()
            .Where(x => x.Status == RestaurantStatuses.Active);
        if (!string.IsNullOrEmpty(selectedCity))
            query = query.Where(x => x.City == selectedCity);
        if (latitude.HasValue)
            query = query.Where(x => x.Latitude != null && x.Longitude != null);

        var restaurants = await query.ToListAsync(cancellationToken);
        var results = restaurants.Select(x => new RestaurantSearchItem(
            RestaurantResponse.From(x),
            latitude.HasValue
                ? Math.Round(DistanceKm(latitude.Value, longitude!.Value,
                    x.Latitude!.Value, x.Longitude!.Value), 2)
                : null));
        results = latitude.HasValue
            ? results.OrderBy(x => x.DistanceKm)
                .ThenBy(x => x.Restaurant.Name)
                .ThenBy(x => x.Restaurant.Id)
            : results.OrderBy(x => x.Restaurant.Name)
                .ThenBy(x => x.Restaurant.Id);

        var ordered = results.ToArray();
        return Ok(new RestaurantSearchPage(
            ordered.Skip((page - 1) * pageSize).Take(pageSize).ToArray(),
            ordered.Length, page, pageSize));
    }

    private static double DistanceKm(
        decimal fromLatitude, decimal fromLongitude,
        decimal toLatitude, decimal toLongitude)
    {
        const double earthRadiusKm = 6371.0088;
        var latitudeDifference = Radians((double)(toLatitude - fromLatitude));
        var longitudeDifference = Radians((double)(toLongitude - fromLongitude));
        var fromLatitudeRadians = Radians((double)fromLatitude);
        var toLatitudeRadians = Radians((double)toLatitude);
        var halfLatitude = Math.Sin(latitudeDifference / 2);
        var halfLongitude = Math.Sin(longitudeDifference / 2);
        var value = halfLatitude * halfLatitude +
            Math.Cos(fromLatitudeRadians) * Math.Cos(toLatitudeRadians) *
            halfLongitude * halfLongitude;
        return 2 * earthRadiusKm * Math.Asin(Math.Sqrt(Math.Clamp(value, 0, 1)));
    }

    private static double Radians(double degrees) => degrees * Math.PI / 180;
}

public sealed record RestaurantSearchPage(
    IReadOnlyList<RestaurantSearchItem> Items,
    int Total,
    int Page,
    int PageSize);

public sealed record RestaurantSearchItem(
    RestaurantResponse Restaurant,
    double? DistanceKm);
