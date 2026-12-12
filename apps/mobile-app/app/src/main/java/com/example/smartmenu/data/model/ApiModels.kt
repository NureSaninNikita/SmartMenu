package com.example.smartmenu.data.model

import com.google.gson.annotations.SerializedName

enum class UserRole(val apiValue: String) {
    GUEST("Guest"),
    REGISTERED_USER("RegisteredUser"),
    RESTAURANT_ADMIN("RestaurantAdmin"),
    SYSTEM_ADMIN("SystemAdmin");

    companion object {
        fun fromApi(value: String?): UserRole =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) }
                ?: REGISTERED_USER
    }
}

enum class DishStatus(val apiValue: String, val label: String) {
    AVAILABLE("Available", "В наявності"),
    UNAVAILABLE("Unavailable", "Недоступно"),
    ARCHIVED("Archived", "Архівна");

    companion object {
        fun fromApi(value: String?): DishStatus =
            entries.firstOrNull { it.apiValue.equals(value, ignoreCase = true) }
                ?: AVAILABLE
    }
}

data class UserSession(
    val id: Int,
    val firstName: String,
    val lastName: String,
    val email: String,
    val phoneNumber: String?,
    val avatarUrl: String?,
    val role: UserRole,
    val isActive: Boolean,
    val jwtToken: String,
    val expiresAt: String,
    val restaurantIds: List<Int> = emptyList()
) {
    val fullName: String get() = "$firstName $lastName".trim()
    val managedRestaurantId: Int? get() = restaurantIds.firstOrNull()
    val isRestaurantAdmin: Boolean get() = role == UserRole.RESTAURANT_ADMIN && restaurantIds.isNotEmpty()
}

// ==========================================
// AUTH & PROFILE
// ==========================================
data class RegisterRequestDto(
    val firstName: String,
    val lastName: String,
    val email: String,
    val password: String
)

data class LoginRequestDto(
    val email: String,
    val password: String
)

data class GoogleLoginRequestDto(
    val idToken: String
)

data class AuthUserDto(
    val id: Int,
    val email: String?,
    val firstName: String,
    val lastName: String,
    val role: String,
    val isActive: Boolean,
    val restaurantIds: List<Int> = emptyList(),
    val phoneNumber: String?,
    val avatarUrl: String?
)

data class LoginResponseDto(
    val token: String,
    val expiresAt: String,
    val user: AuthUserDto
)

// УВАГА: ProfileController має [JsonUnmappedMemberHandling.Disallow] — тільки ці 3 поля
data class ProfileUpdateRequestDto(
    val firstName: String,
    val lastName: String,
    val phoneNumber: String?
)

// ==========================================
// RESTAURANTS & SEARCH
// ==========================================
data class RestaurantDto(
    val id: Int,
    val name: String,
    val description: String?,
    val address: String,
    val city: String?,
    val latitude: Double?,
    val longitude: Double?,
    val phoneNumber: String?,
    val email: String?,
    val openingHoursJson: String?,
    val logoUrl: String?,
    val status: String,
    val menuUrl: String?
)

data class RestaurantSearchItemDto(
    val restaurant: RestaurantDto,
    val distanceKm: Double?
)

data class RestaurantSearchPageDto(
    val items: List<RestaurantSearchItemDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int = 20
)

data class RestaurantRecommendationItemDto(
    val restaurant: RestaurantDto,
    val kind: String,
    val relevanceScore: Double,
    val distanceKm: Double?
)

data class RestaurantRecommendationPageDto(
    val items: List<RestaurantRecommendationItemDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int = 20,
    val kind: String = "Base",
    val userRatingCount: Int = 0,
    val personalizationThreshold: Int = 5
)

data class RestaurantMenuDto(
    val restaurant: RestaurantDto,
    val categories: List<RestaurantMenuCategoryDto> = emptyList()
)

data class RestaurantMenuCategoryDto(
    val id: Int,
    val name: String,
    val description: String?,
    val sortOrder: Int,
    val dishes: List<RestaurantMenuDishDto> = emptyList()
)

data class RestaurantMenuDishDto(
    val id: Int,
    val title: String,
    val description: String?,
    val price: Double,
    val currency: String = "UAH",
    val status: String,
    val imageUrl: String?
)

// ==========================================
// DISHES, SEARCH & RECOMMENDATIONS
// ==========================================
data class DishSearchItemDto(
    val id: Int,
    val restaurantId: Int,
    val categoryId: Int,
    val category: String,
    val title: String,
    val description: String?,
    val price: Double,
    val currency: String = "UAH",
    val status: String,
    val imageUrl: String?
)

data class DishSearchPageDto(
    val items: List<DishSearchItemDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int = 20
)

data class DishFilterOptionDto(
    val id: Int,
    val name: String
)

data class DishFilterOptionsDto(
    val categories: List<DishFilterOptionDto> = emptyList(),
    val ingredients: List<DishFilterOptionDto> = emptyList()
)

data class DishDetailsDto(
    val id: Int,
    val restaurantId: Int,
    val restaurantName: String,
    val category: String,
    val title: String,
    val description: String?,
    val price: Double,
    val currency: String = "UAH",
    val weight: Double?,
    val calories: Double?,
    val proteins: Double?,
    val fats: Double?,
    val carbohydrates: Double?,
    val status: String,
    val imageUrl: String?,
    val photos: List<String> = emptyList(),
    val ingredients: List<String> = emptyList(),
    val averageRating: Double?,
    val ratingCount: Int = 0,
    val reviews: List<ReviewDto> = emptyList()
)

data class RecommendationDishDto(
    val id: Int,
    val restaurantId: Int,
    val categoryId: Int,
    val category: String,
    val title: String,
    val description: String?,
    val price: Double,
    val currency: String = "UAH",
    val status: String,
    val imageUrl: String?,
    val ratingCount: Int = 0,
    val averageRating: Double?
)

data class RecommendationResponseDto(
    val kind: String = "Base",
    val restaurantId: Int,
    val userRatingCount: Int = 0,
    val personalizationThreshold: Int = 5,
    val items: List<RecommendationDishDto> = emptyList()
)

// ==========================================
// RATINGS & REVIEWS
// ==========================================
data class DishRatingRequestDto(
    val value: Int
)

data class DishRatingResponseDto(
    val dishId: Int? = null,
    @SerializedName(value = "value", alternate = ["rating", "userRating"])
    val value: Int? = null,
    val averageRating: Double? = null,
    val ratingCount: Int? = null
)

data class ReviewDto(
    val id: Int,
    val userId: Int,
    val authorName: String,
    val text: String,
    val createdAt: String,
    val rating: Int?,
    val editedAt: String?,
    val dishId: Int?,
    val restaurantId: Int?,
    val tasteMatch: Double? = null
)

data class PublicReviewPageDto(
    val items: List<ReviewDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int = 20,
    val order: String = "Newest"
)

data class ReviewHistoryItemDto(
    val id: Int,
    val text: String,
    val status: String,
    val createdAt: String,
    val editedAt: String?,
    val dishId: Int?,
    val restaurantId: Int?,
    val targetName: String,
    val isArchived: Boolean = false,
    val rating: Int?
)

data class ReviewHistoryPageDto(
    val items: List<ReviewHistoryItemDto> = emptyList(),
    val total: Int = 0,
    val page: Int = 1,
    val pageSize: Int = 20
)

data class ReviewTextRequestDto(
    val text: String
)

// ==========================================
// ADMIN: CATEGORIES, DISHES, STOP-LIST, PHOTOS, ANALYTICS
// ==========================================
data class MenuCategoryDto(
    val id: Int,
    val restaurantId: Int,
    val name: String,
    val description: String?,
    val sortOrder: Int,
    val isActive: Boolean
)

data class MenuCategoryWriteRequestDto(
    val name: String,
    val description: String? = null
)

data class CategoryOrderRequestDto(
    val categoryIds: List<Int>
)

data class DishIngredientDto(
    val id: Int,
    val name: String
)

data class DishPhotoDto(
    val id: Int,
    val imageUrl: String,
    val position: Int
)

data class AdminDishDto(
    val id: Int,
    val restaurantId: Int,
    val categoryId: Int,
    val name: String,
    val description: String?,
    val price: Double,
    val weightGrams: Double?,
    val calories: Double?,
    val proteins: Double?,
    val fats: Double?,
    val carbohydrates: Double?,
    val status: String,
    val ingredients: List<DishIngredientDto> = emptyList(),
    val photos: List<DishPhotoDto> = emptyList(),
    val createdAt: String? = null,
    val updatedAt: String? = null
)

data class DishWriteRequestDto(
    val categoryId: Int,
    val name: String,
    val description: String? = null,
    val price: Double,
    val weightGrams: Double? = null,
    val calories: Double? = null,
    val proteins: Double? = null,
    val fats: Double? = null,
    val carbohydrates: Double? = null,
    val ingredientIds: List<Int> = emptyList()
)

data class DishAvailabilityRequestDto(
    val isAvailable: Boolean
)

data class DishAvailabilityResponseDto(
    val id: Int? = null,
    val status: String? = null,
    val isAvailable: Boolean? = null,
    val updatedAt: String? = null
)

data class DishArchiveResponseDto(
    val id: Int,
    val status: String,
    val updatedAt: String
)

data class CreateIngredientRequestDto(
    val name: String
)

data class RatingAnalyticsDishDto(
    val id: Int,
    val title: String,
    val status: String,
    val ratingCount: Int,
    val averageRating: Double
)

data class RatingAnalyticsResponseDto(
    val restaurantId: Int,
    val fromUtc: String,
    val toUtc: String,
    val ratingCount: Int,
    val averageRating: Double?,
    val dishes: List<RatingAnalyticsDishDto> = emptyList()
)

// ==========================================
// RECOMMENDATION ANALYTICS (4.18)
// ==========================================
data class RecommendationImpressionRequestDto(
    val clientEventId: String,
    val dishId: Int,
    val kind: String
)

data class RecommendationImpressionResponseDto(
    val impressionId: Int,
    val clientEventId: String,
    val dishId: Int,
    val kind: String,
    val shownAt: String
)

data class RecommendationAnalyticsDishDto(
    val dishId: Int,
    val title: String,
    val impressionCount: Int,
    val clickCount: Int,
    val convertedImpressionCount: Int,
    val conversionRate: Double?
)

data class RecommendationAnalyticsResponseDto(
    val restaurantId: Int,
    val fromUtc: String,
    val toUtc: String,
    val impressionCount: Int,
    val clickCount: Int,
    val convertedImpressionCount: Int,
    val conversionRate: Double?,
    val dishes: List<RecommendationAnalyticsDishDto> = emptyList()
)

// ==========================================
// ERROR DETAILS (ASP.NET Core ProblemDetails)
// ==========================================
data class ProblemDetailsDto(
    val status: Int? = null,
    val title: String? = null,
    val detail: String? = null,
    val errors: Map<String, List<String>>? = null
)