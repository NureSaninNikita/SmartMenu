package com.example.smartmenu.data.util

import org.json.JSONObject
import java.util.Calendar

data class OpeningHoursSummary(
    val isOpenNow: Boolean?,
    val todayHours: String?
)

object OpeningHoursParser {
    private val dayKeys = listOf(
        listOf("sun", "sunday", "нд", "неділя", "0"),
        listOf("mon", "monday", "пн", "понеділок", "1"),
        listOf("tue", "tuesday", "вт", "вівторок", "2"),
        listOf("wed", "wednesday", "ср", "середа", "3"),
        listOf("thu", "thursday", "чт", "четвер", "4"),
        listOf("fri", "friday", "пт", "пʼятниця", "п'ятниця", "5"),
        listOf("sat", "saturday", "сб", "субота", "6")
    )

    private val closedRegex = Regex("closed|вихідний|зачинено", RegexOption.IGNORE_CASE)
    private val timeRangeRegex = Regex("(\\d{1,2}):(\\d{2})\\s*[-–—]\\s*(\\d{1,2}):(\\d{2})")

    fun parse(openingHoursJson: String?): OpeningHoursSummary {
        if (openingHoursJson.isNullOrBlank()) return OpeningHoursSummary(null, null)

        val jsonObject = try {
            JSONObject(openingHoursJson)
        } catch (_: Exception) {
            return OpeningHoursSummary(null, openingHoursJson.trim())
        }

        val entries = mutableListOf<Pair<String, String>>()
        val keys = jsonObject.keys()
        while (keys.hasNext()) {
            val key = keys.next()
            val value = if (jsonObject.isNull(key)) "" else jsonObject.optString(key, "").trim()
            entries.add(key to value)
        }

        if (entries.isEmpty()) return OpeningHoursSummary(null, null)

        val now = Calendar.getInstance()
        val dayIndex = (now.get(Calendar.DAY_OF_WEEK) - Calendar.SUNDAY).coerceIn(0, 6)
        val todayAliases = dayKeys[dayIndex]

        val match = entries.firstOrNull { (key, _) ->
            val normalized = key.trim().lowercase()
            normalized in todayAliases || normalized == "daily" || normalized == "щодня"
        } ?: return OpeningHoursSummary(null, entries.firstOrNull()?.second?.takeIf { it.isNotEmpty() })

        val rawValue = match.second
        if (rawValue.isEmpty() || closedRegex.containsMatchIn(rawValue)) {
            return OpeningHoursSummary(isOpenNow = false, todayHours = rawValue.ifEmpty { "Зачинено" })
        }

        val timeMatch = timeRangeRegex.find(rawValue)
            ?: return OpeningHoursSummary(isOpenNow = null, todayHours = rawValue)

        val openMinutes = timeMatch.groupValues[1].toInt() * 60 + timeMatch.groupValues[2].toInt()
        val closeMinutes = timeMatch.groupValues[3].toInt() * 60 + timeMatch.groupValues[4].toInt()
        val currentMinutes = now.get(Calendar.HOUR_OF_DAY) * 60 + now.get(Calendar.MINUTE)

        val isOpen = if (closeMinutes < openMinutes) {
            currentMinutes >= openMinutes || currentMinutes <= closeMinutes
        } else {
            currentMinutes in openMinutes..closeMinutes
        }

        return OpeningHoursSummary(isOpenNow = isOpen, todayHours = rawValue)
    }
}