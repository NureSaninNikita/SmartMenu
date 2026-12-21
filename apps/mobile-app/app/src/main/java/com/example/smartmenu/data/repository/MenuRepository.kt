package com.example.smartmenu.data.repository

import com.example.smartmenu.data.model.*
import com.example.smartmenu.network.SmartMenuApi
import retrofit2.HttpException

class MenuRepository(
    private val api: SmartMenuApi
) {
    suspend fun getRestaurantById(restaurantId: Int): RepoResult<RestaurantDto> =
        safeApiCall("Не вдалося завантажити інформацію про заклад.") {
            api.getRestaurantById(restaurantId)
        }

    suspend fun getDishFilters(restaurantId: Int): RepoResult<DishFilterOptionsDto> =
        safeApiCall("Не вдалося завантажити фільтри меню.") {
            api.getDishFilters(restaurantId)
        }

    suspend fun searchDishes(
        restaurantId: Int,
        query: String? = null,
        categoryId: Int? = null,
        ingredientIds: List<Int> = emptyList(),
        page: Int = 1,
        pageSize: Int = 100
    ): RepoResult<DishSearchPageDto> =
        safeApiCall("Не вдалося завантажити страви меню.") {
            api.searchDishes(
                restaurantId = restaurantId,
                query = query?.trim()?.takeIf { it.isNotEmpty() },
                categoryId = categoryId,
                ingredientIds = ingredientIds.takeIf { it.isNotEmpty() },
                page = page,
                pageSize = pageSize
            )
        }

    suspend fun getDishById(dishId: Int): RepoResult<DishDetailsDto> =
        safeApiCall("Не вдалося завантажити картку страви.") {
            api.getDishById(dishId)
        }

    suspend fun getDishRecommendations(restaurantId: Int): RepoResult<RecommendationResponseDto> =
        safeApiCall("Не вдалося завантажити рекомендації страв.") {
            api.getDishRecommendations(restaurantId)
        }

    // Аналітика показів/кліків рекомендацій (4.18): не блокує основний UX при помилці
    suspend fun recordImpression(
        clientEventId: String,
        dishId: Int,
        kind: String
    ): Int? {
        return try {
            api.recordRecommendationImpression(
                RecommendationImpressionRequestDto(
                    clientEventId = clientEventId,
                    dishId = dishId,
                    kind = kind
                )
            ).impressionId
        } catch (_: Throwable) {
            null
        }
    }

    suspend fun recordClick(impressionId: Int) {
        try {
            api.recordRecommendationClick(impressionId)
        } catch (_: Throwable) {
            // Не перериваємо перехід до страви
        }
    }

    // Оцінювання страв 1–5 (4.7)
    suspend fun getMyDishRating(dishId: Int): RepoResult<Int?> =
        safeApiCall("Не вдалося отримати вашу оцінку.") {
            try {
                api.getMyDishRating(dishId).value
            } catch (e: HttpException) {
                if (e.code() == 404) null else throw e
            }
        }

    suspend fun setMyDishRating(dishId: Int, value: Int): RepoResult<DishRatingResponseDto> =
        safeApiCall("Не вдалося зберегти оцінку страви.") {
            api.setMyDishRating(dishId, DishRatingRequestDto(value = value))
        }

    // Відгуки про страву та заклад (4.9, 4.10)
    suspend fun getPublicReviews(
        dishId: Int?,
        restaurantId: Int?,
        page: Int
    ): RepoResult<PublicReviewPageDto> =
        safeApiCall("Не вдалося завантажити відгуки.") {
            api.getPublicReviews(dishId, restaurantId, page, pageSize = 5)
        }

    suspend fun createDishReview(dishId: Int, text: String): RepoResult<ReviewDto> =
        safeApiCall("Не вдалося опублікувати відгук.") {
            api.createDishReview(dishId, ReviewTextRequestDto(text = text.trim()))
        }

    suspend fun createRestaurantReview(restaurantId: Int, text: String): RepoResult<ReviewDto> =
        safeApiCall("Не вдалося опублікувати відгук про заклад.") {
            api.createRestaurantReview(restaurantId, ReviewTextRequestDto(text = text.trim()))
        }

    suspend fun updateReview(reviewId: Int, text: String): RepoResult<ReviewDto> =
        safeApiCall("Не вдалося оновити відгук.") {
            api.updateReview(reviewId, ReviewTextRequestDto(text = text.trim()))
        }

    suspend fun deleteReview(reviewId: Int): RepoResult<Unit> =
        safeApiCall("Не вдалося видалити відгук.") {
            val response = api.deleteReview(reviewId)
            if (!response.isSuccessful) {
                throw HttpException(response)
            }
        }
}