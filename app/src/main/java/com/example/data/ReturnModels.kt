package com.example.data

import androidx.annotation.Keep
import com.example.util.DateUtil
import com.google.firebase.Timestamp
import com.google.firebase.firestore.DocumentId
import com.google.firebase.firestore.IgnoreExtraProperties
import com.google.firebase.firestore.ServerTimestamp

object StoreConstants {
    const val MAIN_STORE_ID = "toko_utama"
    const val MAIN_STORE_NAME = "Toko Utama"
    const val ADMIN_EMAIL = "santopmkt6@gmail.com"
    const val MAX_ALLOWED_MEMBERS = 25
}

enum class ReturnType(val labelId: String, val shortLabelId: String) {
    SUPPLIER("Retur ke Supplier", "Ke Supplier"),
    CUSTOMER("Retur Pelanggan", "Pelanggan");

    companion object {
        fun fromRaw(raw: String?): ReturnType =
            entries.firstOrNull { it.name == raw } ?: SUPPLIER
    }
}

enum class ReturnStatus(val labelId: String, val shortLabelId: String) {
    WAITING("Menunggu", "Menunggu"),
    SENT_TO_SUPPLIER("Dikirim ke Supplier/Gudang", "Dikirim"),
    PROCESSING("Diproses", "Diproses"),
    COMPLETED("Selesai", "Selesai"),
    REJECTED("Ditolak", "Ditolak");

    companion object {
        fun fromRaw(raw: String?): ReturnStatus =
            entries.firstOrNull { it.name == raw } ?: WAITING
    }
}

enum class ResolutionType(val labelId: String) {
    NONE("Belum Ditentukan"),
    REFUND("Refund Tunai/Transfer"),
    EXCHANGE("Tukar Barang Baru"),
    CREDIT_NOTE("Potong Nota / Kredit"),
    WRITE_OFF("Hangus / Musnahkan (Non-Returable)");

    companion object {
        fun fromRaw(raw: String?): ResolutionType =
            entries.firstOrNull { it.name == raw } ?: NONE
    }
}

enum class DateRangePreset(val labelId: String) {
    ALL("Semua Tanggal"),
    TODAY("Hari Ini"),
    LAST_7_DAYS("7 Hari"),
    LAST_30_DAYS("30 Hari"),
    CUSTOM("Pilih Tanggal")
}

@Keep
@IgnoreExtraProperties
data class MemberPermissions(
    val create: Boolean = true,
    val edit: Boolean = true,
    val updateStatus: Boolean = true,
    val export: Boolean = true
) {
    fun activeTaskCount(): Int = listOf(create, edit, updateStatus, export).count { it }

    fun summaryLabel(): String {
        val active = buildList {
            if (create) add("Catat")
            if (edit) add("Edit")
            if (updateStatus) add("Ubah Status")
            if (export) add("Ekspor")
        }
        return when (active.size) {
            4 -> "Semua Tugas Staf"
            0 -> "Lihat Saja"
            else -> active.joinToString(", ")
        }
    }

    fun toFirestoreMap(): Map<String, Boolean> = mapOf(
        "create" to create,
        "edit" to edit,
        "updateStatus" to updateStatus,
        "export" to export
    )

    companion object {
        val READ_ONLY = MemberPermissions(
            create = false,
            edit = false,
            updateStatus = false,
            export = false
        )
    }
}

@Keep
@IgnoreExtraProperties
data class StoreWorkspace(
    @DocumentId val id: String = "",
    val storeId: String = StoreConstants.MAIN_STORE_ID,
    val storeName: String = StoreConstants.MAIN_STORE_NAME,
    val ownerUid: String = "",
    val ownerEmail: String = StoreConstants.ADMIN_EMAIL,
    val allowedEmails: List<String> = emptyList(),
    val memberPermissions: Map<String, MemberPermissions> = emptyMap(),
    val migratedLegacyReturns: Boolean = false,
    val seededSampleData: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun normalizedOwnerEmail(): String =
        ownerEmail.trim().lowercase().ifBlank { StoreConstants.ADMIN_EMAIL }

    fun isOwner(email: String): Boolean {
        val normalized = email.trim().lowercase()
        return normalized.isNotBlank() && normalized == normalizedOwnerEmail()
    }

    fun effectivePermissions(email: String): MemberPermissions {
        val normalized = email.trim().lowercase()
        if (isOwner(normalized)) return MemberPermissions()
        return memberPermissions.entries
            .firstOrNull { it.key.trim().lowercase() == normalized }
            ?.value ?: MemberPermissions.READ_ONLY
    }
}

@Keep
@IgnoreExtraProperties
data class UserProfile(
    @DocumentId val id: String = "",
    val userId: String = "",
    val displayName: String = "",
    val seededSampleData: Boolean = false,
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
)

@Keep
@IgnoreExtraProperties
data class ReturnItem(
    @DocumentId val id: String = "",
    val userId: String = "",
    val ownerEmail: String = StoreConstants.ADMIN_EMAIL,
    val allowedEmails: List<String> = emptyList(),
    val returnNumber: String = "",
    val requestDateEpochDay: Long = 0L,
    val staffName: String = "",
    val returnType: String = ReturnType.SUPPLIER.name,
    val partnerName: String = "",
    val itemName: String = "",
    val sku: String = "",
    val quantity: Long = 1L,
    val unit: String = "pcs",
    val unitPrice: Long = 0L,
    val totalValue: Long = 0L,
    val reason: String = "",
    val status: String = ReturnStatus.WAITING.name,
    val notes: String = "",
    val photoBase64: String = "",
    val resolutionType: String = ResolutionType.NONE.name,
    val deductionInvoiceNo: String = "",
    val claimDeadlineEpochDay: Long? = null,
    val salesWhatsapp: String = "",
    val followUpNote: String = "",
    @ServerTimestamp val createdAt: Timestamp? = null,
    @ServerTimestamp val updatedAt: Timestamp? = null
) {
    fun safeReturnType(): ReturnType = ReturnType.fromRaw(returnType)
    fun safeStatus(): ReturnStatus = ReturnStatus.fromRaw(status)
    fun safeResolutionType(): ResolutionType = ResolutionType.fromRaw(resolutionType)
}

@Keep
@IgnoreExtraProperties
data class ReturnStatusHistory(
    @DocumentId val id: String = "",
    val userId: String = "",
    val ownerEmail: String = StoreConstants.ADMIN_EMAIL,
    val allowedEmails: List<String> = emptyList(),
    val returnId: String = "",
    val returnNumber: String = "",
    val previousStatus: String = "NONE",
    val newStatus: String = ReturnStatus.WAITING.name,
    val resolutionType: String = ResolutionType.NONE.name,
    val followUpNote: String = "",
    val changedBy: String = "",
    @ServerTimestamp val changedAt: Timestamp? = null
) {
    fun safePreviousStatus(): ReturnStatus? =
        if (previousStatus == "NONE") null else ReturnStatus.entries.firstOrNull { it.name == previousStatus }

    fun safeNewStatus(): ReturnStatus = ReturnStatus.fromRaw(newStatus)
    fun safeResolutionType(): ResolutionType = ResolutionType.fromRaw(resolutionType)
}

object ReturnPresets {
    val units = listOf("pcs", "dus", "pack", "karton", "botol", "renceng", "kg")

    val reasons = listOf(
        "Barang rusak / penyok",
        "Mendekati / lewat tanggal kedaluwarsa",
        "Salah kirim barang / varian",
        "Tidak laku sesuai perjanjian konsinyasi",
        "Kemasan bocor / segel terbuka"
    )

    fun createSampleReturns(
        userId: String,
        defaultStaffName: String,
        ownerEmail: String = StoreConstants.ADMIN_EMAIL,
        allowedEmails: List<String> = listOf(StoreConstants.ADMIN_EMAIL)
    ): List<ReturnItem> {
        val today = DateUtil.todayEpochDay()
        val staff = defaultStaffName.ifBlank { "Kasir Toko" }
        return listOf(
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today)}-001",
                requestDateEpochDay = today,
                staffName = staff,
                returnType = ReturnType.SUPPLIER.name,
                partnerName = "PT Indomarco Adi Prima",
                itemName = "Indomie Goreng Spesial 85g",
                sku = "8998866200011",
                quantity = 3L,
                unit = "dus",
                unitPrice = 114000L,
                totalValue = 342000L,
                reason = "Barang rusak / penyok",
                status = ReturnStatus.WAITING.name,
                notes = "3 dus kardus bagian bawah penyok dan remuk saat bongkar muat.",
                resolutionType = ResolutionType.NONE.name,
                followUpNote = ""
            ),
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today)}-002",
                requestDateEpochDay = today,
                staffName = "Rina Kasir",
                returnType = ReturnType.CUSTOMER.name,
                partnerName = "Ibu Dewi Lestari",
                itemName = "Susu UHT Ultra Milk Cokelat 1L",
                sku = "8998009010125",
                quantity = 2L,
                unit = "pcs",
                unitPrice = 19500L,
                totalValue = 39000L,
                reason = "Kemasan bocor / segel terbuka",
                status = ReturnStatus.COMPLETED.name,
                notes = "Pelanggan bawa struk asli, kemasan bocor di bagian tutup.",
                resolutionType = ResolutionType.EXCHANGE.name,
                followUpNote = "Ditukar 2 pcs baru di Kasir 1"
            ),
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today - 1)}-001",
                requestDateEpochDay = today - 1,
                staffName = "Andi Gudang",
                returnType = ReturnType.SUPPLIER.name,
                partnerName = "PT Unilever Indonesia Tbk",
                itemName = "Lifebuoy Sabun Cair Total 10 Refill 400ml",
                sku = "8999999528416",
                quantity = 12L,
                unit = "pack",
                unitPrice = 24500L,
                totalValue = 294000L,
                reason = "Salah kirim barang / varian",
                status = ReturnStatus.SENT_TO_SUPPLIER.name,
                notes = "Pesan varian Lemon Fresh, terkirim Total 10.",
                resolutionType = ResolutionType.CREDIT_NOTE.name,
                followUpNote = "SJ-RET/2026/12/019 - Dibawa sales Pak Hendra"
            ),
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today - 2)}-001",
                requestDateEpochDay = today - 2,
                staffName = "Andi Gudang",
                returnType = ReturnType.SUPPLIER.name,
                partnerName = "PT Nippon Indosari Corpindo",
                itemName = "Sari Roti Tawar Kupas 200g",
                sku = "8992775210018",
                quantity = 15L,
                unit = "pcs",
                unitPrice = 14500L,
                totalValue = 217500L,
                reason = "Mendekati / lewat tanggal kedaluwarsa",
                status = ReturnStatus.PROCESSING.name,
                notes = "Tarik stok rak pagi hari H-1 kedaluwarsa.",
                resolutionType = ResolutionType.CREDIT_NOTE.name,
                followUpNote = "Sedang verifikasi nota kredit gudang supplier"
            ),
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today - 4)}-001",
                requestDateEpochDay = today - 4,
                staffName = staff,
                returnType = ReturnType.SUPPLIER.name,
                partnerName = "PT Sinar Sosro",
                itemName = "Teh Botol Sosro Kotak 250ml (Isi 24)",
                sku = "8996001301012",
                quantity = 2L,
                unit = "karton",
                unitPrice = 78000L,
                totalValue = 156000L,
                reason = "Tidak laku sesuai perjanjian konsinyasi",
                status = ReturnStatus.COMPLETED.name,
                notes = "Retur stok promo akhir bulan sesuai kesepakatan sales.",
                resolutionType = ResolutionType.CREDIT_NOTE.name,
                followUpNote = "NK-SSR-2026-4412 (Potong nota tagihan)"
            ),
            ReturnItem(
                userId = userId,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnNumber = "RTR-${DateUtil.formatCompactDate(today - 6)}-001",
                requestDateEpochDay = today - 6,
                staffName = "Rina Kasir",
                returnType = ReturnType.CUSTOMER.name,
                partnerName = "Bpk. Agus Pratama",
                itemName = "Minyak Goreng Bimoli Pouch 2L",
                sku = "8992696401129",
                quantity = 1L,
                unit = "pcs",
                unitPrice = 38500L,
                totalValue = 38500L,
                reason = "Barang rusak / penyok",
                status = ReturnStatus.REJECTED.name,
                notes = "Pembelian tercatat lebih dari 14 hari lalu tanpa struk.",
                resolutionType = ResolutionType.NONE.name,
                followUpNote = "Ditolak: melewati batas waktu retur pelanggan 3 hari & kemasan sudah dibuka"
            )
        )
    }

    fun buildSampleHistoryEntries(
        userId: String,
        returnId: String,
        sample: ReturnItem,
        ownerEmail: String = StoreConstants.ADMIN_EMAIL,
        allowedEmails: List<String> = listOf(StoreConstants.ADMIN_EMAIL)
    ): List<ReturnStatusHistory> {
        val status = sample.safeStatus()
        val initialEntry = ReturnStatusHistory(
            userId = userId,
            ownerEmail = ownerEmail,
            allowedEmails = allowedEmails,
            returnId = returnId,
            returnNumber = sample.returnNumber,
            previousStatus = "NONE",
            newStatus = ReturnStatus.WAITING.name,
            resolutionType = ResolutionType.NONE.name,
            followUpNote = "Pengajuan retur awal dicatat",
            changedBy = sample.staffName
        )
        return when (status) {
            ReturnStatus.WAITING -> listOf(initialEntry)
            ReturnStatus.PROCESSING -> listOf(
                initialEntry,
                ReturnStatusHistory(
                    userId = userId,
                    ownerEmail = ownerEmail,
                    allowedEmails = allowedEmails,
                    returnId = returnId,
                    returnNumber = sample.returnNumber,
                    previousStatus = ReturnStatus.WAITING.name,
                    newStatus = ReturnStatus.SENT_TO_SUPPLIER.name,
                    resolutionType = ResolutionType.NONE.name,
                    followUpNote = "Barang dikirim ke gudang supplier",
                    changedBy = sample.staffName
                ),
                ReturnStatusHistory(
                    userId = userId,
                    ownerEmail = ownerEmail,
                    allowedEmails = allowedEmails,
                    returnId = returnId,
                    returnNumber = sample.returnNumber,
                    previousStatus = ReturnStatus.SENT_TO_SUPPLIER.name,
                    newStatus = ReturnStatus.PROCESSING.name,
                    resolutionType = sample.resolutionType,
                    followUpNote = sample.followUpNote,
                    changedBy = sample.staffName
                )
            )
            else -> listOf(
                initialEntry,
                ReturnStatusHistory(
                    userId = userId,
                    ownerEmail = ownerEmail,
                    allowedEmails = allowedEmails,
                    returnId = returnId,
                    returnNumber = sample.returnNumber,
                    previousStatus = ReturnStatus.WAITING.name,
                    newStatus = status.name,
                    resolutionType = sample.resolutionType,
                    followUpNote = sample.followUpNote,
                    changedBy = sample.staffName
                )
            )
        }
    }
}
