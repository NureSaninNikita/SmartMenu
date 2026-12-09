using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Recommendations;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize]
[Route("restaurants/recommendations")]
public sealed class RestaurantRecommendationsController(
    SmartMenuDbContext db,
    TasteSimilarityService similarity,
    ILogger<RestaurantRecommendationsController> logger) : ControllerBase
{
    private const int PersonalizationThreshold = 5;
    private const double DefaultRadiusKm = 25;

    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<RestaurantRecommendationPage>> Get(
        [FromQuery] string? city,
        [FromQuery] decimal? latitude,
        [FromQuery] decimal? longitude,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        var selectedCity = city?.Trim();
        if (selectedCity?.Length > 150 ||
            latitude.HasValue != longitude.HasValue ||
            latitude is < -90 or > 90 || longitude is < -180 or > 180 ||
            (string.IsNullOrEmpty(selectedCity) && !latitude.HasValue) ||
            page < 1 || pageSize is < 1 or > 100 ||
            page - 1 > int.MaxValue / pageSize)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть коректне місто або координати для добірки закладів."
            });

        var query = db.Restaurants.AsNoTracking()
            .Where(x => x.Status == RestaurantStatuses.Active);
        if (!string.IsNullOrEmpty(selectedCity))
            query = query.Where(x => x.City == selectedCity);
        else
            query = query.Where(x => x.Latitude != null && x.Longitude != null);

        var restaurants = await query.ToListAsync(cancellationToken);
        var located = restaurants.Select(x => new
        {
            Restaurant = x,
            DistanceKm = latitude.HasValue && x.Latitude.HasValue && x.Longitude.HasValue
                ? DistanceKm(latitude.Value, longitude!.Value,
                    x.Latitude.Value, x.Longitude.Value)
                : (double?)null
        });
        if (string.IsNullOrEmpty(selectedCity))
            located = located.Where(x => x.DistanceKm <= DefaultRadiusKm);
        var selected = located.ToArray();
        var restaurantIds = selected.Select(x => x.Restaurant.RestaurantId).ToArray();
        var userId = int.Parse(User.FindFirstValue("sub")!);
        var userRatingCount = await db.DishRatings.AsNoTracking()
            .CountAsync(x => x.UserId == userId && x.DeletedAt == null,
                cancellationToken);
        if (restaurantIds.Length == 0)
            return Ok(new RestaurantRecommendationPage(
                [], 0, page, pageSize, RecommendationKinds.Base,
                userRatingCount, PersonalizationThreshold));

        var dishes = await db.Dishes.AsNoTracking()
            .Where(x => restaurantIds.Contains(x.RestaurantId) &&
                x.Status == DishStatuses.Available && x.Category.IsActive)
            .Select(x => new { x.DishId, x.RestaurantId })
            .ToArrayAsync(cancellationToken);
        var dishIds = dishes.Select(x => x.DishId).ToArray();
        var dishToRestaurant = dishes.ToDictionary(x => x.DishId, x => x.RestaurantId);
        var baseScores = new Dictionary<int, decimal>();
        if (dishIds.Length > 0)
        {
            var ratings = await db.DishRatings.AsNoTracking()
                .Where(x => x.DeletedAt == null && dishIds.Contains(x.DishId))
                .Select(x => new { x.DishId, x.Value })
                .ToArrayAsync(cancellationToken);
            baseScores = ratings.GroupBy(x => dishToRestaurant[x.DishId])
                .ToDictionary(group => group.Key, group =>
                {
                    var count = group.Count();
                    return group.Average(x => (decimal)x.Value) * count / (count + 5);
                });
        }

        Dictionary<int, decimal> personalScores = [];
        if (userRatingCount >= PersonalizationThreshold && dishIds.Length > 0)
        {
            try
            {
                var profile = await similarity.GetProfileAsync(userId, cancellationToken);
                var ratedDishIds = await db.DishRatings.AsNoTracking()
                    .Where(x => x.UserId == userId && x.DeletedAt == null)
                    .Select(x => x.DishId)
                    .ToArrayAsync(cancellationToken);
                var rated = ratedDishIds.ToHashSet();
                var scores = await similarity.GetDishScoresAsync(
                    profile.Similarities,
                    dishIds.Where(x => !rated.Contains(x)).ToArray(),
                    cancellationToken);
                personalScores = scores.GroupBy(x => dishToRestaurant[x.Key])
                    .ToDictionary(group => group.Key, group =>
                        group.OrderByDescending(x => x.Value)
                            .Take(3).Average(x => x.Value));
            }
            catch (Exception exception) when (
                exception is not OperationCanceledException &&
                !cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(exception,
                    "Restaurant recommendations failed for user {UserId}", userId);
            }
        }

        var ranked = selected.Select(x =>
        {
            var id = x.Restaurant.RestaurantId;
            var isPersonal = personalScores.TryGetValue(id, out var score);
            if (!isPersonal) score = baseScores.GetValueOrDefault(id);
            return new
            {
                Restaurant = x.Restaurant,
                Kind = isPersonal ? RecommendationKinds.Personal : RecommendationKinds.Base,
                Score = score,
                x.DistanceKm
            };
        })
            .OrderByDescending(x => x.Score)
            .ThenBy(x => x.DistanceKm ?? double.PositiveInfinity)
            .ThenBy(x => x.Restaurant.Name)
            .ThenBy(x => x.Restaurant.RestaurantId)
            .Select(x => new RestaurantRecommendationItem(
                RestaurantResponse.From(x.Restaurant), x.Kind,
                Math.Round(x.Score, 4),
                x.DistanceKm.HasValue ? Math.Round(x.DistanceKm.Value, 2) : null))
            .ToArray();
        return Ok(new RestaurantRecommendationPage(
            ranked.Skip((page - 1) * pageSize).Take(pageSize).ToArray(),
            ranked.Length, page, pageSize,
            personalScores.Count > 0 ? RecommendationKinds.Personal : RecommendationKinds.Base,
            userRatingCount, PersonalizationThreshold));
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

public sealed record RestaurantRecommendationPage(
    IReadOnlyList<RestaurantRecommendationItem> Items,
    int Total,
    int Page,
    int PageSize,
    string Kind,
    int UserRatingCount,
    int PersonalizationThreshold);

public sealed record RestaurantRecommendationItem(
    RestaurantResponse Restaurant,
    string Kind,
    decimal RelevanceScore,
    double? DistanceKm);
