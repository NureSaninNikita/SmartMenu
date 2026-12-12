package com.example.smartmenu.ui.components

import androidx.compose.animation.AnimatedVisibility
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.ArrowBack
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.text.SpanStyle
import androidx.compose.ui.text.buildAnnotatedString
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.VisualTransformation
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.text.withStyle
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.network.SessionManager
import com.example.smartmenu.ui.theme.SmartMenuColors
import java.text.DecimalFormat
import java.text.DecimalFormatSymbols
import java.text.SimpleDateFormat
import java.util.Date
import java.util.Locale

enum class ToastType { SUCCESS, ERROR, INFO }

data class ToastMessage(
    val text: String,
    val type: ToastType = ToastType.SUCCESS,
    val id: Long = System.currentTimeMillis()
)

object Formatters {
    private val priceFormat = DecimalFormat("#,##0.##", DecimalFormatSymbols(Locale("uk", "UA")))

    fun formatPrice(price: Double): String = "${priceFormat.format(price)} ₴"

    fun formatDecimal(value: Double): String {
        return if (value % 1.0 == 0.0) value.toInt().toString()
        else String.format(Locale.US, "%.1f", value)
    }

    fun formatIsoDate(isoDate: String?): String {
        val millis = SessionManager.parseIsoUtcMillis(isoDate) ?: return ""
        val sdf = SimpleDateFormat("dd.MM.yyyy, HH:mm", Locale("uk", "UA"))
        return sdf.format(Date(millis))
    }
}

// ==========================================
// ШАПКА ЗАСТОСУНКУ (ЗГІДНО З ПРОТОТИПОМ)
// ==========================================
@Composable
fun SmartMenuBrandHeader(
    subtitle: String?,
    currentSession: UserSession?,
    onLogoClick: () -> Unit,
    onActionClick: () -> Unit,
    actionIcon: ImageVector? = null,
    actionContentDescription: String = "Профіль",
    showBack: Boolean = false,
    onBack: (() -> Unit)? = null
) {
    Surface(
        color = SmartMenuColors.Surface,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.statusBarsPadding()) {
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 16.dp, vertical = 12.dp),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    if (showBack && onBack != null) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(SmartMenuColors.SurfaceCard)
                                .border(1.dp, SmartMenuColors.Border, RoundedCornerShape(12.dp))
                                .clickable { onBack() },
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.AutoMirrored.Rounded.ArrowBack,
                                contentDescription = "Назад",
                                tint = SmartMenuColors.TextPrimary,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }

                    Column(
                        modifier = Modifier.clickable { onLogoClick() }
                    ) {
                        Text(
                            text = buildAnnotatedString {
                                withStyle(SpanStyle(color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.Bold)) {
                                    append("Smart")
                                }
                                withStyle(SpanStyle(color = SmartMenuColors.Amber, fontWeight = FontWeight.Bold)) {
                                    append("Menu")
                                }
                            },
                            fontSize = 20.sp,
                            maxLines = 1
                        )
                        if (!subtitle.isNullOrBlank()) {
                            Text(
                                text = subtitle,
                                fontSize = 11.sp,
                                color = SmartMenuColors.TextSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                }

                val resolvedIcon = actionIcon ?: when {
                    currentSession?.isRestaurantAdmin == true -> Icons.Rounded.VerifiedUser
                    currentSession != null -> Icons.Rounded.Person
                    else -> Icons.Rounded.Login
                }

                Box(
                    modifier = Modifier
                        .size(40.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(
                            if (currentSession != null) SmartMenuColors.AmberContainer
                            else SmartMenuColors.SurfaceCard
                        )
                        .border(
                            1.dp,
                            if (currentSession != null) SmartMenuColors.Amber.copy(alpha = 0.45f)
                            else SmartMenuColors.Border,
                            RoundedCornerShape(12.dp)
                        )
                        .clickable { onActionClick() },
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = resolvedIcon,
                        contentDescription = actionContentDescription,
                        tint = if (currentSession != null) SmartMenuColors.Amber else SmartMenuColors.TextPrimary,
                        modifier = Modifier.size(20.dp)
                    )
                }
            }
            HorizontalDivider(color = SmartMenuColors.BorderSubtle, thickness = 1.dp)
        }
    }
}

// ==========================================
// НИЖНЯ НАВІГАЦІЙНА ПАНЕЛЬ
// ==========================================
data class BottomNavDestination(
    val route: String,
    val label: String,
    val icon: ImageVector
)

@Composable
fun SmartMenuBottomBar(
    currentRoute: String?,
    currentSession: UserSession?,
    onNavigate: (String) -> Unit
) {
    val destinations = buildList {
        add(BottomNavDestination("home", "Головна", Icons.Rounded.Home))
        add(BottomNavDestination("restaurants", "Заклади", Icons.Rounded.Restaurant))
        if (currentSession?.isRestaurantAdmin == true) {
            add(BottomNavDestination("admin", "Адмін", Icons.Rounded.AdminPanelSettings))
        }
        add(
            BottomNavDestination(
                route = if (currentSession != null) "profile" else "login",
                label = if (currentSession != null) "Профіль" else "Увійти",
                icon = if (currentSession != null) Icons.Rounded.Person else Icons.Rounded.Login
            )
        )
    }

    Surface(
        color = SmartMenuColors.Surface,
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(modifier = Modifier.navigationBarsPadding()) {
            HorizontalDivider(color = SmartMenuColors.BorderSubtle, thickness = 1.dp)
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 8.dp, vertical = 6.dp),
                horizontalArrangement = Arrangement.SpaceAround,
                verticalAlignment = Alignment.CenterVertically
            ) {
                destinations.forEach { dest ->
                    val selected = currentRoute == dest.route
                    Column(
                        modifier = Modifier
                            .weight(1f)
                            .clip(RoundedCornerShape(12.dp))
                            .clickable { onNavigate(dest.route) }
                            .padding(vertical = 6.dp),
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(3.dp)
                    ) {
                        Icon(
                            imageVector = dest.icon,
                            contentDescription = dest.label,
                            tint = if (selected) SmartMenuColors.Amber else SmartMenuColors.TextSecondary,
                            modifier = Modifier.size(22.dp)
                        )
                        Text(
                            text = dest.label,
                            fontSize = 11.sp,
                            fontWeight = if (selected) FontWeight.SemiBold else FontWeight.Normal,
                            color = if (selected) SmartMenuColors.Amber else SmartMenuColors.TextSecondary,
                            maxLines = 1
                        )
                    }
                }
            }
        }
    }
}

// ==========================================
// СЕГМЕНТОВАНИЙ ПЕРЕМИКАЧ З ПРОТОТИПІВ
// ==========================================
@Composable
fun SegmentedBar(
    items: List<String>,
    selectedIndex: Int,
    onSelect: (Int) -> Unit,
    modifier: Modifier = Modifier
) {
    Surface(
        color = SmartMenuColors.Surface,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(4.dp),
            horizontalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            items.forEachIndexed { index, title ->
                val isSelected = index == selectedIndex
                Box(
                    modifier = Modifier
                        .weight(1f)
                        .clip(RoundedCornerShape(10.dp))
                        .background(if (isSelected) SmartMenuColors.Amber else Color.Transparent)
                        .clickable { onSelect(index) }
                        .padding(vertical = 10.dp, horizontal = 6.dp),
                    contentAlignment = Alignment.Center
                ) {
                    Text(
                        text = title,
                        fontSize = 12.sp,
                        fontWeight = if (isSelected) FontWeight.Bold else FontWeight.Medium,
                        color = if (isSelected) SmartMenuColors.OnAmber else SmartMenuColors.TextSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }
        }
    }
}

// ==========================================
// КНОПКИ ТА ПОЛЯ ВВЕДЕННЯ
// ==========================================
@Composable
fun AmberPrimaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    isLoading: Boolean = false,
    leadingIcon: ImageVector? = null
) {
    Button(
        onClick = onClick,
        enabled = enabled && !isLoading,
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = SmartMenuColors.Amber,
            contentColor = SmartMenuColors.OnAmber,
            disabledContainerColor = SmartMenuColors.Amber.copy(alpha = 0.4f),
            disabledContentColor = SmartMenuColors.OnAmber.copy(alpha = 0.7f)
        ),
        contentPadding = PaddingValues(vertical = 14.dp, horizontal = 18.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        if (isLoading) {
            CircularProgressIndicator(
                modifier = Modifier.size(18.dp),
                color = SmartMenuColors.OnAmber,
                strokeWidth = 2.dp
            )
            Spacer(Modifier.width(10.dp))
        } else if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            fontWeight = FontWeight.Bold,
            fontSize = 14.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun DarkSecondaryButton(
    text: String,
    onClick: () -> Unit,
    modifier: Modifier = Modifier,
    enabled: Boolean = true,
    leadingIcon: ImageVector? = null,
    textColor: Color = SmartMenuColors.TextPrimary
) {
    Button(
        onClick = onClick,
        enabled = enabled,
        shape = RoundedCornerShape(14.dp),
        colors = ButtonDefaults.buttonColors(
            containerColor = SmartMenuColors.SurfaceElevated,
            contentColor = textColor,
            disabledContainerColor = SmartMenuColors.SurfaceCard,
            disabledContentColor = SmartMenuColors.TextMuted
        ),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        contentPadding = PaddingValues(vertical = 13.dp, horizontal = 16.dp),
        modifier = modifier.fillMaxWidth()
    ) {
        if (leadingIcon != null) {
            Icon(
                imageVector = leadingIcon,
                contentDescription = null,
                modifier = Modifier.size(18.dp)
            )
            Spacer(Modifier.width(8.dp))
        }
        Text(
            text = text,
            fontWeight = FontWeight.SemiBold,
            fontSize = 14.sp,
            maxLines = 1,
            overflow = TextOverflow.Ellipsis
        )
    }
}

@Composable
fun SmartMenuTextField(
    value: String,
    onValueChange: (String) -> Unit,
    label: String,
    modifier: Modifier = Modifier,
    placeholder: String = "",
    errorText: String? = null,
    singleLine: Boolean = true,
    minLines: Int = 1,
    maxChars: Int? = null,
    keyboardOptions: KeyboardOptions = KeyboardOptions.Default,
    visualTransformation: VisualTransformation = VisualTransformation.None,
    trailingIcon: @Composable (() -> Unit)? = null,
    enabled: Boolean = true
) {
    Column(modifier = modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(6.dp)) {
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Text(
                text = label,
                fontSize = 12.sp,
                fontWeight = FontWeight.Medium,
                color = SmartMenuColors.TextSecondary
            )
            if (maxChars != null) {
                Text(
                    text = "${value.length}/$maxChars",
                    fontSize = 11.sp,
                    color = SmartMenuColors.TextMuted
                )
            }
        }
        OutlinedTextField(
            value = value,
            onValueChange = { next ->
                if (maxChars == null || next.length <= maxChars) {
                    onValueChange(next)
                }
            },
            placeholder = {
                if (placeholder.isNotEmpty()) {
                    Text(placeholder, color = SmartMenuColors.TextMuted, fontSize = 14.sp)
                }
            },
            isError = errorText != null,
            singleLine = singleLine,
            minLines = minLines,
            enabled = enabled,
            keyboardOptions = keyboardOptions,
            visualTransformation = visualTransformation,
            trailingIcon = trailingIcon,
            shape = RoundedCornerShape(12.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedBorderColor = SmartMenuColors.Amber,
                unfocusedBorderColor = SmartMenuColors.Border,
                errorBorderColor = SmartMenuColors.Error,
                focusedContainerColor = SmartMenuColors.SurfaceCard,
                unfocusedContainerColor = SmartMenuColors.SurfaceCard,
                disabledContainerColor = SmartMenuColors.Surface,
                errorContainerColor = SmartMenuColors.SurfaceCard,
                focusedTextColor = SmartMenuColors.TextPrimary,
                unfocusedTextColor = SmartMenuColors.TextPrimary,
                cursorColor = SmartMenuColors.Amber
            ),
            modifier = Modifier.fillMaxWidth()
        )
        if (!errorText.isNullOrBlank()) {
            Text(
                text = errorText,
                color = SmartMenuColors.Error,
                fontSize = 12.sp
            )
        }
    }
}

// ==========================================
// ІНДИКАТОР ВІДСУТНОСТІ МЕРЕЖІ ТА ТОСТИ
// ==========================================
@Composable
fun OfflineBanner(isOnline: Boolean) {
    AnimatedVisibility(visible = !isOnline) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .background(SmartMenuColors.ErrorContainer)
                .border(1.dp, SmartMenuColors.ErrorBorder)
                .padding(horizontal = 16.dp, vertical = 8.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Icon(
                imageVector = Icons.Rounded.WifiOff,
                contentDescription = null,
                tint = SmartMenuColors.Error,
                modifier = Modifier.size(16.dp)
            )
            Text(
                text = "Немає підключення до інтернету. Дані оновляться автоматично після відновлення мережі.",
                color = SmartMenuColors.TextPrimary,
                fontSize = 12.sp
            )
        }
    }
}

@Composable
fun PrototypeToastBanner(
    toast: ToastMessage,
    onDismiss: () -> Unit,
    modifier: Modifier = Modifier
) {
    val bgColor = when (toast.type) {
        ToastType.SUCCESS -> SmartMenuColors.Amber
        ToastType.ERROR -> SmartMenuColors.Error
        ToastType.INFO -> SmartMenuColors.SurfaceElevated
    }
    val contentColor = when (toast.type) {
        ToastType.SUCCESS -> SmartMenuColors.OnAmber
        ToastType.ERROR -> Color.White
        ToastType.INFO -> SmartMenuColors.TextPrimary
    }
    val icon = when (toast.type) {
        ToastType.SUCCESS -> Icons.Rounded.Check
        ToastType.ERROR -> Icons.Rounded.WarningAmber
        ToastType.INFO -> Icons.Rounded.Info
    }

    Surface(
        color = bgColor,
        shape = RoundedCornerShape(14.dp),
        shadowElevation = 8.dp,
        modifier = modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp, vertical = 10.dp)
            .clickable { onDismiss() }
    ) {
        Row(
            modifier = Modifier.padding(horizontal = 16.dp, vertical = 14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Icon(
                imageVector = icon,
                contentDescription = null,
                tint = contentColor,
                modifier = Modifier.size(20.dp)
            )
            Text(
                text = toast.text,
                color = contentColor,
                fontSize = 13.sp,
                fontWeight = FontWeight.SemiBold,
                modifier = Modifier.weight(1f)
            )
        }
    }
}

// ==========================================
// СТАНИ ЗАВАНТАЖЕННЯ, ПОМИЛОК, ПОРОЖНЬОГО СПИСКУ, 403
// ==========================================
@Composable
fun LoadingStateView(
    message: String = "Завантаження...",
    modifier: Modifier = Modifier
) {
    Column(
        modifier = modifier
            .fillMaxWidth()
            .padding(32.dp),
        horizontalAlignment = Alignment.CenterHorizontally,
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        CircularProgressIndicator(
            color = SmartMenuColors.Amber,
            strokeWidth = 3.dp
        )
        Text(
            text = message,
            color = SmartMenuColors.TextSecondary,
            fontSize = 13.sp
        )
    }
}

@Composable
fun ErrorStateCard(
    message: String,
    onRetry: (() -> Unit)? = null,
    retryLabel: String = "Спробувати ще раз",
    modifier: Modifier = Modifier
) {
    Surface(
        color = SmartMenuColors.ErrorContainer,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(18.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp),
            horizontalAlignment = Alignment.CenterHorizontally
        ) {
            Icon(
                imageVector = Icons.Rounded.ErrorOutline,
                contentDescription = null,
                tint = SmartMenuColors.Error,
                modifier = Modifier.size(28.dp)
            )
            Text(
                text = message,
                color = SmartMenuColors.TextPrimary,
                fontSize = 14.sp,
                textAlign = TextAlign.Center
            )
            if (onRetry != null) {
                AmberPrimaryButton(
                    text = retryLabel,
                    onClick = onRetry,
                    leadingIcon = Icons.Rounded.Refresh
                )
            }
        }
    }
}

@Composable
fun EmptyStateCard(
    title: String,
    subtitle: String,
    icon: ImageVector = Icons.Rounded.SearchOff,
    actionLabel: String? = null,
    onAction: (() -> Unit)? = null,
    modifier: Modifier = Modifier
) {
    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(24.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(48.dp)
                    .clip(CircleShape)
                    .background(SmartMenuColors.SurfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = SmartMenuColors.Amber,
                    modifier = Modifier.size(24.dp)
                )
            }
            Text(
                text = title,
                color = SmartMenuColors.TextPrimary,
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp,
                textAlign = TextAlign.Center
            )
            Text(
                text = subtitle,
                color = SmartMenuColors.TextSecondary,
                fontSize = 13.sp,
                textAlign = TextAlign.Center
            )
            if (actionLabel != null && onAction != null) {
                Spacer(Modifier.height(4.dp))
                AmberPrimaryButton(text = actionLabel, onClick = onAction)
            }
        }
    }
}

/**
 * Екран 403 відповідно до прототипу дизайну (Знімок 155623)
 */
@Composable
fun AccessDeniedScreen(
    title: String = "Доступ заборонено",
    description: String = "Керувати меню та категоріями може лише адміністратор цього закладу.",
    primaryActionLabel: String = "Увійти як адмін закладу",
    onPrimaryAction: () -> Unit,
    secondaryActionLabel: String? = "На головну",
    onSecondaryAction: (() -> Unit)? = null
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
            .padding(20.dp),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            modifier = Modifier.fillMaxWidth()
        ) {
            Text(
                text = "403",
                fontSize = 76.sp,
                fontWeight = FontWeight.ExtraBold,
                color = SmartMenuColors.SurfaceElevated,
                letterSpacing = 4.sp
            )
            Surface(
                color = SmartMenuColors.ErrorContainer,
                shape = RoundedCornerShape(20.dp),
                border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(24.dp),
                    horizontalAlignment = Alignment.CenterHorizontally,
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Box(
                        modifier = Modifier
                            .size(48.dp)
                            .clip(RoundedCornerShape(14.dp))
                            .background(SmartMenuColors.Error.copy(alpha = 0.16f)),
                        contentAlignment = Alignment.Center
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.WarningAmber,
                            contentDescription = null,
                            tint = SmartMenuColors.Error,
                            modifier = Modifier.size(26.dp)
                        )
                    }
                    Text(
                        text = "НЕДОСТАТНЬО ПРАВ",
                        fontSize = 11.sp,
                        fontWeight = FontWeight.Bold,
                        letterSpacing = 1.2.sp,
                        color = SmartMenuColors.Error
                    )
                    Text(
                        text = title,
                        fontSize = 22.sp,
                        fontWeight = FontWeight.Bold,
                        color = SmartMenuColors.TextPrimary,
                        textAlign = TextAlign.Center
                    )
                    Text(
                        text = description,
                        fontSize = 13.sp,
                        color = SmartMenuColors.TextSecondary,
                        textAlign = TextAlign.Center
                    )
                    Spacer(Modifier.height(6.dp))
                    AmberPrimaryButton(
                        text = primaryActionLabel,
                        onClick = onPrimaryAction
                    )
                    if (secondaryActionLabel != null && onSecondaryAction != null) {
                        DarkSecondaryButton(
                            text = secondaryActionLabel,
                            onClick = onSecondaryAction
                        )
                    }
                }
            }
        }
    }
}