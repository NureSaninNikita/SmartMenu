package com.example.smartmenu

import android.net.Uri
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.lazy.itemsIndexed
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
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.semantics.semantics
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.smartmenu.data.model.*
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.launch
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Locale
import java.util.TimeZone

private const val FILTER_ALL = -1
private const val FILTER_STOP_LIST = -2
private const val FILTER_ARCHIVED = -3

@Composable
fun AdminMenuScreen(
    container: AppContainer,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenGuestMenu: (Int) -> Unit,
    onOpenLogin: () -> Unit,
    onBack: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    // Рольова перевірка доступу + екран 403 за прототипом (4.4 / IR-1)
    if (currentSession == null || !currentSession.isRestaurantAdmin) {
        AccessDeniedScreen(
            title = "Доступ заборонено",
            description = "Керувати категоріями, стравами та стоп-листом може лише адміністратор цього закладу.",
            primaryActionLabel = "Увійти як адмін закладу",
            onPrimaryAction = onOpenLogin,
            secondaryActionLabel = "На головну",
            onSecondaryAction = onBack
        )
        return
    }

    val scope = rememberCoroutineScope()
    val managedIds = currentSession.restaurantIds
    var activeRestaurantId by remember(managedIds) { mutableIntStateOf(managedIds.first()) }

    var topMode by remember { mutableIntStateOf(0) } // 0 = Адмін: Меню, 1 = Аналітика
    var menuSubTab by remember { mutableIntStateOf(1) } // 0 = Категорії, 1 = Страви

    var restaurant by remember(activeRestaurantId) { mutableStateOf<RestaurantDto?>(null) }
    var categories by remember(activeRestaurantId) { mutableStateOf<List<MenuCategoryDto>>(emptyList()) }
    var dishes by remember(activeRestaurantId) { mutableStateOf<List<AdminDishDto>>(emptyList()) }
    var allIngredients by remember { mutableStateOf<List<DishIngredientDto>>(emptyList()) }

    var isLoading by remember(activeRestaurantId) { mutableStateOf(true) }
    var loadError by remember(activeRestaurantId) { mutableStateOf<String?>(null) }
    var isForbidden by remember(activeRestaurantId) { mutableStateOf(false) }

    fun loadAdminData(silent: Boolean = false) {
        if (!silent) isLoading = true
        loadError = null
        isForbidden = false
        val restId = activeRestaurantId

        scope.launch {
            val restRes = container.adminRepository.getRestaurant(restId)
            if (restRes is RepoResult.Success) restaurant = restRes.data

            val catRes = container.adminRepository.getCategories(restId)
            val dishRes = container.adminRepository.getDishes(restId)
            val ingRes = container.adminRepository.getAllIngredients()

            if (ingRes is RepoResult.Success) {
                allIngredients = ingRes.data
            }

            when {
                catRes is RepoResult.Failure && catRes.error.isForbidden -> {
                    isForbidden = true
                    isLoading = false
                }
                dishRes is RepoResult.Failure && dishRes.error.isForbidden -> {
                    isForbidden = true
                    isLoading = false
                }
                catRes is RepoResult.Failure -> {
                    loadError = catRes.error.message
                    isLoading = false
                }
                dishRes is RepoResult.Failure -> {
                    loadError = dishRes.error.message
                    isLoading = false
                }
                catRes is RepoResult.Success && dishRes is RepoResult.Success -> {
                    categories = catRes.data.sortedWith(compareBy({ it.sortOrder }, { it.id }))
                    dishes = dishRes.data
                    isLoading = false
                }
            }
        }
    }

    LaunchedEffect(activeRestaurantId) { loadAdminData() }

    // Автоматичне відновлення при поверненні мережі (4.16)
    LaunchedEffect(isOnline) {
        if (isOnline && loadError != null) {
            loadAdminData()
        }
    }

    if (isForbidden) {
        AccessDeniedScreen(
            title = "Доступ заборонено",
            description = "Сервер відхилив доступ до керування цим закладом (403). Перевірте права облікового запису.",
            primaryActionLabel = "Увійти іншим акаунтом",
            onPrimaryAction = onOpenLogin,
            secondaryActionLabel = "На головну",
            onSecondaryAction = onBack
        )
        return
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
    ) {
        // Верхня панель режимів згідно з прототипом
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            if (restaurant != null) {
                Text(
                    text = buildString {
                        append(restaurant!!.name)
                        restaurant!!.city?.takeIf { it.isNotBlank() }?.let { append(" • $it") }
                    },
                    color = SmartMenuColors.TextSecondary,
                    fontSize = 12.sp,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            // Якщо адміністратору призначено кілька закладів — даємо перемикач
            if (managedIds.size > 1) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    managedIds.forEach { restId ->
                        AdminFilterPill(
                            label = "Заклад #$restId",
                            selected = restId == activeRestaurantId,
                            onClick = { activeRestaurantId = restId }
                        )
                    }
                }
            }

            SegmentedBar(
                items = listOf("Адмін: Меню", "Меню Гостя", "Аналітика"),
                selectedIndex = if (topMode == 0) 0 else 2,
                onSelect = { idx ->
                    when (idx) {
                        0 -> topMode = 0
                        1 -> onOpenGuestMenu(activeRestaurantId)
                        2 -> topMode = 1
                    }
                }
            )

            if (topMode == 0) {
                // Підтаби "Категорії" | "Страви" (стиль прототипу)
                Surface(
                    color = SmartMenuColors.Surface,
                    shape = RoundedCornerShape(12.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Border),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(3.dp),
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        listOf("Категорії", "Страви").forEachIndexed { idx, label ->
                            val selected = menuSubTab == idx
                            Box(
                                modifier = Modifier
                                    .weight(1f)
                                    .clip(RoundedCornerShape(9.dp))
                                    .background(if (selected) SmartMenuColors.SurfaceElevated else Color.Transparent)
                                    .clickable { menuSubTab = idx }
                                    .padding(vertical = 9.dp),
                                contentAlignment = Alignment.Center
                            ) {
                                Text(
                                    text = label,
                                    color = if (selected) SmartMenuColors.Amber else SmartMenuColors.TextSecondary,
                                    fontWeight = if (selected) FontWeight.Bold else FontWeight.Medium,
                                    fontSize = 13.sp
                                )
                            }
                        }
                    }
                }
            }
        }

        when {
            topMode == 1 -> AdminAnalyticsTab(
                container = container,
                restaurantId = activeRestaurantId,
                isOnline = isOnline
            )
            isLoading -> LoadingStateView("Завантаження панелі керування...")
            loadError != null -> Box(Modifier.padding(16.dp)) {
                ErrorStateCard(
                    message = loadError!!,
                    onRetry = { loadAdminData() }
                )
            }
            menuSubTab == 0 -> AdminCategoriesTab(
                container = container,
                restaurantId = activeRestaurantId,
                categories = categories,
                dishes = dishes,
                onCategoriesUpdated = { categories = it },
                onRefresh = { loadAdminData(silent = true) },
                onShowToast = onShowToast
            )
            else -> AdminDishesTab(
                container = container,
                restaurantId = activeRestaurantId,
                categories = categories,
                dishes = dishes,
                allIngredients = allIngredients,
                onIngredientsUpdated = { allIngredients = it },
                onDishesUpdated = { dishes = it },
                onRefresh = { loadAdminData(silent = true) },
                onShowToast = onShowToast
            )
        }
    }
}

// ==========================================
// ВКЛАДКА 1: КЕРУВАННЯ КАТЕГОРІЯМИ (4.5 / FR-12)
// ==========================================
@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun AdminCategoriesTab(
    container: AppContainer,
    restaurantId: Int,
    categories: List<MenuCategoryDto>,
    dishes: List<AdminDishDto>,
    onCategoriesUpdated: (List<MenuCategoryDto>) -> Unit,
    onRefresh: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var isReordering by remember { mutableStateOf(false) }
    var showCreateSheet by remember { mutableStateOf(false) }
    var editingCategory by remember { mutableStateOf<MenuCategoryDto?>(null) }

    var categoryNameInput by remember { mutableStateOf("") }
    var categoryDescInput by remember { mutableStateOf("") }
    var sheetFieldError by remember { mutableStateOf<String?>(null) }
    var sheetBannerError by remember { mutableStateOf<String?>(null) }
    var isSheetBusy by remember { mutableStateOf(false) }

    var confirmDeleteCategory by remember { mutableStateOf<MenuCategoryDto?>(null) }

    // Кількість прив'язаних страв (Backend забороняє видалення категорії, якщо є будь-які страви з її CategoryId)
    val dishCountByCategory = remember(dishes) {
        dishes.groupingBy { it.categoryId }.eachCount()
    }
    val activeDishCountByCategory = remember(dishes) {
        dishes.filter { !it.status.equals("Archived", ignoreCase = true) }
            .groupingBy { it.categoryId }
            .eachCount()
    }

    fun moveCategory(index: Int, delta: Int) {
        if (isReordering) return
        val targetIndex = index + delta
        if (targetIndex !in categories.indices) return

        val previous = categories
        val reordered = categories.toMutableList().apply {
            val item = removeAt(index)
            add(targetIndex, item)
        }
        onCategoriesUpdated(reordered)
        isReordering = true

        scope.launch {
            when (val res = container.adminRepository.reorderCategories(restaurantId, reordered.map { it.id })) {
                is RepoResult.Success -> {
                    onCategoriesUpdated(res.data)
                    isReordering = false
                    onShowToast(ToastMessage("Порядок категорій збережено", ToastType.SUCCESS))
                }
                is RepoResult.Failure -> {
                    // Відкат при помилці мережі (відповідає прототипу)
                    onCategoriesUpdated(previous)
                    isReordering = false
                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                }
            }
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                Text("СТРУКТУРА МЕНЮ", style = MaterialTheme.typography.labelSmall)
                Text(
                    text = "Категорії меню (${categories.size})",
                    style = MaterialTheme.typography.headlineMedium
                )
            }
        }

        item {
            AmberPrimaryButton(
                text = "+ Додати категорію",
                onClick = {
                    categoryNameInput = ""
                    categoryDescInput = ""
                    sheetFieldError = null
                    sheetBannerError = null
                    editingCategory = null
                    showCreateSheet = true
                }
            )
        }

        if (categories.isEmpty()) {
            item {
                EmptyStateCard(
                    title = "Категорій ще немає",
                    subtitle = "Створіть першу категорію меню (наприклад, «Перші страви» або «Напої»), щоб додавати до неї страви.",
                    icon = Icons.Rounded.Category
                )
            }
        } else {
            itemsIndexed(categories, key = { _, cat -> cat.id }) { index, category ->
                val activeCount = activeDishCountByCategory[category.id] ?: 0
                Surface(
                    color = SmartMenuColors.SurfaceCard,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Border),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Row(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 14.dp, vertical = 12.dp),
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(12.dp)
                    ) {
                        // Бурштиновий бейдж #1..#N (з прототипу)
                        Box(
                            modifier = Modifier
                                .size(34.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(SmartMenuColors.Amber),
                            contentAlignment = Alignment.Center
                        ) {
                            Text(
                                text = "#${index + 1}",
                                color = SmartMenuColors.OnAmber,
                                fontWeight = FontWeight.ExtraBold,
                                fontSize = 12.sp
                            )
                        }

                        Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                            Text(
                                text = category.name,
                                color = SmartMenuColors.TextPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 15.sp,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                            Text(
                                text = formatDishCountUa(activeCount),
                                color = SmartMenuColors.TextMuted,
                                fontSize = 12.sp
                            )
                        }

                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            SmallSquareIconButton(
                                icon = Icons.Rounded.KeyboardArrowUp,
                                contentDescription = "Перемістити вгору",
                                enabled = !isReordering && index > 0,
                                tint = SmartMenuColors.TextPrimary,
                                onClick = { moveCategory(index, -1) }
                            )
                            SmallSquareIconButton(
                                icon = Icons.Rounded.KeyboardArrowDown,
                                contentDescription = "Перемістити вниз",
                                enabled = !isReordering && index < categories.lastIndex,
                                tint = SmartMenuColors.TextPrimary,
                                onClick = { moveCategory(index, 1) }
                            )
                            SmallSquareIconButton(
                                icon = Icons.Rounded.Edit,
                                contentDescription = "Редагувати категорію",
                                enabled = !isReordering,
                                tint = SmartMenuColors.Amber,
                                onClick = {
                                    editingCategory = category
                                    categoryNameInput = category.name
                                    categoryDescInput = category.description.orEmpty()
                                    sheetFieldError = null
                                    sheetBannerError = null
                                    showCreateSheet = true
                                }
                            )
                        }
                    }
                }
            }
        }
    }

    // ModalBottomSheet створення / редагування категорії (відповідає прототипам 155604 та 155616)
    if (showCreateSheet) {
        val currentEdit = editingCategory
        val totalLinkedDishes = currentEdit?.let { dishCountByCategory[it.id] ?: 0 } ?: 0

        ModalBottomSheet(
            onDismissRequest = { if (!isSheetBusy) showCreateSheet = false },
            containerColor = SmartMenuColors.Surface,
            contentColor = SmartMenuColors.TextPrimary
        ) {
            Column(
                modifier = Modifier
                    .fillMaxWidth()
                    .padding(horizontal = 20.dp)
                    .padding(bottom = 28.dp),
                verticalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column {
                        Text(
                            text = if (currentEdit == null) "НОВА КАТЕГОРІЯ" else "РЕДАГУВАННЯ",
                            style = MaterialTheme.typography.labelSmall
                        )
                        Text(
                            text = if (currentEdit == null) "Додати категорію" else "Змінити назву",
                            style = MaterialTheme.typography.headlineMedium
                        )
                    }
                    IconButton(
                        enabled = !isSheetBusy,
                        onClick = { showCreateSheet = false }
                    ) {
                        Icon(Icons.Rounded.Close, contentDescription = "Закрити", tint = SmartMenuColors.TextSecondary)
                    }
                }

                SmartMenuTextField(
                    value = categoryNameInput,
                    onValueChange = {
                        categoryNameInput = it
                        sheetFieldError = null
                        sheetBannerError = null
                    },
                    label = "Назва категорії *",
                    placeholder = "Наприклад, Салати",
                    errorText = sheetFieldError,
                    maxChars = 150,
                    enabled = !isSheetBusy
                )

                SmartMenuTextField(
                    value = categoryDescInput,
                    onValueChange = { categoryDescInput = it },
                    label = "Опис (необов'язково)",
                    placeholder = "Короткий опис розділу меню",
                    singleLine = false,
                    minLines = 2,
                    maxChars = 500,
                    enabled = !isSheetBusy
                )

                if (!sheetBannerError.isNullOrBlank()) {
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
                                text = sheetBannerError!!,
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 12.sp
                            )
                        }
                    }
                }

                AmberPrimaryButton(
                    text = if (isSheetBusy) "Збереження..." else "Зберегти",
                    isLoading = isSheetBusy,
                    onClick = {
                        if (categoryNameInput.isBlank()) {
                            sheetFieldError = "Введіть назву категорії"
                            return@AmberPrimaryButton
                        }
                        isSheetBusy = true
                        sheetFieldError = null
                        sheetBannerError = null
                        scope.launch {
                            val res = if (currentEdit == null) {
                                container.adminRepository.createCategory(
                                    restaurantId = restaurantId,
                                    name = categoryNameInput,
                                    description = categoryDescInput
                                )
                            } else {
                                container.adminRepository.updateCategory(
                                    restaurantId = restaurantId,
                                    categoryId = currentEdit.id,
                                    name = categoryNameInput,
                                    description = categoryDescInput
                                )
                            }
                            when (res) {
                                is RepoResult.Success -> {
                                    isSheetBusy = false
                                    showCreateSheet = false
                                    val updated = if (currentEdit == null) {
                                        categories + res.data
                                    } else {
                                        categories.map { if (it.id == currentEdit.id) res.data else it }
                                    }
                                    onCategoriesUpdated(updated.sortedWith(compareBy({ it.sortOrder }, { it.id })))
                                    onShowToast(
                                        ToastMessage(
                                            if (currentEdit == null) "Категорію додано" else "Назву категорії оновлено",
                                            ToastType.SUCCESS
                                        )
                                    )
                                }
                                is RepoResult.Failure -> {
                                    isSheetBusy = false
                                    sheetBannerError = res.error.message
                                }
                            }
                        }
                    }
                )

                DarkSecondaryButton(
                    text = "Скасувати",
                    enabled = !isSheetBusy,
                    onClick = { showCreateSheet = false }
                )

                if (currentEdit != null) {
                    TextButton(
                        enabled = !isSheetBusy,
                        onClick = {
                            if (totalLinkedDishes > 0) {
                                sheetBannerError = "Неможливо видалити: у категорії є ${formatDishCountUa(totalLinkedDishes)}. Спочатку перемістіть страви до іншої категорії."
                            } else {
                                confirmDeleteCategory = currentEdit
                            }
                        },
                        modifier = Modifier.align(Alignment.CenterHorizontally)
                    ) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = null,
                            tint = SmartMenuColors.Error,
                            modifier = Modifier.size(18.dp)
                        )
                        Spacer(Modifier.width(6.dp))
                        Text(
                            text = "Видалити категорію",
                            color = SmartMenuColors.Error,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }
    }

    if (confirmDeleteCategory != null) {
        val target = confirmDeleteCategory!!
        AlertDialog(
            onDismissRequest = { if (!isSheetBusy) confirmDeleteCategory = null },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Видалити категорію?", fontWeight = FontWeight.Bold) },
            text = { Text("Ви дійсно хочете видалити категорію «${target.name}»?") },
            confirmButton = {
                Button(
                    enabled = !isSheetBusy,
                    colors = ButtonDefaults.buttonColors(containerColor = SmartMenuColors.Error),
                    onClick = {
                        isSheetBusy = true
                        scope.launch {
                            when (val res = container.adminRepository.deleteCategory(restaurantId, target.id)) {
                                is RepoResult.Success -> {
                                    isSheetBusy = false
                                    confirmDeleteCategory = null
                                    showCreateSheet = false
                                    onCategoriesUpdated(categories.filterNot { it.id == target.id })
                                    onShowToast(ToastMessage("Категорію видалено", ToastType.SUCCESS))
                                    onRefresh()
                                }
                                is RepoResult.Failure -> {
                                    isSheetBusy = false
                                    confirmDeleteCategory = null
                                    sheetBannerError = res.error.message
                                }
                            }
                        }
                    }
                ) {
                    Text(if (isSheetBusy) "Видалення..." else "Видалити")
                }
            },
            dismissButton = {
                TextButton(enabled = !isSheetBusy, onClick = { confirmDeleteCategory = null }) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}

// ==========================================
// ВКЛАДКА 2: КЕРУВАННЯ СТРАВАМИ, СТОП-ЛИСТОМ ТА АРХІВОМ (4.6, 4.8, 4.11)
// ==========================================
@Composable
private fun AdminDishesTab(
    container: AppContainer,
    restaurantId: Int,
    categories: List<MenuCategoryDto>,
    dishes: List<AdminDishDto>,
    allIngredients: List<DishIngredientDto>,
    onIngredientsUpdated: (List<DishIngredientDto>) -> Unit,
    onDishesUpdated: (List<AdminDishDto>) -> Unit,
    onRefresh: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var selectedFilter by remember { mutableIntStateOf(FILTER_ALL) }
    var pendingAvailabilityDishId by remember { mutableStateOf<Int?>(null) }

    var showDishForm by remember { mutableStateOf(false) }
    var editingDish by remember { mutableStateOf<AdminDishDto?>(null) }

    var dishToArchive by remember { mutableStateOf<AdminDishDto?>(null) }
    var isArchiving by remember { mutableStateOf(false) }

    val categoryNameById = remember(categories) {
        categories.associate { it.id to it.name }
    }

    val activeDishesCount = remember(dishes) {
        dishes.count { !it.status.equals("Archived", ignoreCase = true) }
    }

    val filteredDishes = remember(dishes, selectedFilter) {
        when (selectedFilter) {
            FILTER_ALL -> dishes.filter { !it.status.equals("Archived", ignoreCase = true) }
            FILTER_STOP_LIST -> dishes.filter { it.status.equals("Unavailable", ignoreCase = true) }
            FILTER_ARCHIVED -> dishes.filter { it.status.equals("Archived", ignoreCase = true) }
            else -> dishes.filter {
                it.categoryId == selectedFilter && !it.status.equals("Archived", ignoreCase = true)
            }
        }
    }

    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(12.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Text("МЕНЮ РЕСТОРАНУ", style = MaterialTheme.typography.labelSmall)
                    Text(
                        text = "Страви ($activeDishesCount)",
                        style = MaterialTheme.typography.headlineMedium
                    )
                }

                // Горизонтальні фільтри (з прототипу: Усі | Категорії... | Стоп-лист | Архів)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    AdminFilterPill(
                        label = "Усі",
                        selected = selectedFilter == FILTER_ALL,
                        onClick = { selectedFilter = FILTER_ALL }
                    )
                    categories.forEach { cat ->
                        AdminFilterPill(
                            label = cat.name,
                            selected = selectedFilter == cat.id,
                            onClick = { selectedFilter = cat.id }
                        )
                    }
                    AdminFilterPill(
                        label = "Стоп-лист",
                        selected = selectedFilter == FILTER_STOP_LIST,
                        onClick = { selectedFilter = FILTER_STOP_LIST }
                    )
                    AdminFilterPill(
                        label = "Архів",
                        selected = selectedFilter == FILTER_ARCHIVED,
                        onClick = { selectedFilter = FILTER_ARCHIVED }
                    )
                }

                AmberPrimaryButton(
                    text = "+ Додати страву",
                    enabled = categories.isNotEmpty(),
                    onClick = {
                        editingDish = null
                        showDishForm = true
                    }
                )
                if (categories.isEmpty()) {
                    Text(
                        text = "Спочатку створіть хоча б одну категорію на вкладці «Категорії».",
                        color = SmartMenuColors.TextMuted,
                        fontSize = 12.sp
                    )
                }
            }
        }

        if (filteredDishes.isEmpty()) {
            item {
                EmptyStateCard(
                    title = when (selectedFilter) {
                        FILTER_STOP_LIST -> "Стоп-лист порожній"
                        FILTER_ARCHIVED -> "Архів страв порожній"
                        else -> "Страв у цьому розділі немає"
                    },
                    subtitle = when (selectedFilter) {
                        FILTER_STOP_LIST -> "Усі активні страви наразі доступні для гостей."
                        FILTER_ARCHIVED -> "Архівовані страви з'являтимуться тут зі збереженням історичних оцінок і відгуків."
                        else -> "Додайте нову страву кнопкою вище."
                    },
                    icon = Icons.Rounded.RestaurantMenu
                )
            }
        } else {
            items(filteredDishes, key = { it.id }) { dish ->
                val status = DishStatus.fromApi(dish.status)
                val isArchived = status == DishStatus.ARCHIVED
                val isAvailable = status == DishStatus.AVAILABLE
                val isUpdating = pendingAvailabilityDishId == dish.id
                val thumbUrl = ApiClient.resolveMediaUrl(dish.photos.minByOrNull { it.position }?.imageUrl)

                Surface(
                    color = SmartMenuColors.SurfaceCard,
                    shape = RoundedCornerShape(16.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Border),
                    modifier = Modifier.fillMaxWidth()
                ) {
                    Column(
                        modifier = Modifier.padding(12.dp),
                        verticalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.spacedBy(12.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Box(
                                modifier = Modifier
                                    .size(64.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(SmartMenuColors.SurfaceElevated),
                                contentAlignment = Alignment.Center
                            ) {
                                if (thumbUrl != null) {
                                    AsyncImage(
                                        model = thumbUrl,
                                        contentDescription = dish.name,
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Crop
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Rounded.Restaurant,
                                        contentDescription = null,
                                        tint = SmartMenuColors.TextMuted,
                                        modifier = Modifier.size(24.dp)
                                    )
                                }
                            }

                            Column(
                                modifier = Modifier.weight(1f),
                                verticalArrangement = Arrangement.spacedBy(3.dp)
                            ) {
                                Text(
                                    text = categoryNameById[dish.categoryId] ?: "Категорія #${dish.categoryId}",
                                    color = SmartMenuColors.TextMuted,
                                    fontSize = 11.sp
                                )
                                Text(
                                    text = dish.name,
                                    color = SmartMenuColors.TextPrimary,
                                    fontWeight = FontWeight.SemiBold,
                                    fontSize = 15.sp,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                                Row(
                                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Text(
                                        text = Formatters.formatPrice(dish.price),
                                        color = SmartMenuColors.Amber,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp
                                    )
                                    dish.weightGrams?.let { weight ->
                                        Text(
                                            text = "${Formatters.formatDecimal(weight)} г",
                                            color = SmartMenuColors.TextMuted,
                                            fontSize = 12.sp
                                        )
                                    }
                                    if (dish.photos.isNotEmpty()) {
                                        Text(
                                            text = "• ${dish.photos.size} фото",
                                            color = SmartMenuColors.TextMuted,
                                            fontSize = 11.sp
                                        )
                                    }
                                }
                            }
                        }

                        HorizontalDivider(color = SmartMenuColors.BorderSubtle)

                        // Нижній рядок картки страви (з прототипу: тумблер доступності + Редагувати + Архів)
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (!isArchived) {
                                    Switch(
                                        checked = isAvailable,
                                        enabled = pendingAvailabilityDishId == null,
                                        onCheckedChange = { nextAvailable ->
                                            if (pendingAvailabilityDishId != null) return@Switch
                                            val previousDishes = dishes
                                            val nextStatus = if (nextAvailable) DishStatus.AVAILABLE.apiValue else DishStatus.UNAVAILABLE.apiValue
                                            onDishesUpdated(dishes.map { if (it.id == dish.id) it.copy(status = nextStatus) else it })
                                            pendingAvailabilityDishId = dish.id

                                            scope.launch {
                                                when (val res = container.adminRepository.setDishAvailability(restaurantId, dish.id, nextAvailable)) {
                                                    is RepoResult.Success -> {
                                                        pendingAvailabilityDishId = null
                                                        val serverStatus = res.data.status ?: nextStatus
                                                        onDishesUpdated(dishes.map { if (it.id == dish.id) it.copy(status = serverStatus) else it })
                                                        onShowToast(
                                                            ToastMessage(
                                                                if (nextAvailable) "Страва знову доступна"
                                                                else "Страву переведено в стоп-лист (Недоступно)",
                                                                ToastType.SUCCESS
                                                            )
                                                        )
                                                    }
                                                    is RepoResult.Failure -> {
                                                        pendingAvailabilityDishId = null
                                                        onDishesUpdated(previousDishes)
                                                        onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                                    }
                                                }
                                            }
                                        },
                                        colors = SwitchDefaults.colors(
                                            checkedThumbColor = SmartMenuColors.OnAmber,
                                            checkedTrackColor = SmartMenuColors.Amber,
                                            uncheckedThumbColor = Color.White,
                                            uncheckedTrackColor = SmartMenuColors.Error.copy(alpha = 0.7f)
                                        ),
                                        modifier = Modifier.semantics {
                                            contentDescription = "Доступність страви ${dish.name}"
                                        }
                                    )
                                }

                                if (isUpdating) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        color = SmartMenuColors.Amber,
                                        strokeWidth = 2.dp
                                    )
                                } else {
                                    Text(
                                        text = status.label,
                                        color = when (status) {
                                            DishStatus.AVAILABLE -> SmartMenuColors.Amber
                                            DishStatus.UNAVAILABLE -> SmartMenuColors.Error
                                            DishStatus.ARCHIVED -> SmartMenuColors.TextMuted
                                        },
                                        fontSize = 12.sp,
                                        fontWeight = FontWeight.SemiBold
                                    )
                                }
                            }

                            if (!isArchived) {
                                Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                    Surface(
                                        color = SmartMenuColors.SurfaceElevated,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                                        modifier = Modifier.clickable(enabled = pendingAvailabilityDishId == null) {
                                            dishToArchive = dish
                                        }
                                    ) {
                                        Box(
                                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 7.dp),
                                            contentAlignment = Alignment.Center
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Archive,
                                                contentDescription = "Архівувати страву",
                                                tint = SmartMenuColors.TextSecondary,
                                                modifier = Modifier.size(16.dp)
                                            )
                                        }
                                    }

                                    Surface(
                                        color = SmartMenuColors.SurfaceElevated,
                                        shape = RoundedCornerShape(10.dp),
                                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                                        modifier = Modifier.clickable(enabled = pendingAvailabilityDishId == null) {
                                            editingDish = dish
                                            showDishForm = true
                                        }
                                    ) {
                                        Row(
                                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 7.dp),
                                            verticalAlignment = Alignment.CenterVertically,
                                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                                        ) {
                                            Icon(
                                                imageVector = Icons.Rounded.Edit,
                                                contentDescription = null,
                                                tint = SmartMenuColors.Amber,
                                                modifier = Modifier.size(14.dp)
                                            )
                                            Text(
                                                text = "Редагувати",
                                                color = SmartMenuColors.Amber,
                                                fontSize = 12.sp,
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

    if (showDishForm) {
        DishEditorModalSheet(
            container = container,
            restaurantId = restaurantId,
            categories = categories,
            allIngredients = allIngredients,
            initialDish = editingDish,
            onIngredientsUpdated = onIngredientsUpdated,
            onDismiss = {
                showDishForm = false
                editingDish = null
            },
            onSaved = { message ->
                showDishForm = false
                editingDish = null
                onShowToast(ToastMessage(message, ToastType.SUCCESS))
                onRefresh()
            },
            onShowToast = onShowToast
        )
    }

    // Підтвердження архівування страви (4.11 / FR-13)
    if (dishToArchive != null) {
        val target = dishToArchive!!
        AlertDialog(
            onDismissRequest = { if (!isArchiving) dishToArchive = null },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Архівувати страву?", fontWeight = FontWeight.Bold) },
            text = {
                Text("Страва «${target.name}» буде вилучена з актуального меню. Усі історичні оцінки та відгуки гостей збережуться.")
            },
            confirmButton = {
                Button(
                    enabled = !isArchiving,
                    colors = ButtonDefaults.buttonColors(containerColor = SmartMenuColors.Error),
                    onClick = {
                        isArchiving = true
                        scope.launch {
                            when (val res = container.adminRepository.archiveDish(restaurantId, target.id)) {
                                is RepoResult.Success -> {
                                    isArchiving = false
                                    dishToArchive = null
                                    onDishesUpdated(dishes.map { if (it.id == target.id) it.copy(status = res.data.status) else it })
                                    onShowToast(ToastMessage("Страву перенесено в архів", ToastType.SUCCESS))
                                }
                                is RepoResult.Failure -> {
                                    isArchiving = false
                                    dishToArchive = null
                                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                }
                            }
                        }
                    }
                ) {
                    Text(if (isArchiving) "Архівування..." else "Архівувати")
                }
            },
            dismissButton = {
                TextButton(enabled = !isArchiving, onClick = { dishToArchive = null }) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}

// ==========================================
// ФОРМА ДОДАВАННЯ / РЕДАГУВАННЯ СТРАВИ (4.6) У СТИЛІ ПРОТОТИПУ 155555
// ==========================================
@OptIn(ExperimentalMaterial3Api::class, ExperimentalLayoutApi::class)
@Composable
private fun DishEditorModalSheet(
    container: AppContainer,
    restaurantId: Int,
    categories: List<MenuCategoryDto>,
    allIngredients: List<DishIngredientDto>,
    initialDish: AdminDishDto?,
    onIngredientsUpdated: (List<DishIngredientDto>) -> Unit,
    onDismiss: () -> Unit,
    onSaved: (String) -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val sheetState = rememberModalBottomSheetState(skipPartiallyExpanded = true)

    var selectedCategoryId by remember(initialDish?.id) {
        mutableStateOf(initialDish?.categoryId ?: categories.firstOrNull()?.id)
    }
    var name by remember(initialDish?.id) { mutableStateOf(initialDish?.name.orEmpty()) }
    var priceStr by remember(initialDish?.id) {
        mutableStateOf(initialDish?.price?.let { Formatters.formatDecimal(it) }.orEmpty())
    }
    var description by remember(initialDish?.id) { mutableStateOf(initialDish?.description.orEmpty()) }

    var weightStr by remember(initialDish?.id) { mutableStateOf(initialDish?.weightGrams?.let { Formatters.formatDecimal(it) }.orEmpty()) }
    var caloriesStr by remember(initialDish?.id) { mutableStateOf(initialDish?.calories?.let { Formatters.formatDecimal(it) }.orEmpty()) }
    var proteinsStr by remember(initialDish?.id) { mutableStateOf(initialDish?.proteins?.let { Formatters.formatDecimal(it) }.orEmpty()) }
    var fatsStr by remember(initialDish?.id) { mutableStateOf(initialDish?.fats?.let { Formatters.formatDecimal(it) }.orEmpty()) }
    var carbsStr by remember(initialDish?.id) { mutableStateOf(initialDish?.carbohydrates?.let { Formatters.formatDecimal(it) }.orEmpty()) }

    var isAvailable by remember(initialDish?.id) {
        mutableStateOf(initialDish == null || initialDish.status.equals("Available", ignoreCase = true))
    }

    val selectedIngredientIds = remember(initialDish?.id) {
        mutableStateListOf<Int>().apply {
            initialDish?.ingredients?.forEach { add(it.id) }
        }
    }
    var newIngredientInput by remember { mutableStateOf("") }
    var isAddingIngredient by remember { mutableStateOf(false) }

    // Фото страви (до 3 слотів: позиції 1, 2, 3)
    var existingPhotos by remember(initialDish?.id) { mutableStateOf(initialDish?.photos.orEmpty()) }
    val queuedLocalPhotos = remember(initialDish?.id) { mutableStateMapOf<Int, Uri>() }
    var activePhotoSlot by remember { mutableIntStateOf(1) }
    var isPhotoBusy by remember { mutableStateOf(false) }

    // Стани валідації та збереження (дані не скидаються при помилці мережі)
    var categoryError by remember { mutableStateOf<String?>(null) }
    var nameError by remember { mutableStateOf<String?>(null) }
    var priceError by remember { mutableStateOf<String?>(null) }
    var nutritionError by remember { mutableStateOf<String?>(null) }
    var formError by remember { mutableStateOf<String?>(null) }
    var isSaving by remember { mutableStateOf(false) }

    val photoPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        val slot = activePhotoSlot
        if (initialDish != null) {
            isPhotoBusy = true
            scope.launch {
                when (val res = container.adminRepository.uploadDishPhoto(context, restaurantId, initialDish.id, slot, uri)) {
                    is RepoResult.Success -> {
                        isPhotoBusy = false
                        existingPhotos = (existingPhotos.filterNot { it.position == slot } + res.data)
                            .sortedBy { it.position }
                        onShowToast(ToastMessage("Фото #$slot завантажено", ToastType.SUCCESS))
                    }
                    is RepoResult.Failure -> {
                        isPhotoBusy = false
                        formError = res.error.message
                    }
                }
            }
        } else {
            queuedLocalPhotos[slot] = uri
        }
    }

    fun parseOptionalNonNegative(raw: String, label: String): Pair<Double?, String?> {
        val trimmed = raw.trim().replace(',', '.')
        if (trimmed.isEmpty()) return null to null
        val parsed = trimmed.toDoubleOrNull()
        return if (parsed == null || parsed < 0.0) {
            null to "Поле «$label» має бути невід'ємним числом."
        } else {
            parsed to null
        }
    }

    ModalBottomSheet(
        onDismissRequest = { if (!isSaving && !isPhotoBusy) onDismiss() },
        sheetState = sheetState,
        containerColor = SmartMenuColors.Surface,
        contentColor = SmartMenuColors.TextPrimary
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .verticalScroll(rememberScrollState())
                .padding(horizontal = 20.dp)
                .padding(bottom = 32.dp),
            verticalArrangement = Arrangement.spacedBy(14.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Column {
                    Text(
                        text = if (initialDish == null) "ДОДАВАННЯ ДО МЕНЮ" else "КАРТКА СТРАВИ",
                        style = MaterialTheme.typography.labelSmall
                    )
                    Text(
                        text = if (initialDish == null) "Створіть нову страву" else "Оновіть дані страви",
                        style = MaterialTheme.typography.headlineMedium
                    )
                }
                IconButton(
                    enabled = !isSaving && !isPhotoBusy,
                    onClick = onDismiss
                ) {
                    Icon(Icons.Rounded.Close, contentDescription = "Закрити", tint = SmartMenuColors.TextSecondary)
                }
            }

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

            // Вибір категорії
            Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                Text("Категорія *", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SmartMenuColors.TextSecondary)
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .horizontalScroll(rememberScrollState()),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    categories.forEach { cat ->
                        AdminFilterPill(
                            label = cat.name,
                            selected = selectedCategoryId == cat.id,
                            onClick = {
                                selectedCategoryId = cat.id
                                categoryError = null
                            }
                        )
                    }
                }
                if (categoryError != null) {
                    Text(categoryError!!, color = SmartMenuColors.Error, fontSize = 12.sp)
                }
            }

            SmartMenuTextField(
                value = name,
                onValueChange = { name = it; nameError = null; formError = null },
                label = "Назва страви *",
                placeholder = "Наприклад, Борщ з копченою грушею",
                errorText = nameError,
                maxChars = 200,
                enabled = !isSaving
            )

            SmartMenuTextField(
                value = priceStr,
                onValueChange = { priceStr = it; priceError = null; formError = null },
                label = "Ціна (₴) *",
                placeholder = "245",
                errorText = priceError,
                enabled = !isSaving,
                keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal)
            )

            SmartMenuTextField(
                value = description,
                onValueChange = { description = it },
                label = "Опис страви",
                placeholder = "Опишіть смак, подачу або особливості приготування",
                singleLine = false,
                minLines = 2,
                maxChars = 2000,
                enabled = !isSaving
            )

            // Інгредієнти (вибір наявних + швидке додавання нового)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Text(
                    text = "Інгредієнти (обрано: ${selectedIngredientIds.size})",
                    fontSize = 12.sp,
                    fontWeight = FontWeight.Medium,
                    color = SmartMenuColors.TextSecondary
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    OutlinedTextField(
                        value = newIngredientInput,
                        onValueChange = { newIngredientInput = it },
                        placeholder = { Text("Новий інгредієнт...", fontSize = 13.sp, color = SmartMenuColors.TextMuted) },
                        singleLine = true,
                        enabled = !isSaving && !isAddingIngredient,
                        shape = RoundedCornerShape(12.dp),
                        colors = OutlinedTextFieldDefaults.colors(
                            focusedBorderColor = SmartMenuColors.Amber,
                            unfocusedBorderColor = SmartMenuColors.Border,
                            focusedContainerColor = SmartMenuColors.SurfaceCard,
                            unfocusedContainerColor = SmartMenuColors.SurfaceCard,
                            focusedTextColor = SmartMenuColors.TextPrimary,
                            unfocusedTextColor = SmartMenuColors.TextPrimary
                        ),
                        modifier = Modifier.weight(1f)
                    )
                    Button(
                        enabled = !isSaving && !isAddingIngredient && newIngredientInput.isNotBlank(),
                        shape = RoundedCornerShape(12.dp),
                        colors = ButtonDefaults.buttonColors(
                            containerColor = SmartMenuColors.SurfaceElevated,
                            contentColor = SmartMenuColors.Amber
                        ),
                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                        contentPadding = PaddingValues(horizontal = 12.dp, vertical = 14.dp),
                        onClick = {
                            val trimmed = newIngredientInput.trim()
                            val existing = allIngredients.firstOrNull { it.name.equals(trimmed, ignoreCase = true) }
                            if (existing != null) {
                                if (existing.id !in selectedIngredientIds) selectedIngredientIds.add(existing.id)
                                newIngredientInput = ""
                                return@Button
                            }
                            isAddingIngredient = true
                            scope.launch {
                                when (val res = container.adminRepository.createIngredient(trimmed)) {
                                    is RepoResult.Success -> {
                                        isAddingIngredient = false
                                        val updated = (allIngredients + res.data).distinctBy { it.id }.sortedBy { it.name }
                                        onIngredientsUpdated(updated)
                                        if (res.data.id !in selectedIngredientIds) selectedIngredientIds.add(res.data.id)
                                        newIngredientInput = ""
                                    }
                                    is RepoResult.Failure -> {
                                        isAddingIngredient = false
                                        formError = res.error.message
                                    }
                                }
                            }
                        }
                    ) {
                        Text(if (isAddingIngredient) "..." else "+ Додати", fontSize = 12.sp, fontWeight = FontWeight.Bold)
                    }
                }

                if (allIngredients.isNotEmpty()) {
                    FlowRow(
                        horizontalArrangement = Arrangement.spacedBy(6.dp),
                        verticalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        allIngredients.take(40).forEach { ing ->
                            val selected = ing.id in selectedIngredientIds
                            AdminFilterPill(
                                label = if (selected) "✓ ${ing.name}" else "+ ${ing.name}",
                                selected = selected,
                                onClick = {
                                    if (selected) selectedIngredientIds.remove(ing.id)
                                    else selectedIngredientIds.add(ing.id)
                                }
                            )
                        }
                    }
                }
            }

            // Фотографії страви (до 3 шт., до 5 МБ, JPEG/PNG/WebP — SRS 2.4 / FR-13)
            Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text("Фото страви (до 3 фото, макс. 5 МБ)", fontSize = 12.sp, fontWeight = FontWeight.Medium, color = SmartMenuColors.TextSecondary)
                    if (isPhotoBusy) {
                        CircularProgressIndicator(modifier = Modifier.size(16.dp), color = SmartMenuColors.Amber, strokeWidth = 2.dp)
                    }
                }
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    (1..3).forEach { position ->
                        val remotePhoto = existingPhotos.firstOrNull { it.position == position }
                        val localUri = queuedLocalPhotos[position]
                        val model: Any? = localUri ?: ApiClient.resolveMediaUrl(remotePhoto?.imageUrl)

                        Surface(
                            color = SmartMenuColors.SurfaceCard,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.Border),
                            modifier = Modifier
                                .weight(1f)
                                .height(106.dp)
                                .clickable(enabled = !isSaving && !isPhotoBusy) {
                                    activePhotoSlot = position
                                    photoPicker.launch(PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly))
                                }
                        ) {
                            Box(contentAlignment = Alignment.Center) {
                                if (model != null) {
                                    AsyncImage(
                                        model = model,
                                        contentDescription = "Фото $position",
                                        modifier = Modifier.fillMaxSize(),
                                        contentScale = ContentScale.Crop
                                    )
                                    IconButton(
                                        enabled = !isSaving && !isPhotoBusy,
                                        onClick = {
                                            if (localUri != null) {
                                                queuedLocalPhotos.remove(position)
                                            } else if (initialDish != null && remotePhoto != null) {
                                                isPhotoBusy = true
                                                scope.launch {
                                                    when (val res = container.adminRepository.deleteDishPhoto(restaurantId, initialDish.id, position)) {
                                                        is RepoResult.Success -> {
                                                            isPhotoBusy = false
                                                            existingPhotos = existingPhotos.filterNot { it.position == position }
                                                            onShowToast(ToastMessage("Фото #$position видалено", ToastType.SUCCESS))
                                                        }
                                                        is RepoResult.Failure -> {
                                                            isPhotoBusy = false
                                                            formError = res.error.message
                                                        }
                                                    }
                                                }
                                            }
                                        },
                                        modifier = Modifier
                                            .align(Alignment.TopEnd)
                                            .padding(4.dp)
                                            .size(26.dp)
                                            .clip(RoundedCornerShape(8.dp))
                                            .background(SmartMenuColors.Scrim)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.DeleteOutline,
                                            contentDescription = "Видалити фото",
                                            tint = SmartMenuColors.Error,
                                            modifier = Modifier.size(16.dp)
                                        )
                                    }
                                } else {
                                    Column(
                                        horizontalAlignment = Alignment.CenterHorizontally,
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Icon(
                                            imageVector = Icons.Rounded.Upload,
                                            contentDescription = null,
                                            tint = SmartMenuColors.Amber,
                                            modifier = Modifier.size(20.dp)
                                        )
                                        Text("Фото $position", color = SmartMenuColors.TextMuted, fontSize = 11.sp)
                                    }
                                }
                            }
                        }
                    }
                }
            }

            // Додаткові характеристики (Вага та КБЖВ)
            Text("Додаткові характеристики", color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(10.dp)) {
                SmartMenuTextField(
                    value = weightStr,
                    onValueChange = { weightStr = it; nutritionError = null },
                    label = "Вага (г)",
                    placeholder = "350",
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                SmartMenuTextField(
                    value = caloriesStr,
                    onValueChange = { caloriesStr = it; nutritionError = null },
                    label = "Калорії (ккал)",
                    placeholder = "420",
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
            }
            Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                SmartMenuTextField(
                    value = proteinsStr,
                    onValueChange = { proteinsStr = it; nutritionError = null },
                    label = "Білки (г)",
                    placeholder = "18",
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                SmartMenuTextField(
                    value = fatsStr,
                    onValueChange = { fatsStr = it; nutritionError = null },
                    label = "Жири (г)",
                    placeholder = "14",
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
                SmartMenuTextField(
                    value = carbsStr,
                    onValueChange = { carbsStr = it; nutritionError = null },
                    label = "Вуглеводи (г)",
                    placeholder = "45",
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Decimal),
                    modifier = Modifier.weight(1f)
                )
            }
            if (nutritionError != null) {
                Text(nutritionError!!, color = SmartMenuColors.Error, fontSize = 12.sp)
            }

            // Перемикач доступності (з прототипу 155555)
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 14.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text("Доступна до замовлення", color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                        Text("Відображається в актуальному меню без стоп-листа", color = SmartMenuColors.TextMuted, fontSize = 11.sp)
                    }
                    Switch(
                        checked = isAvailable,
                        enabled = !isSaving,
                        onCheckedChange = { isAvailable = it },
                        colors = SwitchDefaults.colors(
                            checkedThumbColor = SmartMenuColors.OnAmber,
                            checkedTrackColor = SmartMenuColors.Amber
                        )
                    )
                }
            }

            AmberPrimaryButton(
                text = if (isSaving) "Збереження..." else "Зберегти страву",
                isLoading = isSaving,
                enabled = !isPhotoBusy,
                onClick = {
                    var valid = true
                    val catId = selectedCategoryId
                    if (catId == null) {
                        categoryError = "Оберіть категорію"
                        valid = false
                    }
                    if (name.isBlank()) {
                        nameError = "Вкажіть назву страви"
                        valid = false
                    }
                    val parsedPrice = priceStr.trim().replace(',', '.').toDoubleOrNull()
                    if (parsedPrice == null || parsedPrice < 0.0) {
                        priceError = "Вкажіть коректну невід'ємну ціну"
                        valid = false
                    }

                    val (w, wErr) = parseOptionalNonNegative(weightStr, "Вага")
                    val (cal, calErr) = parseOptionalNonNegative(caloriesStr, "Калорії")
                    val (pro, proErr) = parseOptionalNonNegative(proteinsStr, "Білки")
                    val (fat, fatErr) = parseOptionalNonNegative(fatsStr, "Жири")
                    val (carb, carbErr) = parseOptionalNonNegative(carbsStr, "Вуглеводи")
                    val firstNutrErr = listOfNotNull(wErr, calErr, proErr, fatErr, carbErr).firstOrNull()
                    if (firstNutrErr != null) {
                        nutritionError = firstNutrErr
                        valid = false
                    }

                    if (!valid) return@AmberPrimaryButton

                    val payload = DishWriteRequestDto(
                        categoryId = catId!!,
                        name = name.trim(),
                        description = description.trim().takeIf { it.isNotEmpty() },
                        price = parsedPrice!!,
                        weightGrams = w,
                        calories = cal,
                        proteins = pro,
                        fats = fat,
                        carbohydrates = carb,
                        ingredientIds = selectedIngredientIds.distinct()
                    )

                    isSaving = true
                    formError = null
                    scope.launch {
                        val saveRes = if (initialDish == null) {
                            container.adminRepository.createDish(restaurantId, payload)
                        } else {
                            container.adminRepository.updateDish(restaurantId, initialDish.id, payload)
                        }

                        when (saveRes) {
                            is RepoResult.Failure -> {
                                isSaving = false
                                formError = "${saveRes.error.message} Введені дані збережено — ви можете повторити спробу."
                            }
                            is RepoResult.Success -> {
                                val savedDish = saveRes.data
                                val desiredStatus = if (isAvailable) "Available" else "Unavailable"
                                if (!savedDish.status.equals(desiredStatus, ignoreCase = true)) {
                                    container.adminRepository.setDishAvailability(restaurantId, savedDish.id, isAvailable)
                                }

                                // Завантаження черги фото для новоствореної страви
                                var failedPhotos = 0
                                if (initialDish == null && queuedLocalPhotos.isNotEmpty()) {
                                    queuedLocalPhotos.entries.sortedBy { it.key }.forEach { (pos, uri) ->
                                        val photoRes = container.adminRepository.uploadDishPhoto(context, restaurantId, savedDish.id, pos, uri)
                                        if (photoRes is RepoResult.Failure) failedPhotos++
                                    }
                                }

                                isSaving = false
                                val toastText = when {
                                    failedPhotos > 0 -> "Страву збережено, але $failedPhotos фото не вдалося завантажити. Додайте їх у редагуванні."
                                    initialDish == null -> "Страву додано до меню"
                                    else -> "Дані страви оновлено"
                                }
                                onSaved(toastText)
                            }
                        }
                    }
                }
            )
        }
    }
}

// ==========================================
// ВКЛАДКА 3: АНАЛІТИКА ЗАКЛАДУ ТА ЕФЕКТИВНІСТЬ РЕКОМЕНДАЦІЙ (4.18 / FR-15)
// ==========================================
@Composable
private fun AdminAnalyticsTab(
    container: AppContainer,
    restaurantId: Int,
    isOnline: Boolean
) {
    val scope = rememberCoroutineScope()
    val periods = listOf(7 to "7 днів", 30 to "30 днів", 90 to "90 днів")
    var selectedDays by remember { mutableIntStateOf(30) }

    var ratingAnalytics by remember(restaurantId, selectedDays) { mutableStateOf<RatingAnalyticsResponseDto?>(null) }
    var recAnalytics by remember(restaurantId, selectedDays) { mutableStateOf<RecommendationAnalyticsResponseDto?>(null) }
    var isLoading by remember(restaurantId, selectedDays) { mutableStateOf(true) }
    var ratingError by remember(restaurantId, selectedDays) { mutableStateOf<String?>(null) }
    var recError by remember(restaurantId, selectedDays) { mutableStateOf<String?>(null) }
    var recEndpointMissing by remember(restaurantId, selectedDays) { mutableStateOf(false) }

    fun loadAnalytics() {
        isLoading = true
        ratingError = null
        recError = null
        recEndpointMissing = false

        val isoFormat = SimpleDateFormat("yyyy-MM-dd'T'HH:mm:ss'Z'", Locale.US).apply {
            timeZone = TimeZone.getTimeZone("UTC")
        }
        val toCal = Calendar.getInstance(TimeZone.getTimeZone("UTC"))
        val fromCal = (toCal.clone() as Calendar).apply { add(Calendar.DAY_OF_YEAR, -selectedDays) }
        val fromIso = isoFormat.format(fromCal.time)
        val toIso = isoFormat.format(toCal.time)

        scope.launch {
            when (val rRes = container.adminRepository.getRatingAnalytics(restaurantId, fromIso, toIso)) {
                is RepoResult.Success -> ratingAnalytics = rRes.data
                is RepoResult.Failure -> ratingError = rRes.error.message
            }
            when (val recRes = container.adminRepository.getRecommendationAnalytics(restaurantId, fromIso, toIso)) {
                is RepoResult.Success -> recAnalytics = recRes.data
                is RepoResult.Failure -> {
                    if (recRes.error.httpCode == 404) {
                        recEndpointMissing = true
                    } else {
                        recError = recRes.error.message
                    }
                }
            }
            isLoading = false
        }
    }

    LaunchedEffect(restaurantId, selectedDays) { loadAnalytics() }
    LaunchedEffect(isOnline) {
        if (isOnline && (ratingError != null || recError != null)) loadAnalytics()
    }

    LazyColumn(
        contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 28.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        item {
            Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                Text("АНАЛІТИКА ЗАКЛАДУ", style = MaterialTheme.typography.labelSmall)
                Text("Популярність та рекомендації", style = MaterialTheme.typography.headlineMedium)

                Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                    periods.forEach { (days, label) ->
                        AdminFilterPill(
                            label = label,
                            selected = selectedDays == days,
                            onClick = { selectedDays = days }
                        )
                    }
                }
            }
        }

        if (isLoading) {
            item { LoadingStateView("Розрахунок аналітики за $selectedDays днів...") }
        } else {
            // Блок ефективності рекомендацій (4.18)
            item {
                Text("ЕФЕКТИВНІСТЬ РЕКОМЕНДАЦІЙ", style = MaterialTheme.typography.labelSmall)
            }
            when {
                recEndpointMissing -> {
                    item {
                        Surface(
                            color = SmartMenuColors.AmberContainer,
                            shape = RoundedCornerShape(14.dp),
                            border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.45f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = "Статистика показів і переходів рекомендацій стане доступною після додавання відповідного маршруту на сервері. Оцінки та популярність страв нижче вже актуальні.",
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 12.sp,
                                modifier = Modifier.padding(14.dp)
                            )
                        }
                    }
                }
                recError != null -> {
                    item { ErrorStateCard(message = recError!!, onRetry = { loadAnalytics() }) }
                }
                recAnalytics != null -> {
                    val data = recAnalytics!!
                    val ctrLabel = data.conversionRate?.let {
                        String.format(Locale.US, "%.1f%%", it * 100.0)
                    } ?: "—"

                    item {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AnalyticsMetricCard("Показів", data.impressionCount.toString(), Modifier.weight(1f))
                            AnalyticsMetricCard("Переходів", data.clickCount.toString(), Modifier.weight(1f))
                            AnalyticsMetricCard("Конверсія", ctrLabel, Modifier.weight(1f))
                        }
                    }
                }
            }

            // Блок оцінок та популярності страв (FR-15)
            item {
                Text("ОЦІНКИ ТА ПОПУЛЯРНІСТЬ СТРАВ", style = MaterialTheme.typography.labelSmall)
            }
            when {
                ratingError != null -> {
                    item { ErrorStateCard(message = ratingError!!, onRetry = { loadAnalytics() }) }
                }
                ratingAnalytics != null -> {
                    val data = ratingAnalytics!!
                    item {
                        Row(modifier = Modifier.fillMaxWidth(), horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                            AnalyticsMetricCard("Оцінок за період", data.ratingCount.toString(), Modifier.weight(1f))
                            AnalyticsMetricCard(
                                "Середня оцінка",
                                data.averageRating?.let { "★ ${Formatters.formatDecimal(it)}" } ?: "—",
                                Modifier.weight(1f)
                            )
                        }
                    }
                    if (data.dishes.isEmpty()) {
                        item {
                            EmptyStateCard(
                                title = "Оцінок за вибраний період немає",
                                subtitle = "Спробуйте обрати ширший період або поверніться після нових оцінок гостей.",
                                icon = Icons.Rounded.BarChart
                            )
                        }
                    } else {
                        itemsIndexed(data.dishes, key = { _, d -> d.id }) { idx, item ->
                            Surface(
                                color = SmartMenuColors.SurfaceCard,
                                shape = RoundedCornerShape(14.dp),
                                border = BorderStroke(1.dp, SmartMenuColors.Border),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(14.dp),
                                    horizontalArrangement = Arrangement.SpaceBetween,
                                    verticalAlignment = Alignment.CenterVertically
                                ) {
                                    Row(
                                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                                        verticalAlignment = Alignment.CenterVertically,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Text("#${idx + 1}", color = SmartMenuColors.Amber, fontWeight = FontWeight.Bold, fontSize = 14.sp)
                                        Column {
                                            Text(item.title, color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                                            Text("${item.ratingCount} оцінок", color = SmartMenuColors.TextMuted, fontSize = 12.sp)
                                        }
                                    }
                                    Text(
                                        text = "★ ${Formatters.formatDecimal(item.averageRating)}",
                                        color = SmartMenuColors.StarGold,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 14.sp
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

@Composable
private fun AnalyticsMetricCard(label: String, value: String, modifier: Modifier = Modifier) {
    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = modifier
    ) {
        Column(
            modifier = Modifier.padding(12.dp),
            verticalArrangement = Arrangement.spacedBy(4.dp)
        ) {
            Text(label, color = SmartMenuColors.TextMuted, fontSize = 11.sp, maxLines = 1, overflow = TextOverflow.Ellipsis)
            Text(value, color = SmartMenuColors.Amber, fontWeight = FontWeight.ExtraBold, fontSize = 20.sp)
        }
    }
}

@Composable
private fun AdminFilterPill(
    label: String,
    selected: Boolean,
    onClick: () -> Unit
) {
    Surface(
        color = if (selected) SmartMenuColors.Amber else SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(20.dp),
        border = BorderStroke(1.dp, if (selected) SmartMenuColors.Amber else SmartMenuColors.Border),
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

@Composable
private fun SmallSquareIconButton(
    icon: androidx.compose.ui.graphics.vector.ImageVector,
    contentDescription: String,
    enabled: Boolean,
    tint: Color,
    onClick: () -> Unit
) {
    Box(
        modifier = Modifier
            .size(32.dp)
            .clip(RoundedCornerShape(8.dp))
            .background(SmartMenuColors.SurfaceElevated)
            .border(1.dp, SmartMenuColors.Border, RoundedCornerShape(8.dp))
            .clickable(enabled = enabled) { onClick() },
        contentAlignment = Alignment.Center
    ) {
        Icon(
            imageVector = icon,
            contentDescription = contentDescription,
            tint = if (enabled) tint else SmartMenuColors.TextMuted.copy(alpha = 0.4f),
            modifier = Modifier.size(18.dp)
        )
    }
}

private fun formatDishCountUa(count: Int): String {
    val mod100 = count % 100
    val mod10 = count % 10
    val word = when {
        mod100 in 11..19 -> "страв"
        mod10 == 1 -> "страва"
        mod10 in 2..4 -> "страви"
        else -> "страв"
    }
    return "$count $word"
}