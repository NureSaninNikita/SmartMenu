using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("home/collections")]
public sealed class HomeCollectionsController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<HomeCollectionsResponse>> Get(
        CancellationToken cancellationToken)
    {
        var dishes = await db.Dishes.AsNoTracking()
            .Where(x => x.Status == DishStatuses.Available &&
                x.Restaurant.Status == RestaurantStatuses.Active &&
                x.Category.IsActive && x.Photos.Any())
            .Select(x => new HomeDishCandidate(
                new DishSearchItem(
                    x.DishId, x.RestaurantId, x.CategoryId,
                    x.Category.Name, x.Name, x.Description, x.Price,
                    "UAH", x.Status,
                    x.Photos.OrderBy(photo => photo.Position)
                        .Select(photo => photo.ImageUrl).FirstOrDefault()),
                db.DishRatings.Count(rating =>
                    rating.DishId == x.DishId && rating.DeletedAt == null),
                db.DishRatings
                    .Where(rating => rating.DishId == x.DishId &&
                        rating.DeletedAt == null)
                    .Average(rating => (decimal?)rating.Value)))
            .ToArrayAsync(cancellationToken);

        var popularDishes = dishes
            .OrderByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .ThenBy(x => x.Dish.Id)
            .Take(12)
            .OrderBy(_ => Random.Shared.Next())
            .Take(4)
            .Select(x => x.Dish)
            .ToArray();

        var restaurantIds = dishes.Select(x => x.Dish.RestaurantId)
            .Distinct().ToArray();
        var restaurants = await db.Restaurants.AsNoTracking()
            .Where(x => restaurantIds.Contains(x.RestaurantId))
            .ToArrayAsync(cancellationToken);
        var recommendedRestaurants = dishes
            .GroupBy(x => x.Dish.RestaurantId)
            .Select(group => new
            {
                RestaurantId = group.Key,
                RatingCount = group.Sum(x => x.RatingCount),
                AverageRating = group.Sum(x =>
                    x.RatingCount * (x.AverageRating ?? 0)) /
                    Math.Max(group.Sum(x => x.RatingCount), 1),
                PreviewImageUrl = group
                    .OrderByDescending(x => x.RatingCount)
                    .ThenByDescending(x => x.AverageRating)
                    .Select(x => x.Dish.ImageUrl).First()!
            })
            .Join(restaurants, x => x.RestaurantId, x => x.RestaurantId,
                (score, restaurant) => new
                {
                    Restaurant = RestaurantResponse.From(restaurant),
                    score.RatingCount,
                    score.AverageRating,
                    score.PreviewImageUrl
                })
            .OrderByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .ThenBy(x => x.Restaurant.Id)
            .Take(9)
            .OrderBy(_ => Random.Shared.Next())
            .Take(3)
            .Select(x => new HomeRestaurantItem(
                x.Restaurant, x.PreviewImageUrl))
            .ToArray();

        return Ok(new HomeCollectionsResponse(
            popularDishes, recommendedRestaurants));
    }

    private sealed record HomeDishCandidate(
        DishSearchItem Dish, int RatingCount, decimal? AverageRating);
}

public sealed record HomeCollectionsResponse(
    IReadOnlyList<DishSearchItem> PopularDishes,
    IReadOnlyList<HomeRestaurantItem> RecommendedRestaurants);

public sealed record HomeRestaurantItem(
    RestaurantResponse Restaurant, string PreviewImageUrl);
