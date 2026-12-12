package com.example.smartmenu.network

import com.example.smartmenu.data.model.ProblemDetailsDto
import com.google.gson.Gson
import kotlinx.coroutines.CancellationException
import retrofit2.HttpException
import java.io.IOException
import java.net.SocketTimeoutException

data class AppError(
    val message: String,
    val httpCode: Int? = null,
    val isNetwork: Boolean = false,
    val isTimeout: Boolean = false,
    val isUnauthorized: Boolean = false,
    val isForbidden: Boolean = false,
    val isGoneOrNotFound: Boolean = false,
    val fieldErrors: Map<String, String> = emptyMap()
)

object ApiErrorParser {
    private val gson = Gson()

    fun parse(
        throwable: Throwable,
        fallback: String = "Не вдалося виконати запит. Спробуйте ще раз."
    ): AppError {
        if (throwable is CancellationException) throw throwable

        return when (throwable) {
            is SocketTimeoutException -> AppError(
                message = "Час очікування відповіді сервера вичерпано. Перевірте інтернет і повторіть спробу.",
                isNetwork = true,
                isTimeout = true
            )
            is IOException -> AppError(
                message = "Немає з’єднання із сервером. Перевірте інтернет та спробуйте ще раз.",
                isNetwork = true
            )
            is HttpException -> parseHttp(throwable, fallback)
            else -> AppError(message = throwable.message?.takeIf { it.isNotBlank() } ?: fallback)
        }
    }

    private fun parseHttp(exception: HttpException, fallback: String): AppError {
        val code = exception.code()
        val rawBody = try {
            exception.response()?.errorBody()?.string()
        } catch (_: Exception) {
            null
        }
        val details = try {
            if (!rawBody.isNullOrBlank()) gson.fromJson(rawBody, ProblemDetailsDto::class.java) else null
        } catch (_: Exception) {
            null
        }

        val mappedFields = details?.errors
            ?.mapNotNull { (key, list) ->
                val text = list.filter { it.isNotBlank() }.joinToString(" ")
                if (text.isNotBlank()) key.lowercase() to text else null
            }
            ?.toMap()
            ?: emptyMap()

        val joinedFieldErrors = mappedFields.values.joinToString(" ")

        val message = when {
            joinedFieldErrors.isNotBlank() -> joinedFieldErrors
            !details?.title.isNullOrBlank() -> details!!.title!!
            !details?.detail.isNullOrBlank() -> details!!.detail!!
            code == 400 -> "Перевірте коректність введених даних."
            code == 401 -> "Потрібна авторизація. Увійдіть у свій акаунт і повторіть спробу."
            code == 403 -> "У вас недостатньо прав для виконання цієї дії."
            code == 404 -> "Запитуваний ресурс не знайдено."
            code == 409 -> "Операція неможлива через поточний стан даних."
            code == 410 -> "Заклад або страва наразі недоступні."
            code >= 500 -> "Помилка на сервері. Спробуйте пізніше."
            else -> fallback
        }

        return AppError(
            message = message,
            httpCode = code,
            isUnauthorized = code == 401,
            isForbidden = code == 403,
            isGoneOrNotFound = code == 404 || code == 410,
            fieldErrors = mappedFields
        )
    }
}