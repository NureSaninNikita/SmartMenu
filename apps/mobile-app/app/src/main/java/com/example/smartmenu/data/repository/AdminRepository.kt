package com.example.smartmenu.data.repository

import android.content.Context
import android.net.Uri
import com.example.smartmenu.data.model.*
import com.example.smartmenu.network.AppError
import com.example.smartmenu.network.MediaUploadHelper
import com.example.smartmenu.network.SmartMenuApi
import retrofit2.HttpException

class AdminRepository(
    private val api: SmartMenuApi
) {
    suspend fun getRestaurant(restaurantId: Int): RepoResult<RestaurantDto> =
        safeApiCall("Не вдалося завантажити дані закладу.") {
            api.getRestaurantById(restaurantId)
        }

    // ---------- CATEGORIES (4.5 / FR-12) ----------
    suspend fun getCategories(restaurantId: Int): RepoResult<List<MenuCategoryDto>> =
        safeApiCall("Не вдалося завантажити категорії меню.") {
            api.getAdminCategories(restaurantId = restaurantId, includeInactive = false)
        }

    suspend fun createCategory(
        restaurantId: Int,
        name: String,
        description: String? = null
    ): RepoResult<MenuCategoryDto> =
        safeApiCall("Не вдалося створити категорію.") {
            api.createCategory(
                restaurantId = restaurantId,
                request = MenuCategoryWriteRequestDto(
                    name = name.trim(),
                    description = description?.trim()?.takeIf { it.isNotEmpty() }
                )
            )
        }

    suspend fun updateCategory(
        restaurantId: Int,
        categoryId: Int,
        name: String,
        description: String? = null
    ): RepoResult<MenuCategoryDto> =
        safeApiCall("Не вдалося оновити категорію.") {
            api.updateCategory(
                restaurantId = restaurantId,
                categoryId = categoryId,
                request = MenuCategoryWriteRequestDto(
                    name = name.trim(),
                    description = description?.trim()?.takeIf { it.isNotEmpty() }
                )
            )
        }

    suspend fun reorderCategories(
        restaurantId: Int,
        orderedIds: List<Int>
    ): RepoResult<List<MenuCategoryDto>> =
        safeApiCall("Помилка збереження порядку. Перевірте мережу.") {
            api.reorderCategories(
                restaurantId = restaurantId,
                request = CategoryOrderRequestDto(categoryIds = orderedIds)
            )
        }

    suspend fun deleteCategory(
        restaurantId: Int,
        categoryId: Int
    ): RepoResult<Unit> =
        safeApiCall("Не вдалося видалити категорію.") {
            val response = api.deleteCategory(restaurantId, categoryId)
            if (!response.isSuccessful) {
                throw HttpException(response)
            }
        }

    // ---------- DISHES, AVAILABILITY, ARCHIVE, PHOTOS (4.6, 4.8, 4.11) ----------
    suspend fun getDishes(restaurantId: Int): RepoResult<List<AdminDishDto>> =
        safeApiCall("Не вдалося завантажити список страв.") {
            api.getAdminDishes(restaurantId)
        }

    suspend fun createDish(
        restaurantId: Int,
        request: DishWriteRequestDto
    ): RepoResult<AdminDishDto> =
        safeApiCall("Не вдалося створити страву.") {
            api.createDish(restaurantId, request)
        }

    suspend fun updateDish(
        restaurantId: Int,
        dishId: Int,
        request: DishWriteRequestDto
    ): RepoResult<AdminDishDto> =
        safeApiCall("Не вдалося оновити страву.") {
            api.updateDish(restaurantId, dishId, request)
        }

    suspend fun setDishAvailability(
        restaurantId: Int,
        dishId: Int,
        isAvailable: Boolean
    ): RepoResult<DishAvailabilityResponseDto> =
        safeApiCall("Помилка оновлення статусу. Зміни скасовано.") {
            api.setDishAvailability(
                restaurantId = restaurantId,
                dishId = dishId,
                request = DishAvailabilityRequestDto(isAvailable = isAvailable)
            )
        }

    suspend fun archiveDish(
        restaurantId: Int,
        dishId: Int
    ): RepoResult<DishArchiveResponseDto> =
        safeApiCall("Не вдалося архівувати страву.") {
            api.archiveDish(restaurantId, dishId)
        }

    suspend fun uploadDishPhoto(
        context: Context,
        restaurantId: Int,
        dishId: Int,
        position: Int,
        uri: Uri
    ): RepoResult<DishPhotoDto> {
        val partResult = MediaUploadHelper.createImagePart(
            context = context,
            uri = uri,
            maxBytes = MediaUploadHelper.MAX_DISH_PHOTO_BYTES
        )
        val part = partResult.getOrElse { error ->
            return RepoResult.Failure(AppError(error.message ?: "Некоректний файл зображення."))
        }
        return safeApiCall("Не вдалося завантажити фотографію страви.") {
            api.uploadDishPhoto(restaurantId, dishId, position, part)
        }
    }

    suspend fun deleteDishPhoto(
        restaurantId: Int,
        dishId: Int,
        position: Int
    ): RepoResult<Unit> =
        safeApiCall("Не вдалося видалити фотографію.") {
            val response = api.deleteDishPhoto(restaurantId, dishId, position)
            if (!response.isSuccessful) {
                throw HttpException(response)
            }
        }

    // ---------- INGREDIENTS ----------
    suspend fun getAllIngredients(): RepoResult<List<DishIngredientDto>> =
        safeApiCall("Не вдалося завантажити інгредієнти.") {
            api.getAllIngredients()
        }

    suspend fun createIngredient(name: String): RepoResult<DishIngredientDto> =
        safeApiCall("Не вдалося додати інгредієнт.") {
            api.createIngredient(CreateIngredientRequestDto(name = name.trim()))
        }

    // ---------- ANALYTICS (4.18 / FR-15) ----------
    suspend fun getRatingAnalytics(
        restaurantId: Int,
        fromIso: String,
        toIso: String
    ): RepoResult<RatingAnalyticsResponseDto> =
        safeApiCall("Не вдалося завантажити аналітику оцінок.") {
            api.getRatingAnalytics(restaurantId, fromIso, toIso)
        }

    suspend fun getRecommendationAnalytics(
        restaurantId: Int,
        fromIso: String,
        toIso: String
    ): RepoResult<RecommendationAnalyticsResponseDto> =
        safeApiCall("Не вдалося завантажити аналітику рекомендацій.") {
            api.getRecommendationAnalytics(restaurantId, fromIso, toIso)
        }
}