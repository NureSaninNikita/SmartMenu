using System.ComponentModel.DataAnnotations;
using Google.Apis.Auth;
using Microsoft.AspNetCore.Mvc;
using Microsoft.Data.SqlClient;
using Microsoft.EntityFrameworkCore;
using SmartMenu.Api.Data;
using SmartMenu.Api.Security;

namespace SmartMenu.Api.Controllers;

[ApiController]
[Route("auth/google")]
public sealed class GoogleAuthController(
    SmartMenuDbContext db,
    JwtTokenService tokens,
    IConfiguration configuration,
    ILogger<GoogleAuthController> logger) : ControllerBase
{
    [HttpPost]
    [ResponseCache(NoStore = true)]
    public async Task<ActionResult<LoginResponse>> Login(
        GoogleLoginRequest request, CancellationToken cancellationToken)
    {
        var clientIds = (configuration["Google:ClientIds"] ?? "")
            .Split(',', StringSplitOptions.RemoveEmptyEntries |
                StringSplitOptions.TrimEntries);
        if (clientIds.Length == 0 || !tokens.IsConfigured)
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Вхід через Google наразі недоступний."
                });

        GoogleJsonWebSignature.Payload payload;
        try
        {
            payload = await GoogleJsonWebSignature.ValidateAsync(
                request.IdToken, new GoogleJsonWebSignature.ValidationSettings
                {
                    Audience = clientIds
                });
        }
        catch (Exception exception) when (exception is InvalidJwtException or
            ArgumentException or FormatException or Newtonsoft.Json.JsonException)
        {
            return Unauthorized(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Недійсний токен Google. Увійдіть ще раз."
            });
        }
        catch (HttpRequestException exception)
        {
            logger.LogWarning(exception, "Google token verification is unavailable");
            return StatusCode(StatusCodes.Status503ServiceUnavailable,
                new ProblemDetails
                {
                    Status = StatusCodes.Status503ServiceUnavailable,
                    Title = "Не вдалося перевірити вхід Google. Спробуйте пізніше."
                });
        }

        var email = payload.Email?.Trim().ToLowerInvariant();
        if (!payload.EmailVerified || string.IsNullOrWhiteSpace(email) ||
            email.Length > 320 || !new EmailAddressAttribute().IsValid(email) ||
            string.IsNullOrWhiteSpace(payload.Subject) ||
            payload.Subject.Length > 255)
            return Unauthorized(new ProblemDetails
            {
                Status = StatusCodes.Status401Unauthorized,
                Title = "Обліковий запис Google не має підтвердженої адреси email."
            });

        var account = await db.Users.SingleOrDefaultAsync(
            x => x.GoogleSubject == payload.Subject, cancellationToken);
        if (account is null)
        {
            account = await db.Users.SingleOrDefaultAsync(
                x => x.Email == email, cancellationToken);
            if (account is not null)
            {
                if (!account.IsActive)
                    return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
                    {
                        Status = StatusCodes.Status403Forbidden,
                        Title = "Обліковий запис неактивний."
                    });
                if (account.GoogleSubject is not null)
                    return Conflict(new ProblemDetails
                    {
                        Status = StatusCodes.Status409Conflict,
                        Title = "Цю адресу email вже пов'язано з іншим акаунтом Google."
                    });

                account.GoogleSubject = payload.Subject;
                account.UpdatedAt = DateTime.UtcNow;
            }
            else
            {
                var nameParts = (payload.Name ?? "").Trim().Split(' ', 2,
                    StringSplitOptions.RemoveEmptyEntries);
                var firstName = !string.IsNullOrWhiteSpace(payload.GivenName)
                    ? payload.GivenName.Trim()
                    : nameParts.Length > 0 ? nameParts[0] : email.Split('@')[0];
                var lastName = !string.IsNullOrWhiteSpace(payload.FamilyName)
                    ? payload.FamilyName.Trim()
                    : nameParts.Length > 1 ? nameParts[1] : "Користувач";
                var now = DateTime.UtcNow;
                account = new AppUser
                {
                    Email = email,
                    GoogleSubject = payload.Subject,
                    FirstName = firstName[..Math.Min(firstName.Length, 100)],
                    LastName = lastName[..Math.Min(lastName.Length, 100)],
                    Role = AppRoles.RegisteredUser,
                    IsActive = true,
                    CreatedAt = now,
                    UpdatedAt = now
                };
                db.Users.Add(account);
            }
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
                    Title = "Акаунт Google або email вже зареєстровано. Спробуйте увійти ще раз."
                });
            }
        }

        if (!account.IsActive)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Обліковий запис неактивний."
            });

        var restaurantIds = account.Role == AppRoles.RestaurantAdmin
            ? await db.RestaurantAdminAssignments.AsNoTracking()
                .Where(x => x.UserId == account.UserId)
                .OrderBy(x => x.RestaurantId)
                .Select(x => x.RestaurantId)
                .ToArrayAsync(cancellationToken)
            : [];
        if (account.Role == AppRoles.RestaurantAdmin && restaurantIds.Length == 0)
            return StatusCode(StatusCodes.Status403Forbidden, new ProblemDetails
            {
                Status = StatusCodes.Status403Forbidden,
                Title = "Адміністратору не призначено жодного закладу."
            });

        var (token, expiresAt) = tokens.Create(account);
        return Ok(new LoginResponse(
            token, expiresAt, AuthUserResponse.From(account, restaurantIds)));
    }
}

public sealed class GoogleLoginRequest
{
    [Required(ErrorMessage = "Вкажіть токен Google.")]
    [StringLength(10000, ErrorMessage = "Токен Google занадто довгий.")]
    public string IdToken { get; set; } = "";
}
