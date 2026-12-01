package com.example.util

import com.example.data.ReturnItem
import com.google.firebase.Timestamp
import java.text.NumberFormat
import java.text.SimpleDateFormat
import java.util.Calendar
import java.util.Date
import java.util.Locale
import java.util.TimeZone

object DateUtil {
    private const val MILLIS_PER_DAY = 86_400_000L
    private val utcTz: TimeZone = TimeZone.getTimeZone("UTC")
    private val idLocale = Locale.Builder().setLanguage("id").setRegion("ID").build()

    fun todayEpochDay(): Long {
        val localCal = Calendar.getInstance()
        val utcCal = Calendar.getInstance(utcTz).apply {
            clear()
            set(
                localCal.get(Calendar.YEAR),
                localCal.get(Calendar.MONTH),
                localCal.get(Calendar.DAY_OF_MONTH),
                0,
                0,
                0
            )
            set(Calendar.MILLISECOND, 0)
        }
        return utcCal.timeInMillis / MILLIS_PER_DAY
    }

    fun utcMillisToEpochDay(utcMillis: Long): Long = utcMillis / MILLIS_PER_DAY

    fun epochDayToUtcMillis(epochDay: Long): Long = epochDay * MILLIS_PER_DAY

    fun formatDisplayDate(epochDay: Long): String {
        val formatter = SimpleDateFormat("dd MMM yyyy", idLocale).apply {
            timeZone = utcTz
        }
        return formatter.format(Date(epochDayToUtcMillis(epochDay)))
    }

    fun formatShortDate(epochDay: Long): String {
        val formatter = SimpleDateFormat("dd/MM/yyyy", idLocale).apply {
            timeZone = utcTz
        }
        return formatter.format(Date(epochDayToUtcMillis(epochDay)))
    }

    fun formatCompactDate(epochDay: Long): String {
        val formatter = SimpleDateFormat("yyyyMMdd", Locale.US).apply {
            timeZone = utcTz
        }
        return formatter.format(Date(epochDayToUtcMillis(epochDay)))
    }

    fun formatIsoDate(epochDay: Long): String {
        val formatter = SimpleDateFormat("yyyy-MM-dd", Locale.US).apply {
            timeZone = utcTz
        }
        return formatter.format(Date(epochDayToUtcMillis(epochDay)))
    }

    fun formatSqlDateTime(timestamp: Timestamp?, fallbackEpochDay: Long): String {
        val formatter = SimpleDateFormat("yyyy-MM-dd HH:mm:ss", Locale.US)
        val date = timestamp?.toDate() ?: Date(epochDayToUtcMillis(fallbackEpochDay))
        return formatter.format(date)
    }

    fun formatDisplayDateTime(timestamp: Timestamp?): String {
        if (timestamp == null) return "Baru saja"
        val formatter = SimpleDateFormat("dd MMM yyyy, HH:mm", idLocale)
        return formatter.format(timestamp.toDate())
    }
}

object CurrencyUtil {
    private val idLocale = Locale.Builder().setLanguage("id").setRegion("ID").build()

    fun formatRupiah(amount: Long): String {
        val nf = NumberFormat.getNumberInstance(idLocale)
        return "Rp ${nf.format(amount)}"
    }
}

object ReturnNumberUtil {
    fun generateNextReturnNumber(epochDay: Long, existingItems: List<ReturnItem>): String {
        val datePart = DateUtil.formatCompactDate(epochDay)
        val prefix = "RTR-$datePart-"
        val maxSeq = existingItems
            .mapNotNull { item ->
                if (item.returnNumber.startsWith(prefix)) {
                    item.returnNumber.removePrefix(prefix).toIntOrNull()
                } else {
                    null
                }
            }
            .maxOrNull() ?: 0
        val nextSeq = (maxSeq + 1).toString().padStart(3, '0')
        return "$prefix$nextSeq"
    }
}
