package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.Query
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

class ReturnRepository(
    private val db: FirebaseFirestore,
    private val auth: FirebaseAuth = Firebase.auth
) {
    constructor(context: Context) : this(
        FirebaseFirestore.getInstance(
            context.applicationContext.getString(R.string.firestore_database_id)
        )
    )

    private fun requireUserId(): String =
        auth.currentUser?.uid
            ?: throw IllegalStateException("Pengguna harus masuk dengan Google sebelum mengakses Firestore.")

    private fun returnsCollection(uid: String) =
        db.collection("users").document(uid).collection("returns")

    private fun historyCollection(uid: String) =
        db.collection("users").document(uid).collection("return_history")

    fun observeReturns(userId: String): Flow<List<ReturnItem>> = flow {
        require(userId.isNotBlank()) { "User ID tidak boleh kosong" }
        val path = "users/$userId/returns"
        emitAll(
            returnsCollection(userId)
                .orderBy("requestDateEpochDay", Query.Direction.DESCENDING)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        ReturnItem::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == userId) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAllReturnHistory(userId: String): Flow<List<ReturnStatusHistory>> = flow {
        require(userId.isNotBlank()) { "User ID tidak boleh kosong" }
        val path = "users/$userId/return_history"
        emitAll(
            historyCollection(userId)
                .orderBy("changedAt", Query.Direction.DESCENDING)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        ReturnStatusHistory::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    )
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser?.uid == userId) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun ensureUserInitializedAndSeedIfNeeded(
        userId: String,
        displayName: String?
    ): Result<Boolean> {
        val userDocPath = "users/$userId"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Sesi akun berubah saat inisialisasi." }
            val userDocRef = db.collection("users").document(uid)
            val snapshot = userDocRef.get().await()
            val alreadySeeded = snapshot.exists() && (snapshot.getBoolean("seededSampleData") == true)
            if (alreadySeeded) {
                return Result.success(false)
            }

            val existingReturns = returnsCollection(uid).limit(1).get().await()
            val safeDisplayName = (displayName ?: "").trim().take(100)

            if (!snapshot.exists()) {
                val profilePayload = mapOf(
                    "userId" to uid,
                    "displayName" to safeDisplayName,
                    "seededSampleData" to true,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                ).filterValues { it != null }
                userDocRef.set(profilePayload).await()
            } else {
                userDocRef.update(
                    mapOf(
                        "seededSampleData" to true,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
            }

            if (existingReturns.isEmpty) {
                val samples = ReturnPresets.createSampleReturns(uid, safeDisplayName)
                val batch = db.batch()
                samples.forEach { sample ->
                    val docRef = returnsCollection(uid).document()
                    batch.set(docRef, buildCreatePayload(uid, sample))
                    ReturnPresets.buildSampleHistoryEntries(uid, docRef.id, sample).forEach { hist ->
                        val histRef = historyCollection(uid).document()
                        batch.set(histRef, buildHistoryPayload(uid, hist))
                    }
                }
                batch.commit().await()
                Result.success(true)
            } else {
                Result.success(false)
            }
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, userDocPath)
            Result.failure(e)
        }
    }

    suspend fun addReturnItem(item: ReturnItem): Result<Unit> {
        val uidPreview = auth.currentUser?.uid ?: "unauthenticated"
        var docPath = "users/$uidPreview/returns"
        return try {
            val uid = requireUserId()
            validateReturnItemInput(item)
            val docRef = returnsCollection(uid).document()
            docPath = docRef.path
            val histRef = historyCollection(uid).document()
            val initialHist = ReturnStatusHistory(
                userId = uid,
                returnId = docRef.id,
                returnNumber = item.returnNumber.trim().take(40),
                previousStatus = "NONE",
                newStatus = item.safeStatus().name,
                resolutionType = item.safeResolutionType().name,
                followUpNote = item.followUpNote.trim().ifBlank { "Pengajuan retur baru dicatat" }.take(500),
                changedBy = item.staffName.trim().take(80)
            )

            val batch = db.batch()
            batch.set(docRef, buildCreatePayload(uid, item))
            batch.set(histRef, buildHistoryPayload(uid, initialHist))
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.CREATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateReturnItem(
        item: ReturnItem,
        previousStatus: ReturnStatus? = null,
        changedBy: String? = null
    ): Result<Unit> {
        val uidPreview = auth.currentUser?.uid ?: "unauthenticated"
        var docPath = "users/$uidPreview/returns/${item.id}"
        return try {
            val uid = requireUserId()
            require(item.id.isNotBlank()) { "ID dokumen retur tidak valid." }
            validateReturnItemInput(item)
            val docRef = returnsCollection(uid).document(item.id)
            docPath = docRef.path
            val total = item.quantity * item.unitPrice
            val updatePayload = mapOf(
                "returnNumber" to item.returnNumber.trim().take(40),
                "requestDateEpochDay" to item.requestDateEpochDay,
                "staffName" to item.staffName.trim().take(80),
                "returnType" to item.safeReturnType().name,
                "partnerName" to item.partnerName.trim().take(120),
                "itemName" to item.itemName.trim().take(150),
                "sku" to item.sku.trim().take(60),
                "quantity" to item.quantity,
                "unit" to item.unit.trim().take(30),
                "unitPrice" to item.unitPrice,
                "totalValue" to total,
                "reason" to item.reason.trim().take(200),
                "status" to item.safeStatus().name,
                "notes" to item.notes.trim().take(1000),
                "photoBase64" to item.photoBase64.take(250000),
                "resolutionType" to item.safeResolutionType().name,
                "followUpNote" to item.followUpNote.trim().take(500),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            val batch = db.batch()
            batch.update(docRef, updatePayload)
            if (previousStatus != null && previousStatus != item.safeStatus()) {
                val histRef = historyCollection(uid).document()
                val entry = ReturnStatusHistory(
                    userId = uid,
                    returnId = item.id,
                    returnNumber = item.returnNumber.trim().take(40),
                    previousStatus = previousStatus.name,
                    newStatus = item.safeStatus().name,
                    resolutionType = item.safeResolutionType().name,
                    followUpNote = item.followUpNote.trim().take(500),
                    changedBy = (changedBy ?: item.staffName).trim().ifBlank { "Kasir Toko" }.take(80)
                )
                batch.set(histRef, buildHistoryPayload(uid, entry))
            }
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun updateReturnStatus(
        item: ReturnItem,
        newStatus: ReturnStatus,
        resolutionType: ResolutionType,
        followUpNote: String,
        changedBy: String
    ): Result<Unit> {
        val uidPreview = auth.currentUser?.uid ?: "unauthenticated"
        var docPath = "users/$uidPreview/returns/${item.id}"
        return try {
            val uid = requireUserId()
            require(item.id.isNotBlank()) { "ID dokumen retur tidak valid." }
            val docRef = returnsCollection(uid).document(item.id)
            docPath = docRef.path
            val trimmedNote = followUpNote.trim().take(500)
            val safeActor = changedBy.trim().ifBlank { item.staffName }.ifBlank { "Kasir Toko" }.take(80)
            val histRef = historyCollection(uid).document()
            val histEntry = ReturnStatusHistory(
                userId = uid,
                returnId = item.id,
                returnNumber = item.returnNumber.trim().take(40),
                previousStatus = item.safeStatus().name,
                newStatus = newStatus.name,
                resolutionType = resolutionType.name,
                followUpNote = trimmedNote,
                changedBy = safeActor
            )

            val batch = db.batch()
            batch.update(
                docRef,
                mapOf(
                    "status" to newStatus.name,
                    "resolutionType" to resolutionType.name,
                    "followUpNote" to trimmedNote,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            )
            batch.set(histRef, buildHistoryPayload(uid, histEntry))
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, docPath)
            Result.failure(e)
        }
    }

    suspend fun deleteReturnItem(returnId: String): Result<Unit> {
        val uidPreview = auth.currentUser?.uid ?: "unauthenticated"
        var docPath = "users/$uidPreview/returns/$returnId"
        return try {
            val uid = requireUserId()
            require(returnId.isNotBlank()) { "ID dokumen retur tidak valid." }
            val docRef = returnsCollection(uid).document(returnId)
            docPath = docRef.path
            val matchingHistory = historyCollection(uid)
                .whereEqualTo("returnId", returnId)
                .get()
                .await()

            val batch = db.batch()
            batch.delete(docRef)
            matchingHistory.documents.forEach { histDoc ->
                batch.delete(histDoc.reference)
            }
            batch.commit().await()
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    private fun validateReturnItemInput(item: ReturnItem) {
        require(item.returnNumber.trim().length in 3..40) { "Nomor retur harus 3–40 karakter." }
        require(item.requestDateEpochDay in 0..100000) { "Tanggal pengajuan tidak valid." }
        require(item.staffName.trim().isNotEmpty()) { "Nama petugas/kasir wajib diisi." }
        require(item.partnerName.trim().isNotEmpty()) { "Nama supplier/pelanggan wajib diisi." }
        require(item.itemName.trim().isNotEmpty()) { "Nama barang wajib diisi." }
        require(item.sku.trim().isNotEmpty()) { "SKU/kode barang wajib diisi." }
        require(item.quantity in 1L..1000000L) { "Jumlah barang minimal 1." }
        require(item.unit.trim().isNotEmpty()) { "Satuan barang wajib diisi." }
        require(item.unitPrice in 0L..1000000000L) { "Harga satuan tidak valid." }
        require(item.reason.trim().isNotEmpty()) { "Alasan retur wajib diisi." }
        require(item.photoBase64.length <= 250000) { "Ukuran foto bukti melebihi batas." }
    }

    private fun buildCreatePayload(uid: String, item: ReturnItem): Map<String, Any> {
        val total = item.quantity * item.unitPrice
        return mapOf(
            "userId" to uid,
            "returnNumber" to item.returnNumber.trim().take(40),
            "requestDateEpochDay" to item.requestDateEpochDay,
            "staffName" to item.staffName.trim().take(80),
            "returnType" to item.safeReturnType().name,
            "partnerName" to item.partnerName.trim().take(120),
            "itemName" to item.itemName.trim().take(150),
            "sku" to item.sku.trim().take(60),
            "quantity" to item.quantity,
            "unit" to item.unit.trim().take(30),
            "unitPrice" to item.unitPrice,
            "totalValue" to total,
            "reason" to item.reason.trim().take(200),
            "status" to item.safeStatus().name,
            "notes" to item.notes.trim().take(1000),
            "photoBase64" to item.photoBase64.take(250000),
            "resolutionType" to item.safeResolutionType().name,
            "followUpNote" to item.followUpNote.trim().take(500),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    private fun buildHistoryPayload(uid: String, history: ReturnStatusHistory): Map<String, Any> {
        return mapOf(
            "userId" to uid,
            "returnId" to history.returnId,
            "returnNumber" to history.returnNumber.trim().take(40),
            "previousStatus" to history.previousStatus,
            "newStatus" to history.safeNewStatus().name,
            "resolutionType" to history.safeResolutionType().name,
            "followUpNote" to history.followUpNote.trim().take(500),
            "changedBy" to history.changedBy.trim().ifBlank { "Kasir Toko" }.take(80),
            "changedAt" to FieldValue.serverTimestamp()
        )
    }
}
