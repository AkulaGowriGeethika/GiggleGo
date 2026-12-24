package com.gigglego.core.notifications

import java.time.LocalTime

object QuietHoursChecker {
    fun isWithinQuietHours(
        enabled: Boolean,
        startHm: String,
        endHm: String,
        now: LocalTime = LocalTime.now(),
    ): Boolean {
        if (!enabled) return false
        val start = parseMinutes(startHm) ?: return false
        val end = parseMinutes(endHm) ?: return false
        if (start == end) return false
        val current = now.hour * 60 + now.minute
        return if (start < end) {
            current in start until end
        } else {
            // Overnight range (e.g., 21:00 to 07:00)
            current >= start || current < end
        }
    }

    private fun parseMinutes(value: String): Int? {
        val parts = value.split(":")
        if (parts.size != 2) return null
        val h = parts[0].toIntOrNull() ?: return null
        val m = parts[1].toIntOrNull() ?: return null
        if (h !in 0..23 || m !in 0..59) return null
        return h * 60 + m
    }
}
