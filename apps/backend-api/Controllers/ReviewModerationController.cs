using System.Security.Claims;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize(Roles = AppRoles.SystemAdmin)]
[Route("admin/reviews")]
public sealed class ReviewModerationController(SmartMenuDbContext db) : ControllerBase
{
    [HttpGet]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<ReviewModerationPage>> GetAll(
        [FromQuery] string? status,
        [FromQuery] int page = 1,
        [FromQuery] int pageSize = 20,
        CancellationToken cancellationToken = default)
    {
        if (status is not null &&
            status is not (ReviewStatuses.Published or ReviewStatuses.Hidden or ReviewStatuses.Removed) ||
            page < 1 || pageSize is < 1 or > 100 ||
            page - 1 > int.MaxValue / pageSize)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть коректний статус і параметри сторінки."
            });

        var query = db.Reviews.AsNoTracking();
        if (status is not null) query = query.Where(x => x.Status == status);
        var total = await query.CountAsync(cancellationToken);
        var items = await query
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.ReviewId)
            .Skip((page - 1) * pageSize)
            .Take(pageSize)
            .Select(x => new ReviewModerationItem(
                x.ReviewId, x.Text, x.Status, x.CreatedAt,
                x.EditedAt, x.AuthorDeletedAt,
                x.UserId, x.User.FirstName + " " + x.User.LastName,
                x.DishId, x.RestaurantId,
                db.DishRatings.Where(rating =>
                    rating.DishId == x.DishId && rating.UserId == x.UserId &&
                    rating.DeletedAt == null)
                    .Select(rating => (int?)rating.Value).FirstOrDefault()))
            .ToListAsync(cancellationToken);
        return Ok(new ReviewModerationPage(items, total, page, pageSize));
    }

    [HttpGet("{reviewId:int}/moderation")]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<IReadOnlyList<ReviewModerationHistoryItem>>> GetHistory(
        int reviewId, CancellationToken cancellationToken)
    {
        if (!await db.Reviews.AsNoTracking().AnyAsync(
                x => x.ReviewId == reviewId, cancellationToken)) return NotFound();

        var events = await db.ReviewModerationEvents.AsNoTracking()
            .Where(x => x.ReviewId == reviewId)
            .OrderByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.ReviewModerationEventId)
            .Select(x => new ReviewModerationHistoryItem(
                x.ReviewModerationEventId, x.Action, x.PreviousStatus,
                x.NewStatus, x.Reason, x.CreatedAt,
                x.ModeratorUserId,
                x.ModeratorUser.FirstName + " " + x.ModeratorUser.LastName))
            .ToListAsync(cancellationToken);
        return Ok(events);
    }

    [HttpPost("{reviewId:int}/moderation")]
    public async Task<ActionResult<ReviewModerationItem>> Decide(
        int reviewId, ReviewModerationRequest request,
        CancellationToken cancellationToken)
    {
        var review = await db.Reviews.Include(x => x.User)
            .SingleOrDefaultAsync(x => x.ReviewId == reviewId, cancellationToken);
        if (review is null) return NotFound();

        var newStatus = request.Action switch
        {
            "Hide" => ReviewStatuses.Hidden,
            "Restore" => ReviewStatuses.Published,
            "Remove" => ReviewStatuses.Removed,
            _ => null
        };
        if (newStatus is null)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Невідома дія модерації відгуку."
            });
        var reason = string.IsNullOrWhiteSpace(request.Reason) ? null : request.Reason.Trim();
        if (request.Action != "Restore" && reason is null || reason?.Length > 1000)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Вкажіть причину до 1000 символів."
            });
        if (review.Status == ReviewStatuses.Removed || review.AuthorDeletedAt is not null ||
            request.Action == "Hide" && review.Status != ReviewStatuses.Published ||
            request.Action == "Restore" && review.Status != ReviewStatuses.Hidden)
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Для відгуку неможлива ця дія модерації."
            });

        var moderatorUserId = int.Parse(User.FindFirstValue("sub")!);
        var now = DateTime.UtcNow;
        db.ReviewModerationEvents.Add(new ReviewModerationEvent
        {
            ReviewId = reviewId,
            ModeratorUserId = moderatorUserId,
            Action = request.Action,
            PreviousStatus = review.Status,
            NewStatus = newStatus,
            Reason = reason,
            CreatedAt = now
        });
        review.Status = newStatus;
        review.UpdatedAt = now;
        await db.SaveChangesAsync(cancellationToken);

        int? rating = null;
        if (review.DishId.HasValue)
            rating = await db.DishRatings.AsNoTracking()
                .Where(x => x.DishId == review.DishId && x.UserId == review.UserId &&
                    x.DeletedAt == null)
                .Select(x => (int?)x.Value)
                .SingleOrDefaultAsync(cancellationToken);
        return Ok(new ReviewModerationItem(
            review.ReviewId, review.Text, review.Status,
            review.CreatedAt, review.EditedAt, review.AuthorDeletedAt,
            review.UserId, review.User.FirstName + " " + review.User.LastName,
            review.DishId, review.RestaurantId, rating));
    }
}

public sealed record ReviewModerationRequest(string Action, string? Reason);

public sealed record ReviewModerationPage(
    IReadOnlyList<ReviewModerationItem> Items, int Total, int Page, int PageSize);

public sealed record ReviewModerationItem(
    int Id, string Text, string Status, DateTime CreatedAt,
    DateTime? EditedAt, DateTime? AuthorDeletedAt,
    int UserId, string AuthorName, int? DishId, int? RestaurantId,
    int? Rating);

public sealed record ReviewModerationHistoryItem(
    int Id, string Action, string PreviousStatus, string NewStatus,
    string? Reason, DateTime CreatedAt, int ModeratorUserId,
    string ModeratorName);
