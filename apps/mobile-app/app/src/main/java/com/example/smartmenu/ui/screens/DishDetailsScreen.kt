package com.example.smartmenu.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.pager.HorizontalPager
import androidx.compose.foundation.pager.rememberPagerState
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.rounded.*
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.alpha
import androidx.compose.ui.draw.clip
import androidx.compose.ui.draw.rotate
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.smartmenu.AppContainer
import com.example.smartmenu.data.model.*
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun DishDetailsScreen(
    container: AppContainer,
    dishId: Int,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenRestaurantMenu: (Int) -> Unit,
    onOpenLogin: () -> Unit,
    onBack: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var dish by remember(dishId) { mutableStateOf<DishDetailsDto?>(null) }
    var isLoading by remember(dishId) { mutableStateOf(true) }
    var errorMessage by remember(dishId) { mutableStateOf<String?>(null) }

    // Незалежна оцінка користувача 1–5 (FR-8 / 4.7)
    var myRating by remember(dishId, currentSession?.id) { mutableStateOf<Int?>(null) }
    var isRatingBusy by remember { mutableStateOf(false) }

    // Незалежна форма текстового відгуку (FR-9 / 4.9, 4.10)
    var reviewText by remember(dishId) { mutableStateOf("") }
    var editingReviewId by remember(dishId) { mutableStateOf<Int?>(null) }
    var reviewFormError by remember { mutableStateOf<String?>(null) }
    var isSubmittingReview by remember { mutableStateOf(false) }

    var deletingReview by remember { mutableStateOf<ReviewDto?>(null) }
    var isDeletingReview by remember { mutableStateOf(false) }

    fun loadDish(silent: Boolean = false) {
        if (!silent) isLoading = true
        errorMessage = null
        scope.launch {
            when (val res = container.menuRepository.getDishById(dishId)) {
                is RepoResult.Success -> {
                    dish = res.data
                    isLoading = false
                }
                is RepoResult.Failure -> {
                    if (!silent || dish == null) {
                        errorMessage = res.error.message
                    }
                    isLoading = false
                }
            }
        }
    }

    fun loadMyRating() {
        if (currentSession == null) {
            myRating = null
            return
        }
        scope.launch {
            when (val res = container.menuRepository.getMyDishRating(dishId)) {
                is RepoResult.Success -> myRating = res.data
                is RepoResult.Failure -> Unit
            }
        }
    }

    LaunchedEffect(dishId, currentSession?.id) {
        loadDish()
        loadMyRating()
    }

    // Автоматичне відновлення при поверненні інтернету (4.16)
    LaunchedEffect(isOnline) {
        if (isOnline && errorMessage != null) {
            loadDish()
            loadMyRating()
        }
    }

    when {
        isLoading && dish == null -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(SmartMenuColors.Background),
                contentAlignment = Alignment.Center
            ) {
                LoadingStateView("Завантаження картки страви...")
            }
            return
        }
        errorMessage != null && dish == null -> {
            Box(
                modifier = Modifier
                    .fillMaxSize()
                    .background(SmartMenuColors.Background)
                    .padding(20.dp),
                contentAlignment = Alignment.Center
            ) {
                Column(verticalArrangement = Arrangement.spacedBy(12.dp)) {
                    ErrorStateCard(
                        message = errorMessage!!,
                        onRetry = { loadDish() }
                    )
                    DarkSecondaryButton(text = "Повернутися назад", onClick = onBack)
                }
            }
            return
        }
    }

    val currentDish = dish ?: return
    val status = DishStatus.fromApi(currentDish.status)
    val isArchived = status == DishStatus.ARCHIVED
    val isUnavailable = status == DishStatus.UNAVAILABLE

    val photoUrls = remember(currentDish.photos, currentDish.imageUrl) {
        val list = currentDish.photos.mapNotNull { ApiClient.resolveMediaUrl(it) }
        if (list.isNotEmpty()) list else listOfNotNull(ApiClient.resolveMediaUrl(currentDish.imageUrl))
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .background(SmartMenuColors.Background)
            .verticalScroll(rememberScrollState())
            .padding(16.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Попередження про архівну страву (4.11 / FR-5)
        if (isArchived) {
            Surface(
                color = SmartMenuColors.ErrorContainer,
                shape = RoundedCornerShape(14.dp),
                border = BorderStroke(1.dp, SmartMenuColors.ErrorBorder),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(14.dp),
                    horizontalArrangement = Arrangement.spacedBy(10.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Icon(
                        imageVector = Icons.Rounded.Archive,
                        contentDescription = null,
                        tint = SmartMenuColors.Error
                    )
                    Text(
                        text = "Ця страва архівована та більше не входить до актуального меню закладу. Історичні оцінки й відгуки збережено.",
                        color = SmartMenuColors.TextPrimary,
                        fontSize = 13.sp
                    )
                }
            }
        }

        // Галерея фотографій (до 3 фото)
        Surface(
            color = SmartMenuColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Box(
                modifier = Modifier
                    .fillMaxWidth()
                    .height(235.dp)
                    .background(SmartMenuColors.SurfaceElevated),
                contentAlignment = Alignment.Center
            ) {
                if (photoUrls.isNotEmpty()) {
                    val pagerState = rememberPagerState(pageCount = { photoUrls.size })
                    HorizontalPager(
                        state = pagerState,
                        modifier = Modifier.fillMaxSize()
                    ) { page ->
                        AsyncImage(
                            model = photoUrls[page],
                            contentDescription = currentDish.title,
                            modifier = Modifier
                                .fillMaxSize()
                                .alpha(if (isUnavailable || isArchived) 0.5f else 1f),
                            contentScale = ContentScale.Crop
                        )
                    }

                    if (photoUrls.size > 1) {
                        Row(
                            modifier = Modifier
                                .align(Alignment.BottomCenter)
                                .padding(bottom = 10.dp)
                                .clip(RoundedCornerShape(12.dp))
                                .background(SmartMenuColors.Scrim)
                                .padding(horizontal = 10.dp, vertical = 5.dp),
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            repeat(photoUrls.size) { index ->
                                Box(
                                    modifier = Modifier
                                        .size(if (pagerState.currentPage == index) 8.dp else 6.dp)
                                        .clip(CircleShape)
                                        .background(
                                            if (pagerState.currentPage == index) SmartMenuColors.Amber
                                            else SmartMenuColors.TextMuted
                                        )
                                )
                            }
                        }
                    }
                } else {
                    Column(horizontalAlignment = Alignment.CenterHorizontally) {
                        Icon(
                            imageVector = Icons.Rounded.Restaurant,
                            contentDescription = null,
                            tint = SmartMenuColors.TextMuted,
                            modifier = Modifier.size(40.dp)
                        )
                        Spacer(Modifier.height(4.dp))
                        Text("Фото готується", color = SmartMenuColors.TextMuted, fontSize = 13.sp)
                    }
                }

                if (isUnavailable || isArchived) {
                    Box(
                        modifier = Modifier
                            .rotate(-8f)
                            .border(2.dp, SmartMenuColors.Error, RoundedCornerShape(8.dp))
                            .background(SmartMenuColors.ErrorContainer.copy(alpha = 0.9f), RoundedCornerShape(8.dp))
                            .padding(horizontal = 16.dp, vertical = 7.dp)
                    ) {
                        Text(
                            text = if (isArchived) "АРХІВНА" else "НЕДОСТУПНО",
                            color = SmartMenuColors.Error,
                            fontWeight = FontWeight.ExtraBold,
                            fontSize = 15.sp,
                            letterSpacing = 1.6.sp
                        )
                    }
                }
            }
        }

        // Основна інформація про страву
        Surface(
            color = SmartMenuColors.SurfaceCard,
            shape = RoundedCornerShape(18.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = "${currentDish.restaurantName} • ${currentDish.category}",
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 12.sp,
                        fontWeight = FontWeight.Medium,
                        modifier = Modifier.weight(1f)
                    )
                    Surface(
                        color = if (status == DishStatus.AVAILABLE) SmartMenuColors.SuccessContainer else SmartMenuColors.ErrorContainer,
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = status.label,
                            color = if (status == DishStatus.AVAILABLE) SmartMenuColors.Success else SmartMenuColors.Error,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 9.dp, vertical = 3.dp)
                        )
                    }
                }

                Text(
                    text = currentDish.title,
                    style = MaterialTheme.typography.headlineMedium
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Text(
                        text = Formatters.formatPrice(currentDish.price),
                        color = SmartMenuColors.Amber,
                        fontSize = 24.sp,
                        fontWeight = FontWeight.ExtraBold
                    )

                    Surface(
                        color = SmartMenuColors.AmberContainer,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.45f))
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 6.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(4.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Rounded.Star,
                                contentDescription = null,
                                tint = SmartMenuColors.StarGold,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = if (currentDish.averageRating != null && currentDish.ratingCount > 0) {
                                    "${Formatters.formatDecimal(currentDish.averageRating)} (${currentDish.ratingCount})"
                                } else {
                                    "Без оцінок"
                                },
                                color = SmartMenuColors.TextPrimary,
                                fontSize = 13.sp,
                                fontWeight = FontWeight.SemiBold
                            )
                        }
                    }
                }

                if (!currentDish.description.isNullOrBlank()) {
                    Text(
                        text = currentDish.description,
                        color = SmartMenuColors.TextSecondary,
                        fontSize = 14.sp,
                        lineHeight = 20.sp
                    )
                }

                // Склад / інгредієнти
                if (currentDish.ingredients.isNotEmpty()) {
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text("СКЛАД", style = MaterialTheme.typography.labelSmall)
                        FlowRow(
                            horizontalArrangement = Arrangement.spacedBy(6.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            currentDish.ingredients.forEach { ing ->
                                Surface(
                                    color = SmartMenuColors.SurfaceElevated,
                                    shape = RoundedCornerShape(10.dp),
                                    border = BorderStroke(1.dp, SmartMenuColors.Border)
                                ) {
                                    Text(
                                        text = ing,
                                        color = SmartMenuColors.TextPrimary,
                                        fontSize = 12.sp,
                                        modifier = Modifier.padding(horizontal = 10.dp, vertical = 5.dp)
                                    )
                                }
                            }
                        }
                    }
                }

                // КБЖВ та вага — показуємо ТІЛЬКИ задані значення (без підміни null нулями, SRS FR-5)
                val nutritionItems = buildList {
                    currentDish.weight?.let { add("Вага" to "${Formatters.formatDecimal(it)} г") }
                    currentDish.calories?.let { add("Калорії" to "${Formatters.formatDecimal(it)} ккал") }
                    currentDish.proteins?.let { add("Білки" to "${Formatters.formatDecimal(it)} г") }
                    currentDish.fats?.let { add("Жири" to "${Formatters.formatDecimal(it)} г") }
                    currentDish.carbohydrates?.let { add("Вуглеводи" to "${Formatters.formatDecimal(it)} г") }
                }
                if (nutritionItems.isNotEmpty()) {
                    Surface(
                        color = SmartMenuColors.Surface,
                        shape = RoundedCornerShape(12.dp),
                        border = BorderStroke(1.dp, SmartMenuColors.Border),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .padding(vertical = 10.dp, horizontal = 8.dp),
                            horizontalArrangement = Arrangement.SpaceEvenly
                        ) {
                            nutritionItems.forEach { (label, value) ->
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Text(label, color = SmartMenuColors.TextMuted, fontSize = 11.sp)
                                    Text(value, color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.Bold, fontSize = 13.sp)
                                }
                            }
                        }
                    }
                }

                DarkSecondaryButton(
                    text = "Перейти до меню закладу",
                    leadingIcon = Icons.Rounded.Storefront,
                    onClick = { onOpenRestaurantMenu(currentDish.restaurantId) }
                )
            }
        }

        // Незалежний блок оцінювання 1–5 (FR-8 / 4.7)
        if (!isArchived) {
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(18.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    Text("ВАША ОЦІНКА СТРАВИ", style = MaterialTheme.typography.labelSmall)

                    if (currentSession == null) {
                        Text(
                            text = "Авторизуйтеся, щоб оцінити страву від 1 до 5 та отримувати персональні рекомендації.",
                            color = SmartMenuColors.TextSecondary,
                            fontSize = 13.sp
                        )
                        AmberPrimaryButton(
                            text = "Увійти, щоб оцінити",
                            leadingIcon = Icons.Rounded.Login,
                            onClick = onOpenLogin
                        )
                    } else {
                        Text(
                            text = if (myRating != null) {
                                "Ваша поточна оцінка: $myRating з 5. Натисніть на зірку, щоб змінити її."
                            } else {
                                "Оцініть страву від 1 до 5 — це впливає на ваші рекомендації."
                            },
                            color = SmartMenuColors.TextSecondary,
                            fontSize = 13.sp
                        )

                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Row(horizontalArrangement = Arrangement.spacedBy(6.dp)) {
                                (1..5).forEach { star ->
                                    val filled = (myRating ?: 0) >= star
                                    IconButton(
                                        enabled = !isRatingBusy,
                                        onClick = {
                                            isRatingBusy = true
                                            scope.launch {
                                                when (val res = container.menuRepository.setMyDishRating(dishId, star)) {
                                                    is RepoResult.Success -> {
                                                        myRating = star
                                                        isRatingBusy = false
                                                        onShowToast(ToastMessage("Оцінку $star/5 збережено.", ToastType.SUCCESS))
                                                        loadDish(silent = true)
                                                    }
                                                    is RepoResult.Failure -> {
                                                        isRatingBusy = false
                                                        onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                                    }
                                                }
                                            }
                                        },
                                        modifier = Modifier.size(44.dp)
                                    ) {
                                        Icon(
                                            imageVector = if (filled) Icons.Rounded.Star else Icons.Rounded.StarBorder,
                                            contentDescription = "Оцінка $star",
                                            tint = if (filled) SmartMenuColors.StarGold else SmartMenuColors.TextMuted,
                                            modifier = Modifier.size(34.dp)
                                        )
                                    }
                                }
                            }

                            if (isRatingBusy) {
                                CircularProgressIndicator(
                                    modifier = Modifier.size(20.dp),
                                    color = SmartMenuColors.Amber,
                                    strokeWidth = 2.dp
                                )
                            }
                        }
                    }
                }
            }
        }

        // Текстові відгуки про страву (FR-9 / 4.9, 4.10) — незалежно від оцінки
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("ВІДГУКИ ПРО СТРАВУ", style = MaterialTheme.typography.labelSmall)
            Text(
                text = "Відгуки гостей (${currentDish.reviews.size})",
                style = MaterialTheme.typography.titleLarge
            )

            if (!isArchived) {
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
                                text = if (editingReviewId != null) "Редагування відгуку" else "Залишити текстовий відгук",
                                color = SmartMenuColors.TextPrimary,
                                fontWeight = FontWeight.SemiBold,
                                fontSize = 14.sp
                            )

                            SmartMenuTextField(
                                value = reviewText,
                                onValueChange = { reviewText = it; reviewFormError = null },
                                label = "Ваш відгук *",
                                placeholder = "Розкажіть про смак, подачу та порцію...",
                                errorText = reviewFormError,
                                singleLine = false,
                                minLines = 2,
                                maxChars = 2000,
                                enabled = !isSubmittingReview
                            )

                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (editingReviewId != null) {
                                    DarkSecondaryButton(
                                        text = "Скасувати",
                                        enabled = !isSubmittingReview,
                                        onClick = {
                                            editingReviewId = null
                                            reviewText = ""
                                            reviewFormError = null
                                        },
                                        modifier = Modifier.weight(1f)
                                    )
                                }
                                AmberPrimaryButton(
                                    text = if (isSubmittingReview) "Збереження..." else if (editingReviewId != null) "Оновити" else "Надіслати",
                                    isLoading = isSubmittingReview,
                                    onClick = {
                                        if (reviewText.isBlank()) {
                                            reviewFormError = "Вкажіть текст відгуку."
                                            return@AmberPrimaryButton
                                        }
                                        isSubmittingReview = true
                                        reviewFormError = null
                                        val editId = editingReviewId
                                        scope.launch {
                                            val res = if (editId != null) {
                                                container.menuRepository.updateReview(editId, reviewText)
                                            } else {
                                                container.menuRepository.createDishReview(dishId, reviewText)
                                            }
                                            when (res) {
                                                is RepoResult.Success -> {
                                                    isSubmittingReview = false
                                                    reviewText = ""
                                                    editingReviewId = null
                                                    onShowToast(
                                                        ToastMessage(
                                                            if (editId != null) "Відгук оновлено." else "Відгук додано.",
                                                            ToastType.SUCCESS
                                                        )
                                                    )
                                                    loadDish(silent = true)
                                                }
                                                is RepoResult.Failure -> {
                                                    isSubmittingReview = false
                                                    // Чернетка зберігається при збої мережі (4.9)
                                                    reviewFormError = "${res.error.message} Введений текст збережено."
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
                                text = "Увійдіть, щоб написати відгук про цю страву.",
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
            }

            if (currentDish.reviews.isEmpty()) {
                EmptyStateCard(
                    title = "Відгуків поки немає",
                    subtitle = "Для цієї страви ще ніхто не залишив текстового відгуку.",
                    icon = Icons.Rounded.ChatBubbleOutline
                )
            } else {
                currentDish.reviews.forEach { review ->
                    val isAuthor = currentSession != null && review.userId == currentSession.id
                    PublicReviewCard(
                        review = review,
                        isAuthor = isAuthor,
                        onEdit = {
                            editingReviewId = review.id
                            reviewText = review.text
                            reviewFormError = null
                        },
                        onDelete = { deletingReview = review }
                    )
                }
            }
        }

        Spacer(Modifier.height(16.dp))
    }

    if (deletingReview != null) {
        AlertDialog(
            onDismissRequest = { if (!isDeletingReview) deletingReview = null },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Видалити відгук?", fontWeight = FontWeight.Bold) },
            text = { Text("Ви впевнені, що хочете видалити свій відгук? Цю дію неможливо скасувати.") },
            confirmButton = {
                Button(
                    enabled = !isDeletingReview,
                    colors = ButtonDefaults.buttonColors(containerColor = SmartMenuColors.Error),
                    onClick = {
                        val id = deletingReview!!.id
                        isDeletingReview = true
                        scope.launch {
                            when (val res = container.menuRepository.deleteReview(id)) {
                                is RepoResult.Success -> {
                                    isDeletingReview = false
                                    if (editingReviewId == id) {
                                        editingReviewId = null
                                        reviewText = ""
                                    }
                                    deletingReview = null
                                    onShowToast(ToastMessage("Відгук видалено.", ToastType.SUCCESS))
                                    loadDish(silent = true)
                                }
                                is RepoResult.Failure -> {
                                    isDeletingReview = false
                                    deletingReview = null
                                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                }
                            }
                        }
                    }
                ) {
                    Text(if (isDeletingReview) "Видалення..." else "Видалити")
                }
            },
            dismissButton = {
                TextButton(enabled = !isDeletingReview, onClick = { deletingReview = null }) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}