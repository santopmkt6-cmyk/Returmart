package com.example.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import androidx.core.content.FileProvider
import com.example.data.ReturnItem
import com.example.data.ReturnStatus
import com.example.data.ReturnStatusHistory
import java.io.File
import java.nio.charset.StandardCharsets

enum class SqlDialect(val labelId: String, val fileSlug: String) {
    MYSQL("MySQL / MariaDB", "mysql"),
    SQLITE("SQLite", "sqlite")
}

object SqlExporter {

    fun buildSqlScript(
        dialect: SqlDialect,
        items: List<ReturnItem>,
        historyItems: List<ReturnStatusHistory>
    ): String {
        val sb = StringBuilder()
        sb.appendLine("-- ============================================================================")
        sb.appendLine("-- ReturMart SQL Export (${dialect.labelId})")
        sb.appendLine("-- Diekspor pada: ${DateUtil.formatDisplayDate(DateUtil.todayEpochDay())}")
        sb.appendLine("-- Jumlah data retur: ${items.size}")
        sb.appendLine("-- ============================================================================")
        sb.appendLine()

        when (dialect) {
            SqlDialect.MYSQL -> appendMySqlDdl(sb)
            SqlDialect.SQLITE -> appendSqliteDdl(sb)
        }

        if (items.isNotEmpty()) {
            sb.appendLine()
            sb.appendLine("-- Data Tabel `returns`")
            val docIdToSqlId = LinkedHashMap<String, Long>()
            items.forEachIndexed { idx, item ->
                val sqlId = (idx + 1).toLong()
                if (item.id.isNotBlank()) {
                    docIdToSqlId[item.id] = sqlId
                }
                docIdToSqlId.putIfAbsent(item.returnNumber, sqlId)

                val createdStr = DateUtil.formatSqlDateTime(item.createdAt, item.requestDateEpochDay)
                val updatedStr = DateUtil.formatSqlDateTime(item.updatedAt, item.requestDateEpochDay)
                val hasPhoto = if (item.photoBase64.isNotBlank()) 1 else 0

                sb.appendLine(
                    "INSERT INTO returns (" +
                        "id, return_number, request_date, staff_name, return_type, partner_name, " +
                        "item_name, sku, quantity, unit, unit_price, total_value, reason, " +
                        "status, resolution_type, follow_up_note, notes, has_photo, created_at, updated_at" +
                        ") VALUES (" +
                        "$sqlId, ${q(item.returnNumber)}, ${q(DateUtil.formatIsoDate(item.requestDateEpochDay))}, " +
                        "${q(item.staffName)}, ${q(item.safeReturnType().name)}, ${q(item.partnerName)}, " +
                        "${q(item.itemName)}, ${q(item.sku)}, ${item.quantity}, ${q(item.unit)}, " +
                        "${item.unitPrice}, ${item.totalValue}, ${q(item.reason)}, " +
                        "${q(item.safeStatus().name)}, ${q(item.safeResolutionType().name)}, " +
                        "${q(item.followUpNote)}, ${q(item.notes)}, $hasPhoto, ${q(createdStr)}, ${q(updatedStr)}" +
                        ");"
                )
            }

            sb.appendLine()
            sb.appendLine("-- Data Tabel `return_status_history`")

            val resolvedHistory = mutableListOf<Pair<Long, ReturnStatusHistory>>()
            items.forEachIndexed { idx, item ->
                val sqlId = (idx + 1).toLong()
                val matching = historyItems.filter { h ->
                    (item.id.isNotBlank() && h.returnId == item.id) ||
                        h.returnNumber == item.returnNumber
                }.sortedBy { it.changedAt?.seconds ?: 0L }

                if (matching.isNotEmpty()) {
                    matching.forEach { h -> resolvedHistory.add(sqlId to h) }
                } else {
                    // Fallback history row if item pre-dates audit history collection
                    resolvedHistory.add(
                        sqlId to ReturnStatusHistory(
                            returnId = item.id,
                            returnNumber = item.returnNumber,
                            previousStatus = "NONE",
                            newStatus = item.safeStatus().name,
                            resolutionType = item.safeResolutionType().name,
                            followUpNote = item.followUpNote.ifBlank { "Status saat ekspor" },
                            changedBy = item.staffName.ifBlank { "Kasir Toko" },
                            changedAt = item.updatedAt ?: item.createdAt
                        )
                    )
                }
            }

            resolvedHistory.forEach { (returnSqlId, h) ->
                val fallbackDay = items.getOrNull((returnSqlId - 1).toInt())?.requestDateEpochDay
                    ?: DateUtil.todayEpochDay()
                val changedStr = DateUtil.formatSqlDateTime(h.changedAt, fallbackDay)
                val prevStatus = if (h.previousStatus == "NONE") {
                    "NONE"
                } else {
                    ReturnStatus.fromRaw(h.previousStatus).name
                }
                sb.appendLine(
                    "INSERT INTO return_status_history (" +
                        "return_id, return_number, previous_status, new_status, " +
                        "resolution_type, follow_up_note, changed_by, changed_at" +
                        ") VALUES (" +
                        "$returnSqlId, ${q(h.returnNumber)}, ${q(prevStatus)}, ${q(h.safeNewStatus().name)}, " +
                        "${q(h.safeResolutionType().name)}, ${q(h.followUpNote)}, " +
                        "${q(h.changedBy.ifBlank { "Kasir Toko" })}, ${q(changedStr)}" +
                        ");"
                )
            }
        }

        return sb.toString()
    }

    private fun appendMySqlDdl(sb: StringBuilder) {
        sb.appendLine(
            """
            CREATE DATABASE IF NOT EXISTS returmart_db
              CHARACTER SET utf8mb4
              COLLATE utf8mb4_unicode_ci;

            USE returmart_db;

            CREATE TABLE IF NOT EXISTS returns (
              id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
              return_number VARCHAR(40) NOT NULL,
              request_date DATE NOT NULL,
              staff_name VARCHAR(80) NOT NULL,
              return_type ENUM('SUPPLIER', 'CUSTOMER') NOT NULL,
              partner_name VARCHAR(120) NOT NULL,
              item_name VARCHAR(150) NOT NULL,
              sku VARCHAR(60) NOT NULL,
              quantity INT UNSIGNED NOT NULL,
              unit VARCHAR(30) NOT NULL,
              unit_price BIGINT UNSIGNED NOT NULL DEFAULT 0,
              total_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
              reason VARCHAR(200) NOT NULL,
              status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'WAITING',
              resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF') NOT NULL DEFAULT 'NONE',
              follow_up_note VARCHAR(500) NOT NULL DEFAULT '',
              notes TEXT NOT NULL,
              has_photo TINYINT(1) NOT NULL DEFAULT 0,
              created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
              PRIMARY KEY (id),
              UNIQUE KEY uk_returns_number (return_number),
              KEY idx_returns_date (request_date),
              KEY idx_returns_status (status),
              KEY idx_returns_type (return_type),
              KEY idx_returns_sku (sku)
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

            CREATE TABLE IF NOT EXISTS return_status_history (
              id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
              return_id BIGINT UNSIGNED NOT NULL,
              return_number VARCHAR(40) NOT NULL,
              previous_status ENUM('NONE', 'WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'NONE',
              new_status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL,
              resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF') NOT NULL DEFAULT 'NONE',
              follow_up_note VARCHAR(500) NOT NULL DEFAULT '',
              changed_by VARCHAR(80) NOT NULL,
              changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
              PRIMARY KEY (id),
              KEY idx_history_return_id (return_id),
              KEY idx_history_changed_at (changed_at),
              CONSTRAINT fk_history_return
                FOREIGN KEY (return_id) REFERENCES returns (id)
                ON DELETE CASCADE
                ON UPDATE CASCADE
            ) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;
            """.trimIndent()
        )
    }

    private fun appendSqliteDdl(sb: StringBuilder) {
        sb.appendLine(
            """
            PRAGMA foreign_keys = ON;

            CREATE TABLE IF NOT EXISTS returns (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              return_number TEXT NOT NULL UNIQUE,
              request_date TEXT NOT NULL,
              staff_name TEXT NOT NULL,
              return_type TEXT NOT NULL CHECK (return_type IN ('SUPPLIER', 'CUSTOMER')),
              partner_name TEXT NOT NULL,
              item_name TEXT NOT NULL,
              sku TEXT NOT NULL,
              quantity INTEGER NOT NULL CHECK (quantity >= 1),
              unit TEXT NOT NULL,
              unit_price INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),
              total_value INTEGER NOT NULL DEFAULT 0 CHECK (total_value >= 0),
              reason TEXT NOT NULL,
              status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),
              resolution_type TEXT NOT NULL DEFAULT 'NONE' CHECK (resolution_type IN ('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF')),
              follow_up_note TEXT NOT NULL DEFAULT '',
              notes TEXT NOT NULL DEFAULT '',
              has_photo INTEGER NOT NULL DEFAULT 0 CHECK (has_photo IN (0, 1)),
              created_at TEXT NOT NULL DEFAULT (datetime('now')),
              updated_at TEXT NOT NULL DEFAULT (datetime('now'))
            );

            CREATE INDEX IF NOT EXISTS idx_returns_date ON returns(request_date);
            CREATE INDEX IF NOT EXISTS idx_returns_status ON returns(status);
            CREATE INDEX IF NOT EXISTS idx_returns_type ON returns(return_type);
            CREATE INDEX IF NOT EXISTS idx_returns_sku ON returns(sku);

            CREATE TABLE IF NOT EXISTS return_status_history (
              id INTEGER PRIMARY KEY AUTOINCREMENT,
              return_id INTEGER NOT NULL,
              return_number TEXT NOT NULL,
              previous_status TEXT NOT NULL DEFAULT 'NONE' CHECK (previous_status IN ('NONE', 'WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),
              new_status TEXT NOT NULL CHECK (new_status IN ('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),
              resolution_type TEXT NOT NULL DEFAULT 'NONE' CHECK (resolution_type IN ('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF')),
              follow_up_note TEXT NOT NULL DEFAULT '',
              changed_by TEXT NOT NULL,
              changed_at TEXT NOT NULL DEFAULT (datetime('now')),
              FOREIGN KEY (return_id) REFERENCES returns(id) ON DELETE CASCADE ON UPDATE CASCADE
            );

            CREATE INDEX IF NOT EXISTS idx_history_return_id ON return_status_history(return_id);
            CREATE INDEX IF NOT EXISTS idx_history_changed_at ON return_status_history(changed_at);
            """.trimIndent()
        )
    }

    private fun q(raw: String): String {
        val cleaned = raw
            .replace("\r\n", " ")
            .replace('\n', ' ')
            .replace('\r', ' ')
            .replace("'", "''")
        return "'$cleaned'"
    }

    fun writeSqlToUri(
        context: Context,
        uri: Uri,
        dialect: SqlDialect,
        items: List<ReturnItem>,
        historyItems: List<ReturnStatusHistory>
    ): Result<Unit> = runCatching {
        val script = buildSqlScript(dialect, items, historyItems)
        context.contentResolver.openOutputStream(uri)?.use { os ->
            os.write(script.toByteArray(StandardCharsets.UTF_8))
        } ?: error("Gagal membuka berkas SQL tujuan.")
    }

    fun shareSqlFile(
        context: Context,
        dialect: SqlDialect,
        items: List<ReturnItem>,
        historyItems: List<ReturnStatusHistory>
    ): Result<Unit> = runCatching {
        val exportsDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val fileName = "returmart_${dialect.fileSlug}_${DateUtil.formatCompactDate(DateUtil.todayEpochDay())}.sql"
        val file = File(exportsDir, fileName)
        file.writeText(buildSqlScript(dialect, items, historyItems), StandardCharsets.UTF_8)

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/plain"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "Database SQL ReturMart (${dialect.labelId})")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Bagikan Skrip SQL"))
    }
}
