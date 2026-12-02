package com.example

import com.example.data.MemberPermissions
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.data.ReturnStatus
import com.example.data.ReturnStatusHistory
import com.example.data.ReturnType
import com.example.data.StoreWorkspace
import com.example.util.CurrencyUtil
import com.example.util.DateUtil
import com.example.util.ExportUtils
import com.example.util.ReturnNumberUtil
import com.example.util.SqlDialect
import com.example.util.SqlExporter
import org.junit.Assert.assertEquals
import org.junit.Assert.assertFalse
import org.junit.Assert.assertTrue
import org.junit.Test

class ReturnUtilsTest {

    @Test
    fun `generateNextReturnNumber increments sequence for matching date`() {
        val epochDay = 20788L
        val compact = DateUtil.formatCompactDate(epochDay)
        val existing = listOf(
            ReturnItem(returnNumber = "RTR-$compact-001"),
            ReturnItem(returnNumber = "RTR-$compact-003"),
            ReturnItem(returnNumber = "RTR-20260101-099")
        )
        val next = ReturnNumberUtil.generateNextReturnNumber(epochDay, existing)
        assertEquals("RTR-$compact-004", next)
    }

    @Test
    fun `formatRupiah formats Indonesian currency cleanly`() {
        val formatted = CurrencyUtil.formatRupiah(342000L)
        assertTrue(formatted.startsWith("Rp "))
        assertTrue(formatted.contains("342"))
    }

    @Test
    fun `buildCsvContent includes UTF8 BOM headers and escaped fields`() {
        val item = ReturnItem(
            returnNumber = "RTR-20261201-001",
            requestDateEpochDay = 20788L,
            staffName = "Budi Kasir",
            returnType = ReturnType.SUPPLIER.name,
            partnerName = "PT Sumber, Makmur",
            itemName = "Indomie Goreng",
            sku = "8998866200011",
            quantity = 2L,
            unit = "dus",
            unitPrice = 112000L,
            totalValue = 224000L,
            reason = "Barang rusak",
            status = ReturnStatus.COMPLETED.name,
            resolutionType = ResolutionType.CREDIT_NOTE.name,
            followUpNote = "NK-001",
            notes = "Catatan"
        )
        val csv = ExportUtils.buildCsvContent(listOf(item))
        assertTrue(csv.startsWith("\uFEFF"))
        assertTrue(csv.contains("Nomor Retur,Tanggal Pengajuan"))
        assertTrue(csv.contains("\"PT Sumber, Makmur\""))
        assertTrue(csv.contains("RTR-20261201-001"))
        assertTrue(csv.contains("Selesai"))
    }

    @Test
    fun `buildCsvContent neutralizes formula injection characters`() {
        val item = ReturnItem(
            returnNumber = "RTR-20261202-001",
            requestDateEpochDay = 20789L,
            staffName = "=CMD('calc')",
            returnType = ReturnType.CUSTOMER.name,
            partnerName = "+SUM(1,2)",
            itemName = "-1+1",
            sku = "@SUM(A1:A2)",
            quantity = 1L,
            unit = "pcs",
            unitPrice = 1000L,
            totalValue = 1000L,
            reason = "Uji formula",
            status = ReturnStatus.WAITING.name,
            resolutionType = ResolutionType.NONE.name,
            followUpNote = "\t=HYPERLINK(\"https://example.com\")",
            notes = "  =1+1"
        )
        val csv = ExportUtils.buildCsvContent(listOf(item))
        assertTrue(csv.contains("'=CMD('calc')"))
        assertTrue(csv.contains("\"'=CMD('calc')\"") || csv.contains("'=CMD('calc')"))
        assertTrue(csv.contains("'+SUM(1,2)"))
        assertTrue(csv.contains("'-1+1"))
        assertTrue(csv.contains("'@SUM(A1:A2)"))
        assertTrue(csv.contains("'\t=HYPERLINK"))
        assertTrue(csv.contains("'  =1+1"))
    }

    @Test
    fun `effectivePermissions enforces least privilege read-only default for unconfigured members`() {
        val workspace = StoreWorkspace(
            ownerEmail = "admin@toko.com",
            allowedEmails = listOf("admin@toko.com", "kasir@toko.com", "gudang@toko.com"),
            memberPermissions = mapOf(
                "gudang@toko.com" to MemberPermissions(create = false, edit = false, updateStatus = true, export = false)
            )
        )

        val adminPerms = workspace.effectivePermissions("admin@toko.com")
        assertTrue(adminPerms.create && adminPerms.edit && adminPerms.updateStatus && adminPerms.export)

        val unconfiguredPerms = workspace.effectivePermissions("kasir@toko.com")
        assertFalse(unconfiguredPerms.create)
        assertFalse(unconfiguredPerms.edit)
        assertFalse(unconfiguredPerms.updateStatus)
        assertFalse(unconfiguredPerms.export)

        val configuredPerms = workspace.effectivePermissions("gudang@toko.com")
        assertFalse(configuredPerms.create)
        assertFalse(configuredPerms.edit)
        assertTrue(configuredPerms.updateStatus)
        assertFalse(configuredPerms.export)
    }

    @Test
    fun `buildSqlScript generates MySQL and SQLite DDL and INSERT statements for both tables`() {
        val item = ReturnItem(
            id = "ret_doc_1",
            returnNumber = "RTR-20261201-001",
            requestDateEpochDay = 20788L,
            staffName = "Budi's Store",
            returnType = ReturnType.SUPPLIER.name,
            partnerName = "PT Indomarco",
            itemName = "Indomie Goreng",
            sku = "8998866200011",
            quantity = 3L,
            unit = "dus",
            unitPrice = 114000L,
            totalValue = 342000L,
            reason = "Barang rusak",
            status = ReturnStatus.COMPLETED.name,
            resolutionType = ResolutionType.CREDIT_NOTE.name,
            followUpNote = "NK-01",
            notes = "Kardus penyok"
        )
        val history = ReturnStatusHistory(
            id = "hist_1",
            returnId = "ret_doc_1",
            returnNumber = "RTR-20261201-001",
            previousStatus = ReturnStatus.WAITING.name,
            newStatus = ReturnStatus.COMPLETED.name,
            resolutionType = ResolutionType.CREDIT_NOTE.name,
            followUpNote = "NK-01",
            changedBy = "Budi"
        )

        val mysql = SqlExporter.buildSqlScript(SqlDialect.MYSQL, listOf(item), listOf(history))
        assertTrue(mysql.contains("CREATE TABLE IF NOT EXISTS returns"))
        assertTrue(mysql.contains("CREATE TABLE IF NOT EXISTS return_status_history"))
        assertTrue(mysql.contains("AUTO_INCREMENT"))
        assertTrue(mysql.contains("'Budi''s Store'"))
        assertTrue(mysql.contains("INSERT INTO return_status_history"))

        val sqlite = SqlExporter.buildSqlScript(SqlDialect.SQLITE, listOf(item), listOf(history))
        assertTrue(sqlite.contains("PRAGMA foreign_keys = ON;"))
        assertTrue(sqlite.contains("INTEGER PRIMARY KEY AUTOINCREMENT"))
        assertTrue(sqlite.contains("INSERT INTO returns"))
        assertTrue(sqlite.contains("INSERT INTO return_status_history"))
    }
}
