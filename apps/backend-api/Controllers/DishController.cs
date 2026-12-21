using System.Security.Claims;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Recommendations;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("dishes")]
public sealed class DishController(
    SmartMenuDbContext db, PublicReviewsService publicReviews,
    TasteSimilarityService similarity, ILogger<DishController> logger) : ControllerBase
{
    [HttpGet("random")]
    [ResponseCache(NoStore = true)]
    [ProducesResponseType<DishDetailsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DishDetailsResponse>> GetRandom(CancellationToken cancellationToken)
    {
        var candidates = await db.Dishes.AsNoTracking()
            .Where(x => x.Status == DishStatuses.Available &&
                x.Restaurant.Status == RestaurantStatuses.Active &&
                x.Category.IsActive && x.Photos.Any())
            .Select(x => new
            {
                x.DishId,
                IsHomepageEligible = x.Photos.OrderBy(photo => photo.Position)
                    .Select(photo => photo.IsHomepageEligible).FirstOrDefault(),
                RatingCount = db.DishRatings.Count(rating =>
                    rating.DishId == x.DishId && rating.DeletedAt == null),
                AverageRating = db.DishRatings
                    .Where(rating => rating.DishId == x.DishId &&
                        rating.DeletedAt == null)
                    .Average(rating => (decimal?)rating.Value)
            })
            .ToArrayAsync(cancellationToken);
        if (candidates.Length == 0) return NotFound();

        var fallbackCandidates = candidates;
        if (int.TryParse(User.FindFirstValue("sub"), out var userId))
        {
            var ratedDishIds = await db.DishRatings.AsNoTracking()
                .Where(x => x.UserId == userId && x.DeletedAt == null)
                .Select(x => x.DishId)
                .ToArrayAsync(cancellationToken);
            var rated = ratedDishIds.ToHashSet();
            var unseen = candidates.Where(x => !rated.Contains(x.DishId)).ToArray();
            if (unseen.Length > 0) fallbackCandidates = unseen;

            if (ratedDishIds.Length >= 5 && unseen.Length > 0)
            {
                try
                {
                    var profile = await similarity.GetProfileAsync(userId, cancellationToken);
                    var scores = await similarity.GetDishScoresAsync(
                        profile.Similarities, unseen.Select(x => x.DishId).ToArray(),
                        cancellationToken);
                    var personal = unseen.Where(x => scores.ContainsKey(x.DishId))
                        .OrderByDescending(x => scores[x.DishId])
                        .Take(10).ToArray();
                    if (personal.Length > 0)
                        return await GetById(
                            personal[Random.Shared.Next(personal.Length)].DishId,
                            cancellationToken);
                }
                catch (Exception exception) when (
                    exception is not OperationCanceledException &&
                    !cancellationToken.IsCancellationRequested)
                {
                    logger.LogWarning(exception,
                        "Homepage recommendations failed for user {UserId}", userId);
                }
            }
        }

        var curated = fallbackCandidates.Where(x => x.IsHomepageEligible)
            .OrderByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .Take(20).ToArray();
        var pool = curated.Length > 0 ? curated : fallbackCandidates
            .OrderByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .Take(20).ToArray();
        return await GetById(pool[Random.Shared.Next(pool.Length)].DishId,
            cancellationToken);
    }

    [HttpGet("{id:int}")]
    [ResponseCache(NoStore = true)]
    [ProducesResponseType<DishDetailsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DishDetailsResponse>> GetById(int id, CancellationToken cancellationToken)
    {
        var dish = await db.Dishes.AsNoTracking().AsSplitQuery()
            .Include(x => x.Restaurant)
            .Include(x => x.Category)
            .Include(x => x.Photos)
            .Include(x => x.DishIngredients).ThenInclude(x => x.Ingredient)
            .SingleOrDefaultAsync(x => x.DishId == id &&
                x.Restaurant.Status == RestaurantStatuses.Active &&
                (x.Category.IsActive || x.Status == DishStatuses.Archived),
                cancellationToken);

        if (dish is null)
        {
            return NotFound(new ProblemDetails
            {
                Status = StatusCodes.Status404NotFound,
                Title = "Страву не знайдено в актуальному меню."
            });
        }

        var rating = await db.DishRatings.AsNoTracking()
            .Where(x => x.DishId == id && x.DeletedAt == null)
            .GroupBy(x => x.DishId)
            .Select(group => new
            {
                Count = group.Count(),
                Average = group.Average(x => (decimal)x.Value)
            })
            .SingleOrDefaultAsync(cancellationToken);

        var viewerUserId = int.TryParse(User.FindFirst("sub")?.Value, out var idFromToken)
            ? idFromToken : (int?)null;
        var reviews = await publicReviews.GetOrderedAsync(
            id, null, viewerUserId, cancellationToken);

        var photos = dish.Photos.OrderBy(x => x.Position).Select(x => x.ImageUrl).ToArray();
        return Ok(new DishDetailsResponse(
            dish.DishId,
            dish.RestaurantId,
            dish.Restaurant.Name,
            dish.Category.Name,
            dish.Name,
            dish.Description,
            dish.Price,
            "UAH",
            dish.WeightGrams,
            dish.Calories,
            dish.Proteins,
            dish.Fats,
            dish.Carbohydrates,
            dish.Status,
            photos.FirstOrDefault(),
            photos,
            dish.DishIngredients.Select(x => x.Ingredient.Name).OrderBy(x => x).ToArray(),
            rating is null ? null : Math.Round(rating.Average, 2),
            rating?.Count ?? 0,
            reviews));
    }
}

public sealed record DishDetailsResponse(
    int Id,
    int RestaurantId,
    string RestaurantName,
    string Category,
    string Title,
    string? Description,
    decimal Price,
    string Currency,
    decimal? Weight,
    decimal? Calories,
    decimal? Proteins,
    decimal? Fats,
    decimal? Carbohydrates,
    string Status,
    string? ImageUrl,
    IReadOnlyList<string> Photos,
    IReadOnlyList<string> Ingredients,
    decimal? AverageRating,
    int RatingCount,
    IReadOnlyList<ReviewResponse> Reviews);

public sealed record ReviewResponse(
    int Id,
    int UserId,
    string AuthorName,
    string Text,
    DateTime CreatedAt,
    int? Rating,
    DateTime? EditedAt,
    int? DishId,
    int? RestaurantId,
    decimal? TasteMatch = null);
