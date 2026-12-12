using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize(Roles = AppRoles.RestaurantAdmin)]
[Route("admin/restaurants/{restaurantId:int}/recommendation-analytics")]
public sealed class RecommendationAnalyticsController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<RecommendationAnalyticsResponse>> Get(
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
        var impressions = db.RecommendationImpressions.AsNoTracking()
            .Where(x => x.Dish.RestaurantId == restaurantId &&
                x.ShownAt >= fromUtc && x.ShownAt < toUtc);
        var impressionCount = await impressions.CountAsync(cancellationToken);
        var impressionsWithClick = await db.RecommendationClicks.AsNoTracking()
            .CountAsync(x => x.Impression.Dish.RestaurantId == restaurantId &&
                x.Impression.ShownAt >= fromUtc && x.Impression.ShownAt < toUtc,
                cancellationToken);
        var clickThroughPercent = impressionCount == 0 ? (decimal?)null :
            Math.Round(100m * impressionsWithClick / impressionCount, 2);

        return Ok(new RecommendationAnalyticsResponse(
            restaurantId, fromUtc, toUtc, impressionCount,
            impressionsWithClick, clickThroughPercent));
    }
}

public sealed record RecommendationAnalyticsResponse(
    int RestaurantId,
    DateTime FromUtc,
    DateTime ToUtc,
    int ImpressionCount,
    int ImpressionsWithClick,
    decimal? ClickThroughPercent);
