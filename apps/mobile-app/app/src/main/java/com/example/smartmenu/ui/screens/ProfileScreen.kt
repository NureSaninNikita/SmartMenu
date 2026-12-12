package com.example.smartmenu.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.items
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.CircleShape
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
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.smartmenu.data.model.ReviewHistoryItemDto
import com.example.smartmenu.data.model.UserRole
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.data.repository.AuthRepository
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ProfileScreen(
    authRepository: AuthRepository,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenDishDetails: (Int) -> Unit,
    onOpenRestaurantMenu: (Int) -> Unit,
    onOpenAdminPanel: () -> Unit,
    onNavigateLogin: () -> Unit,
    onLogout: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    if (currentSession == null) {
        Box(
            modifier = Modifier
                .fillMaxSize()
                .background(SmartMenuColors.Background)
                .padding(20.dp),
            contentAlignment = Alignment.Center
        ) {
            EmptyStateCard(
                title = "Потрібна авторизація",
                subtitle = "Увійдіть у свій акаунт, щоб керувати профілем та переглядати історію власних відгуків.",
                icon = Icons.Rounded.PersonOutline,
                actionLabel = "Увійти",
                onAction = onNavigateLogin
            )
        }
        return
    }

    var selectedTab by remember { mutableIntStateOf(0) }

    LaunchedEffect(isOnline) {
        if (isOnline) {
            authRepository.refreshCurrentUser()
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
                .padding(horizontal = 16.dp, vertical = 14.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Text("ОСОБИСТИЙ КАБІНЕТ", style = MaterialTheme.typography.labelSmall)
            Text(currentSession.fullName, style = MaterialTheme.typography.headlineMedium)

            SegmentedBar(
                items = listOf("Профіль", "Історія відгуків"),
                selectedIndex = selectedTab,
                onSelect = { selectedTab = it }
            )
        }

        when (selectedTab) {
            0 -> ProfileDetailsTab(
                authRepository = authRepository,
                session = currentSession,
                onOpenAdminPanel = onOpenAdminPanel,
                onLogout = onLogout,
                onShowToast = onShowToast
            )
            1 -> ReviewHistoryTab(
                authRepository = authRepository,
                isOnline = isOnline,
                onOpenDishDetails = onOpenDishDetails,
                onOpenRestaurantMenu = onOpenRestaurantMenu,
                onShowToast = onShowToast
            )
        }
    }
}

@Composable
private fun ProfileDetailsTab(
    authRepository: AuthRepository,
    session: UserSession,
    onOpenAdminPanel: () -> Unit,
    onLogout: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var firstName by remember(session.id) { mutableStateOf(session.firstName) }
    var lastName by remember(session.id) { mutableStateOf(session.lastName) }
    var phoneNumber by remember(session.id) { mutableStateOf(session.phoneNumber.orEmpty()) }

    var firstNameError by remember { mutableStateOf<String?>(null) }
    var lastNameError by remember { mutableStateOf<String?>(null) }
    var phoneError by remember { mutableStateOf<String?>(null) }

    var isSaving by remember { mutableStateOf(false) }
    var isAvatarBusy by remember { mutableStateOf(false) }

    val avatarPicker = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri == null) return@rememberLauncherForActivityResult
        isAvatarBusy = true
        scope.launch {
            when (val res = authRepository.uploadAvatar(context, uri)) {
                is RepoResult.Success -> {
                    isAvatarBusy = false
                    onShowToast(ToastMessage("Аватар оновлено.", ToastType.SUCCESS))
                }
                is RepoResult.Failure -> {
                    isAvatarBusy = false
                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                }
            }
        }
    }

    val roleLabel = when (session.role) {
        UserRole.RESTAURANT_ADMIN -> "Адміністратор закладу"
        UserRole.SYSTEM_ADMIN -> "Адміністратор системи"
        UserRole.REGISTERED_USER -> "Зареєстрований користувач"
        UserRole.GUEST -> "Гість"
    }

    Column(
        modifier = Modifier
            .fillMaxSize()
            .verticalScroll(rememberScrollState())
            .padding(horizontal = 16.dp, vertical = 4.dp),
        verticalArrangement = Arrangement.spacedBy(14.dp)
    ) {
        // Картка аватара та ролі
        Surface(
            color = SmartMenuColors.SurfaceCard,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Row(
                modifier = Modifier.padding(16.dp),
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(14.dp)
            ) {
                val avatarUrl = ApiClient.resolveMediaUrl(session.avatarUrl)
                val initials = "${session.firstName.firstOrNull() ?: ""}${session.lastName.firstOrNull() ?: ""}"
                    .uppercase()
                    .ifBlank { "SM" }

                Box(
                    modifier = Modifier
                        .size(64.dp)
                        .clip(CircleShape)
                        .background(SmartMenuColors.AmberContainer)
                        .border(1.5.dp, SmartMenuColors.Amber, CircleShape),
                    contentAlignment = Alignment.Center
                ) {
                    if (avatarUrl != null) {
                        AsyncImage(
                            model = avatarUrl,
                            contentDescription = "Аватар користувача",
                            modifier = Modifier.fillMaxSize(),
                            contentScale = ContentScale.Crop
                        )
                    } else {
                        Text(
                            text = initials,
                            color = SmartMenuColors.Amber,
                            fontWeight = FontWeight.Bold,
                            fontSize = 20.sp
                        )
                    }
                    if (isAvatarBusy) {
                        Box(
                            modifier = Modifier
                                .fillMaxSize()
                                .background(SmartMenuColors.Scrim),
                            contentAlignment = Alignment.Center
                        ) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(22.dp),
                                color = SmartMenuColors.Amber,
                                strokeWidth = 2.dp
                            )
                        }
                    }
                }

                Column(
                    modifier = Modifier.weight(1f),
                    verticalArrangement = Arrangement.spacedBy(4.dp)
                ) {
                    Text(
                        text = session.email,
                        color = SmartMenuColors.TextPrimary,
                        fontWeight = FontWeight.SemiBold,
                        fontSize = 14.sp,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                    Surface(
                        color = SmartMenuColors.AmberContainer,
                        shape = RoundedCornerShape(8.dp)
                    ) {
                        Text(
                            text = roleLabel,
                            color = SmartMenuColors.Amber,
                            fontSize = 11.sp,
                            fontWeight = FontWeight.SemiBold,
                            modifier = Modifier.padding(horizontal = 8.dp, vertical = 3.dp)
                        )
                    }
                    Row(horizontalArrangement = Arrangement.spacedBy(8.dp)) {
                        TextButton(
                            onClick = {
                                avatarPicker.launch(
                                    PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                )
                            },
                            enabled = !isAvatarBusy,
                            contentPadding = PaddingValues(0.dp)
                        ) {
                            Text("Змінити фото", color = SmartMenuColors.Amber, fontSize = 12.sp)
                        }
                        if (!session.avatarUrl.isNullOrBlank()) {
                            TextButton(
                                onClick = {
                                    isAvatarBusy = true
                                    scope.launch {
                                        when (val res = authRepository.deleteAvatar()) {
                                            is RepoResult.Success -> {
                                                isAvatarBusy = false
                                                onShowToast(ToastMessage("Аватар видалено.", ToastType.SUCCESS))
                                            }
                                            is RepoResult.Failure -> {
                                                isAvatarBusy = false
                                                onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                            }
                                        }
                                    }
                                },
                                enabled = !isAvatarBusy,
                                contentPadding = PaddingValues(0.dp)
                            ) {
                                Text("Видалити", color = SmartMenuColors.Error, fontSize = 12.sp)
                            }
                        }
                    }
                }
            }
        }

        if (session.isRestaurantAdmin) {
            AmberPrimaryButton(
                text = "Відкрити панель адміністратора закладу",
                leadingIcon = Icons.Rounded.AdminPanelSettings,
                onClick = onOpenAdminPanel
            )
        }

        // Форма редагування особистих даних (FR-7)
        Surface(
            color = SmartMenuColors.Surface,
            shape = RoundedCornerShape(16.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(16.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Особисті дані",
                    style = MaterialTheme.typography.titleLarge
                )

                SmartMenuTextField(
                    value = firstName,
                    onValueChange = { firstName = it; firstNameError = null },
                    label = "Ім'я *",
                    errorText = firstNameError,
                    maxChars = 100,
                    enabled = !isSaving
                )

                SmartMenuTextField(
                    value = lastName,
                    onValueChange = { lastName = it; lastNameError = null },
                    label = "Прізвище *",
                    errorText = lastNameError,
                    maxChars = 100,
                    enabled = !isSaving
                )

                SmartMenuTextField(
                    value = phoneNumber,
                    onValueChange = { phoneNumber = it; phoneError = null },
                    label = "Номер телефону (необов'язково)",
                    placeholder = "+380501234567",
                    errorText = phoneError,
                    maxChars = 32,
                    enabled = !isSaving,
                    keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Phone)
                )

                AmberPrimaryButton(
                    text = if (isSaving) "Збереження..." else "Зберегти зміни",
                    isLoading = isSaving,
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
                        val normalizedPhone = phoneNumber.replace(Regex("[\\s()\\-]"), "")
                        if (normalizedPhone.isNotEmpty() && !Regex("^\\+[1-9][0-9]{6,14}$").matches(normalizedPhone)) {
                            phoneError = "Вкажіть номер у міжнародному форматі, наприклад +380501234567."
                            valid = false
                        }
                        if (!valid) return@AmberPrimaryButton

                        isSaving = true
                        scope.launch {
                            when (val res = authRepository.updateProfile(firstName, lastName, phoneNumber)) {
                                is RepoResult.Success -> {
                                    isSaving = false
                                    onShowToast(ToastMessage("Профіль успішно оновлено.", ToastType.SUCCESS))
                                }
                                is RepoResult.Failure -> {
                                    isSaving = false
                                    firstNameError = res.error.fieldErrors["firstname"]
                                    lastNameError = res.error.fieldErrors["lastname"]
                                    phoneError = res.error.fieldErrors["phonenumber"]
                                    onShowToast(ToastMessage(res.error.message, ToastType.ERROR))
                                }
                            }
                        }
                    }
                )
            }
        }

        DarkSecondaryButton(
            text = "Вийти з акаунту",
            leadingIcon = Icons.Rounded.Logout,
            textColor = SmartMenuColors.Error,
            onClick = onLogout
        )

        Spacer(Modifier.height(16.dp))
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun ReviewHistoryTab(
    authRepository: AuthRepository,
    isOnline: Boolean,
    onOpenDishDetails: (Int) -> Unit,
    onOpenRestaurantMenu: (Int) -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val scope = rememberCoroutineScope()

    var reviews by remember { mutableStateOf<List<ReviewHistoryItemDto>>(emptyList()) }
    var isLoading by remember { mutableStateOf(true) }
    var errorMessage by remember { mutableStateOf<String?>(null) }

    var editingItem by remember { mutableStateOf<ReviewHistoryItemDto?>(null) }
    var editText by remember { mutableStateOf("") }
    var editError by remember { mutableStateOf<String?>(null) }
    var isSavingEdit by remember { mutableStateOf(false) }

    var deletingItem by remember { mutableStateOf<ReviewHistoryItemDto?>(null) }
    var isDeleting by remember { mutableStateOf(false) }

    fun loadHistory() {
        isLoading = true
        errorMessage = null
        scope.launch {
            when (val res = authRepository.getMyReviewHistory()) {
                is RepoResult.Success -> {
                    reviews = res.data.items
                    isLoading = false
                }
                is RepoResult.Failure -> {
                    errorMessage = res.error.message
                    isLoading = false
                }
            }
        }
    }

    LaunchedEffect(Unit) { loadHistory() }

    // Автоматичне відновлення при поверненні мережі (4.16)
    LaunchedEffect(isOnline) {
        if (isOnline && errorMessage != null) {
            loadHistory()
        }
    }

    when {
        isLoading -> LoadingStateView("Завантаження історії відгуків...")
        errorMessage != null && reviews.isEmpty() -> {
            Box(modifier = Modifier.padding(16.dp)) {
                ErrorStateCard(
                    message = errorMessage!!,
                    onRetry = { loadHistory() }
                )
            }
        }
        reviews.isEmpty() -> {
            Box(modifier = Modifier.padding(16.dp)) {
                EmptyStateCard(
                    title = "Історія відгуків порожня",
                    subtitle = "Залиште свій перший відгук про страву або заклад, і він з'явиться тут.",
                    icon = Icons.Rounded.RateReview
                )
            }
        }
        else -> {
            LazyColumn(
                contentPadding = PaddingValues(start = 16.dp, end = 16.dp, bottom = 24.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                items(reviews, key = { it.id }) { item ->
                    ReviewHistoryCard(
                        item = item,
                        onOpenTarget = {
                            if (item.dishId != null) {
                                onOpenDishDetails(item.dishId)
                            } else if (item.restaurantId != null) {
                                onOpenRestaurantMenu(item.restaurantId)
                            }
                        },
                        onEdit = {
                            editingItem = item
                            editText = item.text
                            editError = null
                        },
                        onDelete = { deletingItem = item }
                    )
                }
            }
        }
    }

    // BottomSheet редагування власного відгуку (4.10) — текст зберігається при помилці мережі
    if (editingItem != null) {
        ModalBottomSheet(
            onDismissRequest = { if (!isSavingEdit) editingItem = null },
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
                Text("РЕДАГУВАННЯ ВІДГУКУ", style = MaterialTheme.typography.labelSmall)
                Text(
                    text = editingItem!!.targetName,
                    style = MaterialTheme.typography.titleLarge
                )

                SmartMenuTextField(
                    value = editText,
                    onValueChange = { editText = it; editError = null },
                    label = "Текст відгуку *",
                    placeholder = "Поділіться враженнями...",
                    errorText = editError,
                    singleLine = false,
                    minLines = 3,
                    maxChars = 2000,
                    enabled = !isSavingEdit
                )

                AmberPrimaryButton(
                    text = if (isSavingEdit) "Збереження..." else "Зберегти",
                    isLoading = isSavingEdit,
                    onClick = {
                        if (editText.isBlank()) {
                            editError = "Вкажіть текст відгуку."
                            return@AmberPrimaryButton
                        }
                        val targetId = editingItem!!.id
                        isSavingEdit = true
                        editError = null
                        scope.launch {
                            when (val res = authRepository.updateReview(targetId, editText)) {
                                is RepoResult.Success -> {
                                    isSavingEdit = false
                                    reviews = reviews.map { rev ->
                                        if (rev.id == targetId) {
                                            rev.copy(
                                                text = res.data.text,
                                                editedAt = res.data.editedAt
                                            )
                                        } else rev
                                    }
                                    editingItem = null
                                    onShowToast(ToastMessage("Відгук оновлено.", ToastType.SUCCESS))
                                }
                                is RepoResult.Failure -> {
                                    isSavingEdit = false
                                    // Текст залишається в editText для повторної спроби
                                    editError = res.error.message
                                }
                            }
                        }
                    }
                )

                DarkSecondaryButton(
                    text = "Скасувати",
                    enabled = !isSavingEdit,
                    onClick = { editingItem = null }
                )
            }
        }
    }

    // Діалог підтвердження видалення відгуку (4.10)
    if (deletingItem != null) {
        AlertDialog(
            onDismissRequest = { if (!isDeleting) deletingItem = null },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Видалити відгук?", fontWeight = FontWeight.Bold) },
            text = {
                Text("Ви дійсно хочете видалити відгук для «${deletingItem!!.targetName}»? Цю дію неможливо скасувати.")
            },
            confirmButton = {
                Button(
                    enabled = !isDeleting,
                    colors = ButtonDefaults.buttonColors(
                        containerColor = SmartMenuColors.Error,
                        contentColor = SmartMenuColors.TextPrimary
                    ),
                    onClick = {
                        val targetId = deletingItem!!.id
                        isDeleting = true
                        scope.launch {
                            when (val res = authRepository.deleteReview(targetId)) {
                                is RepoResult.Success -> {
                                    isDeleting = false
                                    reviews = reviews.filterNot { it.id == targetId }
                                    deletingItem = null
                                    onShowToast(ToastMessage("Відгук видалено.", ToastType.SUCCESS))
                                }
                                is RepoResult.Failure -> {
                                    isDeleting = false
                                    deletingItem = null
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
                TextButton(
                    enabled = !isDeleting,
                    onClick = { deletingItem = null }
                ) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}

@Composable
private fun ReviewHistoryCard(
    item: ReviewHistoryItemDto,
    onOpenTarget: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(16.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = Modifier
            .fillMaxWidth()
            .clickable { onOpenTarget() }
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
                    horizontalArrangement = Arrangement.spacedBy(6.dp),
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Surface(
                        color = SmartMenuColors.AmberContainer,
                        shape = RoundedCornerShape(6.dp)
                    ) {
                        Text(
                            text = if (item.dishId != null) "Страва" else "Заклад",
                            color = SmartMenuColors.Amber,
                            fontSize = 10.sp,
                            fontWeight = FontWeight.Bold,
                            modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                        )
                    }
                    if (item.isArchived) {
                        Surface(
                            color = SmartMenuColors.ErrorContainer,
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = "Архівна",
                                color = SmartMenuColors.Error,
                                fontSize = 10.sp,
                                fontWeight = FontWeight.Bold,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                            )
                        }
                    }
                    if (item.status.equals("Hidden", ignoreCase = true)) {
                        Surface(
                            color = SmartMenuColors.SurfaceElevated,
                            shape = RoundedCornerShape(6.dp)
                        ) {
                            Text(
                                text = "Приховано модератором",
                                color = SmartMenuColors.TextSecondary,
                                fontSize = 10.sp,
                                modifier = Modifier.padding(horizontal = 7.dp, vertical = 2.dp)
                            )
                        }
                    }
                }

                if (item.rating != null) {
                    Text(
                        text = "★ ${item.rating}/5",
                        color = SmartMenuColors.StarGold,
                        fontWeight = FontWeight.Bold,
                        fontSize = 13.sp
                    )
                }
            }

            Text(
                text = item.targetName,
                color = SmartMenuColors.TextPrimary,
                fontWeight = FontWeight.Bold,
                fontSize = 16.sp
            )

            Text(
                text = item.text,
                color = SmartMenuColors.TextSecondary,
                fontSize = 14.sp,
                lineHeight = 20.sp
            )

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                val dateStr = Formatters.formatIsoDate(item.editedAt ?: item.createdAt)
                val suffix = if (item.editedAt != null) " (змінено)" else ""
                Text(
                    text = "$dateStr$suffix",
                    color = SmartMenuColors.TextMuted,
                    fontSize = 11.sp
                )

                Row(horizontalArrangement = Arrangement.spacedBy(4.dp)) {
                    IconButton(onClick = onEdit, modifier = Modifier.size(34.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.Edit,
                            contentDescription = "Редагувати відгук",
                            tint = SmartMenuColors.Amber,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                    IconButton(onClick = onDelete, modifier = Modifier.size(34.dp)) {
                        Icon(
                            imageVector = Icons.Rounded.DeleteOutline,
                            contentDescription = "Видалити відгук",
                            tint = SmartMenuColors.Error,
                            modifier = Modifier.size(18.dp)
                        )
                    }
                }
            }
        }
    }
}