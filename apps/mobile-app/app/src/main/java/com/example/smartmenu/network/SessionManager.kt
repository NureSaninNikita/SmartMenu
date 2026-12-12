package com.example.smartmenu.network

import android.content.Context
import android.content.SharedPreferences
import androidx.security.crypto.EncryptedSharedPreferences
import androidx.security.crypto.MasterKey
import com.example.smartmenu.data.model.AuthUserDto
import com.example.smartmenu.data.model.LoginResponseDto
import com.example.smartmenu.data.model.UserRole
import com.example.smartmenu.data.model.UserSession
import com.google.gson.Gson
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class SessionManager(context: Context) {

    private val gson = Gson()
    private val prefs: SharedPreferences = createSecurePrefs(context.applicationContext)

    private val _sessionFlow = MutableStateFlow(readValidSession())
    val sessionFlow: StateFlow<UserSession?> = _sessionFlow.asStateFlow()

    private val _sessionExpiredEvent = MutableStateFlow(false)
    val sessionExpiredEvent: StateFlow<Boolean> = _sessionExpiredEvent.asStateFlow()

    private fun createSecurePrefs(context: Context): SharedPreferences {
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                PREFS_NAME,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Exception) {
            // Fallback у разі пошкодження Keystore після бекапу/перевстановлення
            context.deleteSharedPreferences(PREFS_NAME)
            context.getSharedPreferences(PREFS_FALLBACK, Context.MODE_PRIVATE)
        }
    }

    fun getActiveSession(): UserSession? {
        val current = readValidSession()
        if (current != _sessionFlow.value) {
            _sessionFlow.value = current
        }
        return current
    }

    fun getToken(): String? = getActiveSession()?.jwtToken

    fun saveLoginResponse(response: LoginResponseDto): UserSession {
        val session = UserSession(
            id = response.user.id,
            firstName = response.user.firstName,
            lastName = response.user.lastName,
            email = response.user.email.orEmpty(),
            phoneNumber = response.user.phoneNumber,
            avatarUrl = response.user.avatarUrl,
            role = UserRole.fromApi(response.user.role),
            isActive = response.user.isActive,
            jwtToken = response.token,
            expiresAt = response.expiresAt,
            restaurantIds = response.user.restaurantIds
        )
        persist(session)
        _sessionExpiredEvent.value = false
        return session
    }

    fun updateUser(user: AuthUserDto): UserSession? {
        val existing = getActiveSession() ?: return null
        val updated = existing.copy(
            firstName = user.firstName,
            lastName = user.lastName,
            email = user.email ?: existing.email,
            phoneNumber = user.phoneNumber,
            avatarUrl = user.avatarUrl,
            role = UserRole.fromApi(user.role),
            isActive = user.isActive,
            restaurantIds = user.restaurantIds
        )
        persist(updated)
        return updated
    }

    fun clearSession(expired: Boolean = false) {
        prefs.edit().remove(KEY_SESSION_JSON).apply()
        _sessionFlow.value = null
        if (expired) {
            _sessionExpiredEvent.value = true
        }
    }

    fun consumeSessionExpiredEvent() {
        _sessionExpiredEvent.value = false
    }

    private fun persist(session: UserSession) {
        prefs.edit().putString(KEY_SESSION_JSON, gson.toJson(session)).apply()
        _sessionFlow.value = session
    }

    private fun readValidSession(): UserSession? {
        val raw = prefs.getString(KEY_SESSION_JSON, null) ?: return null
        return try {
            val session = gson.fromJson(raw, UserSession::class.java)
            if (session == null || session.jwtToken.isBlank() || isExpired(session.expiresAt)) {
                prefs.edit().remove(KEY_SESSION_JSON).apply()
                null
            } else {
                session
            }
        } catch (_: Exception) {
            prefs.edit().remove(KEY_SESSION_JSON).apply()
            null
        }
    }

    private fun isExpired(isoDate: String): Boolean {
        val millis = parseIsoUtcMillis(isoDate) ?: return false
        return millis <= System.currentTimeMillis()
    }

    companion object {
        private const val PREFS_NAME = "smartmenu_encrypted_session"
        private const val PREFS_FALLBACK = "smartmenu_session_fallback"
        private const val KEY_SESSION_JSON = "session_v2"

        fun parseIsoUtcMillis(raw: String?): Long? {
            if (raw.isNullOrBlank()) return null
            val normalized = raw
                .replace(Regex("\\.(\\d{3})\\d+"), ".$1")
                .let { if (it.endsWith("Z") || it.contains("+")) it else "${it}Z" }
            val patterns = listOf(
                "yyyy-MM-dd'T'HH:mm:ss.SSS'Z'",
                "yyyy-MM-dd'T'HH:mm:ss'Z'",
                "yyyy-MM-dd'T'HH:mm:ss.SSSXXX",
                "yyyy-MM-dd'T'HH:mm:ssXXX"
            )
            for (pattern in patterns) {
                try {
                    val sdf = SimpleDateFormat(pattern, Locale.US).apply {
                        timeZone = TimeZone.getTimeZone("UTC")
                    }
                    return sdf.parse(normalized)?.time
                } catch (_: Exception) {
                    // Спробуємо наступний формат
                }
            }
            return null
        }
    }
}