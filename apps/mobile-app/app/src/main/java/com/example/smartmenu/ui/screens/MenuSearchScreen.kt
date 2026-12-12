package com.example.smartmenu.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.smartmenu.AppContainer
import com.example.smartmenu.data.model.*
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.data.util.OpeningHoursParser
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.delay
import kotlinx.coroutines.launch
import java.util.UUID

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun MenuSearchScreen(
    container: AppContainer,
    restaurantId: Int,
    tableNumber: String?,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenDishDetails: (Int, Int?) -> Unit,
    onOpenLogin: () -> Unit,
    onBack: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    // Дані закладу
    var restaurant by remember(restaurantId) { mutableStateOf<RestaurantDto?>(null) }
    var restaurantError by remember(restaurantId) { mutableStateOf<String?>(null) }
    var isRestaurantLoading by remember(restaurantId) { mutableStateOf(true) }

    // Фільтри та результати пошуку
    var filters by remember(restaurantId) { mutableStateOf(DishFilterOptionsDto()) }
    var searchQuery by remember(restaurantId) { mutableStateOf("") }
    var debouncedQuery by remember(restaurantId) { mutableStateOf("") }
    var selectedCategoryId by remember(restaurantId) { mutableStateOf<Int?>(null) }
    val selectedIngredientIds = remember(restaurantId) { mutableStateListOf<Int>() }
    var showIngredientsPanel by remember { mutableStateOf(false) }

    var dishes by remember(restaurantId) { mutableStateOf<List<DishSearchItemDto>>(emptyList()) }
    var totalDishes by remember(restaurantId) { mutableIntStateOf(0) }
    var isDishesLoading by remember(restaurantId) { mutableStateOf(true) }
    var dishesError by remember(restaurantId) { mutableStateOf<String?>(null) }

    // Рекомендації (ізольовані від помилок меню — SRS IR-6 / 4.15)
    var recommendations by remember(restaurantId, currentSession?.id) { mutableStateOf<RecommendationResponseDto?>(null) }
    var isRecLoading by remember(restaurantId, currentSession?.id) { mutableStateOf(false) }
    var recError by remember(restaurantId, currentSession?.id) { mutableStateOf<String?>(null) }

    // Дедуплікація подій показів рекомендацій (4.18)
    val impressionEventIds = remember(restaurantId, currentSession?.id) { mutableMapOf<Int, String>() }
    val recordedImpressionIds = remember(restaurantId, currentSession?.id) { mutableStateMapOf<Int, Int>() }

    // Відгуки про заклад
    var restReviews by remember(restaurantId) { mutableStateOf<List<ReviewDto>>(emptyList()) }
    var isReviewsLoading by remember(restaurantId) { mutableStateOf(true) }
    var reviewsError by remember(restaurantId) { mutableStateOf<String?>(null) }

    // Debounce текстового пошуку
    LaunchedEffect(searchQuery) {
        delay(320)
        debouncedQuery = searchQuery.trim()
    }

    fun loadRestaurantHeader() {
        isRestaurantLoading = true
        restaurantError = null
        scope.launch {
            when (val res = container.menuRepository.getRestaurantById(restaurantId)) {
                is RepoResult.Success -> {
                    restaurant = res.data
                    isRestaurantLoading = false
                }
                is RepoResult.Failure -> {
                    restaurantError = res.error.message
                    isRestaurantLoading = false
                }
            }
        }
        scope.launch {
            when (val res = container.menuRepository.getDishFilters(restaurantId)) {
                is RepoResult.Success -> filters = res.data
                is RepoResult.Failure -> Unit
            }
        }
    }

    fun loadDishes() {
        isDishesLoading = true
        dishesError = null
        val snapshotIngredients = selectedIngredientIds.toList()
        scope.launch {
            when (
                val res = container.menuRepository.searchDishes(
                    restaurantId = restaurantId,
                    query = debouncedQuery,
                    categoryId = selectedCategoryId,
                    ingredientIds = snapshotIngredients
                )
            ) {
                is RepoResult.Success -> {
                    dishes = res.data.items
                    totalDishes = res.data.total
                    isDishesLoading = false
                }
                is RepoResult.Failure -> {
                    dishesError = res.error.message
                    isDishesLoading = false
                }
            }
        }
    }

    fun loadRecommendations() {
        if (currentSession == null) {
            recommendations = null
            recError = null
            isRecLoading = false
            return
        }
        isRecLoading = true
        recError = null
        scope.launch {
            when (val res = container.menuRepository.getDishRecommendations(restaurantId)) {
                is RepoResult.Success -> {
                    recommendations = res.data
                    isRecLoading = false
                    // Реєструємо унікальний показ для кожної рекомендованої страви (4.18)
                    res.data.items.forEach { item ->
                        if (recordedImpressionIds[item.id] == null) {
                            val eventId = impressionEventIds.getOrPut(item.id) { UUID.randomUUID().toString() }
                            launch {
                                val impressionId = container.menuRepository.recordImpression(
                                    clientEventId = eventId,
                                    dishId = item.id,
                                    kind = res.data.kind
                                )
                                if (impressionId != null) {
                                    recordedImpressionIds[item.id] = impressionId
                                }
                            }
                        }
                    }
                }
                is RepoResult.Failure -> {
                    recError = res.error.message
                    isRecLoading = false
                }
            }
        }
    }

    fun loadRestaurantReviews() {
        isReviewsLoading = true
        reviewsError = null
        scope.launch {
            when (val res = container.menuRepository.getRestaurantReviews(restaurantId)) {
                is RepoResult.Success -> {
                    restReviews = res.data
                    isReviewsLoading = false
                }
                is RepoResult.Failure -> {
                    reviewsError = res.error.message
                    isReviewsLoading = false
                }
            }
        }
    }

    LaunchedEffect(restaurantId) {
        loadRestaurantHeader()
        loadRestaurantReviews()
    }

    LaunchedEffect(restaurantId, currentSession?.id) {
        loadRecommendations()
    }

    LaunchedEffect(restaurantId, debouncedQuery, selectedCategoryId, selectedIngredientIds.toList()) {
        loadDishes()
    }

    // Автоматичне відновлення при поверненні мережі (4.16)
    LaunchedEffect(isOnline) {
        if (isOnline) {
            if (restaurantError != null) loadRestaurantHeader()
            if (dishesError != null) loadDishes()
            if (recError != null) loadRecommendations()
            if (reviewsError != null) loadRestaurantReviews()
        }
    }

    if (restaurantError != null && restaurant == null && !isRestaurantLoading) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SmartMenuColors.Background)
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                ErrorStateCard(
                    message = restaurantError!!,
                    onRetry = { loadRestaurantHeader(); loadDishes() }
                )
                DarkSecondaryButton(text = "Повернутися назад", onClick = onBack)
            }
        }
        return
    }

    val hasActiveFilters = searchQuery.isNotBlank() || selectedCategoryId != null || selectedIngredientIds.isNotEmpty()

    LazyColumn(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background),
        contentPadding = PaddingValues(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Шапка закладу + бейдж столика з QR-коду (FR-3, 4.12)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = (restaurant?.name ?: "ЗАКЛАД").uppercase(),
                        style = MaterialTheme.typography.labelSmall,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis,
                        modifier = Modifier.weight(1f)
                    )
                    if (!tableNumber.isNullOrBlank()) {
                        Surface(
                            color = SmartMenuColors.AmberContainer,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.5f))
                        ) {
                            Text(
                                text = "Столик №$tableNumber",
                                color = SmartMenuColors.Amber,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                            )
                        }
                    }
                }

                Text(
                    text = "Меню для вас",
                    style = MaterialTheme.typography.headlineMedium
                )

                restaurant?.let { rest ->
                    val hours = remember(rest.openingHoursJson) {
                        OpeningHoursParser.parse(rest.openingHoursJson)
                    }
                    Surface(
                        color = SmartMenuColors.SurfaceCard,
                        shape = RoundedCornerShape(14.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(12.dp),
                            verticalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            if (!rest.description.isNullOrBlank()) {
                                Text(rest.description, color = SmartMenuColors.TextSecondary, fontSize = 13.sp)
                            }
                            Text(
                                text = buildString {
                                    append(rest.address)
                                    if (!rest.city.isNullOrBlank() && !rest.address.contains(rest.city, true)) {
                                        append(", ${rest.city}")
                                    }
                                },
                                color = SmartMenuColors.TextMuted,
                                fontSize = 12.sp
                            )
                            if (!hours.todayHours.isNullOrBlank() || !rest.phoneNumber.isNullOrBlank()) {
                                Text(
                                    text = listOfNotNull(hours.todayHours, rest.phoneNumber).joinToString(" • "),
                                    color = SmartMenuColors.TextMuted,
                                    fontSize = 12.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        // Блок рекомендацій страв (4.14, 4.15, 4.18) — ізольований від збоїв меню
        item {
            DishRecommendationsBlock(
                currentSession = currentSession,
                recommendations = recommendations,
                isLoading = isRecLoading,
                error = recError,
                onRetry = { loadRecommendations() },
                onOpenLogin = onOpenLogin,
                onDishClick = { recDish ->
                    val impressionId = recordedImpressionIds[recDish.id]
                    if (impressionId != null) {
                        scope.launch { container.menuRepository.recordClick(impressionId) }
                    }
                    onOpenDishDetails(recDish.id, impressionId)
                }
            )
        }

        // Пошук і фільтри (FR-4, 4.2)
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                OutlinedTextField(
                    value = searchQuery,
                    onValueChange = { searchQuery = it },
                    placeholder = { Text("Пошук страв за назвою...", color = SmartMenuColors.TextMuted, fontSize = 14.sp) },
                    leadingIcon = {
                        Icon(Icons.Rounded.Search, contentDescription = null, tint = SmartMenuColors.TextSecondary)
                    },
                    trailingIcon = {
                        if (searchQuery.isNotEmpty()) {
                            IconButton(onClick = { searchQuery = "" }) {
                                Icon(Icons.Rounded.Close, contentDescription = "Очистити", tint = SmartMenuColors.TextSecondary)
                            }
                        }
                    },
                    singleLine = true,
                    shape = RoundedCornerShape(14.dp),
                    colors = OutlinedTextFieldDefaults.colors(
                        focusedBorderColor = SmartMenuColors.Amber,
                        unfocusedBorderColor = SmartMenuColors.Border,
                        focusedContainerColor = SmartMenuColors.SurfaceCard,
                        unfocusedContainerColor = SmartMenuColors.SurfaceCard,
                        focusedTextColor = SmartMenuColors.TextPrimary,
                        unfocusedTextColor = SmartMenuColors.TextPrimary
                    ),
                    modifier = Modifier.fillMaxWidth()
                )

                // Горизонтальні чіпси категорій (стиль прототипу)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    MenuFilterChip(
                        label = "Усі",
                        selected = selectedCategoryId == null,
                        onClick = { selectedCategoryId = null }
                    )
                    filters.categories.forEach { cat ->
                        MenuFilterChip(
                            label = cat.name,
                            selected = selectedCategoryId == cat.id,
                            onClick = {
                                selectedCategoryId = if (selectedCategoryId == cat.id) null else cat.id
                            }
                        )
                    }
                }

                // Блок фільтрації за інгредієнтами
                if (filters.ingredients.isNotEmpty()) {
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        TextButton(
                            onClick = { showIngredientsPanel = !showIngredientsPanel },
                            contentPadding = PaddingValues(0.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.FilterList,
                                contentDescription = null,
                                tint = SmartMenuColors.Amber,
                                modifier = Modifier.size(16.dp)
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = if (selectedIngredientIds.isEmpty()) {
                                    "Інгредієнти"
                                } else {
                                    "Інгредієнти (${selectedIngredientIds.size})"
                                },
                                color = SmartMenuColors.Amber,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                            Spacer(Modifier.width(4.dp))
                            Icon(
                                imageVector = if (showIngredientsPanel) Icons.Rounded.ExpandLess else Icons.Rounded.ExpandMore,
                                contentDescription = null,
                                tint = SmartMenuColors.Amber,
                                modifier = Modifier.size(18.dp)
                            )
                        }

                        if (hasActiveFilters) {
                            TextButton(
                                onClick = {
                                    searchQuery = ""
                                    debouncedQuery = ""
                                    selectedCategoryId = null
                                    selectedIngredientIds.clear()
                                },
                                contentPadding = PaddingValues(0.dp)
                            ) {
                                Text("Скинути все", color = SmartMenuColors.Error, fontSize = 12.sp)
                            }
                        }
                    }

                    if (showIngredientsPanel) {
                        Surface(
                            color = SmartMenuColors.SurfaceCard,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.Border),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Text(
                                    text = "Страва містить усі обрані інгредієнти:",
                                    color = SmartMenuColors.TextMuted,
                                    fontSize = 11.sp
                                )
                                FlowRow(
                                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                                    verticalArrangement = Arrangement.spacedBy(6.dp)
                                ) {
                                    filters.ingredients.forEach { ing ->
                                        val checked = ing.id in selectedIngredientIds
                                        MenuFilterChip(
                                            label = if (checked) "✓ ${ing.name}" else ing.name,
                                            selected = checked,
                                            onClick = {
                                                if (checked) selectedIngredientIds.remove(ing.id)
                                                else selectedIngredientIds.add(ing.id)
                                            }
                                        )
                                    }
                                }
                            }
                        }
                    }
                }

                Text(
                    text = "Знайдено страв: $totalDishes",
                    color = SmartMenuColors.TextSecondary,
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium
                )
            }
        }

        // Список страв (у стилі прототипу гостьового меню)
        when {
            isDishesLoading -> {
                item { LoadingStateView("Завантаження страв меню...") }
            }
            dishesError != null -> {
                item {
                    ErrorStateCard(
                        message = dishesError!!,
                        onRetry = { loadDishes() }
                    )
                }
            }
            dishes.isEmpty() -> {
                item {
                    EmptyStateCard(
                        title = if (hasActiveFilters) "Страв за фільтрами не знайдено" else "Меню закладу поки порожнє",
                        subtitle = if (hasActiveFilters) {
                            "Спробуйте змінити запит або скинути вибрані категорію й інгредієнти."
                        } else {
                            "Адміністратор ще не додав доступні позиції до цього меню."
                        },
                        icon = Icons.Rounded.RestaurantMenu,
                        actionLabel = if (hasActiveFilters) "Скинути умови пошуку" else null,
                        onAction = if (hasActiveFilters) {
                            {
                                searchQuery = ""
                                debouncedQuery = ""
                                selectedCategoryId = null
                                selectedIngredientIds.clear()
                            }
                        } else null
                    )
                }
            }
            else -> {
                items(dishes, key = { it.id }) { dish ->
                    GuestDishPrototypeCard(
                        dish = dish,
                        onClick = { onOpenDishDetails(dish.id, null) }
                    )
                }
            }
        }

        // Секція відгуків про заклад (4.9, 4.10)
        item {
            HorizontalDivider(color = SmartMenuColors.Border, modifier = Modifier.padding(vertical = 4.dp))
            RestaurantReviewsBlock(
                container = container,
                restaurantId = restaurantId,
                currentSession = currentSession,
                reviews = restReviews,
                isLoading = isReviewsLoading,
                error = reviewsError,
                onRetry = { loadRestaurantReviews() },
                onReviewsChanged = { restReviews = it },
                onOpenLogin = onOpenLogin,
                onShowToast = onShowToast
            )
        }

        item { Spacer(Modifier.height(16.dp)) }
    }
}

@Composable
private fun MenuFilterChip(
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
            modifier = Modifier.padding(horizontal = 13.dp, vertical = 7.dp)
        )
    }
}

/**
 * Картка страви гостьового меню відповідно до прототипу (Знімок 155623):
 * фото зверху, діагональний штамп НЕДОСТУПНО для стоп-листа, плейсхолдер "Фото готується",
 * категорія, назва, опис, бурштинова ціна та кнопка переходу / бейдж Недоступно.
 */
@Composable
private fun GuestDishPrototypeCard(
    dish: DishSearchItemDto,
    onClick: () -> Unit
) {
    val status = DishStatus.fromApi(dish.status)
    val isUnavailable = status == DishStatus.UNAVAILABLE
    val photoUrl = ApiClient.resolveMediaUrl(dish.imageUrl)

    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(18.dp),
        border = BorderStroke(
            1.dp,
            if (isUnavailable) SmartMenuColors.ErrorBorder else SmartMenuColors.Border
        ),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onClick() }
    ) {
        Column {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(175.dp)
                    .background(SmartMenuColors.SurfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                if (photoUrl != null) {
                    AsyncImage(
                        model = photoUrl,
                        contentDescription = dish.title,
                        modifier = Modifier
                            .fillMaxSize()
                            .alpha(if (isUnavailable) 0.45f else 1f),
                        contentScale = ContentScale.Crop
                    )
                } else {
                    Column(
                        horizontalAlignment = Alignment.CenterHorizontally,
                        verticalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.Restaurant,
                            contentDescription = null,
                            tint = SmartMenuColors.TextMuted,
                            modifier = Modifier.size(30.dp)
                        )
                        Text("Фото готується", color = SmartMenuColors.TextMuted, fontSize = 12.sp)
                    }
                }

                if (isUnavailable) {
                    Box(
                        modifier = Modifier
                            .rotate(-8f)
                            .border(2.dp, SmartMenuColors.Error, RoundedCornerShape(8.dp))
                            .background(SmartMenuColors.ErrorContainer.copy(alpha = 0.88f), RoundedCornerShape(8.dp))
                            .padding(horizontal = 14.dp, vertical = 6.dp)
                    ) {
                        Text(
                            text = "НЕДОСТУПНО",
                            color = SmartMenuColors.Error,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 14.sp,
                            letterSpacing = 1.5.sp
                        )
                    }
                }
            }

            Column(
                modifier = Modifier.padding(14.dp),
                verticalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                Text(
                    text = dish.category,
                    color = SmartMenuColors.TextMuted,
                    fontSize = 11.sp,
                    fontWeight = FontWeight.Medium
                )
                Text(
                    text = dish.title,
                    color = SmartMenuColors.TextPrimary,
                    fontWeight = FontWeight.Bold,
                    fontSize = 16.sp,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                if (!dish.description.isNullOrBlank()) {
                    Text(
                        text = dish.description,
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 12.sp,
                        maxLines = 2,
                        overflow = TextOverflow.Ellipsis
                    )
                }

                Spacer(Modifier.height(2.dp))

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = Formatters.formatPrice(dish.price),
                        color = SmartMenuColors.Amber,
                        fontWeight = FontWeight.Bold,
                        fontSize = 17.sp
                    )

                    if (isUnavailable) {
                        Surface(
                            color = SmartMenuColors.ErrorContainer,
                            shape = RoundedCornerShape(10.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder)
                        ) {
                            Text(
                                text = "Недоступно",
                                color = SmartMenuColors.Error,
                                fontSize = 11.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                            )
                        }
                    } else {
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(SmartMenuColors.Amber),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.ChevronRight,
                                contentDescription = "Відкрити картку страви",
                                tint = SmartMenuColors.OnAmber,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DishRecommendationsBlock(
    currentSession: UserSession?,
    recommendations: RecommendationResponseDto?,
    isLoading: Boolean,
    error: String?,
    onRetry: () -> Unit,
    onOpenLogin: () -> Unit,
    onDishClick: (RecommendationDishDto) -> Unit
) {
    Surface(
        color = SmartMenuColors.Surface,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (currentSession == null) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(3.dp)) {
                        Text("ПЕРСОНАЛЬНІ РЕКОМЕНДАЦІЇ", style = MaterialTheme.typography.labelSmall)
                        Text(
                            text = "Увійдіть, щоб бачити добірку страв під ваш смак",
                            color = SmartMenuColors.TextSecondary,
                            fontSize = 12.sp
                        )
                    }
                    TextButton(onClick = onOpenLogin) {
                        Text("Увійти", color = SmartMenuColors.Amber, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                }
                return@Column
            }

            when {
                isLoading -> {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        CircularProgressIndicator(
                            modifier = Modifier.size(18.dp),
                            color = SmartMenuColors.Amber,
                            strokeWidth = 2.dp
                        )
                        Text("Підбираємо рекомендації...", color = SmartMenuColors.TextSecondary, fontSize = 13.sp)
                    }
                }
                error != null -> {
                    // Збій рекомендацій не блокує меню (IR-6 / 4.15)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Text(
                            text = "Рекомендації тимчасово недоступні. Меню працює у звичайному режимі.",
                            color = SmartMenuColors.TextSecondary,
                            fontSize = 12.sp,
                            modifier = Modifier.weight(1f)
                        )
                        TextButton(onClick = onRetry) {
                            Text("Повторити", color = SmartMenuColors.Amber, fontSize = 12.sp)
                        }
                    }
                }
                recommendations == null || recommendations.items.isEmpty() -> {
                    Text("РЕКОМЕНДАЦІЇ", style = MaterialTheme.typography.labelSmall)
                    Text(
                        text = "Наразі немає доступних рекомендацій у цьому закладі.",
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 12.sp
                    )
                }
                else -> {
                    val isPersonal = recommendations.kind.equals("Personal", ignoreCase = true)
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.SpaceBetween,
                        verticalAlignment = Alignment.CenterVertically
                    ) {
                        Column(modifier = Modifier.weight(1f)) {
                            Text(
                                text = if (isPersonal) "ПЕРСОНАЛЬНО ДЛЯ ВАС" else "БАЗОВА ДОБІРКА (ПОПУЛЯРНЕ)",
                                style = MaterialTheme.typography.labelSmall
                            )
                            Text(
                                text = if (isPersonal) {
                                    "На основі ваших смаків та оцінок однодумців"
                                } else {
                                    "Оцініть ще ${(recommendations.personalizationThreshold - recommendations.userRatingCount).coerceAtLeast(0)} страв для персональних рекомендацій"
                                },
                                color = SmartMenuColors.TextSecondary,
                                fontSize = 11.sp
                            )
                        }
                        Surface(
                            color = if (isPersonal) SmartMenuColors.Amber else SmartMenuColors.SurfaceElevated,
                            shape = RoundedCornerShape(8.dp)
                        ) {
                            Text(
                                text = if (isPersonal) "Персонально" else "Базова",
                                color = if (isPersonal) SmartMenuColors.OnAmber else SmartMenuColors.TextSecondary,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                            )
                        }
                    }

                    LazyRow(horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                        items(recommendations.items, key = { it.id }) { item ->
                            val photoUrl = ApiClient.resolveMediaUrl(item.imageUrl)
                            Surface(
                                color = SmartMenuColors.SurfaceCard,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, SmartMenuColors.Border),
                                modifier = Modifier
                                    .width(175.dp)
                                    .clickable { onDishClick(item) }
                            ) {
                                Column {
                                    Box(
                                        modifier = Modifier
                                            .fillMaxWidth()
                                            .height(100.dp)
                                            .background(SmartMenuColors.SurfaceElevated),
                                        contentAlignment = Alignment.Center
                                    ) {
                                        if (photoUrl != null) {
                                            AsyncImage(
                                                model = photoUrl,
                                                contentDescription = item.title,
                                                modifier = Modifier.fillMaxSize(),
                                                contentScale = ContentScale.Crop
                                            )
                                        } else {
                                            Icon(
                                                imageVector = Icons.Rounded.Restaurant,
                                                contentDescription = null,
                                                tint = SmartMenuColors.TextMuted
                                            )
                                        }
                                    }
                                    Column(
                                        modifier = Modifier.padding(10.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Text(
                                            text = item.title,
                                            color = SmartMenuColors.TextPrimary,
                                            fontWeight = FontWeight.SemiBold,
                                            fontSize = 13.sp,
                                            maxLines = 2,
                                            overflow = TextOverflow.Ellipsis
                                        )
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            Text(
                                                text = Formatters.formatPrice(item.price),
                                                color = SmartMenuColors.Amber,
                                                fontWeight = FontWeight.Bold,
                                                fontSize = 13.sp
                                            )
                                            if (item.averageRating != null) {
                                                Text(
                                                    text = "★ ${Formatters.formatDecimal(item.averageRating)}",
                                                    color = SmartMenuColors.StarGold,
                                                    fontSize = 11.sp,
                                                    fontWeight = FontWeight.SemiBold
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun RestaurantReviewsBlock(
    container: AppContainer,
    restaurantId: Int,
    currentSession: UserSession?,
    reviews: List<ReviewDto>,
    isLoading: Boolean,
    error: String?,
    onRetry: () -> Unit,
    onReviewsChanged: (List<ReviewDto>) -> Unit,
    onOpenLogin: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var reviewText by remember(restaurantId) { mutableStateOf("") }
    var editingReviewId by remember(restaurantId) { mutableStateOf<Int?>(null) }
    var formError by remember { mutableStateOf<String?>(null) }
    var isSubmitting by remember { mutableStateOf(false) }

    var deletingReview by remember { mutableStateOf<ReviewDto?>(null) }
    var isDeleting by remember { mutableStateOf(false) }

    Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
        Text("ВІДГУКИ ПРО ЗАКЛАД", style = MaterialTheme.typography.labelSmall)
        Text("Враження гостей (${reviews.size})", style = MaterialTheme.typography.titleLarge)

        if (currentSession != null) {
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(14.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text(
                        text = if (editingReviewId != null) "Редагування вашого відгуку" else "Залишити відгук про заклад",
                        color = SmartMenuColors.TextPrimary,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp
                    )
                    SmartMenuTextField(
                        value = reviewText,
                        onValueChange = { reviewText = it; formError = null },
                        label = "Текст відгуку *",
                        placeholder = "Поділіться враженнями від атмосфери, сервісу та кухні...",
                        errorText = formError,
                        singleLine = false,
                        minLines = 2,
                        maxChars = 2000,
                        enabled = !isSubmitting
                    )
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (editingReviewId != null) {
                            DarkSecondaryButton(
                                text = "Скасувати",
                                enabled = !isSubmitting,
                                onClick = {
                                    editingReviewId = null
                                    reviewText = ""
                                    formError = null
                                },
                                modifier = Modifier.weight(1f)
                            )
                        }
                        AmberPrimaryButton(
                            text = if (isSubmitting) "Збереження..." else if (editingReviewId != null) "Оновити" else "Опублікувати",
                            isLoading = isSubmitting,
                            onClick = {
                                if (reviewText.isBlank()) {
                                    formError = "Вкажіть текст відгуку."
                                    return@AmberPrimaryButton
                                }
                                isSubmitting = true
                                formError = null
                                val targetEditId = editingReviewId
                                scope.launch {
                                    val res = if (targetEditId != null) {
                                        container.menuRepository.updateReview(targetEditId, reviewText)
                                    } else {
                                        container.menuRepository.createRestaurantReview(restaurantId, reviewText)
                                    }
                                    when (res) {
                                        is RepoResult.Success -> {
                                            isSubmitting = false
                                            val updatedList = if (targetEditId != null) {
                                                reviews.map { if (it.id == targetEditId) res.data else it }
                                            } else {
                                                listOf(res.data) + reviews
                                            }
                                            onReviewsChanged(updatedList)
                                            reviewText = ""
                                            editingReviewId = null
                                            onShowToast(
                                                ToastMessage(
                                                    if (targetEditId != null) "Відгук оновлено." else "Відгук про заклад опубліковано.",
                                                    ToastType.SUCCESS
                                                )
                                            )
                                        }
                                        is RepoResult.Failure -> {
                                            isSubmitting = false
                                            // Введений текст зберігається при помилці мережі (4.9)
                                            formError = "${res.error.message} Введений текст збережено."
                                        }
                                    }
                                }
                            },
                            modifier = Modifier.weight(1f)
                        )
                    }
                }
            }
        } else {
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "Увійдіть, щоб залишити відгук про цей заклад.",
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 13.sp,
                        modifier = Modifier.weight(1f)
                    )
                    TextButton(onClick = onOpenLogin) {
                        Text("Увійти", color = SmartMenuColors.Amber, fontWeight = FontWeight.Bold)
                    }
                }
            }
        }

        when {
            isLoading -> LoadingStateView("Завантаження відгуків...")
            error != null -> ErrorStateCard(message = error, onRetry = onRetry)
            reviews.isEmpty() -> {
                Text(
                    text = "Поки що немає відгуків про цей заклад. Станьте першим!",
                    color = SmartMenuColors.TextMuted,
                    fontSize = 13.sp
                )
            }
            else -> {
                reviews.forEach { review ->
                    val isAuthor = currentSession != null && review.userId == currentSession.id
                    PublicReviewCard(
                        review = review,
                        isAuthor = isAuthor,
                        onEdit = {
                            editingReviewId = review.id
                            reviewText = review.text
                            formError = null
                        },
                        onDelete = { deletingReview = review }
                    )
                }
            }
        }
    }

    if (deletingReview != null) {
        AlertDialog(
            onDismissRequest = { if (!isDeleting) deletingReview = null },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Видалити відгук?", fontWeight = FontWeight.Bold) },
            text = { Text("Ви впевнені, що хочете видалити свій відгук? Цю дію неможливо скасувати.") },
            confirmButton = {
                Button(
                    enabled = !isDeleting,
                    colors = ButtonDefaults.buttonColors(containerColor = SmartMenuColors.Error),
                    onClick = {
                        val id = deletingReview!!.id
                        isDeleting = true
                        scope.launch {
                            when (val res = container.menuRepository.deleteReview(id)) {
                                is RepoResult.Success -> {
                                    isDeleting = false
                                    onReviewsChanged(reviews.filterNot { it.id == id })
                                    if (editingReviewId == id) {
                                        editingReviewId = null
                                        reviewText = ""
                                    }
                                    deletingReview = null
                                    onShowToast(ToastMessage("Відгук видалено.", ToastType.SUCCESS))
                                }
                                is RepoResult.Failure -> {
                                    isDeleting = false
                                    deletingReview = null
                                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                }
                            }
                        }
                    }
                ) {
                    Text(if (isDeleting) "Видалення..." else "Видалити")
                }
            },
            dismissButton = {
                TextButton(enabled = !isDeleting, onClick = { deletingReview = null }) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}

@Composable
fun PublicReviewCard(
    review: ReviewDto,
    isAuthor: Boolean,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val initials = review.authorName
        .split(" ")
        .mapNotNull { it.firstOrNull()?.uppercaseChar()?.toString() }
        .take(2)
        .joinToString("")
        .ifBlank { "Г" }

    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Column(
            modifier = Modifier.padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(8.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Box(
                        modifier = Modifier
                            .size(36.dp)
                            .clip(CircleShape)
                            .background(SmartMenuColors.AmberContainer),
                        contentAlignment = Alignment.Center
                    ) {
                        Text(initials, color = SmartMenuColors.Amber, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                    }
                    Column {
                        Text(
                            text = review.authorName,
                            color = SmartMenuColors.TextPrimary,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 14.sp
                        )
                        val dateText = Formatters.formatIsoDate(review.editedAt ?: review.createdAt)
                        val suffix = if (review.editedAt != null) " • змінено" else ""
                        Text("$dateText$suffix", color = SmartMenuColors.TextMuted, fontSize = 11.sp)
                    }
                }

                Column(horizontalAlignment = Alignment.End, verticalArrangement = Arrangement.spacedBy(3.dp)) {
                    if (review.rating != null) {
                        Text(
                            text = "★".repeat(review.rating) + "☆".repeat((5 - review.rating).coerceAtLeast(0)),
                            color = SmartMenuColors.StarGold,
                            fontSize = 13.sp,
                            fontWeight = FontWeight.Bold
                        )
                    }
                    if (review.tasteMatch != null) {
                        val percent = if (review.tasteMatch <= 1.0) (review.tasteMatch * 100).toInt() else review.tasteMatch.toInt()
                        Surface(
                            color = SmartMenuColors.AmberContainer,
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = "Збіг смаку $percent%",
                                color = SmartMenuColors.Amber,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.SemiBold,
                                modifier = Modifier.padding(horizontal = 6.dp, vertical = 2.dp)
                            )
                        }
                    }
                }
            }

            Text(
                text = review.text,
                color = SmartMenuColors.TextSecondary,
                fontSize = 14.sp,
                lineHeight = 20.sp
            )

            if (isAuthor) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onEdit, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                        Icon(Icons.Rounded.Edit, contentDescription = null, tint = SmartMenuColors.Amber, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Редагувати", color = SmartMenuColors.Amber, fontSize = 12.sp)
                    }
                    TextButton(onClick = onDelete, contentPadding = PaddingValues(horizontal = 8.dp, vertical = 0.dp)) {
                        Icon(Icons.Rounded.DeleteOutline, contentDescription = null, tint = SmartMenuColors.Error, modifier = Modifier.size(15.dp))
                        Spacer(Modifier.width(4.dp))
                        Text("Видалити", color = SmartMenuColors.Error, fontSize = 12.sp)
                    }
                }
            }
        }
    }
}