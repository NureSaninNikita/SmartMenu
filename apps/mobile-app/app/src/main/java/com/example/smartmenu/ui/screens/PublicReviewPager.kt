package com.example.smartmenu.ui.screens

import androidx.compose.foundation.layout.*
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.*
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.unit.dp
import com.example.smartmenu.data.model.PublicReviewPageDto
import com.example.smartmenu.data.model.ReviewDto
import com.example.smartmenu.data.repository.MenuRepository
import com.example.smartmenu.data.repository.RepoResult
import com.example.smartmenu.ui.components.ErrorStateCard
import com.example.smartmenu.ui.components.LoadingStateView
import com.example.smartmenu.ui.theme.SmartMenuColors
import kotlinx.coroutines.ensureActive

internal val PublicReviewPageDto.pageCount: Int
    get() = 1 + (total.coerceAtLeast(1) - 1) / pageSize.coerceAtLeast(1)

internal class PublicReviewPager {
    var data by mutableStateOf<PublicReviewPageDto?>(null)
        private set
    var error by mutableStateOf<String?>(null)
        private set
    var loading by mutableStateOf(true)
        private set
    var target by mutableIntStateOf(1)
        private set
    var revision by mutableIntStateOf(0)
        private set

    fun request(page: Int = target) {
        target = page.coerceIn(1, data?.pageCount ?: target)
        error = null
        loading = true
        revision++
    }

    fun refresh(firstPage: Boolean = false) {
        val page = if (firstPage) 1 else data?.page ?: 1
        request(page)
        data = null
    }

    fun complete(version: Int, result: RepoResult<PublicReviewPageDto>) {
        if (version != revision) return
        loading = false
        when (result) {
            is RepoResult.Failure -> error = result.error.message
            is RepoResult.Success -> {
                val response = result.data
                // Після видалення останнього відгуку сторінка може зникнути.
                if (target > response.pageCount) {
                    target = response.pageCount
                    loading = true
                    revision++
                } else {
                    data = response
                    error = null
                }
            }
        }
    }
}

@Composable
internal fun rememberReviewPager(
    repository: MenuRepository,
    viewerId: Int?,
    online: Boolean,
    dishId: Int? = null,
    restaurantId: Int? = null
): PublicReviewPager {
    val pager = remember(repository, dishId, restaurantId, viewerId) { PublicReviewPager() }
    val version = pager.revision
    val page = pager.target
    LaunchedEffect(pager, version) {
        val result = repository.getPublicReviews(dishId, restaurantId, page)
        ensureActive()
        pager.complete(version, result)
    }
    LaunchedEffect(online) {
        if (online && pager.error != null) pager.request()
    }
    return pager
}

@Composable
internal fun ReviewList(
    pager: PublicReviewPager,
    viewerId: Int?,
    onEdit: (ReviewDto) -> Unit,
    onDelete: (ReviewDto) -> Unit
) {
    val data = pager.data
    val failure = pager.error
    Column(Modifier.fillMaxWidth(), verticalArrangement = Arrangement.spacedBy(10.dp)) {
        if (data != null) {
            Text(
                when {
                    viewerId == null -> "Спочатку нові відгуки. Увійдіть, щоб бачити першими відгуки людей зі схожими смаками."
                    data.order == "Similarity" -> "Спочатку відгуки людей зі схожими смаками. За однакового збігу — новіші. Відгуки без визначеного збігу — наприкінці."
                    else -> "Спочатку нові відгуки."
                },
                style = MaterialTheme.typography.bodySmall,
                color = SmartMenuColors.TextSecondary
            )
            if (data.items.isEmpty()) {
                Text("Відгуків поки немає", color = SmartMenuColors.TextMuted)
            }
            data.items.forEach { review ->
                key(review.id) {
                    PublicReviewCard(
                        review = review,
                        isAuthor = viewerId == review.userId,
                        onEdit = { onEdit(review) },
                        onDelete = { onDelete(review) }
                    )
                }
            }
        }
        if (pager.loading) LoadingStateView("Завантаження відгуків…")
        if (failure != null) ErrorStateCard(message = failure, onRetry = { pager.request() })
        if (data != null && data.pageCount > 1) {
            Row(Modifier.fillMaxWidth(), Arrangement.SpaceBetween, Alignment.CenterVertically) {
                TextButton(enabled = !pager.loading && data.page > 1,
                    onClick = { pager.request(data.page - 1) }) { Text("Назад") }
                Text("${data.page} / ${data.pageCount}")
                TextButton(enabled = !pager.loading && data.page < data.pageCount,
                    onClick = { pager.request(data.page + 1) }) { Text("Далі") }
            }
        }
    }
}
