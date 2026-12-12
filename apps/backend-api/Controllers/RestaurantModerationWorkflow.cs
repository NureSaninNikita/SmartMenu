using SmartMenu.Api.Data;

namespace SmartMenu.Api.Controllers;

internal static class RestaurantModerationWorkflow
{
    public static string? Apply(
        SmartMenuDbContext db, Restaurant restaurant, int moderatorUserId,
        string action, string? reason)
    {
        var newStatus = action switch
        {
            "Publish" => RestaurantStatuses.Active,
            "ReturnToPending" => RestaurantStatuses.Pending,
            "Deactivate" => RestaurantStatuses.Inactive,
            _ => null
        };
        if (newStatus is null) return "Невідома дія модерації закладу.";
        if (restaurant.Status == newStatus)
            return "Заклад уже має цей статус.";

        var trimmedReason = string.IsNullOrWhiteSpace(reason) ? null : reason.Trim();
        if (action != "Publish" && trimmedReason is null)
            return "Вкажіть причину рішення щодо закладу.";
        if (trimmedReason?.Length > 1000)
            return "Причина не може перевищувати 1000 символів.";

        var now = DateTime.UtcNow;
        db.RestaurantModerationEvents.Add(new RestaurantModerationEvent
        {
            Restaurant = restaurant,
            ModeratorUserId = moderatorUserId,
            Action = action,
            PreviousStatus = restaurant.Status,
            NewStatus = newStatus,
            Reason = trimmedReason,
            CreatedAt = now
        });
        restaurant.Status = newStatus;
        restaurant.UpdatedAt = now;
        return null;
    }

    public static string? ActionForStatus(string status) => status switch
    {
        RestaurantStatuses.Active => "Publish",
        RestaurantStatuses.Pending => "ReturnToPending",
        RestaurantStatuses.Inactive => "Deactivate",
        _ => null
    };
}
