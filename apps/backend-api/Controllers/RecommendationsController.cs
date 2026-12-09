using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Recommendations;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize]
[Route("restaurants/{restaurantId:int}/recommendations")]
public sealed class RecommendationsController(
    SmartMenuDbContext db,
    TasteSimilarityService similarity,
    ILogger<RecommendationsController> logger) : ControllerBase
{
    private const int PersonalizationThreshold = 5;
    private const int RecommendationLimit = 10;

    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<RecommendationResponse>> Get(
        int restaurantId, CancellationToken cancellationToken)
    {
        var status = await db.Restaurants.AsNoTracking()
            .Where(x => x.RestaurantId == restaurantId)
            .Select(x => x.Status)
            .SingleOrDefaultAsync(cancellationToken);
        if (status is null) return NotFound();
        if (status != RestaurantStatuses.Active)
            return StatusCode(StatusCodes.Status410Gone, new ProblemDetails
            {
                Status = StatusCodes.Status410Gone,
                Title = "Заклад наразі недоступний."
            });

        var userId = int.Parse(User.FindFirstValue("sub")!);
        var userRatingCount = await db.DishRatings.AsNoTracking()
            .CountAsync(x => x.UserId == userId && x.DeletedAt == null,
                cancellationToken);

        var candidates = await db.Dishes.AsNoTracking()
            .Where(x => x.RestaurantId == restaurantId &&
                x.Status == DishStatuses.Available && x.Category.IsActive &&
                !db.DishRatings.Any(rating => rating.DishId == x.DishId &&
                    rating.UserId == userId && rating.DeletedAt == null))
            .Select(x => new
            {
                x.DishId,
                x.RestaurantId,
                x.CategoryId,
                Category = x.Category.Name,
                x.Name,
                x.Description,
                x.Price,
                x.Status,
                ImageUrl = x.Photos.OrderBy(photo => photo.Position)
                    .Select(photo => photo.ImageUrl)
                    .FirstOrDefault(),
                RatingCount = db.DishRatings.Count(rating =>
                    rating.DishId == x.DishId && rating.DeletedAt == null),
                AverageRating = db.DishRatings
                    .Where(rating => rating.DishId == x.DishId &&
                        rating.DeletedAt == null)
                    .Average(rating => (decimal?)rating.Value)
            })
            .ToListAsync(cancellationToken);

        Dictionary<int, decimal> scores = [];
        if (userRatingCount >= PersonalizationThreshold && candidates.Count > 0)
        {
            try
            {
                var profile = await similarity.GetProfileAsync(userId, cancellationToken);
                scores = await similarity.GetDishScoresAsync(
                    profile.Similarities,
                    candidates.Select(x => x.DishId).ToArray(),
                    cancellationToken);
            }
            catch (Exception exception) when (
                exception is not OperationCanceledException &&
                !cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(exception,
                    "Personal recommendations failed for user {UserId}", userId);
            }
        }

        var ranked = candidates
            .OrderByDescending(x => scores.ContainsKey(x.DishId))
            .ThenByDescending(x => scores.GetValueOrDefault(x.DishId))
            .ThenByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .ThenBy(x => x.DishId)
            .Take(RecommendationLimit);
        var items = ranked.Select(x => new RecommendationDishResponse(
            x.DishId, x.RestaurantId, x.CategoryId, x.Category,
            x.Name, x.Description, x.Price, "UAH", x.Status, x.ImageUrl,
            x.RatingCount, x.AverageRating.HasValue
                ? Math.Round(x.AverageRating.Value, 2)
                : null)).ToArray();
        return Ok(new RecommendationResponse(
            scores.Count > 0 ? RecommendationKinds.Personal : RecommendationKinds.Base,
            restaurantId, userRatingCount,
            PersonalizationThreshold, items));
    }
}

public sealed record RecommendationResponse(
    string Kind,
    int RestaurantId,
    int UserRatingCount,
    int PersonalizationThreshold,
    IReadOnlyList<RecommendationDishResponse> Items);

public sealed record RecommendationDishResponse(
    int Id,
    int RestaurantId,
    int CategoryId,
    string Category,
    string Title,
    string? Description,
    decimal Price,
    string Currency,
    string Status,
    string? ImageUrl,
    int RatingCount,
    decimal? AverageRating);
