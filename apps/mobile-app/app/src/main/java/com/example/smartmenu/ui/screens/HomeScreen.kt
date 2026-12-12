package com.example.smartmenu.ui.screens

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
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
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import coil.compose.AsyncImage
import com.example.smartmenu.AppContainer
import com.example.smartmenu.data.model.DishDetailsDto
import com.example.smartmenu.data.model.UserSession
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.network.ApiClient
import com.example.smartmenu.network.DeepLinkParser
import com.example.smartmenu.ui.components.*
import com.example.smartmenu.ui.theme.SmartMenuColors
import com.google.mlkit.vision.codescanner.GmsBarcodeScanning
import kotlinx.coroutines.launch

@Composable
fun HomeScreen(
    container: AppContainer,
    currentSession: UserSession?,
    isOnline: Boolean,
    onOpenRestaurants: () -> Unit,
    onOpenRestaurantMenu: (Int, String?) -> Unit,
    onOpenDishDetails: (Int) -> Unit,
    onOpenLogin: () -> Unit,
    onOpenProfile: () -> Unit,
    onOpenAdmin: () -> Unit,
    onShowToast: (ToastMessage) -> Unit
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var featuredDish by remember { mutableStateOf<DishDetailsDto?>(null) }
    var isDishLoading by remember { mutableStateOf(true) }
    var dishError by remember { mutableStateOf<String?>(null) }
    var showManualQrDialog by remember { mutableStateOf(false) }
    var manualQrInput by remember { mutableStateOf("") }
    var manualQrError by remember { mutableStateOf<String?>(null) }

    fun loadFeaturedDish() {
        isDishLoading = true
        dishError = null
        scope.launch {
            when (val res = container.restaurantsRepository.getRandomDish()) {
                is RepoResult.Success -> {
                    featuredDish = res.data
                    isDishLoading = false
                }
                is RepoResult.Failure -> {
                    dishError = res.error.message
                    isDishLoading = false
                }
            }
        }
    }

    fun handleQrPayload(raw: String) {
        val target = DeepLinkParser.parseRawQr(raw)
        if (target == null) {
            onShowToast(ToastMessage("Некоректний QR-код SmartMenu.", ToastType.ERROR))
            return
        }
        when {
            target.dishId != null && target.dishId > 0 -> onOpenDishDetails(target.dishId)
            target.restaurantId > 0 -> onOpenRestaurantMenu(target.restaurantId, target.tableNumber)
            else -> onShowToast(ToastMessage("QR-код не містить посилання на заклад.", ToastType.ERROR))
        }
    }

    fun launchQrScanner() {
        try {
            val scanner = GmsBarcodeScanning.getClient(context)
            scanner.startScan()
                .addOnSuccessListener { barcode ->
                    val raw = barcode.rawValue
                    if (raw.isNullOrBlank()) {
                        onShowToast(ToastMessage("QR-код порожній.", ToastType.ERROR))
                    } else {
                        handleQrPayload(raw)
                    }
                }
                .addOnFailureListener {
                    // Fallback на ручне введення посилання (актуально для емулятора чи пристроїв без Play Services)
                    showManualQrDialog = true
                }
        } catch (_: Exception) {
            showManualQrDialog = true
        }
    }

    LaunchedEffect(Unit) { loadFeaturedDish() }

    // Автоматичне відновлення після повернення мережі (4.16)
    LaunchedEffect(isOnline) {
        if (isOnline && dishError != null) {
            loadFeaturedDish()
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
        // Банер активної сесії / ролі (без витоку JWT!)
        if (currentSession != null) {
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Amber.copy(alpha = 0.4f)),
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(14.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f), verticalArrangement = Arrangement.spacedBy(2.dp)) {
                        Text(
                            text = if (currentSession.isRestaurantAdmin) "АДМІНІСТРАТОР ЗАКЛАДУ" else "ПЕРСОНАЛЬНИЙ ПРОФІЛЬ",
                            style = MaterialTheme.typography.labelSmall
                        )
                        Text(
                            text = currentSession.fullName,
                            color = SmartMenuColors.TextPrimary,
                            fontWeight = FontWeight.Bold,
                            fontSize = 15.sp
                        )
                    }
                    TextButton(
                        onClick = if (currentSession.isRestaurantAdmin) onOpenAdmin else onOpenProfile
                    ) {
                        Text(
                            text = if (currentSession.isRestaurantAdmin) "Панель →" else "Профіль →",
                            color = SmartMenuColors.Amber,
                            fontWeight = FontWeight.SemiBold,
                            fontSize = 13.sp
                        )
                    }
                }
            }
        }

        // Головний Hero-блок
        Surface(
            color = SmartMenuColors.Surface,
            shape = RoundedCornerShape(20.dp),
            border = BorderStroke(1.dp, SmartMenuColors.Border),
            modifier = Modifier.fillMaxWidth()
        ) {
            Column(
                modifier = Modifier.padding(18.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "ТВІЙ СМАК — НАШ ОРІЄНТИР",
                    style = MaterialTheme.typography.labelSmall
                )
                Text(
                    text = "Знаємо, де тобі буде смачно",
                    style = MaterialTheme.typography.headlineLarge
                )
                Text(
                    text = "Відкривай інтерактивні меню за QR-кодом без реєстрації, шукай заклади поблизу на карті та отримуй рекомендації за збігом смаків.",
                    style = MaterialTheme.typography.bodyMedium
                )

                Spacer(Modifier.height(2.dp))

                AmberPrimaryButton(
                    text = "Сканувати QR-код меню",
                    leadingIcon = Icons.Rounded.QrCodeScanner,
                    onClick = { launchQrScanner() }
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.spacedBy(10.dp)
                ) {
                    DarkSecondaryButton(
                        text = "Заклади",
                        leadingIcon = Icons.Rounded.Restaurant,
                        onClick = onOpenRestaurants,
                        modifier = Modifier.weight(1f)
                    )
                    DarkSecondaryButton(
                        text = "Ввести QR",
                        leadingIcon = Icons.Rounded.Link,
                        onClick = {
                            manualQrError = null
                            showManualQrDialog = true
                        },
                        modifier = Modifier.weight(1f)
                    )
                }
            }
        }

        // Рекомендована випадкова страва дня з Backend
        Row(
            modifier = Modifier.fillMaxWidth(),
            horizontalArrangement = Arrangement.SpaceBetween,
            verticalAlignment = Alignment.CenterVertically
        ) {
            Column {
                Text("ДОБІРКА ДНЯ", style = MaterialTheme.typography.labelSmall)
                Text("Спробуй щось нове", style = MaterialTheme.typography.titleLarge)
            }
            IconButton(
                onClick = { loadFeaturedDish() },
                enabled = !isDishLoading
            ) {
                Icon(
                    imageVector = Icons.Rounded.Refresh,
                    contentDescription = "Оновити страву дня",
                    tint = SmartMenuColors.Amber
                )
            }
        }

        when {
            isDishLoading -> LoadingStateView("Підбираємо страву...")
            dishError != null -> ErrorStateCard(
                message = dishError!!,
                onRetry = { loadFeaturedDish() }
            )
            featuredDish != null -> {
                val dish = featuredDish!!
                val photoUrl = ApiClient.resolveMediaUrl(dish.imageUrl ?: dish.photos.firstOrNull())
                Surface(
                    color = SmartMenuColors.SurfaceCard,
                    shape = RoundedCornerShape(18.dp),
                    border = BorderStroke(1.dp, SmartMenuColors.Border),
                    modifier = Modifier
                        .fillMaxWidth()
                        .clickable { onOpenDishDetails(dish.id) }
                ) {
                    Column {
                        Box(
                            modifier = Modifier
                                .fillMaxWidth()
                                .height(190.dp)
                                .background(SmartMenuColors.SurfaceElevated),
                            contentAlignment = Alignment.Center
                        ) {
                            if (photoUrl != null) {
                                AsyncImage(
                                    model = photoUrl,
                                    contentDescription = dish.title,
                                    modifier = Modifier.fillMaxSize(),
                                    contentScale = ContentScale.Crop
                                )
                            } else {
                                Column(horizontalAlignment = Alignment.CenterHorizontally) {
                                    Icon(
                                        imageVector = Icons.Rounded.RestaurantMenu,
                                        contentDescription = null,
                                        tint = SmartMenuColors.TextMuted,
                                        modifier = Modifier.size(34.dp)
                                    )
                                    Text("Фото готується", fontSize = 12.sp, color = SmartMenuColors.TextMuted)
                                }
                            }
                            Surface(
                                color = SmartMenuColors.Amber,
                                shape = RoundedCornerShape(10.dp),
                                modifier = Modifier
                                    .align(Alignment.TopStart)
                                    .padding(12.dp)
                            ) {
                                Text(
                                    text = dish.category,
                                    color = SmartMenuColors.OnAmber,
                                    fontSize = 11.sp,
                                    fontWeight = FontWeight.Bold,
                                    modifier = Modifier.padding(horizontal = 9.dp, vertical = 4.dp)
                                )
                            }
                        }

                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.SpaceBetween,
                                verticalAlignment = Alignment.CenterVertically
                            ) {
                                Text(
                                    text = dish.restaurantName,
                                    fontSize = 12.sp,
                                    color = SmartMenuColors.TextSecondary,
                                    maxLines = 1,
                                    overflow = TextOverflow.Ellipsis,
                                    modifier = Modifier.weight(1f)
                                )
                                if (dish.averageRating != null) {
                                    Text(
                                        text = "★ ${Formatters.formatDecimal(dish.averageRating)} (${dish.ratingCount})",
                                        color = SmartMenuColors.StarGold,
                                        fontWeight = FontWeight.Bold,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                            Text(
                                text = dish.title,
                                color = SmartMenuColors.TextPrimary,
                                fontWeight = FontWeight.Bold,
                                fontSize = 17.sp,
                                maxLines = 2,
                                overflow = TextOverflow.Ellipsis
                            )
                            if (!dish.description.isNullOrBlank()) {
                                Text(
                                    text = dish.description,
                                    color = SmartMenuColors.TextSecondary,
                                    fontSize = 13.sp,
                                    maxLines = 2,
                                    overflow = TextOverflow.Ellipsis
                                )
                            }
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
                                dish.weight?.let { w ->
                                    Text(
                                        text = "${Formatters.formatDecimal(w)} г",
                                        color = SmartMenuColors.TextMuted,
                                        fontSize = 12.sp
                                    )
                                }
                            }
                        }
                    }
                }
            }
        }

        // Якщо гість — запрошення до авторизації для персональних рекомендацій
        if (currentSession == null) {
            Surface(
                color = SmartMenuColors.SurfaceCard,
                shape = RoundedCornerShape(16.dp),
                border = BorderStroke(1.dp, SmartMenuColors.Border),
                modifier = Modifier.fillMaxWidth()
            ) {
                Column(
                    modifier = Modifier.padding(16.dp),
                    verticalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text("ПЕРСОНАЛІЗАЦІЯ", style = MaterialTheme.typography.labelSmall)
                    Text(
                        text = "Увійдіть для персональних рекомендацій",
                        style = MaterialTheme.typography.titleMedium
                    )
                    Text(
                        text = "Оцініть 5 страв, щоб система підбирала страви й заклади за збігом ваших гастрономічних уподобань.",
                        style = MaterialTheme.typography.bodyMedium
                    )
                    DarkSecondaryButton(
                        text = "Увійти або зареєструватися",
                        leadingIcon = Icons.Rounded.Login,
                        onClick = onOpenLogin
                    )
                }
            }
        }

        // Блок "Як це працює"
        Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
            Text("ЯК ПРАЦЮЄ SMARTMENU", style = MaterialTheme.typography.labelSmall)
            HomeFeatureStep("01", "Відкривай меню миттєво", "Скануй QR-код столика або обирай заклад на карті без обов'язкової реєстрації.")
            HomeFeatureStep("02", "Оцінюй та залишай відгуки", "Фіксуй враження від страв і орієнтуйся на відгуки гостей зі схожим смаком.")
            HomeFeatureStep("03", "Отримуй персональні добірки", "Система автоматично підбирає страви й ресторани поблизу під твої вподобання.")
        }

        Spacer(Modifier.height(12.dp))
    }

    if (showManualQrDialog) {
        AlertDialog(
            onDismissRequest = { showManualQrDialog = false },
            containerColor = SmartMenuColors.SurfaceCard,
            titleContentColor = SmartMenuColors.TextPrimary,
            textContentColor = SmartMenuColors.TextSecondary,
            title = { Text("Відкрити меню за QR-посиланням", fontWeight = FontWeight.Bold) },
            text = {
                Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                    Text(
                        text = "Вставте посилання з QR-коду (наприклад, https://smartmenu-back.up.railway.app/restaurants/1?table=5) або ID закладу.",
                        fontSize = 13.sp
                    )
                    SmartMenuTextField(
                        value = manualQrInput,
                        onValueChange = { manualQrInput = it; manualQrError = null },
                        label = "QR-посилання або ID закладу",
                        placeholder = "smartmenu://restaurants/1",
                        errorText = manualQrError
                    )
                }
            },
            confirmButton = {
                Button(
                    colors = ButtonDefaults.buttonColors(
                        containerColor = SmartMenuColors.Amber,
                        contentColor = SmartMenuColors.OnAmber
                    ),
                    onClick = {
                        val parsed = DeepLinkParser.parseRawQr(manualQrInput)
                        if (parsed == null) {
                            manualQrError = "Не вдалося розпізнати посилання на заклад."
                        } else {
                            showManualQrDialog = false
                            manualQrInput = ""
                            handleQrPayload(
                                if (parsed.dishId != null) "smartmenu://dishes/${parsed.dishId}"
                                else "smartmenu://restaurants/${parsed.restaurantId}" +
                                        (parsed.tableNumber?.let { "?table=$it" } ?: "")
                            )
                        }
                    }
                ) {
                    Text("Відкрити", fontWeight = FontWeight.Bold)
                }
            },
            dismissButton = {
                TextButton(onClick = { showManualQrDialog = false }) {
                    Text("Скасувати", color = SmartMenuColors.TextPrimary)
                }
            }
        )
    }
}

@Composable
private fun HomeFeatureStep(number: String, title: String, description: String) {
    Surface(
        color = SmartMenuColors.SurfaceCard,
        shape = RoundedCornerShape(14.dp),
        border = BorderStroke(1.dp, SmartMenuColors.Border),
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            horizontalArrangement = Arrangement.spacedBy(12.dp),
            verticalAlignment = Alignment.Top
        ) {
            Box(
                modifier = Modifier
                    .size(34.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(SmartMenuColors.Amber),
                contentAlignment = Alignment.Center
            ) {
                Text(
                    text = number,
                    color = SmartMenuColors.OnAmber,
                    fontWeight = FontWeight.ExtraBold,
                    fontSize = 12.sp
                )
            }
            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(title, color = SmartMenuColors.TextPrimary, fontWeight = FontWeight.SemiBold, fontSize = 14.sp)
                Text(description, color = SmartMenuColors.TextSecondary, fontSize = 12.sp, lineHeight = 17.sp)
            }
        }
    }
}