package com.example.smartmenu.ui.theme

import android.app.Activity
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.darkColorScheme
import androidx.compose.runtime.Composable
import androidx.compose.runtime.SideEffect
import androidx.compose.ui.graphics.toArgb
import androidx.compose.ui.platform.LocalView
import androidx.core.view.WindowCompat

private val SmartMenuDarkColorScheme = darkColorScheme(
    primary = SmartMenuColors.Amber,
    onPrimary = SmartMenuColors.OnAmber,
    primaryContainer = SmartMenuColors.AmberContainer,
    onPrimaryContainer = SmartMenuColors.Amber,
    secondary = SmartMenuColors.SurfaceElevated,
    onSecondary = SmartMenuColors.TextPrimary,
    background = SmartMenuColors.Background,
    onBackground = SmartMenuColors.TextPrimary,
    surface = SmartMenuColors.Surface,
    onSurface = SmartMenuColors.TextPrimary,
    surfaceVariant = SmartMenuColors.SurfaceCard,
    onSurfaceVariant = SmartMenuColors.TextSecondary,
    outline = SmartMenuColors.Border,
    outlineVariant = SmartMenuColors.BorderSubtle,
    error = SmartMenuColors.Error,
    onError = SmartMenuColors.TextPrimary,
    errorContainer = SmartMenuColors.ErrorContainer,
    onErrorContainer = SmartMenuColors.Error
)

@Composable
fun SmartMenuTheme(
    content: @Composable () -> Unit
) {
    val view = LocalView.current
    if (!view.isInEditMode) {
        SideEffect {
            val window = (view.context as? Activity)?.window ?: return@SideEffect
            @Suppress("DEPRECATION")
            window.statusBarColor = SmartMenuColors.Background.toArgb()
            @Suppress("DEPRECATION")
            window.navigationBarColor = SmartMenuColors.Background.toArgb()
            WindowCompat.getInsetsController(window, view).apply {
                isAppearanceLightStatusBars = false
                isAppearanceLightNavigationBars = false
            }
        }
    }

    MaterialTheme(
        colorScheme = SmartMenuDarkColorScheme,
        typography = Typography,
        content = content
    )
}