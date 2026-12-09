using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("dishes")]
public sealed class DishController(
    SmartMenuDbContext db, PublicReviewsService publicReviews) : ControllerBase
{
    [HttpGet("random")]
    [ResponseCache(NoStore = true)]
    [ProducesResponseType<DishDetailsResponse>(StatusCodes.Status200OK)]
    [ProducesResponseType(StatusCodes.Status404NotFound)]
    public async Task<ActionResult<DishDetailsResponse>> GetRandom(CancellationToken cancellationToken)
    {
        var dishes = db.Dishes.AsNoTracking()
            .Where(x => x.Status == DishStatuses.Available &&
                x.Restaurant.Status == RestaurantStatuses.Active &&
                x.Category.IsActive);
        var count = await dishes.CountAsync(cancellationToken);
        if (count == 0) return NotFound();

        var id = await dishes.OrderBy(x => x.DishId)
            .Skip(Random.Shared.Next(count))
            .Select(x => x.DishId)
            .FirstOrDefaultAsync(cancellationToken);
        return id == 0 ? NotFound() : await GetById(id, cancellationToken);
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
