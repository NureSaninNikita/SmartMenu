using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize(Roles = AppRoles.RestaurantAdmin)]
[Route("admin/restaurants/{restaurantId:int}/rating-analytics")]
public sealed class RatingAnalyticsController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<RatingAnalyticsResponse>> Get(
        int restaurantId,
        [FromQuery] DateTimeOffset? from,
        [FromQuery] DateTimeOffset? to,
        CancellationToken cancellationToken)
    {
        if (!from.HasValue || !to.HasValue || from.Value >= to.Value)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть коректний початок і кінець періоду."
            });
        if (!await RestaurantAdminAccess.CanManageAsync(
                db, User, restaurantId, cancellationToken)) return Forbid();

        var fromUtc = from.Value.UtcDateTime;
        var toUtc = to.Value.UtcDateTime;
        var groups = await db.DishRatings.AsNoTracking()
            .Where(x => x.Dish.RestaurantId == restaurantId &&
                x.DeletedAt == null && x.CreatedAt >= fromUtc &&
                x.CreatedAt < toUtc)
            .GroupBy(x => new { x.DishId, x.Dish.Name, x.Dish.Status })
            .Select(group => new
            {
                group.Key.DishId,
                group.Key.Name,
                group.Key.Status,
                RatingCount = group.Count(),
                AverageRating = group.Average(x => (decimal)x.Value)
            })
            .OrderByDescending(x => x.RatingCount)
            .ThenByDescending(x => x.AverageRating)
            .ThenBy(x => x.DishId)
            .ToListAsync(cancellationToken);

        var total = groups.Sum(x => x.RatingCount);
        var average = total == 0 ? (decimal?)null : Math.Round(
            groups.Sum(x => x.AverageRating * x.RatingCount) / total, 2);
        var dishes = groups.Select(x => new RatingAnalyticsDishResponse(
            x.DishId, x.Name, x.Status, x.RatingCount,
            Math.Round(x.AverageRating, 2))).ToArray();

        return Ok(new RatingAnalyticsResponse(
            restaurantId, fromUtc, toUtc, total, average, dishes));
    }
}

public sealed record RatingAnalyticsResponse(
    int RestaurantId,
    DateTime FromUtc,
    DateTime ToUtc,
    int RatingCount,
    decimal? AverageRating,
    IReadOnlyList<RatingAnalyticsDishResponse> Dishes);

public sealed record RatingAnalyticsDishResponse(
    int Id,
    string Title,
    string Status,
    int RatingCount,
    decimal AverageRating);
