using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("reviews")]
public sealed class ReviewsController(
    SmartMenuDbContext db, PublicReviewsService publicReviews) : ControllerBase
{
    [HttpGet("/restaurants/{restaurantId:int}/reviews")]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<IReadOnlyList<ReviewResponse>>> GetRestaurantReviews(
        int restaurantId, CancellationToken cancellationToken)
    {
        var restaurant = await db.Restaurants.AsNoTracking()
            .Where(x => x.RestaurantId == restaurantId)
            .Select(x => new { x.Status })
            .SingleOrDefaultAsync(cancellationToken);
        if (restaurant is null) return NotFound();
        if (restaurant.Status != RestaurantStatuses.Active)
            return StatusCode(StatusCodes.Status410Gone, new ProblemDetails
            {
                Status = StatusCodes.Status410Gone,
                Title = "Заклад наразі недоступний."
            });

        var viewerUserId = int.TryParse(User.FindFirstValue("sub"), out var idFromToken)
            ? idFromToken : (int?)null;
        var reviews = await publicReviews.GetOrderedAsync(
            null, restaurantId, viewerUserId, cancellationToken);
        return Ok(reviews);
    }

    [HttpGet("public")]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<PublicReviewPage>> GetPublicPage(
        [FromQuery] int? dishId,
        [FromQuery] int? restaurantId,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (dishId.HasValue == restaurantId.HasValue ||
            dishId is <= 0 || restaurantId is <= 0 ||
            page < 1 || pageSize is < 1 or > 100 ||
            page - 1 > int.MaxValue / pageSize)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть одну страву або заклад і коректну сторінку."
            });

        if (dishId.HasValue)
        {
            var dish = await db.Dishes.AsNoTracking()
                .Where(x => x.DishId == dishId)
                .Select(x => new
                {
                    x.Status,
                    CategoryActive = x.Category.IsActive,
                    RestaurantStatus = x.Restaurant.Status
                })
                .SingleOrDefaultAsync(cancellationToken);
            if (dish is null || dish.RestaurantStatus != RestaurantStatuses.Active ||
                (!dish.CategoryActive && dish.Status != DishStatuses.Archived))
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Страву не знайдено."
                });
        }
        else
        {
            var status = await db.Restaurants.AsNoTracking()
                .Where(x => x.RestaurantId == restaurantId)
                .Select(x => x.Status)
                .SingleOrDefaultAsync(cancellationToken);
            if (status is null)
                return NotFound(new ProblemDetails
                {
                    Status = StatusCodes.Status404NotFound,
                    Title = "Заклад не знайдено."
                });
            if (status != RestaurantStatuses.Active)
                return StatusCode(StatusCodes.Status410Gone, new ProblemDetails
                {
                    Status = StatusCodes.Status410Gone,
                    Title = "Заклад наразі недоступний."
                });
        }

        var viewerUserId = int.TryParse(User.FindFirstValue("sub"), out var idFromToken)
            ? idFromToken : (int?)null;
        var reviews = await publicReviews.GetOrderedAsync(
            dishId, restaurantId, viewerUserId, cancellationToken);
        return Ok(new PublicReviewPage(
            reviews.Skip((page - 1) * pageSize).Take(pageSize).ToArray(),
            reviews.Count, page, pageSize,
            viewerUserId.HasValue ? "Similarity" : "Newest"));
    }

    [Authorize]
    [HttpGet("mine")]
    public async Task<ActionResult<IReadOnlyList<ReviewResponse>>> GetMine(
        CancellationToken cancellationToken)
    {
        var userId = int.Parse(User.FindFirstValue("sub")!);
        var reviews = await db.Reviews.AsNoTracking()
            .Where(x => x.UserId == userId && x.Status != ReviewStatuses.Removed)
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.ReviewId)
            .Select(x => new ReviewResponse(
                x.ReviewId, x.UserId, x.User.FirstName + " " + x.User.LastName,
                x.Text, x.CreatedAt, null, x.EditedAt, x.DishId, x.RestaurantId))
            .ToListAsync(cancellationToken);
        return Ok(reviews);
    }

    [Authorize]
    [HttpGet("mine/history")]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<ReviewHistoryPage>> GetHistory(
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (page < 1 || pageSize is < 1 or > 100 ||
            page - 1 > int.MaxValue / pageSize)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Некоректні параметри сторінки."
            });

        var userId = int.Parse(User.FindFirstValue("sub")!);
        var query = db.Reviews.AsNoTracking()
            .Where(x => x.UserId == userId && x.Status != ReviewStatuses.Removed);
        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.ReviewId)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new ReviewHistoryItemResponse(
                x.ReviewId, x.Text, x.Status, x.CreatedAt, x.EditedAt,
                x.DishId, x.RestaurantId,
                x.DishId.HasValue ? x.Dish!.Name : x.Restaurant!.Name,
                x.DishId.HasValue && x.Dish!.Status == DishStatuses.Archived,
                db.DishRatings
                    .Where(rating => rating.DishId == x.DishId &&
                        rating.UserId == userId && rating.DeletedAt == null)
                    .Select(rating => (int?)rating.Value)
                    .FirstOrDefault()))
            .ToListAsync(cancellationToken);
        return Ok(new ReviewHistoryPage(items, total, page, pageSize));
    }

    [Authorize]
    [HttpPost("/dishes/{dishId:int}/reviews")]
    public async Task<ActionResult<ReviewResponse>> CreateForDish(
        int dishId, ReviewTextRequest request, CancellationToken cancellationToken)
    {
        var exists = await db.Dishes.AsNoTracking().AnyAsync(x =>
            x.DishId == dishId && x.Status != DishStatuses.Archived &&
            x.Restaurant.Status == RestaurantStatuses.Active && x.Category.IsActive,
            cancellationToken);
        if (!exists) return NotFound();
        return await Create(request.Text.Trim(), dishId, null, cancellationToken);
    }

    [Authorize]
    [HttpPost("/restaurants/{restaurantId:int}/reviews")]
    public async Task<ActionResult<ReviewResponse>> CreateForRestaurant(
        int restaurantId, ReviewTextRequest request,
        CancellationToken cancellationToken)
    {
        var exists = await db.Restaurants.AsNoTracking().AnyAsync(x =>
            x.RestaurantId == restaurantId && x.Status == RestaurantStatuses.Active,
            cancellationToken);
        if (!exists) return NotFound();
        return await Create(request.Text.Trim(), null, restaurantId, cancellationToken);
    }

    [Authorize]
    [HttpPut("{id:int}")]
    public async Task<ActionResult<ReviewResponse>> Update(
        int id, ReviewTextRequest request, CancellationToken cancellationToken)
    {
        var review = await db.Reviews.Include(x => x.User)
            .SingleOrDefaultAsync(x => x.ReviewId == id, cancellationToken);
        if (review is null) return NotFound();
        if (review.UserId != int.Parse(User.FindFirstValue("sub")!)) return Forbid();
        if (review.Status == ReviewStatuses.Removed)
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Видалений відгук не можна редагувати."
            });

        review.Text = request.Text.Trim();
        review.EditedAt = DateTime.UtcNow;
        review.UpdatedAt = review.EditedAt.Value;
        await db.SaveChangesAsync(cancellationToken);
        return Ok(await ToResponse(review, review.User, cancellationToken));
    }

    [Authorize]
    [HttpDelete("{id:int}")]
    public async Task<IActionResult> Delete(int id, CancellationToken cancellationToken)
    {
        var review = await db.Reviews.SingleOrDefaultAsync(x =>
            x.ReviewId == id, cancellationToken);
        if (review is null) return NotFound();
        if (review.UserId != int.Parse(User.FindFirstValue("sub")!)) return Forbid();
        if (review.AuthorDeletedAt is null)
        {
            var now = DateTime.UtcNow;
            review.Status = ReviewStatuses.Removed;
            review.AuthorDeletedAt = now;
            review.UpdatedAt = now;
            await db.SaveChangesAsync(cancellationToken);
        }
        return NoContent();
    }

    private async Task<ActionResult<ReviewResponse>> Create(
        string text, int? dishId, int? restaurantId,
        CancellationToken cancellationToken)
    {
        var userId = int.Parse(User.FindFirstValue("sub")!);
        var user = await db.Users.AsNoTracking()
            .SingleAsync(x => x.UserId == userId, cancellationToken);
        var now = DateTime.UtcNow;
        var review = new Review
        {
            UserId = userId,
            DishId = dishId,
            RestaurantId = restaurantId,
            Text = text,
            Status = ReviewStatuses.Published,
            CreatedAt = now,
            UpdatedAt = now
        };
        db.Reviews.Add(review);
        await db.SaveChangesAsync(cancellationToken);
        return StatusCode(StatusCodes.Status201Created,
            await ToResponse(review, user, cancellationToken));
    }

    private async Task<ReviewResponse> ToResponse(
        Review review, AppUser author, CancellationToken cancellationToken)
    {
        int? rating = null;
        if (review.DishId.HasValue)
            rating = await db.DishRatings.AsNoTracking()
                .Where(x => x.DishId == review.DishId &&
                    x.UserId == review.UserId && x.DeletedAt == null)
                .Select(x => (int?)x.Value)
                .SingleOrDefaultAsync(cancellationToken);

        return new ReviewResponse(
            review.ReviewId, review.UserId,
            author.FirstName + " " + author.LastName,
            review.Text, review.CreatedAt, rating, review.EditedAt,
            review.DishId, review.RestaurantId);
    }
}

public sealed class ReviewTextRequest : IValidatableObject
{
    [Required(ErrorMessage = "Вкажіть текст відгуку.")]
    [StringLength(2000, ErrorMessage = "Відгук не може перевищувати 2000 символів.")]
    public string Text { get; set; } = "";

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(Text))
            yield return new ValidationResult("Вкажіть текст відгуку.", [nameof(Text)]);
    }
}

public sealed record PublicReviewPage(
    IReadOnlyList<ReviewResponse> Items,
    int Total,
    int Page,
    int PageSize,
    string Order);

public sealed record ReviewHistoryPage(
    IReadOnlyList<ReviewHistoryItemResponse> Items,
    int Total,
    int Page,
    int PageSize);

public sealed record ReviewHistoryItemResponse(
    int Id,
    string Text,
    string Status,
    DateTime CreatedAt,
    DateTime? EditedAt,
    int? DishId,
    int? RestaurantId,
    string TargetName,
    bool IsArchived,
    int? Rating);
