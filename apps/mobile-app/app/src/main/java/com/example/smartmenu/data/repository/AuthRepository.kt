package com.example.smartmenu.data.repository

import android.content.Context
import android.net.Uri
import com.example.smartmenu.data.model.*
import com.example.smartmenu.network.*
import retrofit2.HttpException

sealed interface RepoResult<out T> {
    data class Success<T>(val data: T) : RepoResult<T>
    data class Failure(val error: AppError) : RepoResult<Nothing>
}

suspend inline fun <T> safeApiCall(
    fallbackError: String = "Не вдалося виконати запит. Спробуйте ще раз.",
    crossinline block: suspend () -> T
): RepoResult<T> {
    return try {
        RepoResult.Success(block())
    } catch (e: Throwable) {
        RepoResult.Failure(ApiErrorParser.parse(e, fallbackError))
    }
}

class AuthRepository(
    private val api: SmartMenuApi,
    private val sessionManager: SessionManager
) {

    suspend fun login(email: String, password: String): RepoResult<UserSession> =
        safeApiCall("Не вдалося увійти до системи.") {
            val response = api.login(
                LoginRequestDto(email = email.trim(), password = password)
            )
            sessionManager.saveLoginResponse(response)
        }

    suspend fun registerAndLogin(
        firstName: String,
        lastName: String,
        email: String,
        password: String
    ): RepoResult<Pair<UserSession?, Boolean>> {
        val registerResult = safeApiCall("Не вдалося створити обліковий запис.") {
            api.register(
                RegisterRequestDto(
                    firstName = firstName.trim(),
                    lastName = lastName.trim(),
                    email = email.trim(),
                    password = password
                )
            )
        }
        return when (registerResult) {
            is RepoResult.Failure -> registerResult
            is RepoResult.Success -> {
                // AuthController /auth/register повертає 201 без токена — одразу логінимо користувача
                when (val loginRes = login(email, password)) {
                    is RepoResult.Success -> RepoResult.Success(loginRes.data to true)
                    is RepoResult.Failure -> RepoResult.Success(null to false)
                }
            }
        }
    }

    suspend fun loginWithGoogle(idToken: String): RepoResult<UserSession> =
        safeApiCall("Не вдалося увійти через Google.") {
            val response = api.loginWithGoogle(GoogleLoginRequestDto(idToken = idToken))
            sessionManager.saveLoginResponse(response)
        }

    suspend fun refreshCurrentUser(): RepoResult<UserSession?> =
        safeApiCall("Не вдалося оновити дані профілю.") {
            val user = api.getCurrentUser()
            sessionManager.updateUser(user)
        }

    suspend fun updateProfile(
        firstName: String,
        lastName: String,
        phoneNumber: String?
    ): RepoResult<UserSession?> =
        safeApiCall("Не вдалося оновити профіль.") {
            val updated = api.updateProfile(
                ProfileUpdateRequestDto(
                    firstName = firstName.trim(),
                    lastName = lastName.trim(),
                    phoneNumber = phoneNumber?.trim()?.takeIf { it.isNotEmpty() }
                )
            )
            sessionManager.updateUser(updated)
        }

    suspend fun uploadAvatar(context: Context, uri: Uri): RepoResult<UserSession?> {
        val partResult = MediaUploadHelper.createImagePart(
            context = context,
            uri = uri,
            maxBytes = MediaUploadHelper.MAX_AVATAR_BYTES
        )
        val part = partResult.getOrElse { error ->
            return RepoResult.Failure(AppError(error.message ?: "Некоректний файл аватара."))
        }
        return safeApiCall("Не вдалося завантажити аватар.") {
            val updated = api.uploadAvatar(part)
            sessionManager.updateUser(updated)
        }
    }

    suspend fun deleteAvatar(): RepoResult<UserSession?> =
        safeApiCall("Не вдалося видалити аватар.") {
            val updated = api.deleteAvatar()
            sessionManager.updateUser(updated)
        }

    suspend fun getMyReviewHistory(page: Int = 1, pageSize: Int = 50): RepoResult<ReviewHistoryPageDto> =
        safeApiCall("Не вдалося завантажити історію відгуків.") {
            api.getMyReviewHistory(page = page, pageSize = pageSize)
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

    fun logout() {
        sessionManager.clearSession(expired = false)
    }
}