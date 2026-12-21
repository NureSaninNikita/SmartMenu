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
import java.text.ParsePosition
import java.text.SimpleDateFormat
import java.util.Locale
import java.util.TimeZone

class SessionManager internal constructor(
    context: Context,
    private val prefsName: String,
    private val legacyName: String
) {
    constructor(context: Context) : this(context, PREFS_NAME, PREFS_FALLBACK)

    private val app = context.applicationContext

    private val gson = Gson()
    private var prefs: SharedPreferences? = createSecurePrefs(app)

    private val _sessionFlow = MutableStateFlow(readValidSession())
    val sessionFlow: StateFlow<UserSession?> = _sessionFlow.asStateFlow()

    private val _sessionExpiredEvent = MutableStateFlow(false)
    val sessionExpiredEvent: StateFlow<Boolean> = _sessionExpiredEvent.asStateFlow()

    private fun createSecurePrefs(context: Context): SharedPreferences? {
        // Видаляємо старе незашифроване сховище без читання його вмісту.
        context.deleteSharedPreferences(legacyName)
        return try {
            val masterKey = MasterKey.Builder(context)
                .setKeyScheme(MasterKey.KeyScheme.AES256_GCM)
                .build()
            EncryptedSharedPreferences.create(
                context,
                prefsName,
                masterKey,
                EncryptedSharedPreferences.PrefKeyEncryptionScheme.AES256_SIV,
                EncryptedSharedPreferences.PrefValueEncryptionScheme.AES256_GCM
            )
        } catch (_: Exception) {
            // Не записуємо JWT без шифрування і не відновлюємо стару сесію.
            context.deleteSharedPreferences(prefsName)
            null
        }
    }

    @Synchronized
    fun getActiveSession(): UserSession? {
        val current = readValidSession()
        if (current != _sessionFlow.value) {
            _sessionFlow.value = current
        }
        return current
    }

    fun getToken(): String? = getActiveSession()?.jwtToken

    @Synchronized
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

    @Synchronized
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

    @Synchronized
    fun clearSession(expired: Boolean = false) {
        _sessionFlow.value = null
        _sessionExpiredEvent.value = expired
        removeStoredSession()
    }

    @Synchronized
    internal fun expireIfCurrent(token: String) {
        if (_sessionFlow.value?.jwtToken == token) clearSession(expired = true)
    }

    private fun removeStoredSession() {
        val store = prefs ?: return
        try {
            store.edit().remove(KEY_SESSION_JSON).apply()
        } catch (_: Exception) {
            app.deleteSharedPreferences(prefsName)
            prefs = null
        }
    }

    fun consumeSessionExpiredEvent() {
        _sessionExpiredEvent.value = false
    }

    private fun persist(session: UserSession) {
        require(session.jwtToken.isNotBlank() && !isExpired(session.expiresAt)) {
            "Недійсна сесія. Увійдіть ще раз."
        }
        try {
            checkNotNull(prefs).edit().putString(KEY_SESSION_JSON, gson.toJson(session)).apply()
        } catch (_: Exception) {
            clearSession()
            error("Захищене сховище недоступне. Перезапустіть застосунок.")
        }
        _sessionFlow.value = session
    }

    private fun readValidSession(): UserSession? {
        return try {
            val raw = prefs?.getString(KEY_SESSION_JSON, null) ?: return null
            val session = gson.fromJson(raw, UserSession::class.java)
            if (session == null || session.jwtToken.isBlank() || isExpired(session.expiresAt)) {
                removeStoredSession()
                null
            } else {
                session
            }
        } catch (_: Exception) {
            removeStoredSession()
            null
        }
    }

    private fun isExpired(isoDate: String): Boolean {
        val millis = parseIsoUtcMillis(isoDate) ?: return true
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
                        isLenient = false
                        timeZone = TimeZone.getTimeZone("UTC")
                    }
                    val position = ParsePosition(0)
                    val parsed = sdf.parse(normalized, position)
                    if (parsed != null && position.index == normalized.length) return parsed.time
                } catch (_: Exception) {
                    // Спробуємо наступний формат
                }
            }
            return null
        }
    }
}