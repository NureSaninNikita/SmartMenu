using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;

namespace SmartMenu.Api.Recommendations;

public sealed class TasteSimilarityService(SmartMenuDbContext db)
{
    public async Task<TasteProfile> GetProfileAsync(
        int userId, CancellationToken cancellationToken)
    {
        var ownRatings = await db.DishRatings.AsNoTracking()
            .Where(x => x.UserId == userId && x.DeletedAt == null)
            .Select(x => new RatingValue(x.UserId, x.DishId, x.Value))
            .ToArrayAsync(cancellationToken);
        if (ownRatings.Length < 2)
            return new TasteProfile(ownRatings.Length,
                new Dictionary<int, TasteMatch>());

        var ownByDish = ownRatings.ToDictionary(x => x.DishId, x => x.Value);
        var dishIds = ownByDish.Keys.ToArray();
        var sharedRatings = await db.DishRatings.AsNoTracking()
            .Where(x => x.UserId != userId && x.DeletedAt == null &&
                x.User.IsActive && dishIds.Contains(x.DishId))
            .Select(x => new RatingValue(x.UserId, x.DishId, x.Value))
            .ToArrayAsync(cancellationToken);

        var similarities = sharedRatings.GroupBy(x => x.UserId)
            .Where(group => group.Count() >= 2)
            .Select(group =>
            {
                var common = group.Count();
                var difference = group.Sum(x => Math.Abs(ownByDish[x.DishId] - x.Value));
                var score = (4m * common - difference) / (4m * common);
                return new TasteMatch(group.Key, score, common);
            })
            .ToDictionary(x => x.UserId);
        return new TasteProfile(ownRatings.Length, similarities);
    }

    public async Task<Dictionary<int, decimal>> GetDishScoresAsync(
        IReadOnlyDictionary<int, TasteMatch> similarities,
        IReadOnlyCollection<int> dishIds,
        CancellationToken cancellationToken)
    {
        if (similarities.Count == 0 || dishIds.Count == 0) return [];

        var users = similarities.Where(x => x.Value.Score > 0)
            .Select(x => x.Key).ToArray();
        if (users.Length == 0) return [];
        var candidates = dishIds.ToArray();

        var ratings = await db.DishRatings.AsNoTracking()
            .Where(x => x.DeletedAt == null && users.Contains(x.UserId) &&
                candidates.Contains(x.DishId))
            .Select(x => new RatingValue(x.UserId, x.DishId, x.Value))
            .ToArrayAsync(cancellationToken);
        return ratings.GroupBy(x => x.DishId)
            .ToDictionary(group => group.Key, group =>
                group.Sum(x => similarities[x.UserId].Score * x.Value) /
                group.Sum(x => similarities[x.UserId].Score));
    }

    private sealed record RatingValue(int UserId, int DishId, int Value);
}

public sealed record TasteProfile(
    int RatingCount, IReadOnlyDictionary<int, TasteMatch> Similarities);

public sealed record TasteMatch(int UserId, decimal Score, int CommonRatings);
