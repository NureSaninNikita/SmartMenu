package com.example.smartmenu.network

import android.net.Uri

data class QrMenuTarget(
    val restaurantId: Int,
    val tableNumber: String? = null,
    val dishId: Int? = null
)

object DeepLinkParser {

    fun parseUri(uri: Uri?): QrMenuTarget? {
        if (uri == null) return null
        val table = uri.getQueryParameter("table")
            ?.trim()
            ?.takeIf { it.isNotEmpty() }
            ?: uri.getQueryParameter("tableNumber")
                ?.trim()
                ?.takeIf { it.isNotEmpty() }

        val segments = uri.pathSegments.orEmpty()
        val host = uri.host?.lowercase().orEmpty()

        // smartmenu://restaurants/12 або smartmenu://menu/12
        if (uri.scheme.equals("smartmenu", ignoreCase = true)) {
            if (host == "restaurants" || host == "menu") {
                val id = segments.firstOrNull()?.toIntOrNull()
                if (id != null && id > 0) {
                    val dishId = extractDishId(segments)
                    return QrMenuTarget(restaurantId = id, tableNumber = table, dishId = dishId)
                }
            }
            if (host == "dishes") {
                val dishId = segments.firstOrNull()?.toIntOrNull()
                if (dishId != null && dishId > 0) {
                    return QrMenuTarget(restaurantId = 0, tableNumber = table, dishId = dishId)
                }
            }
        }

        // https://.../restaurants/{id}[/menu|/dishes/{dishId}]
        val restIdx = segments.indexOfFirst {
            it.equals("restaurants", ignoreCase = true) || it.equals("restaurant", ignoreCase = true)
        }
        if (restIdx >= 0 && restIdx + 1 < segments.size) {
            val restId = segments[restIdx + 1].toIntOrNull()
            if (restId != null && restId > 0) {
                val dishId = extractDishId(segments.drop(restIdx + 2))
                return QrMenuTarget(restaurantId = restId, tableNumber = table, dishId = dishId)
            }
        }

        // Підтримка прямого посилання /dishes/{id}
        val dishIdx = segments.indexOfFirst { it.equals("dishes", ignoreCase = true) }
        if (dishIdx >= 0 && dishIdx + 1 < segments.size) {
            val dishId = segments[dishIdx + 1].toIntOrNull()
            if (dishId != null && dishId > 0) {
                return QrMenuTarget(restaurantId = 0, tableNumber = table, dishId = dishId)
            }
        }

        return null
    }

    fun parseRawQr(rawContent: String?): QrMenuTarget? {
        val trimmed = rawContent?.trim() ?: return null
        if (trimmed.isEmpty()) return null

        val normalized = when {
            trimmed.startsWith("http://", ignoreCase = true) ||
                    trimmed.startsWith("https://", ignoreCase = true) ||
                    trimmed.startsWith("smartmenu://", ignoreCase = true) -> trimmed
            trimmed.startsWith("/") -> "https://smartmenu.local$trimmed"
            trimmed.toIntOrNull() != null -> "smartmenu://restaurants/$trimmed"
            else -> "https://$trimmed"
        }
        return try {
            parseUri(Uri.parse(normalized))
        } catch (_: Exception) {
            null
        }
    }

    private fun extractDishId(remainingSegments: List<String>): Int? {
        val dishIdx = remainingSegments.indexOfFirst { it.equals("dishes", ignoreCase = true) }
        return if (dishIdx >= 0 && dishIdx + 1 < remainingSegments.size) {
            remainingSegments[dishIdx + 1].toIntOrNull()?.takeIf { it > 0 }
        } else {
            null
        }
    }
}