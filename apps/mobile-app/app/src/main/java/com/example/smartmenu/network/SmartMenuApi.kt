package com.example.smartmenu.network

import com.example.smartmenu.data.model.*
import okhttp3.MultipartBody
import retrofit2.Response
import retrofit2.http.*

interface SmartMenuApi {

    // ---------- AUTH & PROFILE ----------
    @POST("auth/register")
    suspend fun register(@Body request: RegisterRequestDto): AuthUserDto

    @POST("auth/login")
    suspend fun login(@Body request: LoginRequestDto): LoginResponseDto

    @POST("auth/google")
    suspend fun loginWithGoogle(@Body request: GoogleLoginRequestDto): LoginResponseDto

    @GET("auth/me")
    suspend fun getCurrentUser(): AuthUserDto

    @PATCH("auth/me")
    suspend fun updateProfile(@Body request: ProfileUpdateRequestDto): AuthUserDto

    @Multipart
    @PUT("auth/me/avatar")
    suspend fun uploadAvatar(@Part file: MultipartBody.Part): AuthUserDto

    @DELETE("auth/me/avatar")
    suspend fun deleteAvatar(): AuthUserDto

    // ---------- RESTAURANTS ----------
    @GET("restaurants")
    suspend fun getRestaurants(@Query("city") city: String? = null): List<RestaurantDto>

    @GET("restaurants/{id}")
    suspend fun getRestaurantById(@Path("id") restaurantId: Int): RestaurantDto

    @GET("restaurants/{id}/menu")
    suspend fun getRestaurantMenu(@Path("id") restaurantId: Int): RestaurantMenuDto

    @GET("restaurants/search")
    suspend fun searchRestaurants(
        @Query("city") city: String? = null,
        @Query("latitude") latitude: Double? = null,
        @Query("longitude") longitude: Double? = null,
        @Query("page") page: Int = 1,
        @Query("pageSize") pageSize: Int = 50
    ): RestaurantSearchPageDto

    @GET("restaurants/recommendations")
    suspend fun getRestaurantRecommendations(
        @Query("city") city: String? = null,
        @Query("latitude") latitude: Double? = null,
        @Query("longitude") longitude: Double? = null,
        @Query("page") page: Int = 1,
        @Query("pageSize") pageSize: Int = 10
    ): RestaurantRecommendationPageDto

    // ---------- DISHES & SEARCH ----------
    @GET("dishes/random")
    suspend fun getRandomDish(): DishDetailsDto

    @GET("dishes/{id}")
    suspend fun getDishById(@Path("id") dishId: Int): DishDetailsDto

    @GET("restaurants/{restaurantId}/dish-filters")
    suspend fun getDishFilters(@Path("restaurantId") restaurantId: Int): DishFilterOptionsDto

    @GET("restaurants/{restaurantId}/dishes")
    suspend fun searchDishes(
        @Path("restaurantId") restaurantId: Int,
        @Query("query") query: String? = null,
        @Query("categoryId") categoryId: Int? = null,
        @Query("ingredientIds") ingredientIds: List<Int>? = null,
        @Query("page") page: Int = 1,
        @Query("pageSize") pageSize: Int = 50
    ): DishSearchPageDto

    @GET("ingredients")
    suspend fun getAllIngredients(): List<DishIngredientDto>

    @POST("ingredients")
    suspend fun createIngredient(@Body request: CreateIngredientRequestDto): DishIngredientDto

    // ---------- RECOMMENDATIONS & ANALYTICS ----------
    @GET("restaurants/{restaurantId}/recommendations")
    suspend fun getDishRecommendations(
        @Path("restaurantId") restaurantId: Int
    ): RecommendationResponseDto

    @POST("recommendations/impressions")
    suspend fun recordRecommendationImpression(
        @Body request: RecommendationImpressionRequestDto
    ): RecommendationImpressionResponseDto

    @POST("recommendations/impressions/{impressionId}/click")
    suspend fun recordRecommendationClick(
        @Path("impressionId") impressionId: Int
    ): Response<Unit>

    // ---------- RATINGS & REVIEWS ----------
    @GET("dishes/{dishId}/rating")
    suspend fun getMyDishRating(@Path("dishId") dishId: Int): DishRatingResponseDto

    @PUT("dishes/{dishId}/rating")
    suspend fun setMyDishRating(
        @Path("dishId") dishId: Int,
        @Body request: DishRatingRequestDto
    ): DishRatingResponseDto

    @GET("reviews/public")
    suspend fun getPublicReviews(
        @Query("dishId") dishId: Int? = null,
        @Query("restaurantId") restaurantId: Int? = null,
        @Query("page") page: Int = 1,
        @Query("pageSize") pageSize: Int = 20
    ): PublicReviewPageDto

    @GET("restaurants/{restaurantId}/reviews")
    suspend fun getRestaurantReviews(@Path("restaurantId") restaurantId: Int): List<ReviewDto>

    @GET("reviews/mine/history")
    suspend fun getMyReviewHistory(
        @Query("page") page: Int = 1,
        @Query("pageSize") pageSize: Int = 50
    ): ReviewHistoryPageDto

    @POST("dishes/{dishId}/reviews")
    suspend fun createDishReview(
        @Path("dishId") dishId: Int,
        @Body request: ReviewTextRequestDto
    ): ReviewDto

    @POST("restaurants/{restaurantId}/reviews")
    suspend fun createRestaurantReview(
        @Path("restaurantId") restaurantId: Int,
        @Body request: ReviewTextRequestDto
    ): ReviewDto

    @PUT("reviews/{reviewId}")
    suspend fun updateReview(
        @Path("reviewId") reviewId: Int,
        @Body request: ReviewTextRequestDto
    ): ReviewDto

    @DELETE("reviews/{reviewId}")
    suspend fun deleteReview(@Path("reviewId") reviewId: Int): Response<Unit>

    // ---------- ADMIN: CATEGORIES, DISHES, AVAILABILITY, PHOTOS, ANALYTICS ----------
    @GET("admin/restaurants/{restaurantId}/categories")
    suspend fun getAdminCategories(
        @Path("restaurantId") restaurantId: Int,
        @Query("includeInactive") includeInactive: Boolean = false
    ): List<MenuCategoryDto>

    @POST("admin/restaurants/{restaurantId}/categories")
    suspend fun createCategory(
        @Path("restaurantId") restaurantId: Int,
        @Body request: MenuCategoryWriteRequestDto
    ): MenuCategoryDto

    @PUT("admin/restaurants/{restaurantId}/categories/{categoryId}")
    suspend fun updateCategory(
        @Path("restaurantId") restaurantId: Int,
        @Path("categoryId") categoryId: Int,
        @Body request: MenuCategoryWriteRequestDto
    ): MenuCategoryDto

    @PUT("admin/restaurants/{restaurantId}/categories/order")
    suspend fun reorderCategories(
        @Path("restaurantId") restaurantId: Int,
        @Body request: CategoryOrderRequestDto
    ): List<MenuCategoryDto>

    @DELETE("admin/restaurants/{restaurantId}/categories/{categoryId}")
    suspend fun deleteCategory(
        @Path("restaurantId") restaurantId: Int,
        @Path("categoryId") categoryId: Int
    ): Response<Unit>

    @GET("admin/restaurants/{restaurantId}/dishes")
    suspend fun getAdminDishes(@Path("restaurantId") restaurantId: Int): List<AdminDishDto>

    @POST("admin/restaurants/{restaurantId}/dishes")
    suspend fun createDish(
        @Path("restaurantId") restaurantId: Int,
        @Body request: DishWriteRequestDto
    ): AdminDishDto

    @PUT("admin/restaurants/{restaurantId}/dishes/{dishId}")
    suspend fun updateDish(
        @Path("restaurantId") restaurantId: Int,
        @Path("dishId") dishId: Int,
        @Body request: DishWriteRequestDto
    ): AdminDishDto

    @PATCH("admin/restaurants/{restaurantId}/dishes/{dishId}/availability")
    suspend fun setDishAvailability(
        @Path("restaurantId") restaurantId: Int,
        @Path("dishId") dishId: Int,
        @Body request: DishAvailabilityRequestDto
    ): DishAvailabilityResponseDto

    @PATCH("admin/restaurants/{restaurantId}/dishes/{dishId}/archive")
    suspend fun archiveDish(
        @Path("restaurantId") restaurantId: Int,
        @Path("dishId") dishId: Int
    ): DishArchiveResponseDto

    @Multipart
    @PUT("admin/restaurants/{restaurantId}/dishes/{dishId}/photos/{position}")
    suspend fun uploadDishPhoto(
        @Path("restaurantId") restaurantId: Int,
        @Path("dishId") dishId: Int,
        @Path("position") position: Int,
        @Part file: MultipartBody.Part
    ): DishPhotoDto

    @DELETE("admin/restaurants/{restaurantId}/dishes/{dishId}/photos/{position}")
    suspend fun deleteDishPhoto(
        @Path("restaurantId") restaurantId: Int,
        @Path("dishId") dishId: Int,
        @Path("position") position: Int
    ): Response<Unit>

    @GET("admin/restaurants/{restaurantId}/rating-analytics")
    suspend fun getRatingAnalytics(
        @Path("restaurantId") restaurantId: Int,
        @Query("from") fromIso: String,
        @Query("to") toIso: String
    ): RatingAnalyticsResponseDto

    @GET("admin/restaurants/{restaurantId}/recommendation-analytics")
    suspend fun getRecommendationAnalytics(
        @Path("restaurantId") restaurantId: Int,
        @Query("from") fromIso: String,
        @Query("to") toIso: String
    ): RecommendationAnalyticsResponseDto
}