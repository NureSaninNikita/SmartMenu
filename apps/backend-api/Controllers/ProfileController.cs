using System.ComponentModel.DataAnnotations;
using System.Security.Claims;
using System.Text.Json.Serialization;
using System.Text.RegularExpressions;
using Amazon.S3;
using Microsoft.AspNetCore.Authorization;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;
using SmartMenu.Api.Storage;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Authorize]
[Route("auth/me")]
public sealed class ProfileController(
    SmartMenuDbContext db,
    PhotoStorage storage,
    ILogger<ProfileController> logger) : ControllerBase
{
    private const int MaxAvatarBytes = 2 * 1024 * 1024;

    [HttpPatch]
    public async Task<ActionResult<AuthUserResponse>> Update(
        ProfileUpdateRequest request, CancellationToken cancellationToken)
    {
        var userId = int.Parse(User.FindFirstValue("sub")!);
        var account = await db.Users.SingleAsync(x => x.UserId == userId,
            cancellationToken);
        account.FirstName = request.FirstName.Trim();
        account.LastName = request.LastName.Trim();
        account.PhoneNumber = ProfileUpdateRequest.NormalizePhone(request.PhoneNumber);
        account.UpdatedAt = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch (DbUpdateException exception) when (
            exception.InnerException is SqlException { Number: 2601 or 2627 })
        {
            return Conflict(new ProblemDetails
            {
                Status = StatusCodes.Status409Conflict,
                Title = "Цей номер телефону вже використовується."
            });
        }

        return Ok(await ToResponse(account, cancellationToken));
    }

    [HttpPut("avatar")]
    [Consumes("multipart/form-data")]
    [RequestSizeLimit(MaxAvatarBytes + 262144)]
    public async Task<ActionResult<AuthUserResponse>> UploadAvatar(
        [FromForm] IFormFile? file, CancellationToken cancellationToken)
    {
        if (file is null || file.Length is < 1 or > MaxAvatarBytes)
            return InvalidAvatar();

        using var content = new MemoryStream();
        await using (var input = file.OpenReadStream())
            await input.CopyToAsync(content, cancellationToken);
        if (content.Length is < 1 or > MaxAvatarBytes)
            return InvalidAvatar();
        var format = DetectFormat(content.GetBuffer().AsSpan(0, (int)content.Length));
        if (format is null)
            return BadRequest(new ProblemDetails
            {
                Status = StatusCodes.Status400BadRequest,
                Title = "Підтримуються лише аватари JPEG, PNG або WebP."
            });
        if (!storage.IsConfigured) return StorageUnavailable();

        var userId = int.Parse(User.FindFirstValue("sub")!);
        var account = await db.Users.SingleAsync(x => x.UserId == userId,
            cancellationToken);
        var oldKey = OwnedAvatarKey(userId, account.AvatarUrl);
        var key = $"avatars/{userId}/{Guid.NewGuid():N}{format.Value.Extension}";
        content.Position = 0;
        try
        {
            await storage.PutAsync(key, content, format.Value.ContentType,
                cancellationToken);
        }
        catch (AmazonS3Exception exception)
        {
            logger.LogError(exception, "Avatar upload failed for user {UserId}", userId);
            return StorageFailed();
        }

        account.AvatarUrl = PhotoStorage.PublicPath(key);
        account.UpdatedAt = DateTime.UtcNow;
        try
        {
            await db.SaveChangesAsync(cancellationToken);
        }
        catch
        {
            await TryDeleteObject(key, cancellationToken);
            throw;
        }

        if (oldKey is not null) await TryDeleteObject(oldKey, cancellationToken);
        return Ok(await ToResponse(account, cancellationToken));
    }

    [HttpDelete("avatar")]
    public async Task<ActionResult<AuthUserResponse>> DeleteAvatar(
        CancellationToken cancellationToken)
    {
        var userId = int.Parse(User.FindFirstValue("sub")!);
        var account = await db.Users.SingleAsync(x => x.UserId == userId,
            cancellationToken);
        if (account.AvatarUrl is null)
            return Ok(await ToResponse(account, cancellationToken));

        var oldKey = OwnedAvatarKey(userId, account.AvatarUrl);
        if (oldKey is not null && !storage.IsConfigured)
            return StorageUnavailable();

        account.AvatarUrl = null;
        account.UpdatedAt = DateTime.UtcNow;
        await db.SaveChangesAsync(cancellationToken);
        if (oldKey is not null) await TryDeleteObject(oldKey, cancellationToken);
        return Ok(await ToResponse(account, cancellationToken));
    }

    private async Task<AuthUserResponse> ToResponse(
        AppUser account, CancellationToken cancellationToken)
    {
        var restaurantIds = account.Role == AppRoles.RestaurantAdmin
            ? await db.RestaurantAdminAssignments.AsNoTracking()
                .Where(x => x.UserId == account.UserId)
                .OrderBy(x => x.RestaurantId)
                .Select(x => x.RestaurantId)
                .ToArrayAsync(cancellationToken)
            : [];
        return AuthUserResponse.From(account, restaurantIds);
    }

    private async Task TryDeleteObject(string key, CancellationToken cancellationToken)
    {
        try
        {
            await storage.DeleteAsync(key, cancellationToken);
        }
        catch (AmazonS3Exception exception)
        {
            logger.LogWarning(exception, "Could not remove avatar object {Key}", key);
        }
    }

    private static string? OwnedAvatarKey(int userId, string? path)
    {
        if (path is null || !Regex.IsMatch(path,
                $"^/media/avatars/{userId}/[0-9a-f]{{32}}\\.(jpg|png|webp)$",
                RegexOptions.CultureInvariant))
            return null;
        return path["/media/".Length..];
    }

    private static (string Extension, string ContentType)? DetectFormat(
        ReadOnlySpan<byte> bytes)
    {
        if (bytes.Length >= 3 && bytes[0] == 0xFF && bytes[1] == 0xD8 &&
            bytes[2] == 0xFF)
            return (".jpg", "image/jpeg");
        if (bytes.Length >= 8 && bytes[..8].SequenceEqual(
                new byte[] { 137, 80, 78, 71, 13, 10, 26, 10 }))
            return (".png", "image/png");
        if (bytes.Length >= 12 && bytes[..4].SequenceEqual("RIFF"u8) &&
            bytes[8..12].SequenceEqual("WEBP"u8))
            return (".webp", "image/webp");
        return null;
    }

    private BadRequestObjectResult InvalidAvatar() => BadRequest(new ProblemDetails
    {
        Status = StatusCodes.Status400BadRequest,
        Title = "Оберіть аватар розміром до 2 МБ."
    });

    private ObjectResult StorageUnavailable() => StatusCode(
        StatusCodes.Status503ServiceUnavailable, new ProblemDetails
        {
            Status = StatusCodes.Status503ServiceUnavailable,
            Title = "Сховище аватарів наразі недоступне."
        });

    private ObjectResult StorageFailed() => StatusCode(
        StatusCodes.Status502BadGateway, new ProblemDetails
        {
            Status = StatusCodes.Status502BadGateway,
            Title = "Не вдалося зберегти аватар. Спробуйте пізніше."
        });
}

[JsonUnmappedMemberHandling(JsonUnmappedMemberHandling.Disallow)]
public sealed class ProfileUpdateRequest : IValidatableObject
{
    [Required(ErrorMessage = "Вкажіть ім'я.")]
    [StringLength(100, ErrorMessage = "Ім'я не може перевищувати 100 символів.")]
    public string FirstName { get; set; } = "";

    [Required(ErrorMessage = "Вкажіть прізвище.")]
    [StringLength(100, ErrorMessage = "Прізвище не може перевищувати 100 символів.")]
    public string LastName { get; set; } = "";

    [StringLength(32, ErrorMessage = "Номер телефону занадто довгий.")]
    public string? PhoneNumber { get; set; }

    public IEnumerable<ValidationResult> Validate(ValidationContext validationContext)
    {
        if (string.IsNullOrWhiteSpace(FirstName))
            yield return new ValidationResult("Вкажіть ім'я.", [nameof(FirstName)]);
        if (string.IsNullOrWhiteSpace(LastName))
            yield return new ValidationResult("Вкажіть прізвище.", [nameof(LastName)]);
        if (!string.IsNullOrWhiteSpace(PhoneNumber) &&
            !Regex.IsMatch(NormalizePhone(PhoneNumber)!, "^\\+[1-9][0-9]{6,14}$",
                RegexOptions.CultureInvariant))
            yield return new ValidationResult(
                "Вкажіть номер телефону в міжнародному форматі, наприклад +380501234567.",
                [nameof(PhoneNumber)]);
    }

    public static string? NormalizePhone(string? value) =>
        string.IsNullOrWhiteSpace(value)
            ? null
            : Regex.Replace(value, "[\\s()\\-]", "");
}

[ApiController]
[Route("media/avatars/{userId:int}/{fileName}")]
public sealed class AvatarMediaController(SmartMenuDbContext db, PhotoStorage storage)
    : ControllerBase
{
    [HttpGet]
    public async Task<IActionResult> Get(
        int userId, string fileName, CancellationToken cancellationToken)
    {
        if (!Regex.IsMatch(fileName,
                "^[0-9a-f]{32}\\.(jpg|png|webp)$", RegexOptions.CultureInvariant))
            return AvatarNotFound();

        var key = $"avatars/{userId}/{fileName}";
        var path = PhotoStorage.PublicPath(key);
        var exists = await db.Users.AsNoTracking().AnyAsync(x =>
            x.UserId == userId && x.IsActive && x.AvatarUrl == path,
            cancellationToken);
        if (!exists) return AvatarNotFound();
        if (!storage.IsConfigured)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Аватар наразі недоступний."
                });

        Response.Headers.CacheControl = "public, max-age=300";
        return Redirect(await storage.GetReadUrlAsync(key));
    }

    private NotFoundObjectResult AvatarNotFound() => NotFound(new ProblemDetails
    {
        Status = StatusCodes.Status404NotFound,
        Title = "Аватар не знайдено."
    });
}
