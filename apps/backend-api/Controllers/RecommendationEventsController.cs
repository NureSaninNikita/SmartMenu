using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize]
[Route("recommendations/events")]
public sealed class RecommendationEventsController(SmartMenuDbContext db) : ControllerBase
{
    [HttpPost("impressions")]
    public async Task<IActionResult> AddImpression(
        RecommendationImpressionRequest request,
        CancellationToken cancellationToken)
    {
        if (request.ClientEventId == Guid.Empty || request.DishId <= 0 ||
            request.Kind is not (RecommendationKinds.Base or RecommendationKinds.Personal))
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть коректну подію показу рекомендації."
            });

        var userId = int.Parse(User.FindFirstValue("sub")!);
        var existing = await db.RecommendationImpressions.AsNoTracking()
            .Where(x => x.ClientEventId == request.ClientEventId)
            .Select(x => new { x.DishId, x.Kind, x.UserId })
            .SingleOrDefaultAsync(cancellationToken);
        if (existing is not null)
            return existing.DishId == request.DishId && existing.Kind == request.Kind &&
                existing.UserId == userId ? NoContent() : Conflict();

        var dishExists = await db.Dishes.AsNoTracking().AnyAsync(x =>
            x.DishId == request.DishId && x.Status == DishStatuses.Available &&
            x.Category.IsActive && x.Restaurant.Status == RestaurantStatuses.Active,
            cancellationToken);
        if (!dishExists) return NotFound();

        var impression = new RecommendationImpression
        {
            ClientEventId = request.ClientEventId,
            DishId = request.DishId,
            Kind = request.Kind,
            UserId = userId,
            ShownAt = DateTime.UtcNow
        };
        db.RecommendationImpressions.Add(impression);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (
            exception.InnerException is SqlException { Number: 2601 or 2627 })
        {
            db.Entry(impression).State = EntityState.Detached;
            var duplicate = await db.RecommendationImpressions.AsNoTracking()
                .Where(x => x.ClientEventId == request.ClientEventId)
                .Select(x => new { x.DishId, x.Kind, x.UserId })
                .SingleOrDefaultAsync(cancellationToken);
            return duplicate?.DishId == request.DishId && duplicate.Kind == request.Kind &&
                duplicate.UserId == userId ? NoContent() : Conflict();
        }
        return StatusCode(StatusCodes.Status201Created);
    }

    [HttpPost("clicks")]
    public async Task<IActionResult> AddClick(
        RecommendationClickRequest request,
        CancellationToken cancellationToken)
    {
        if (request.ClientEventId == Guid.Empty)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть ідентифікатор показу рекомендації."
            });

        var userId = int.Parse(User.FindFirstValue("sub")!);
        var impressionId = await db.RecommendationImpressions.AsNoTracking()
            .Where(x => x.ClientEventId == request.ClientEventId && x.UserId == userId)
            .Select(x => (int?)x.ImpressionId)
            .SingleOrDefaultAsync(cancellationToken);
        if (!impressionId.HasValue) return NotFound();
        if (await db.RecommendationClicks.AsNoTracking()
                .AnyAsync(x => x.ImpressionId == impressionId.Value, cancellationToken))
            return NoContent();

        var click = new RecommendationClick
        {
            ImpressionId = impressionId.Value,
            ClickedAt = DateTime.UtcNow
        };
        db.RecommendationClicks.Add(click);
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (
            exception.InnerException is SqlException { Number: 2601 or 2627 })
        {
            db.Entry(click).State = EntityState.Detached;
            return NoContent();
        }
        return StatusCode(StatusCodes.Status201Created);
    }
}

public sealed record RecommendationImpressionRequest(
    Guid ClientEventId, int DishId, string Kind);

public sealed record RecommendationClickRequest(Guid ClientEventId);
