package com.example.smartmenu.network

import com.example.smartmenu.BuildConfig
import okhttp3.Dns
import okhttp3.Interceptor
import okhttp3.OkHttpClient
import okhttp3.logging.HttpLoggingInterceptor
import retrofit2.Retrofit
import retrofit2.converter.gson.GsonConverterFactory
import java.net.Inet4Address
import java.net.InetAddress
import java.util.concurrent.TimeUnit

object ApiClient {

    @Volatile
    private var apiInstance: SmartMenuApi? = null

    val baseUrl: String
        get() = BuildConfig.API_BASE_URL.let { if (it.endsWith("/")) it else "$it/" }

    fun resolveMediaUrl(rawUrl: String?): String? {
        if (rawUrl.isNullOrBlank()) return null
        val trimmed = rawUrl.trim()
        if (trimmed.startsWith("http://", ignoreCase = true) ||
            trimmed.startsWith("https://", ignoreCase = true)
        ) {
            return trimmed
        }
        val cleanBase = baseUrl.trimEnd('/')
        val cleanPath = if (trimmed.startsWith("/")) trimmed else "/$trimmed"
        return "$cleanBase$cleanPath"
    }

    fun getApi(sessionManager: SessionManager): SmartMenuApi {
        return apiInstance ?: synchronized(this) {
            apiInstance ?: buildApi(sessionManager).also { apiInstance = it }
        }
    }

    private fun buildApi(sessionManager: SessionManager): SmartMenuApi {
        val authInterceptor = Interceptor { chain ->
            val original = chain.request()
            val token = sessionManager.getToken()
            val request = if (!token.isNullOrBlank()) {
                original.newBuilder()
                    .header("Authorization", "Bearer $token")
                    .build()
            } else {
                original
            }

            val response = chain.proceed(request)

            if (response.code == 401 && request.header("Authorization") != null) {
                sessionManager.clearSession(expired = true)
            }
            response
        }

        // Спочатку пробуємо IPv4 (усуває зависання IPv6 на Android Emulator), IPv6 лишається як fallback
        val ipv4FirstDns = object : Dns {
            override fun lookup(hostname: String): List<InetAddress> {
                return Dns.SYSTEM.lookup(hostname).sortedBy { it !is Inet4Address }
            }
        }

        val okHttpBuilder = OkHttpClient.Builder()
            .dns(ipv4FirstDns)
            .connectTimeout(25, TimeUnit.SECONDS)
            .readTimeout(45, TimeUnit.SECONDS)
            .writeTimeout(45, TimeUnit.SECONDS)
            .retryOnConnectionFailure(true)
            .addInterceptor(authInterceptor)

        if (BuildConfig.DEBUG) {
            val logging = HttpLoggingInterceptor().apply {
                level = HttpLoggingInterceptor.Level.BASIC
                redactHeader("Authorization")
                redactHeader("Cookie")
            }
            okHttpBuilder.addInterceptor(logging)
        }

        return Retrofit.Builder()
            .baseUrl(baseUrl)
            .client(okHttpBuilder.build())
            .addConverterFactory(GsonConverterFactory.create())
            .build()
            .create(SmartMenuApi::class.java)
    }
}