package com.example.smartmenu

import com.example.smartmenu.data.model.DishStatus
import com.example.smartmenu.data.model.UserRole
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.network.ApiErrorParser
import com.example.smartmenu.network.SessionManager
import okhttp3.MediaType.Companion.toMediaType
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.Assert.*
import org.junit.Test
import retrofit2.HttpException
import retrofit2.Response
import java.io.IOException
import java.net.SocketTimeoutException

class SmartMenuUnitTest {

    @Test
    fun resolveMediaUrl_handlesRelativeAbsoluteAndBlank() {
        assertNull(ApiClient.resolveMediaUrl(null))
        assertNull(ApiClient.resolveMediaUrl("   "))
        assertEquals(
            "https://cdn.example.com/photo.jpg",
            ApiClient.resolveMediaUrl("https://cdn.example.com/photo.jpg")
        )

        val expectedBase = ApiClient.baseUrl.trimEnd('/')
        assertEquals(
            "$expectedBase/menu-images/oblaka/001.jpeg",
            ApiClient.resolveMediaUrl("/menu-images/oblaka/001.jpeg")
        )
        assertEquals(
            "$expectedBase/media/avatars/1/abc.jpg",
            ApiClient.resolveMediaUrl("media/avatars/1/abc.jpg")
        )
    }

    @Test
    fun apiErrorParser_parsesValidationProblemDetails() {
        val json = """
            {
              "status": 400,
              "title": "Некоректні дані запиту.",
              "errors": {
                "Email": ["Неправильний формат email."],
                "Password": ["Пароль повинен містити від 8 до 128 символів."]
              }
            }
        """.trimIndent()
        val response = Response.error<String>(
            400,
            json.toResponseBody("application/problem+json".toMediaType())
        )
        val parsed = ApiErrorParser.parse(HttpException(response))

        assertEquals(400, parsed.httpCode)
        assertEquals("Неправильний формат email.", parsed.fieldErrors["email"])
        assertEquals("Пароль повинен містити від 8 до 128 символів.", parsed.fieldErrors["password"])
        assertTrue(parsed.message.contains("Неправильний формат email."))
    }

    @Test
    fun apiErrorParser_maps401_403_410_andNetworkErrors() {
        val unauth = ApiErrorParser.parse(
            HttpException(Response.error<String>(401, "".toResponseBody("text/plain".toMediaType())))
        )
        assertTrue(unauth.isUnauthorized)

        val forbidden = ApiErrorParser.parse(
            HttpException(Response.error<String>(403, "".toResponseBody("text/plain".toMediaType())))
        )
        assertTrue(forbidden.isForbidden)

        val gone = ApiErrorParser.parse(
            HttpException(Response.error<String>(410, "".toResponseBody("text/plain".toMediaType())))
        )
        assertTrue(gone.isGoneOrNotFound)

        val timeout = ApiErrorParser.parse(SocketTimeoutException("timeout"))
        assertTrue(timeout.isTimeout)
        assertTrue(timeout.isNetwork)

        val offline = ApiErrorParser.parse(IOException("no network"))
        assertTrue(offline.isNetwork)
        assertFalse(offline.isTimeout)
    }

    @Test
    fun sessionManager_parsesIsoUtcTimestampsWithHighPrecision() {
        val t1 = SessionManager.parseIsoUtcMillis("2026-12-11T18:30:00Z")
        val t2 = SessionManager.parseIsoUtcMillis("2026-12-11T18:30:00.1234567Z")
        val t3 = SessionManager.parseIsoUtcMillis("2026-12-11T18:30:00")

        assertNotNull(t1)
        assertNotNull(t2)
        assertNotNull(t3)
        assertTrue(t2!! > t1!!)
        assertNull(SessionManager.parseIsoUtcMillis("invalid-date"))
    }

    @Test
    fun domainModels_mapRolesStatusesAndAdminAccessCorrectly() {
        assertEquals(UserRole.RESTAURANT_ADMIN, UserRole.fromApi("RestaurantAdmin"))
        assertEquals(UserRole.REGISTERED_USER, UserRole.fromApi("RegisteredUser"))
        assertEquals(DishStatus.UNAVAILABLE, DishStatus.fromApi("Unavailable"))
        assertEquals(DishStatus.ARCHIVED, DishStatus.fromApi("Archived"))

        val adminWithRestaurant = UserSession(
            id = 1,
            firstName = "Олександр",
            lastName = "Адмін",
            email = "admin@example.com",
            phoneNumber = null,
            avatarUrl = null,
            role = UserRole.RESTAURANT_ADMIN,
            isActive = true,
            jwtToken = "token",
            expiresAt = "2099-01-01T00:00:00Z",
            restaurantIds = listOf(2)
        )
        assertTrue(adminWithRestaurant.isRestaurantAdmin)
        assertEquals(2, adminWithRestaurant.managedRestaurantId)

        val adminWithoutRestaurant = adminWithRestaurant.copy(restaurantIds = emptyList())
        assertFalse(adminWithoutRestaurant.isRestaurantAdmin)
    }
}