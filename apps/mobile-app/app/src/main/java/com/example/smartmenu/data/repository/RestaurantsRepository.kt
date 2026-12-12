package com.example.smartmenu.data.repository

import com.example.smartmenu.data.model.DishDetailsDto
import com.example.smartmenu.data.model.RestaurantDto
import com.example.smartmenu.data.model.RestaurantRecommendationPageDto
import com.example.smartmenu.data.model.RestaurantSearchPageDto
import com.example.smartmenu.network.SmartMenuApi
import retrofit2.HttpException

class RestaurantsRepository(
    private val api: SmartMenuApi
) {
    suspend fun getRestaurants(city: String? = null): RepoResult<List<RestaurantDto>> =
        safeApiCall("Не вдалося завантажити список закладів.") {
            api.getRestaurants(city = city?.trim()?.takeIf { it.isNotEmpty() })
        }

    suspend fun searchRestaurants(
        city: String? = null,
        latitude: Double? = null,
        longitude: Double? = null,
        page: Int = 1,
        pageSize: Int = 50
    ): RepoResult<RestaurantSearchPageDto> =
        safeApiCall("Не вдалося виконати пошук закладів.") {
            api.searchRestaurants(
                city = city?.trim()?.takeIf { it.isNotEmpty() },
                latitude = latitude,
                longitude = longitude,
                page = page,
                pageSize = pageSize
            )
        }

    suspend fun getRecommendations(
        city: String? = null,
        latitude: Double? = null,
        longitude: Double? = null,
        page: Int = 1,
        pageSize: Int = 10
    ): RepoResult<RestaurantRecommendationPageDto> =
        safeApiCall("Не вдалося завантажити рекомендації закладів.") {
            api.getRestaurantRecommendations(
                city = city?.trim()?.takeIf { it.isNotEmpty() },
                latitude = latitude,
                longitude = longitude,
                page = page,
                pageSize = pageSize
            )
        }

    suspend fun getRandomDish(): RepoResult<DishDetailsDto?> =
        safeApiCall("Не вдалося завантажити добірку страви дня.") {
            try {
                api.getRandomDish()
            } catch (e: HttpException) {
                if (e.code() == 404) null else throw e
            }
        }
}