package com.example.smartmenu.ui.screens

import android.Manifest
import android.annotation.SuppressLint
import android.content.Context
import android.content.pm.PackageManager
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.rounded.FormatListBulleted
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import androidx.compose.ui.viewinterop.AndroidView
import androidx.core.content.ContextCompat
import androidx.lifecycle.Lifecycle
import androidx.lifecycle.LifecycleEventObserver
import androidx.lifecycle.compose.LocalLifecycleOwner
import com.example.smartmenu.AppContainer
import com.example.smartmenu.data.model.*
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.data.util.OpeningHoursParser
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import com.google.android.gms.location.LocationServices
import com.google.android.gms.location.Priority
import com.google.android.gms.tasks.CancellationTokenSource
import kotlinx.coroutines.launch
import kotlinx.coroutines.tasks.await
import org.osmdroid.config.Configuration
import org.osmdroid.tileprovider.tilesource.XYTileSource
import org.osmdroid.util.GeoPoint
import org.osmdroid.views.MapView
import org.osmdroid.views.overlay.Marker
import java.io.File
import java.util.Locale

private const val NEARBY_RADIUS_KM = 25.0

private data class UserCoordinates(
    val latitude: Double,
    val longitude: Double
)

@Composable
fun RestaurantsScreen(
    container: AppContainer,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenRestaurantMenu: (Int) -> Unit,
    onOpenLogin: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var selectedTab by remember { mutableIntStateOf(0) } // 0 = Список, 1 = Карта, 2 = Для вас

    // Геолокація та місто
    var userCoords by remember { mutableStateOf<UserCoordinates?>(null) }
    var nearbyOnly by remember { mutableStateOf(true) }
    var isLocating by remember { mutableStateOf(false) }
    var locationNotice by remember { mutableStateOf<String?>(null) }

    var availableCities by remember { mutableStateOf<List<String>>(emptyList()) }
    var selectedCity by remember { mutableStateOf<String?>(null) }
    var customCityInput by remember { mutableStateOf("") }

    // Стан списку / пошуку закладів
    var rawSearchItems by remember { mutableStateOf<List<RestaurantSearchItemDto>>(emptyList()) }
    var isSearchLoading by remember { mutableStateOf(true) }
    var searchError by remember { mutableStateOf<String?>(null) }

    // Стан рекомендацій закладів
    var recommendations by remember { mutableStateOf<RestaurantRecommendationPageDto?>(null) }
    var isRecLoading by remember { mutableStateOf(false) }
    var recError by remember { mutableStateOf<String?>(null) }

    // Вибраний заклад на карті
    var selectedMapItem by remember { mutableStateOf<RestaurantSearchItemDto?>(null) }

    // У GPS-режимі за замовчуванням фільтруємо в радіусі 25 км, щоб не змішувати інші міста
    val displayedItems = remember(rawSearchItems, userCoords, nearbyOnly) {
        if (userCoords != null && nearbyOnly) {
            rawSearchItems.filter { item ->
                val dist = item.distanceKm
                dist != null && dist <= NEARBY_RADIUS_KM
            }
        } else {
            rawSearchItems
        }
    }

    @SuppressLint("MissingPermission")
    fun fetchCurrentCoordinates() {
        isLocating = true
        locationNotice = null
        scope.launch {
            try {
                val client = LocationServices.getFusedLocationProviderClient(context)
                val tokenSource = CancellationTokenSource()
                val current = try {
                    client.getCurrentLocation(Priority.PRIORITY_HIGH_ACCURACY, tokenSource.token).await()
                } catch (_: Exception) {
                    null
                }
                val location = current ?: try {
                    client.lastLocation.await()
                } catch (_: Exception) {
                    null
                }

                if (location != null) {
                    userCoords = UserCoordinates(location.latitude, location.longitude)
                    nearbyOnly = true
                    selectedCity = null
                    customCityInput = ""
                    locationNotice = null
                    onShowToast(ToastMessage("Місцезнаходження визначено. Показано заклади поблизу.", ToastType.SUCCESS))
                } else {
                    locationNotice = "Не вдалося отримати координати GPS. Увімкніть геолокацію або оберіть місто вручну."
                }
            } catch (_: Exception) {
                locationNotice = "Геолокація недоступна. Оберіть місто вручну."
            } finally {
                isLocating = false
            }
        }
    }

    val locationPermissionLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.RequestMultiplePermissions()
    ) { grants ->
        val granted = grants[Manifest.permission.ACCESS_FINE_LOCATION] == true ||
                grants[Manifest.permission.ACCESS_COARSE_LOCATION] == true
        if (granted) {
            fetchCurrentCoordinates()
        } else {
            locationNotice = "Доступ до геолокації відхилено. Використовуйте ручний вибір міста нижче."
        }
    }

    fun toggleLocation() {
        if (userCoords != null) {
            userCoords = null
            locationNotice = null
            onShowToast(ToastMessage("Пошук за геолокацією вимкнено.", ToastType.INFO))
            return
        }

        val hasFine = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_FINE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED
        val hasCoarse = ContextCompat.checkSelfPermission(
            context, Manifest.permission.ACCESS_COARSE_LOCATION
        ) == PackageManager.PERMISSION_GRANTED

        if (hasFine || hasCoarse) {
            fetchCurrentCoordinates()
        } else {
            locationPermissionLauncher.launch(
                arrayOf(
                    Manifest.permission.ACCESS_FINE_LOCATION,
                    Manifest.permission.ACCESS_COARSE_LOCATION
                )
            )
        }
    }

    fun selectManualCity(city: String?) {
        val cleaned = city?.trim()?.takeIf { it.isNotEmpty() }
        selectedCity = cleaned
        customCityInput = cleaned.orEmpty()
        // Вимикаємо GPS при ручному виборі міста, щоб показати ВСІ заклади міста (включно з тими, що без координат)
        userCoords = null
        locationNotice = null
    }

    fun loadCitiesCatalog() {
        scope.launch {
            when (val res = container.restaurantsRepository.getRestaurants()) {
                is RepoResult.Success -> {
                    availableCities = res.data
                        .mapNotNull { it.city?.trim()?.takeIf { c -> c.isNotEmpty() } }
                        .distinct()
                        .sorted()
                }
                is RepoResult.Failure -> Unit
            }
        }
    }

    fun loadRestaurants() {
        isSearchLoading = true
        searchError = null
        val activeCity = selectedCity
        val activeCoords = if (activeCity == null) userCoords else null

        scope.launch {
            val res = container.restaurantsRepository.searchRestaurants(
                city = activeCity,
                latitude = activeCoords?.latitude,
                longitude = activeCoords?.longitude
            )
            when (res) {
                is RepoResult.Success -> {
                    rawSearchItems = res.data.items
                    isSearchLoading = false
                    if (selectedMapItem != null && rawSearchItems.none { it.restaurant.id == selectedMapItem!!.restaurant.id }) {
                        selectedMapItem = null
                    }
                }
                is RepoResult.Failure -> {
                    searchError = res.error.message
                    isSearchLoading = false
                }
            }
        }
    }

    fun loadRecommendations() {
        if (currentSession == null) {
            recommendations = null
            recError = null
            return
        }
        val effectiveCity = selectedCity ?: if (userCoords == null) availableCities.firstOrNull() else null
        if (effectiveCity == null && userCoords == null) {
            recommendations = null
            recError = null
            return
        }
        isRecLoading = true
        recError = null
        scope.launch {
            val res = container.restaurantsRepository.getRecommendations(
                city = effectiveCity,
                latitude = if (effectiveCity == null) userCoords?.latitude else null,
                longitude = if (effectiveCity == null) userCoords?.longitude else null
            )
            when (res) {
                is RepoResult.Success -> {
                    recommendations = res.data
                    isRecLoading = false
                }
                is RepoResult.Failure -> {
                    recError = res.error.message
                    isRecLoading = false
                }
            }
        }
    }

    LaunchedEffect(Unit) { loadCitiesCatalog() }

    LaunchedEffect(selectedCity, userCoords) {
        loadRestaurants()
    }

    LaunchedEffect(selectedTab, selectedCity, userCoords, currentSession?.id, availableCities) {
        if (selectedTab == 2) {
            loadRecommendations()
        }
    }

    LaunchedEffect(isOnline) {
        if (isOnline) {
            if (availableCities.isEmpty()) loadCitiesCatalog()
            if (searchError != null) loadRestaurants()
            if (selectedTab == 2 && recError != null) loadRecommendations()
        }
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text("КАТАЛОГ ЗАКЛАДІВ", style = MaterialTheme.typography.labelSmall)
                    Text(
                        text = "Заклади (${displayedItems.size})",
                        style = MaterialTheme.typography.headlineMedium
                    )
                }

                // Кнопка-перемикач GPS: вмикає або вимикає геолокацію
                FilledTonalButton(
                    onClick = { toggleLocation() },
                    enabled = !isLocating,
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.filledTonalButtonColors(
                        containerColor = if (userCoords != null) SmartMenuColors.AmberContainer else SmartMenuColors.SurfaceCard,
                        contentColor = if (userCoords != null) SmartMenuColors.Amber else SmartMenuColors.TextPrimary
                    ),
                    border = BorderStroke(
                        1.dp,
                        if (userCoords != null) SmartMenuColors.Amber.copy(alpha = 0.55f) else SmartMenuColors.Border
                    ),
                    contentPadding = PaddingValues(horizontal = 12.dp, vertical = 8.dp)
                ) {
                    if (isLocating) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(14.dp),
                            color = SmartMenuColors.Amber,
                            strokeWidth = 2.dp
                        )
                    } else {
                        Icon(
                            imageVector = if (userCoords != null) Icons.Rounded.Close else Icons.Rounded.MyLocation,
                            contentDescription = if (userCoords != null) "Вимкнути геолокацію" else "Увімкнути геолокацію",
                            modifier = Modifier.size(16.dp)
                        )
                    }
                    Spacer(Modifier.width(6.dp))
                    Text(
                        text = if (userCoords != null) "GPS увімк." else "Поблизу",
                        fontSize = 12.sp,
                        fontWeight = FontWeight.SemiBold
                    )
                }
            }

            SegmentedBar(
                items = listOf("Список", "Карта", "Для вас"),
                selectedIndex = selectedTab,
                onSelect = { selectedTab = it }
            )

            // Панель активного GPS: показує координати та перемикач радіуса 25 км / всі міста
            if (userCoords != null) {
                Surface(
                    color = SmartMenuColors.SurfaceCard,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = "GPS: ${String.format(Locale.US, "%.4f, %.4f", userCoords!!.latitude, userCoords!!.longitude)}",
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Text(
                                text = if (nearbyOnly) "Радіус до ${NEARBY_RADIUS_KM.toInt()} км" else "Усі заклади за відстанню",
                                color = SmartMenuColors.TextSecondary,
                                fontSize = 11.sp
                            )
                        }
                        Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                            CityFilterPill(
                                label = if (nearbyOnly) "Усі міста" else "До 25 км",
                                selected = false,
                                onClick = { nearbyOnly = !nearbyOnly }
                            )
                            CityFilterPill(
                                label = "Вимкнути",
                                selected = true,
                                onClick = { toggleLocation() }
                            )
                        }
                    }
                }
            }

            if (!locationNotice.isNullOrBlank()) {
                Surface(
                    color = SmartMenuColors.AmberContainer,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.35f)),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                        horizontalArrangement = Arrangement.spacedBy(8.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.LocationOff,
                            contentDescription = null,
                            tint = SmartMenuColors.Amber,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = locationNotice!!,
                            color = SmartMenuColors.TextPrimary,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }

            // Ручний пошук міста
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.spacedBy(8.dp),
                verticalAlignment = Alignment.CenterVertically
            ) {
                OutlinedTextField(
                    value = customCityInput,
                    onValueChange = { customCityInput = it },
                    placeholder = { Text("Введіть місто вручну...", fontSize = 13.sp, color = SmartMenuColors.TextMuted) },
                    singleLine = true,
                    shape = RoundedCornerShape(12.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = SmartMenuColors.Amber,
                        unfocusedBorderColor = SmartMenuColors.Border,
                        focusedContainerColor = SmartMenuColors.SurfaceCard,
                        unfocusedContainerColor = SmartMenuColors.SurfaceCard,
                        focusedTextColor = SmartMenuColors.TextPrimary,
                        unfocusedTextColor = SmartMenuColors.TextPrimary
                    ),
                    trailingIcon = {
                        if (customCityInput.isNotBlank() || selectedCity != null) {
                            IconButton(onClick = { selectManualCity(null) }) {
                                Icon(
                                    imageVector = Icons.Rounded.Close,
                                    contentDescription = "Скинути місто",
                                    tint = SmartMenuColors.TextSecondary,
                                    modifier = Modifier.size(18.dp)
                                )
                            }
                        }
                    },
                    modifier = Modifier.weight(1f)
                )
                Button(
                    onClick = { selectManualCity(customCityInput) },
                    shape = RoundedCornerShape(12.dp),
                    colors = ButtonDefaults.buttonColors(
                        containerColor = SmartMenuColors.Amber,
                        contentColor = SmartMenuColors.OnAmber
                    ),
                    contentPadding = PaddingValues(horizontal = 14.dp, vertical = 15.dp)
                ) {
                    Icon(Icons.Rounded.Search, contentDescription = "Шукати", modifier = Modifier.size(18.dp))
                }
            }

            // Чіпси швидкого вибору міст
            Row(
                modifier = Modifier
                    .fillMaxWidth()
                    .horizontalScroll(rememberScrollState()),
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                CityFilterPill(
                    label = "Усі міста",
                    selected = selectedCity == null && userCoords == null,
                    onClick = { selectManualCity(null) }
                )
                availableCities.forEach { city ->
                    CityFilterPill(
                        label = city,
                        selected = selectedCity.equals(city, ignoreCase = true) && userCoords == null,
                        onClick = { selectManualCity(city) }
                    )
                }
            }
        }

        when (selectedTab) {
            0 -> RestaurantsListTab(
                items = displayedItems,
                hasMoreOutsideRadius = userCoords != null && nearbyOnly && rawSearchItems.isNotEmpty() && displayedItems.isEmpty(),
                userCoords = userCoords,
                isLoading = isSearchLoading,
                error = searchError,
                onRetry = { loadRestaurants() },
                onShowAllByDistance = { nearbyOnly = false },
                onClearFilter = { selectManualCity(null) },
                onOpenMenu = onOpenRestaurantMenu
            )

            1 -> RestaurantsMapTab(
                items = displayedItems,
                isLoading = isSearchLoading,
                error = searchError,
                userCoords = userCoords,
                selectedItem = selectedMapItem,
                onSelectItem = { selectedMapItem = it },
                onRetry = { loadRestaurants() },
                onShowAllByDistance = if (userCoords != null && nearbyOnly && rawSearchItems.isNotEmpty()) {
                    { nearbyOnly = false }
                } else null,
                onSwitchToList = { selectedTab = 0 },
                onOpenMenu = onOpenRestaurantMenu
            )

            2 -> RestaurantRecommendationsTab(
                currentSession = currentSession,
                effectiveCity = selectedCity ?: if (userCoords == null) availableCities.firstOrNull() else null,
                hasCoords = userCoords != null,
                page = recommendations,
                isLoading = isRecLoading,
                error = recError,
                onRetry = { loadRecommendations() },
                onRequestLocation = { toggleLocation() },
                onOpenLogin = onOpenLogin,
                onOpenMenu = onOpenRestaurantMenu
            )
        }
    }
}

@Composable
private fun CityFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit
) {
    Surface(
        color = if (selected) SmartMenuColors.Amber else SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(
            1.dp,
            if (selected) SmartMenuColors.Amber else SmartMenuColors.Border
        ),
        modifier = Modifier.clickable { onClick() }
    ) {
        Text(
            text = label,
            color = if (selected) SmartMenuColors.OnAmber else SmartMenuColors.TextSecondary,
            fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
            fontSize = 12.sp,
            modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp)
        )
    }
}

@Composable
private fun RestaurantsListTab(
    items: List<RestaurantSearchItemDto>,
    hasMoreOutsideRadius: Boolean,
    userCoords: UserCoordinates?,
    isLoading: Boolean,
    error: String?,
    onRetry: () -> Unit,
    onShowAllByDistance: () -> Unit,
    onClearFilter: () -> Unit,
    onOpenMenu: (Int) -> Unit
) {
    when {
        isLoading -> LoadingStateView("Пошук закладів...")
        error != null -> Box(Modifier.padding(16.dp)) {
            ErrorStateCard(message = error, onRetry = onRetry)
        }
        items.isEmpty() -> Box(Modifier.padding(16.dp)) {
            if (hasMoreOutsideRadius && userCoords != null) {
                EmptyStateCard(
                    title = "Поблизу (до ${NEARBY_RADIUS_KM.toInt()} км) закладів не знайдено",
                    subtitle = "Поточні координати GPS: ${String.format(Locale.US, "%.4f, %.4f", userCoords.latitude, userCoords.longitude)}. Перевірте локацію пристрою або покажіть заклади в усіх містах.",
                    icon = Icons.Rounded.LocationSearching,
                    actionLabel = "Показати всі за відстанню",
                    onAction = onShowAllByDistance
                )
            } else {
                EmptyStateCard(
                    title = "Закладів не знайдено",
                    subtitle = "Спробуйте обрати інше місто або скинути фільтри пошуку.",
                    icon = Icons.Rounded.LocationCity,
                    actionLabel = "Показати всі заклади",
                    onAction = onClearFilter
                )
            }
        }
        else -> {
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(items, key = { it.restaurant.id }) { item ->
                    RestaurantInfoCard(
                        restaurant = item.restaurant,
                        distanceKm = item.distanceKm,
                        badgeText = null,
                        onOpenMenu = { onOpenMenu(item.restaurant.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun RestaurantsMapTab(
    items: List<RestaurantSearchItemDto>,
    isLoading: Boolean,
    error: String?,
    userCoords: UserCoordinates?,
    selectedItem: RestaurantSearchItemDto?,
    onSelectItem: (RestaurantSearchItemDto?) -> Unit,
    onRetry: () -> Unit,
    onShowAllByDistance: (() -> Unit)?,
    onSwitchToList: () -> Unit,
    onOpenMenu: (Int) -> Unit
) {
    val context = LocalContext.current
    val lifecycleOwner = LocalLifecycleOwner.current

    val mappedItems = remember(items) {
        items.filter { it.restaurant.latitude != null && it.restaurant.longitude != null }
    }
    var mapInitError by remember { mutableStateOf<String?>(null) }

    when {
        isLoading -> LoadingStateView("Завантаження карти закладів...")
        error != null -> Box(Modifier.padding(16.dp)) {
            ErrorStateCard(message = error, onRetry = onRetry)
        }
        mapInitError != null -> Box(Modifier.padding(16.dp)) {
            ErrorStateCard(
                message = "Не вдалося завантажити карту OpenStreetMap ($mapInitError). Список закладів залишається доступним.",
                retryLabel = "Перейти до списку закладів",
                onRetry = onSwitchToList
            )
        }
        mappedItems.isEmpty() -> Box(Modifier.padding(16.dp)) {
            EmptyStateCard(
                title = "Немає закладів із координатами на карті",
                subtitle = "Заклади без вказаних координат доступні у вкладці «Список».",
                icon = Icons.Rounded.Map,
                actionLabel = if (onShowAllByDistance != null) "Показати всі міста на карті" else "Відкрити список",
                onAction = onShowAllByDistance ?: onSwitchToList
            )
        }
        else -> {
            val mapView = remember {
                try {
                    val osmConfig = Configuration.getInstance()
                    osmConfig.load(
                        context,
                        context.getSharedPreferences("smartmenu_osm_prefs", Context.MODE_PRIVATE)
                    )
                    osmConfig.userAgentValue = "SmartMenuApp/1.0"
                    osmConfig.additionalHttpRequestProperties["Referer"] = "https://smartmenu-back.up.railway.app/"

                    // Нова папка кешу, щоб гарантовано прибрати закешовані заглушки CARTO
                    val cacheBase = File(context.cacheDir, "osmdroid_v4").apply { mkdirs() }
                    osmConfig.osmdroidBasePath = cacheBase
                    osmConfig.osmdroidTileCache = File(cacheBase, "tiles").apply { mkdirs() }

                    val osmTileSource = XYTileSource(
                        "OpenStreetMapDirect",
                        0,
                        19,
                        256,
                        ".png",
                        arrayOf("https://tile.openstreetmap.org/"),
                        "© OpenStreetMap contributors"
                    )

                    MapView(context).apply {
                        setTileSource(osmTileSource)
                        setMultiTouchControls(true)
                        controller.setZoom(13.5)
                    }
                } catch (e: Exception) {
                    mapInitError = e.localizedMessage ?: "помилка ініціалізації"
                    null
                }
            }

            if (mapView == null) {
                Box(Modifier.padding(16.dp)) {
                    ErrorStateCard(
                        message = "Карта тимчасово недоступна. Перегляньте заклади у списку.",
                        retryLabel = "Відкрити список",
                        onRetry = onSwitchToList
                    )
                }
                return
            }

            DisposableEffect(lifecycleOwner, mapView) {
                val observer = LifecycleEventObserver { _, event ->
                    when (event) {
                        Lifecycle.Event.ON_RESUME -> mapView.onResume()
                        Lifecycle.Event.ON_PAUSE -> mapView.onPause()
                        else -> Unit
                    }
                }
                lifecycleOwner.lifecycle.addObserver(observer)
                onDispose {
                    lifecycleOwner.lifecycle.removeObserver(observer)
                    mapView.onDetach()
                }
            }

            // Центруємо карту лише при зміні списку маркерів або координат користувача (щоб не скидати ручний скрол)
            LaunchedEffect(mappedItems, userCoords) {
                val focusPoint = when {
                    userCoords != null -> GeoPoint(userCoords.latitude, userCoords.longitude)
                    else -> GeoPoint(mappedItems.first().restaurant.latitude!!, mappedItems.first().restaurant.longitude!!)
                }
                mapView.controller.setCenter(focusPoint)
                mapView.controller.setZoom(13.5)
            }

            Box(modifier = Modifier.fillMaxSize()) {
                AndroidView(
                    factory = { mapView },
                    update = { map ->
                        map.overlays.clear()

                        if (userCoords != null) {
                            val userMarker = Marker(map).apply {
                                position = GeoPoint(userCoords.latitude, userCoords.longitude)
                                title = "Ви тут"
                                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                            }
                            map.overlays.add(userMarker)
                        }

                        mappedItems.forEach { item ->
                            val lat = item.restaurant.latitude!!
                            val lon = item.restaurant.longitude!!
                            val marker = Marker(map).apply {
                                position = GeoPoint(lat, lon)
                                title = item.restaurant.name
                                snippet = item.restaurant.address
                                setAnchor(Marker.ANCHOR_CENTER, Marker.ANCHOR_BOTTOM)
                                setOnMarkerClickListener { _, _ ->
                                    onSelectItem(item)
                                    map.controller.animateTo(GeoPoint(lat, lon))
                                    true
                                }
                            }
                            map.overlays.add(marker)
                        }

                        map.invalidate()
                    },
                    modifier = Modifier.fillMaxSize()
                )

                Surface(
                    color = SmartMenuColors.Surface.copy(alpha = 0.94f),
                    shape = RoundedCornerShape(20.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Border),
                    modifier = Modifier
                        .align(Alignment.TopEnd)
                        .padding(12.dp)
                        .clickable { onSwitchToList() }
                ) {
                    Row(
                        modifier = Modifier.padding(horizontal = 12.dp, vertical = 7.dp),
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Icon(
                            imageVector = Icons.AutoMirrored.Rounded.FormatListBulleted,
                            contentDescription = null,
                            tint = SmartMenuColors.Amber,
                            modifier = Modifier.size(16.dp)
                        )
                        Text(
                            text = "Список (${items.size})",
                            color = SmartMenuColors.TextPrimary,
                            fontSize = 12.sp,
                            fontWeight = FontWeight.SemiBold
                        )
                    }
                }

                if (selectedItem != null) {
                    Box(
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .fillMaxWidth()
                            .padding(12.dp)
                    ) {
                        RestaurantInfoCard(
                            restaurant = selectedItem.restaurant,
                            distanceKm = selectedItem.distanceKm,
                            badgeText = null,
                            onClose = { onSelectItem(null) },
                            onOpenMenu = { onOpenMenu(selectedItem.restaurant.id) }
                        )
                    }
                } else {
                    Surface(
                        color = SmartMenuColors.Surface.copy(alpha = 0.92f),
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                        modifier = Modifier
                            .align(Alignment.BottomCenter)
                            .padding(14.dp)
                    ) {
                        Text(
                            text = "Натисніть на маркер на карті, щоб переглянути інформацію про заклад",
                            color = SmartMenuColors.TextSecondary,
                            fontSize = 12.sp,
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 9.dp)
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun RestaurantRecommendationsTab(
    currentSession: UserSession?,
    effectiveCity: String?,
    hasCoords: Boolean,
    page: RestaurantRecommendationPageDto?,
    isLoading: Boolean,
    error: String?,
    onRetry: () -> Unit,
    onRequestLocation: () -> Unit,
    onOpenLogin: () -> Unit,
    onOpenMenu: (Int) -> Unit
) {
    if (currentSession == null) {
        Box(Modifier.padding(16.dp)) {
            EmptyStateCard(
                title = "Персональні рекомендації закладів",
                subtitle = "Увійдіть у свій обліковий запис, щоб бачити ресторани, які найкраще відповідають вашим гастрономічним уподобанням.",
                icon = Icons.Rounded.AutoAwesome,
                actionLabel = "Увійти",
                onAction = onOpenLogin
            )
        }
        return
    }

    if (effectiveCity == null && !hasCoords) {
        Box(Modifier.padding(16.dp)) {
            EmptyStateCard(
                title = "Вкажіть місцезнаходження",
                subtitle = "Увімкніть геолокацію або оберіть місто вище, щоб підібрати заклади у вашій місцевості.",
                icon = Icons.Rounded.MyLocation,
                actionLabel = "Визначити місцезнаходження",
                onAction = onRequestLocation
            )
        }
        return
    }

    when {
        isLoading -> LoadingStateView("Формуємо рекомендації закладів...")
        error != null -> Box(Modifier.padding(16.dp)) {
            ErrorStateCard(message = error, onRetry = onRetry)
        }
        page == null || page.items.isEmpty() -> Box(Modifier.padding(16.dp)) {
            EmptyStateCard(
                title = "Немає рекомендацій у вибраній місцевості",
                subtitle = "Спробуйте обрати інше місто або розширити область пошуку.",
                icon = Icons.Rounded.Storefront
            )
        }
        else -> {
            val isPersonal = page.kind.equals("Personal", ignoreCase = true)
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                item {
                    Surface(
                        color = if (isPersonal) SmartMenuColors.AmberContainer else SmartMenuColors.SurfaceCard,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(
                            1.dp,
                            if (isPersonal) SmartMenuColors.Amber.copy(alpha = 0.5f) else SmartMenuColors.Border
                        ),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Text(
                                text = if (isPersonal) "ПЕРСОНАЛЬНА ДОБІРКА" else "БАЗОВА ДОБІРКА",
                                style = MaterialTheme.typography.labelSmall
                            )
                            Text(
                                text = if (isPersonal) {
                                    "Підібрано на основі ваших ${page.userRatingCount} оцінок та схожих смаків."
                                } else {
                                    "Популярні заклади у вибраній місцевості. Оцініть ще ${(page.personalizationThreshold - page.userRatingCount).coerceAtLeast(0)} страв для персоналізації."
                                },
                                color = SmartMenuColors.TextSecondary,
                                fontSize = 12.sp
                            )
                        }
                    }
                }

                items(page.items, key = { it.restaurant.id }) { rec ->
                    val badge = if (rec.kind.equals("Personal", ignoreCase = true)) "Для вас" else "Популярне"
                    RestaurantInfoCard(
                        restaurant = rec.restaurant,
                        distanceKm = rec.distanceKm,
                        badgeText = badge,
                        onOpenMenu = { onOpenMenu(rec.restaurant.id) }
                    )
                }
            }
        }
    }
}

@Composable
private fun RestaurantInfoCard(
    restaurant: RestaurantDto,
    distanceKm: Double?,
    badgeText: String?,
    onClose: (() -> Unit)? = null,
    onOpenMenu: () -> Unit
) {
    val hours = remember(restaurant.openingHoursJson) {
        OpeningHoursParser.parse(restaurant.openingHoursJson)
    }

    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenMenu() }
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.Top
            ) {
                Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (!badgeText.isNullOrBlank()) {
                            Surface(
                                color = SmartMenuColors.Amber,
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = badgeText,
                                    color = SmartMenuColors.OnAmber,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                )
                            }
                        }
                        hours.isOpenNow?.let { open ->
                            Surface(
                                color = if (open) SmartMenuColors.SuccessContainer else SmartMenuColors.ErrorContainer,
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = if (open) "Відчинено" else "Зачинено",
                                    color = if (open) SmartMenuColors.Success else SmartMenuColors.Error,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                )
                            }
                        }
                        if (distanceKm != null) {
                            Surface(
                                color = SmartMenuColors.SurfaceElevated,
                                shape = RoundedCornerShape(6.dp)
                            ) {
                                Text(
                                    text = String.format(Locale.US, "%.1f км", distanceKm),
                                    color = SmartMenuColors.Amber,
                                    fontSize = 10.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                                )
                            }
                        }
                    }

                    Text(
                        text = restaurant.name,
                        color = SmartMenuColors.TextPrimary,
                        fontWeight = FontWeight.Bold,
                        fontSize = 17.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                if (onClose != null) {
                    IconButton(onClick = onClose, modifier = Modifier.size(28.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.Close,
                            contentDescription = "Закрити",
                            tint = SmartMenuColors.TextSecondary,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }

            if (!restaurant.description.isNullOrBlank()) {
                Text(
                    text = restaurant.description,
                    color = SmartMenuColors.TextSecondary,
                    fontSize = 13.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Row(
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Place,
                        contentDescription = null,
                        tint = SmartMenuColors.TextMuted,
                        modifier = Modifier.size(15.dp)
                    )
                    Text(
                        text = buildString {
                            append(restaurant.address)
                            if (!restaurant.city.isNullOrBlank() &&
                                !restaurant.address.contains(restaurant.city, ignoreCase = true)
                            ) {
                                append(", ${restaurant.city}")
                            }
                        },
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 12.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                if (!hours.todayHours.isNullOrBlank() || !restaurant.phoneNumber.isNullOrBlank()) {
                    Row(
                        horizontalArrangement = Arrangement.spacedBy(12.dp),
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        if (!hours.todayHours.isNullOrBlank()) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Schedule,
                                    contentDescription = null,
                                    tint = SmartMenuColors.TextMuted,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(hours.todayHours, color = SmartMenuColors.TextMuted, fontSize = 12.sp)
                            }
                        }
                        if (!restaurant.phoneNumber.isNullOrBlank()) {
                            Row(
                                horizontalArrangement = Arrangement.spacedBy(4.dp),
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Icon(
                                    imageVector = Icons.Rounded.Phone,
                                    contentDescription = null,
                                    tint = SmartMenuColors.TextMuted,
                                    modifier = Modifier.size(14.dp)
                                )
                                Text(restaurant.phoneNumber, color = SmartMenuColors.TextMuted, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }

            AmberPrimaryButton(
                text = "Перейти до меню",
                leadingIcon = Icons.Rounded.RestaurantMenu,
                onClick = onOpenMenu
            )
        }
    }
}