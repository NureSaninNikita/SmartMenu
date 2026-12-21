package com.example.smartmenu

import android.content.Context
import android.os.ParcelFileDescriptor
import android.os.Process
import android.util.Log
import androidx.test.ext.junit.runners.AndroidJUnit4
import androidx.test.platform.app.InstrumentationRegistry
import com.example.smartmenu.data.model.AuthUserDto
import com.example.smartmenu.data.model.LoginResponseDto
import com.example.smartmenu.data.repository.AuthRepository
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.network.SessionManager
import com.example.smartmenu.network.SmartMenuApi
import okhttp3.Protocol
import okhttp3.Request
import okhttp3.RequestBody.Companion.toRequestBody
import okhttp3.Response
import okhttp3.ResponseBody.Companion.toResponseBody
import org.junit.After
import org.junit.Assert.*
import org.junit.Test
import org.junit.runner.RunWith
import retrofit2.Retrofit
import java.util.UUID

@RunWith(AndroidJUnit4::class)
class MobileSecurityTest {
    private val instrumentation = InstrumentationRegistry.getInstrumentation()
    private val context = instrumentation.targetContext
    private val name = "qa_" + UUID.randomUUID()
    private val legacy = name + "_legacy"
    private val token = "fakeJWT_" + UUID.randomUUID()
    private val password = "fakePassword_" + UUID.randomUUID()
    private val query = "fakeQuery_" + UUID.randomUUID()
    private fun manager() = SessionManager(context, name, legacy)
    private fun raw(file: String) = context.getSharedPreferences(file, Context.MODE_PRIVATE)

    private fun login(value: String = token, expiry: String = "2099-01-01T00:00:00Z") =
        LoginResponseDto(value, expiry, AuthUserDto(
            id = 1, email = null, firstName = "Test", lastName = "User",
            role = "RegisteredUser", isActive = true, phoneNumber = null, avatarUrl = null
        ))

    @After
    fun cleanup() {
        context.deleteSharedPreferences(name)
        context.deleteSharedPreferences(legacy)
    }

    @Test
    fun encryptedRoundTripAndLogout() {
        raw(legacy).edit().putString("session_v2", token).commit()
        val session = manager()
        assertTrue(raw(legacy).all.isEmpty())
        assertNull(session.getToken())
        session.saveLoginResponse(login())
        assertEquals(token, manager().getToken())
        val stored = raw(name).all
        assertTrue(stored.isNotEmpty())
        assertFalse(stored.toString().contains(token))
        assertFalse(stored.containsKey("session_v2"))
        val api = Retrofit.Builder().baseUrl("https://example.invalid/").build()
            .create(SmartMenuApi::class.java)
        AuthRepository(api, session).logout()
        assertNull(session.sessionFlow.value)
        assertFalse(session.sessionExpiredEvent.value)
        assertNull(manager().getToken())
    }

    @Test
    fun invalidLoginIsNeverPersisted() {
        val session = manager()
        for (invalid in listOf(login(""), login(expiry = "invalid"), login(expiry = "2099-01-01T00:00:00Zjunk"),
            login(expiry = "2001-01-01T00:00:00Z"))) {
            assertTrue(runCatching { session.saveLoginResponse(invalid) }.isFailure)
            assertNull(manager().getToken())
        }
    }

    // Останній перехоплювач повертає відповідь локально, без мережі.
    private fun respond(session: SessionManager, code: Int, during: () -> Unit = {}) {
        val expected = session.getToken()?.let { "Bearer $it" }
        val client = ApiClient.httpClient(session).newBuilder().addInterceptor { chain ->
            assertEquals(expected, chain.request().header("Authorization"))
            during()
            Response.Builder().request(chain.request()).protocol(Protocol.HTTP_1_1)
                .code(code).message("QA").body(token.toResponseBody()).build()
        }.build()
        val request = Request.Builder().url("https://example.invalid/me?q=$query")
            .post(password.toRequestBody()).build()
        client.newCall(request).execute().use { assertEquals(code, it.code) }
    }

    @Test
    fun unauthorizedClearsSessionAndNextRequestIsAnonymous() {
        val session = manager()
        session.saveLoginResponse(login())
        respond(session, 401)
        assertNull(session.sessionFlow.value)
        assertTrue(session.sessionExpiredEvent.value)
        assertNull(manager().getToken())
        session.consumeSessionExpiredEvent()
        respond(session, 401)
        assertFalse(session.sessionExpiredEvent.value)
    }

    @Test
    fun forbiddenPreservesSession() {
        val session = manager()
        session.saveLoginResponse(login())
        respond(session, 403)
        assertEquals(token, manager().getToken())
        assertFalse(session.sessionExpiredEvent.value)
    }

    @Test
    fun staleUnauthorizedCannotClearNewLogin() {
        val session = manager()
        session.saveLoginResponse(login())
        respond(session, 401) { session.saveLoginResponse(login("new_session")) }
        assertEquals("new_session", manager().getToken())
        assertFalse(session.sessionExpiredEvent.value)
    }

    @Test
    fun noTestSecretsInProcessLogcat() {
        val marker = UUID.randomUUID().toString()
        Log.i("SmartMenuQA", "start-$marker")
        val session = manager()
        session.saveLoginResponse(login())
        respond(session, 403)
        respond(session, 401)
        Log.i("SmartMenuQA", "end-$marker")
        val fd = instrumentation.uiAutomation.executeShellCommand("logcat -d --pid=" + Process.myPid())
        val logs = ParcelFileDescriptor.AutoCloseInputStream(fd).bufferedReader().use { it.readText() }
        assertTrue("Logcat window unavailable", logs.contains("start-$marker") && logs.contains("end-$marker"))
        assertFalse("Secret in Logcat", listOf(token, password, query).any { logs.contains(it) })
    }
}
