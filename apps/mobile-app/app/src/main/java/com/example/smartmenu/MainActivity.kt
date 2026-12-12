package com.example.smartmenu

import android.content.Intent
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.activity.enableEdgeToEdge
import androidx.compose.animation.AnimatedVisibility
import androidx.compose.animation.fadeIn
import androidx.compose.animation.fadeOut
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.*
import androidx.compose.material3.Scaffold
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.navigation.NavType
import androidx.navigation.compose.NavHost
import androidx.navigation.compose.composable
import androidx.navigation.compose.currentBackStackEntryAsState
import androidx.navigation.compose.rememberNavController
import androidx.navigation.navArgument
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.network.DeepLinkParser
import com.example.smartmenu.network.QrMenuTarget
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.screens.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import com.example.smartmenu.ui.theme.SmartMenuTheme
import kotlinx.coroutines.delay
import kotlinx.coroutines.flow.MutableStateFlow
import com.example.smartmenu.ui.screens.HomeScreen
import com.example.smartmenu.ui.screens.RestaurantsScreen
import com.example.smartmenu.ui.screens.MenuSearchScreen
import com.example.smartmenu.ui.screens.DishDetailsScreen

class MainActivity : ComponentActivity() {

    private lateinit var container: AppContainer
    private val pendingDeepLink = MutableStateFlow<QrMenuTarget?>(null)

    override fun onCreate(savedInstanceState: Bundle?) {
        super.onCreate(savedInstanceState)
        enableEdgeToEdge()

        container = AppContainer(applicationContext)
        container.networkMonitor.start()
        handleIncomingIntent(intent)

        setContent {
            SmartMenuTheme {
                SmartMenuAppRoot(
                    container = container,
                    pendingDeepLinkFlow = pendingDeepLink,
                    onConsumeDeepLink = { pendingDeepLink.value = null }
                )
            }
        }
    }

    override fun onNewIntent(intent: Intent) {
        super.onNewIntent(intent)
        setIntent(intent)
        handleIncomingIntent(intent)
    }

    override fun onDestroy() {
        container.networkMonitor.stop()
        super.onDestroy()
    }

    private fun handleIncomingIntent(intent: Intent?) {
        val target = DeepLinkParser.parseUri(intent?.data)
        if (target != null) {
            pendingDeepLink.value = target
        }
    }
}

@Composable
private fun SmartMenuAppRoot(
    container: AppContainer,
    pendingDeepLinkFlow: MutableStateFlow<QrMenuTarget?>,
    onConsumeDeepLink: () -> Unit
) {
    val navController = rememberNavController()
    val currentSession by container.sessionManager.sessionFlow.collectAsState()
    val sessionExpired by container.sessionManager.sessionExpiredEvent.collectAsState()
    val isOnline by container.networkMonitor.isOnline.collectAsState()
    val deepLinkTarget by pendingDeepLinkFlow.collectAsState()

    var activeToast by remember { mutableStateOf<ToastMessage?>(null) }

    val showToast: (ToastMessage) -> Unit = remember {
        { message -> activeToast = message }
    }

    // Автоматичне приховування тосту
    LaunchedEffect(activeToast?.id) {
        if (activeToast != null) {
            delay(3200)
            activeToast = null
        }
    }

    // Синхронізація профілю/ролі з Backend при старті, якщо є активна сесія
    LaunchedEffect(Unit) {
        if (container.sessionManager.getActiveSession() != null) {
            container.authRepository.refreshCurrentUser()
        }
    }

    // Реакція на протермінований/відхилений токен (401)
    LaunchedEffect(sessionExpired) {
        if (sessionExpired) {
            showToast(ToastMessage("Сесія завершилася. Увійдіть повторно.", ToastType.ERROR))
            navController.navigate("login") {
                launchSingleTop = true
            }
        }
    }

    // Обробка вхідного QR / App Link без вимоги авторизації (FR-3, 4.12)
    LaunchedEffect(deepLinkTarget) {
        val target = deepLinkTarget ?: return@LaunchedEffect
        onConsumeDeepLink()
        when {
            target.dishId != null && target.dishId > 0 -> {
                navController.navigate("dish/${target.dishId}") { launchSingleTop = true }
            }
            target.restaurantId > 0 -> {
                val encodedTable = target.tableNumber?.let { android.net.Uri.encode(it) } ?: ""
                navController.navigate("menu/${target.restaurantId}?table=$encodedTable") {
                    launchSingleTop = true
                }
            }
        }
    }

    val backStackEntry by navController.currentBackStackEntryAsState()
    val currentRoute = backStackEntry?.destination?.route

    val showBottomBar = currentRoute in setOf("home", "restaurants", "profile", "login", "register", "admin")
    val canNavigateBack = currentRoute != null &&
            currentRoute !in setOf("home", "restaurants", "profile", "login", "admin")

    val headerSubtitle = when {
        currentSession?.isRestaurantAdmin == true -> "${currentSession!!.fullName} • Адмін закладу"
        currentSession != null -> currentSession!!.fullName
        else -> "Цифрове меню та рекомендації"
    }

    fun navigateTopLevel(route: String) {
        navController.navigate(route) {
            popUpTo("home") { saveState = true }
            launchSingleTop = true
            restoreState = true
        }
    }

    fun onPostAuthNavigate(session: UserSession) {
        val target = if (session.isRestaurantAdmin) "admin" else "home"
        navController.navigate(target) {
            popUpTo("home") { inclusive = (target == "home") }
            launchSingleTop = true
        }
    }

    Scaffold(
        containerColor = SmartMenuColors.Background,
        topBar = {
            Column {
                SmartMenuBrandHeader(
                    subtitle = headerSubtitle,
                    currentSession = currentSession,
                    showBack = canNavigateBack,
                    onBack = { navController.popBackStack() },
                    onLogoClick = { navigateTopLevel("home") },
                    onActionClick = {
                        when {
                            currentSession?.isRestaurantAdmin == true && currentRoute != "admin" ->
                                navigateTopLevel("admin")
                            currentSession != null -> navigateTopLevel("profile")
                            else -> navigateTopLevel("login")
                        }
                    }
                )
                OfflineBanner(isOnline = isOnline)
            }
        },
        bottomBar = {
            if (showBottomBar) {
                SmartMenuBottomBar(
                    currentRoute = currentRoute,
                    currentSession = currentSession,
                    onNavigate = { route -> navigateTopLevel(route) }
                )
            }
        }
    ) { innerPadding ->
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SmartMenuColors.Background)
                .padding(innerPadding)
        ) {
            NavHost(
                navController = navController,
                startDestination = "home",
                modifier = Modifier.fillMaxSize()
            ) {
                composable("home") {
                    HomeScreen(
                        container = container,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenRestaurants = { navigateTopLevel("restaurants") },
                        onOpenRestaurantMenu = { restId, table ->
                            val encodedTable = table?.let { android.net.Uri.encode(it) } ?: ""
                            navController.navigate("menu/$restId?table=$encodedTable")
                        },
                        onOpenDishDetails = { dishId ->
                            navController.navigate("dish/$dishId")
                        },
                        onOpenLogin = { navigateTopLevel("login") },
                        onOpenProfile = { navigateTopLevel("profile") },
                        onOpenAdmin = { navigateTopLevel("admin") },
                        onShowToast = showToast
                    )
                }

                composable("restaurants") {
                    RestaurantsScreen(
                        container = container,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenRestaurantMenu = { restId ->
                            navController.navigate("menu/$restId?table=")
                        },
                        onOpenLogin = { navigateTopLevel("login") },
                        onShowToast = showToast
                    )
                }

                composable(
                    route = "menu/{restaurantId}?table={table}",
                    arguments = listOf(
                        navArgument("restaurantId") { type = NavType.IntType },
                        navArgument("table") {
                            type = NavType.StringType
                            defaultValue = ""
                            nullable = true
                        }
                    )
                ) { entry ->
                    val restId = entry.arguments?.getInt("restaurantId") ?: 0
                    val table = entry.arguments?.getString("table")?.takeIf { it.isNotBlank() }
                    MenuSearchScreen(
                        container = container,
                        restaurantId = restId,
                        tableNumber = table,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenDishDetails = { dishId, _ ->
                            navController.navigate("dish/$dishId")
                        },
                        onOpenLogin = { navigateTopLevel("login") },
                        onBack = { navController.popBackStack() },
                        onShowToast = showToast
                    )
                }

                composable(
                    route = "dish/{dishId}",
                    arguments = listOf(navArgument("dishId") { type = NavType.IntType })
                ) { entry ->
                    val dishId = entry.arguments?.getInt("dishId") ?: 0
                    DishDetailsScreen(
                        container = container,
                        dishId = dishId,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenRestaurantMenu = { restId ->
                            navController.navigate("menu/$restId?table=") {
                                launchSingleTop = true
                            }
                        },
                        onOpenLogin = { navigateTopLevel("login") },
                        onBack = { navController.popBackStack() },
                        onShowToast = showToast
                    )
                }

                composable("login") {
                    LoginScreen(
                        authRepository = container.authRepository,
                        sessionExpiredNotice = sessionExpired,
                        onConsumeExpiredNotice = { container.sessionManager.consumeSessionExpiredEvent() },
                        onLoginSuccess = { session -> onPostAuthNavigate(session) },
                        onNavigateToRegister = {
                            navController.navigate("register") { launchSingleTop = true }
                        },
                        onShowToast = showToast
                    )
                }

                composable("register") {
                    RegisterScreen(
                        authRepository = container.authRepository,
                        onAuthSuccess = { session -> onPostAuthNavigate(session) },
                        onNavigateToLogin = {
                            navController.navigate("login") {
                                popUpTo("register") { inclusive = true }
                                launchSingleTop = true
                            }
                        },
                        onShowToast = showToast
                    )
                }

                composable("profile") {
                    ProfileScreen(
                        authRepository = container.authRepository,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenDishDetails = { dishId -> navController.navigate("dish/$dishId") },
                        onOpenRestaurantMenu = { restId -> navController.navigate("menu/$restId?table=") },
                        onOpenAdminPanel = { navigateTopLevel("admin") },
                        onNavigateLogin = { navigateTopLevel("login") },
                        onLogout = {
                            container.authRepository.logout()
                            showToast(ToastMessage("Ви вийшли з облікового запису.", ToastType.INFO))
                            navController.navigate("home") {
                                popUpTo("home") { inclusive = true }
                                launchSingleTop = true
                            }
                        },
                        onShowToast = showToast
                    )
                }

                composable("admin") {
                    AdminMenuScreen(
                        container = container,
                        currentSession = currentSession,
                        isOnline = isOnline,
                        onOpenGuestMenu = { restId ->
                            navController.navigate("menu/$restId?table=")
                        },
                        onOpenLogin = { navigateTopLevel("login") },
                        onBack = { navigateTopLevel("home") },
                        onShowToast = showToast
                    )
                }
            }

            // Тост поверх екранів (стиль прототипів)
            AnimatedVisibility(
                visible = activeToast != null,
                enter = fadeIn(),
                exit = fadeOut(),
                modifier = Modifier.align(Alignment.BottomCenter)
            ) {
                activeToast?.let { toast ->
                    PrototypeToastBanner(
                        toast = toast,
                        onDismiss = { activeToast = null }
                    )
                }
            }
        }
    }
}