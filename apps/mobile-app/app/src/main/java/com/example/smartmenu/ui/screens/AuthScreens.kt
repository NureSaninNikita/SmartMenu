package com.example.smartmenu.ui.screens

import android.util.Patterns
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.input.PasswordVisualTransformation
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.data.repository.AuthRepository
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.GoogleSignInHelper
import com.example.smartmenu.network.GoogleSignInResult
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.launch

@Composable
fun LoginScreen(
    authRepository: AuthRepository,
    sessionExpiredNotice: Boolean,
    onConsumeExpiredNotice: () -> Unit,
    onLoginSuccess: (UserSession) -> Unit,
    onNavigateToRegister: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var formError by remember { mutableStateOf<String?>(null) }
    var isLoading by remember { mutableStateOf(false) }
    var isGoogleLoading by remember { mutableStateOf(false) }

    LaunchedEffect(sessionExpiredNotice) {
        if (sessionExpiredNotice) {
            formError = "Сесія завершилася або стала недійсною. Увійдіть повторно."
            onConsumeExpiredNotice()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = "АВТОРИЗАЦІЯ",
                style = MaterialTheme.typography.labelSmall
            )
            Text(
                text = "Вхід до SmartMenu",
                style = MaterialTheme.typography.headlineMedium
            )
            Text(
                text = "Увійдіть, щоб оцінювати страви, залишати відгуки, отримувати персональні рекомендації або керувати меню закладу.",
                style = MaterialTheme.typography.bodyMedium
            )
        }

        Surface(
            color = SmartMenuColors.Surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                if (!formError.isNullOrBlank()) {
                    Surface(
                        color = SmartMenuColors.ErrorContainer,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            horizontalArrangement = Arrangement.spacedBy(8.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.WarningAmber,
                                contentDescription = null,
                                tint = SmartMenuColors.Error,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = formError!!,
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 13.sp
                            )
                        }
                    }
                }

                SmartMenuTextField(
                    value = email,
                    onValueChange = { email = it; emailError = null; formError = null },
                    label = "Електронна пошта *",
                    placeholder = "name@example.com",
                    errorText = emailError,
                    enabled = !isLoading && !isGoogleLoading,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                )

                SmartMenuTextField(
                    value = password,
                    onValueChange = { password = it; passwordError = null; formError = null },
                    label = "Пароль *",
                    placeholder = "Введіть пароль",
                    errorText = passwordError,
                    enabled = !isLoading && !isGoogleLoading,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                    visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                    trailingIcon = {
                        IconButton(onClick = { passwordVisible = !passwordVisible }) {
                            Icon(
                                imageVector = if (passwordVisible) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                contentDescription = if (passwordVisible) "Сховати пароль" else "Показати пароль",
                                tint = SmartMenuColors.TextSecondary
                            )
                        }
                    }
                )

                AmberPrimaryButton(
                    text = if (isLoading) "Вхід..." else "Увійти",
                    isLoading = isLoading,
                    enabled = !isGoogleLoading,
                    onClick = {
                        var valid = true
                        if (email.isBlank() || !Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
                            emailError = "Вкажіть коректну адресу електронної пошти."
                            valid = false
                        }
                        if (password.isBlank()) {
                            passwordError = "Введіть пароль."
                            valid = false
                        }
                        if (!valid) return@AmberPrimaryButton

                        isLoading = true
                        formError = null
                        scope.launch {
                            when (val result = authRepository.login(email, password)) {
                                is RepoResult.Success -> {
                                    isLoading = false
                                    onShowToast(ToastMessage("Ласкаво просимо, ${result.data.firstName}!", ToastType.SUCCESS))
                                    onLoginSuccess(result.data)
                                }
                                is RepoResult.Failure -> {
                                    isLoading = false
                                    emailError = result.error.fieldErrors["email"]
                                    passwordError = result.error.fieldErrors["password"]
                                    formError = result.error.message
                                }
                            }
                        }
                    }
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    HorizontalDivider(modifier = Modifier.weight(1f), color = SmartMenuColors.Border)
                    Text("або", fontSize = 12.sp, color = SmartMenuColors.TextMuted)
                    HorizontalDivider(modifier = Modifier.weight(1f), color = SmartMenuColors.Border)
                }

                DarkSecondaryButton(
                    text = if (isGoogleLoading) "Авторизація через Google..." else "Увійти через Google",
                    enabled = !isLoading && !isGoogleLoading,
                    leadingIcon = Icons.Rounded.AccountCircle,
                    onClick = {
                        formError = null
                        if (!GoogleSignInHelper.isConfigured()) {
                            formError = "Google-вхід ще не активовано в конфігурації (потрібен SMARTMENU_GOOGLE_WEB_CLIENT_ID). Ви можете увійти за email і паролем."
                            return@DarkSecondaryButton
                        }
                        isGoogleLoading = true
                        scope.launch {
                            when (val googleResult = GoogleSignInHelper.requestIdToken(context)) {
                                is GoogleSignInResult.Success -> {
                                    when (val authRes = authRepository.loginWithGoogle(googleResult.idToken)) {
                                        is RepoResult.Success -> {
                                            isGoogleLoading = false
                                            onShowToast(ToastMessage("Вхід через Google виконано!", ToastType.SUCCESS))
                                            onLoginSuccess(authRes.data)
                                        }
                                        is RepoResult.Failure -> {
                                            isGoogleLoading = false
                                            formError = authRes.error.message
                                        }
                                    }
                                }
                                is GoogleSignInResult.Cancelled -> {
                                    isGoogleLoading = false
                                    onShowToast(ToastMessage("Вхід через Google скасовано.", ToastType.INFO))
                                }
                                is GoogleSignInResult.NotConfigured -> {
                                    isGoogleLoading = false
                                    formError = "Google-вхід ще не налаштовано. Увійдіть за паролем."
                                }
                                is GoogleSignInResult.Error -> {
                                    isGoogleLoading = false
                                    formError = googleResult.message
                                }
                            }
                        }
                    }
                )

                TextButton(
                    onClick = onNavigateToRegister,
                    enabled = !isLoading && !isGoogleLoading,
                    modifier = Modifier.align(Alignment.CenterHorizontally)
                ) {
                    Text(
                        text = "Немає акаунту? Зареєструватися",
                        color = SmartMenuColors.Amber,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 13.sp
                    )
                }
            }
        }
    }
}

@Composable
fun RegisterScreen(
    authRepository: AuthRepository,
    onAuthSuccess: (UserSession) -> Unit,
    onNavigateToLogin: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var firstName by remember { mutableStateOf("") }
    var lastName by remember { mutableStateOf("") }
    var email by remember { mutableStateOf("") }
    var password by remember { mutableStateOf("") }
    var confirmPassword by remember { mutableStateOf("") }
    var passwordVisible by remember { mutableStateOf(false) }

    var firstNameError by remember { mutableStateOf<String?>(null) }
    var lastNameError by remember { mutableStateOf<String?>(null) }
    var emailError by remember { mutableStateOf<String?>(null) }
    var passwordError by remember { mutableStateOf<String?>(null) }
    var confirmError by remember { mutableStateOf<String?>(null) }
    var formError by remember { mutableStateOf<String?>(null) }

    var isLoading by remember { mutableStateOf(false) }
    var registeredNeedsManualLogin by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(16.dp)
    ) {
        Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
            Text(
                text = "НОВИЙ АКАУНТ",
                style = MaterialTheme.typography.labelSmall
            )
            Text(
                text = "Реєстрація в SmartMenu",
                style = MaterialTheme.typography.headlineMedium
            )
            Text(
                text = "Створіть обліковий запис, щоб оцінювати страви, зберігати історію відгуків і отримувати персональні рекомендації.",
                style = MaterialTheme.typography.bodyMedium
            )
        }

        Surface(
            color = SmartMenuColors.Surface,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                if (registeredNeedsManualLogin) {
                    Surface(
                        color = SmartMenuColors.SuccessContainer,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.Success.copy(alpha = 0.5f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(16.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Text(
                                text = "Обліковий запис успішно створено!",
                                color = SmartMenuColors.Success,
                                fontWeight = FontWeight.Bold,
                                fontSize = 15.sp
                            )
                            Text(
                                text = "Автоматичний вхід не вдалося завершити через мережевий збій. Перейдіть на екран входу, щоб авторизуватися.",
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 13.sp
                            )
                            AmberPrimaryButton(
                                text = "Перейти до входу",
                                onClick = onNavigateToLogin
                            )
                        }
                    }
                } else {
                    if (!formError.isNullOrBlank()) {
                        Surface(
                            color = SmartMenuColors.ErrorContainer,
                            shape = RoundedCornerShape(12.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = formError!!,
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 13.sp,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }

                    SmartMenuTextField(
                        value = firstName,
                        onValueChange = { firstName = it; firstNameError = null; formError = null },
                        label = "Ім'я *",
                        placeholder = "Наприклад, Денис",
                        errorText = firstNameError,
                        maxChars = 100,
                        enabled = !isLoading
                    )

                    SmartMenuTextField(
                        value = lastName,
                        onValueChange = { lastName = it; lastNameError = null; formError = null },
                        label = "Прізвище *",
                        placeholder = "Наприклад, Ковалевський",
                        errorText = lastNameError,
                        maxChars = 100,
                        enabled = !isLoading
                    )

                    SmartMenuTextField(
                        value = email,
                        onValueChange = { email = it; emailError = null; formError = null },
                        label = "Електронна пошта *",
                        placeholder = "name@example.com",
                        errorText = emailError,
                        maxChars = 320,
                        enabled = !isLoading,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Email)
                    )

                    SmartMenuTextField(
                        value = password,
                        onValueChange = { password = it; passwordError = null; formError = null },
                        label = "Пароль (від 8 символів) *",
                        placeholder = "Мінімум 8 символів",
                        errorText = passwordError,
                        maxChars = 128,
                        enabled = !isLoading,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation(),
                        trailingIcon = {
                            IconButton(onClick = { passwordVisible = !passwordVisible }) {
                                Icon(
                                    imageVector = if (passwordVisible) Icons.Rounded.VisibilityOff else Icons.Rounded.Visibility,
                                    contentDescription = null,
                                    tint = SmartMenuColors.TextSecondary
                                )
                            }
                        }
                    )

                    SmartMenuTextField(
                        value = confirmPassword,
                        onValueChange = { confirmPassword = it; confirmError = null },
                        label = "Підтвердження пароля *",
                        placeholder = "Повторіть пароль",
                        errorText = confirmError,
                        maxChars = 128,
                        enabled = !isLoading,
                        keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Password),
                        visualTransformation = if (passwordVisible) VisualTransformation.None else PasswordVisualTransformation()
                    )

                    AmberPrimaryButton(
                        text = if (isLoading) "Реєстрація..." else "Зареєструватися",
                        isLoading = isLoading,
                        onClick = {
                            var valid = true
                            if (firstName.isBlank()) {
                                firstNameError = "Вкажіть ім'я."
                                valid = false
                            }
                            if (lastName.isBlank()) {
                                lastNameError = "Вкажіть прізвище."
                                valid = false
                            }
                            if (email.isBlank() || !Patterns.EMAIL_ADDRESS.matcher(email.trim()).matches()) {
                                emailError = "Неправильний формат email."
                                valid = false
                            }
                            if (password.length < 8) {
                                passwordError = "Пароль повинен містити щонайменше 8 символів."
                                valid = false
                            }
                            if (confirmPassword != password) {
                                confirmError = "Паролі не збігаються."
                                valid = false
                            }
                            if (!valid) return@AmberPrimaryButton

                            isLoading = true
                            formError = null
                            scope.launch {
                                when (val result = authRepository.registerAndLogin(firstName, lastName, email, password)) {
                                    is RepoResult.Success -> {
                                        isLoading = false
                                        val (session, autoLoggedIn) = result.data
                                        if (autoLoggedIn && session != null) {
                                            onShowToast(ToastMessage("Реєстрація успішна! Ви увійшли в акаунт.", ToastType.SUCCESS))
                                            onAuthSuccess(session)
                                        } else {
                                            onShowToast(ToastMessage("Обліковий запис створено!", ToastType.SUCCESS))
                                            registeredNeedsManualLogin = true
                                        }
                                    }
                                    is RepoResult.Failure -> {
                                        isLoading = false
                                        firstNameError = result.error.fieldErrors["firstname"]
                                        lastNameError = result.error.fieldErrors["lastname"]
                                        emailError = result.error.fieldErrors["email"]
                                        passwordError = result.error.fieldErrors["password"]
                                        formError = result.error.message
                                    }
                                }
                            }
                        }
                    )

                    TextButton(
                        onClick = onNavigateToLogin,
                        enabled = !isLoading,
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                    ) {
                        Text(
                            text = "Вже маєте акаунт? Увійти",
                            color = SmartMenuColors.Amber,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }
    }
}