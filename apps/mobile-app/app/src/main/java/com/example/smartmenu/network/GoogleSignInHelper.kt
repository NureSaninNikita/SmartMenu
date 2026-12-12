package com.example.smartmenu.network

import android.app.Activity
import android.content.Context
import android.content.ContextWrapper
import android.util.Log
import androidx.credentials.CredentialManager
import androidx.credentials.CustomCredential
import androidx.credentials.GetCredentialRequest
import androidx.credentials.exceptions.GetCredentialCancellationException
import androidx.credentials.exceptions.GetCredentialException
import androidx.credentials.exceptions.NoCredentialException
import com.example.smartmenu.BuildConfig
import com.google.android.libraries.identity.googleid.GetSignInWithGoogleOption
import com.google.android.libraries.identity.googleid.GoogleIdTokenCredential
import com.google.android.libraries.identity.googleid.GoogleIdTokenParsingException

sealed interface GoogleSignInResult {
    data class Success(val idToken: String) : GoogleSignInResult
    data object Cancelled : GoogleSignInResult
    data object NotConfigured : GoogleSignInResult
    data class Error(val message: String) : GoogleSignInResult
}

object GoogleSignInHelper {

    private const val TAG = "GoogleSignInHelper"

    fun isConfigured(): Boolean = BuildConfig.GOOGLE_WEB_CLIENT_ID.isNotBlank()

    suspend fun requestIdToken(context: Context): GoogleSignInResult {
        val webClientId = BuildConfig.GOOGLE_WEB_CLIENT_ID.trim()
        if (webClientId.isEmpty()) {
            return GoogleSignInResult.NotConfigured
        }

        val activityContext = context.findActivity()
        val credentialManager = CredentialManager.create(activityContext)
        val signInWithGoogleOption = GetSignInWithGoogleOption.Builder(
            serverClientId = webClientId
        ).build()

        val request = GetCredentialRequest.Builder()
            .addCredentialOption(signInWithGoogleOption)
            .build()

        return try {
            val response = credentialManager.getCredential(
                context = activityContext,
                request = request
            )
            val credential = response.credential
            if (credential is CustomCredential &&
                credential.type == GoogleIdTokenCredential.TYPE_GOOGLE_ID_TOKEN_CREDENTIAL
            ) {
                val googleCredential = GoogleIdTokenCredential.createFrom(credential.data)
                if (googleCredential.idToken.isBlank()) {
                    GoogleSignInResult.Error("Не вдалося отримати токен Google. Спробуйте увійти за паролем.")
                } else {
                    GoogleSignInResult.Success(googleCredential.idToken)
                }
            } else {
                GoogleSignInResult.Error("Отримано непідтримуваний формат облікових даних Google.")
            }
        } catch (e: GetCredentialCancellationException) {
            val details = e.errorMessage?.toString().orEmpty()
            Log.w(TAG, "GetCredentialCancellationException: $details", e)
            if (details.contains("28444", ignoreCase = true) ||
                details.contains("Developer console", ignoreCase = true) ||
                details.contains("not set up", ignoreCase = true)
            ) {
                GoogleSignInResult.Error(
                    "Помилка налаштування Google OAuth (28444): перевірте Android Client ID (SHA-1 для com.example.smartmenu) та Web Client ID у Google Cloud Console."
                )
            } else {
                GoogleSignInResult.Cancelled
            }
        } catch (e: NoCredentialException) {
            Log.w(TAG, "NoCredentialException: ${e.errorMessage}", e)
            GoogleSignInResult.Error(
                "Не знайдено доступних облікових даних Google. Перевірте акаунт у налаштуваннях Android та SHA-1 в Google Cloud, або увійдіть за паролем."
            )
        } catch (e: GoogleIdTokenParsingException) {
            Log.w(TAG, "GoogleIdTokenParsingException", e)
            GoogleSignInResult.Error("Помилка обробки токена Google. Спробуйте ще раз.")
        } catch (e: GetCredentialException) {
            Log.w(TAG, "GetCredentialException (${e.type}): ${e.errorMessage}", e)
            GoogleSignInResult.Error(
                e.errorMessage?.toString()?.takeIf { it.isNotBlank() }
                    ?: "Сервіс Google-авторизації тимчасово недоступний. Ви можете увійти за паролем."
            )
        } catch (e: Exception) {
            Log.e(TAG, "Unexpected Google Sign-In failure", e)
            GoogleSignInResult.Error("Не вдалося виконати вхід через Google. Спробуйте пізніше або скористайтеся паролем.")
        }
    }

    private fun Context.findActivity(): Context {
        var current: Context = this
        while (current is ContextWrapper) {
            if (current is Activity) return current
            current = current.baseContext
        }
        return this
    }
}