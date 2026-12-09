using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Recommendations;

namespace SmartMenu.Api.Controllers;

public sealed class PublicReviewsService(
    SmartMenuDbContext db,
    TasteSimilarityService similarity,
    ILogger<PublicReviewsService> logger)
{
    public async Task<IReadOnlyList<ReviewResponse>> GetOrderedAsync(
        int? dishId, int? restaurantId, int? viewerUserId,
        CancellationToken cancellationToken)
    {
        var reviews = await db.Reviews.AsNoTracking()
            .Where(x => x.Status == ReviewStatuses.Published &&
                (dishId.HasValue ? x.DishId == dishId : x.RestaurantId == restaurantId))
            .Select(x => new PublicReviewRow(
                x.ReviewId, x.UserId,
                x.User.FirstName + " " + x.User.LastName,
                x.Text, x.CreatedAt, x.EditedAt,
                x.DishId, x.RestaurantId))
            .ToArrayAsync(cancellationToken);

        var matches = new Dictionary<int, decimal>();
        if (viewerUserId.HasValue && reviews.Length > 0)
        {
            try
            {
                var profile = await similarity.GetProfileAsync(
                    viewerUserId.Value, cancellationToken);
                matches = profile.Similarities.ToDictionary(
                    x => x.Key, x => x.Value.Score);
                matches[viewerUserId.Value] = 1;
            }
            catch (Exception exception) when (
                exception is not OperationCanceledException &&
                !cancellationToken.IsCancellationRequested)
            {
                logger.LogWarning(exception,
                    "Review similarity failed for user {UserId}", viewerUserId);
            }
        }

        var ranked = reviews
            .OrderByDescending(x => matches.ContainsKey(x.UserId))
            .ThenByDescending(x => matches.GetValueOrDefault(x.UserId))
            .ThenByDescending(x => x.CreatedAt)
            .ThenByDescending(x => x.Id)
            .ToArray();
        var ratings = new Dictionary<int, int>();
        if (dishId.HasValue && ranked.Length > 0)
        {
            var authorIds = ranked.Select(x => x.UserId).Distinct().ToArray();
            ratings = await db.DishRatings.AsNoTracking()
                .Where(x => x.DishId == dishId && x.DeletedAt == null &&
                    authorIds.Contains(x.UserId))
                .ToDictionaryAsync(x => x.UserId, x => x.Value, cancellationToken);
        }

        return ranked.Select(x => new ReviewResponse(
            x.Id, x.UserId, x.AuthorName, x.Text,
            x.CreatedAt, ratings.GetValueOrDefault(x.UserId) is var value &&
                value > 0 ? value : null,
            x.EditedAt, x.DishId, x.RestaurantId,
            matches.TryGetValue(x.UserId, out var score)
                ? Math.Round(score, 4) : null)).ToArray();
    }

    private sealed record PublicReviewRow(
        int Id, int UserId, string AuthorName, string Text,
        DateTime CreatedAt, DateTime? EditedAt,
        int? DishId, int? RestaurantId);
}
