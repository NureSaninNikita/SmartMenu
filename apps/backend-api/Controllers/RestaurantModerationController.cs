using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize(Roles = AppRoles.SystemAdmin)]
[Route("admin/restaurants/{restaurantId:int}/moderation")]
public sealed class RestaurantModerationController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<IReadOnlyList<RestaurantModerationResponse>>> GetHistory(
        int restaurantId, CancellationToken cancellationToken)
    {
        if (!await db.Restaurants.AsNoTracking().AnyAsync(
                x => x.RestaurantId == restaurantId, cancellationToken)) return NotFound();

        var events = await db.RestaurantModerationEvents.AsNoTracking()
            .Where(x => x.RestaurantId == restaurantId)
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.RestaurantModerationEventId)
            .Select(x => new RestaurantModerationResponse(
                x.RestaurantModerationEventId, x.Action,
                x.PreviousStatus, x.NewStatus, x.Reason, x.CreatedAt,
                x.ModeratorUserId,
                x.ModeratorUser.FirstName + " " + x.ModeratorUser.LastName))
            .ToListAsync(cancellationToken);
        return Ok(events);
    }

    [HttpPost]
    public async Task<ActionResult<RestaurantResponse>> Decide(
        int restaurantId, RestaurantModerationRequest request,
        CancellationToken cancellationToken)
    {
        var restaurant = await db.Restaurants.SingleOrDefaultAsync(
            x => x.RestaurantId == restaurantId, cancellationToken);
        if (restaurant is null) return NotFound();

        var moderatorUserId = int.Parse(User.FindFirstValue("sub")!);
        var error = RestaurantModerationWorkflow.Apply(
            db, restaurant, moderatorUserId, request.Action, request.Reason);
        if (error is not null)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = error
            });

        await db.SaveChangesAsync(cancellationToken);
        return Ok(RestaurantResponse.From(restaurant));
    }
}

public sealed record RestaurantModerationRequest(string Action, string? Reason);

public sealed record RestaurantModerationResponse(
    int Id, string Action, string PreviousStatus, string NewStatus,
    string? Reason, DateTime CreatedAt, int ModeratorUserId,
    string ModeratorName);
