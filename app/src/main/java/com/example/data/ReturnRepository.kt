package com.example.data

import android.content.Context
import com.example.R
import com.google.firebase.Firebase
import com.google.firebase.Timestamp
import com.google.firebase.auth.FirebaseAuth
import com.google.firebase.auth.auth
import com.google.firebase.firestore.DocumentReference
import com.google.firebase.firestore.DocumentSnapshot
import com.google.firebase.firestore.FieldValue
import com.google.firebase.firestore.FirebaseFirestore
import com.google.firebase.firestore.FirebaseFirestoreException
import com.google.firebase.firestore.snapshots
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.Flow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.emitAll
import kotlinx.coroutines.flow.flow
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.tasks.await

sealed interface StoreInitResult {
    data class Authorized(
        val store: StoreWorkspace,
        val isAdmin: Boolean,
        val migratedCount: Int = 0,
        val seededSamples: Boolean = false
    ) : StoreInitResult

    data class AccessDenied(
        val userEmail: String,
        val adminEmail: String = StoreConstants.ADMIN_EMAIL
    ) : StoreInitResult
}

private data class ActiveStoreMembership(
    val ownerEmail: String,
    val allowedEmails: List<String>,
    val permissions: MemberPermissions
)

private sealed interface BatchWriteOp {
    data class SetOp(val ref: DocumentReference, val data: Map<String, Any>) : BatchWriteOp
    data class UpdateOp(val ref: DocumentReference, val data: Map<String, Any>) : BatchWriteOp
    data class DeleteOp(val ref: DocumentReference) : BatchWriteOp
}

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

    private fun currentEmailLower(): String =
        (auth.currentUser?.email ?: "").trim().lowercase()

    private fun storeDocRef(storeId: String = StoreConstants.MAIN_STORE_ID): DocumentReference =
        db.collection("stores").document(storeId)

    private fun storeReturnsCollection(storeId: String = StoreConstants.MAIN_STORE_ID) =
        storeDocRef(storeId).collection("returns")

    private fun storeHistoryCollection(storeId: String = StoreConstants.MAIN_STORE_ID) =
        storeDocRef(storeId).collection("return_history")

    private fun legacyReturnsCollection(uid: String) =
        db.collection("users").document(uid).collection("returns")

    private fun legacyHistoryCollection(uid: String) =
        db.collection("users").document(uid).collection("return_history")

    fun observeStoreWorkspace(
        storeId: String = StoreConstants.MAIN_STORE_ID
    ): Flow<StoreWorkspace?> = flow {
        val path = "stores/$storeId"
        emitAll(
            storeDocRef(storeId)
                .snapshots()
                .map { snapshot ->
                    if (!snapshot.exists()) null
                    else snapshot.toObject(StoreWorkspace::class.java)
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    if (firestoreError?.code == FirebaseFirestoreException.Code.PERMISSION_DENIED) {
                        emit(null)
                        return@catch
                    }
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser != null) {
                        handleFirestoreError(exceptionToLog, OperationType.GET, path)
                    }
                    throw error
                }
        )
    }

    fun observeReturns(
        userEmailLower: String,
        storeId: String = StoreConstants.MAIN_STORE_ID
    ): Flow<List<ReturnItem>> = flow {
        require(userEmailLower.isNotBlank()) { "Email Google tidak tersedia." }
        val normalized = userEmailLower.trim().lowercase()
        val path = "stores/$storeId/returns"
        emitAll(
            storeReturnsCollection(storeId)
                .whereArrayContains("allowedEmails", normalized)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        ReturnItem::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedWith(
                        compareByDescending<ReturnItem> { it.requestDateEpochDay }
                            .thenByDescending { it.returnNumber }
                    )
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser != null) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    fun observeAllReturnHistory(
        userEmailLower: String,
        storeId: String = StoreConstants.MAIN_STORE_ID
    ): Flow<List<ReturnStatusHistory>> = flow {
        require(userEmailLower.isNotBlank()) { "Email Google tidak tersedia." }
        val normalized = userEmailLower.trim().lowercase()
        val path = "stores/$storeId/return_history"
        emitAll(
            storeHistoryCollection(storeId)
                .whereArrayContains("allowedEmails", normalized)
                .snapshots()
                .map { snapshot ->
                    snapshot.toObjects(
                        ReturnStatusHistory::class.java,
                        DocumentSnapshot.ServerTimestampBehavior.ESTIMATE
                    ).sortedByDescending { it.changedAt?.seconds ?: 0L }
                }
                .catch { error ->
                    val firestoreError = generateSequence(error) { it.cause }
                        .filterIsInstance<FirebaseFirestoreException>()
                        .firstOrNull()
                    if (firestoreError == null && error is CancellationException) throw error
                    val exceptionToLog = firestoreError ?: (error as? Exception)
                    if (exceptionToLog != null && auth.currentUser != null) {
                        handleFirestoreError(exceptionToLog, OperationType.LIST, path)
                    }
                    throw error
                }
        )
    }

    suspend fun ensureMainStoreAndMigrateIfNeeded(
        userId: String,
        userEmail: String?,
        displayName: String?
    ): Result<StoreInitResult> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            val uid = requireUserId()
            check(uid == userId) { "Sesi akun berubah saat inisialisasi." }
            val emailLower = (userEmail ?: auth.currentUser?.email ?: "").trim().lowercase()
            if (emailLower.isBlank()) {
                return Result.success(StoreInitResult.AccessDenied(""))
            }

            val isBootstrappedAdmin = emailLower == StoreConstants.ADMIN_EMAIL
            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)

            var snapshot = try {
                storeRef.get().await()
            } catch (e: FirebaseFirestoreException) {
                if (e.code == FirebaseFirestoreException.Code.PERMISSION_DENIED) {
                    return Result.success(StoreInitResult.AccessDenied(emailLower))
                }
                throw e
            }

            if (!snapshot.exists()) {
                if (!isBootstrappedAdmin) {
                    return Result.success(StoreInitResult.AccessDenied(emailLower))
                }
                val initialMembers = listOf(StoreConstants.ADMIN_EMAIL)
                val initialPayload = mapOf(
                    "storeId" to StoreConstants.MAIN_STORE_ID,
                    "storeName" to StoreConstants.MAIN_STORE_NAME,
                    "ownerUid" to uid,
                    "ownerEmail" to StoreConstants.ADMIN_EMAIL,
                    "allowedEmails" to initialMembers,
                    "memberPermissions" to emptyMap<String, Any>(),
                    "migratedLegacyReturns" to false,
                    "seededSampleData" to false,
                    "createdAt" to FieldValue.serverTimestamp(),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
                storeRef.set(initialPayload).await()
                snapshot = storeRef.get().await()
            }

            var workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: return Result.success(StoreInitResult.AccessDenied(emailLower))

            val activeOwnerEmail = workspace.normalizedOwnerEmail()
            val normalizedAllowed = normalizeAllowedEmails(workspace.allowedEmails, activeOwnerEmail)
            val isAdmin = emailLower == activeOwnerEmail

            if (!isAdmin && emailLower !in normalizedAllowed) {
                return Result.success(
                    StoreInitResult.AccessDenied(
                        userEmail = emailLower,
                        adminEmail = activeOwnerEmail
                    )
                )
            }

            if (!isAdmin) {
                return Result.success(
                    StoreInitResult.Authorized(
                        store = workspace.copy(
                            ownerEmail = activeOwnerEmail,
                            allowedEmails = normalizedAllowed
                        ),
                        isAdmin = false
                    )
                )
            }

            // Active Admin: claim ownerUid if ownership was transferred to this account
            if (workspace.ownerUid != uid) {
                storeRef.update(
                    mapOf(
                        "ownerUid" to uid,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()
                workspace = workspace.copy(ownerUid = uid)
            }

            val safeDisplayName = (displayName ?: "").trim().take(100)
            var migratedCount = 0
            var seededSamples = false

            if (!workspace.migratedLegacyReturns) {
                val existingStoreReturns = storeReturnsCollection()
                    .whereArrayContains("allowedEmails", activeOwnerEmail)
                    .limit(1)
                    .get()
                    .await()

                val legacyReturns = legacyReturnsCollection(uid).get().await()
                val legacyHistory = legacyHistoryCollection(uid).get().await()

                if (!legacyReturns.isEmpty && existingStoreReturns.isEmpty) {
                    val ops = mutableListOf<BatchWriteOp>()
                    legacyReturns.documents.forEach { oldDoc ->
                        val parsed = oldDoc.toObject(ReturnItem::class.java)
                        if (parsed != null && parsed.returnNumber.isNotBlank()) {
                            val payload = buildMigratedReturnPayload(
                                uid = uid,
                                item = parsed,
                                oldCreatedAt = oldDoc.getTimestamp("createdAt"),
                                ownerEmail = activeOwnerEmail,
                                allowedEmails = normalizedAllowed
                            )
                            ops.add(
                                BatchWriteOp.SetOp(
                                    storeReturnsCollection().document(oldDoc.id),
                                    payload
                                )
                            )
                            migratedCount++
                        }
                    }
                    legacyHistory.documents.forEach { oldHistDoc ->
                        val parsedHist = oldHistDoc.toObject(ReturnStatusHistory::class.java)
                        if (parsedHist != null && parsedHist.returnId.isNotBlank()) {
                            val payload = buildMigratedHistoryPayload(
                                uid = uid,
                                history = parsedHist,
                                oldChangedAt = oldHistDoc.getTimestamp("changedAt"),
                                ownerEmail = activeOwnerEmail,
                                allowedEmails = normalizedAllowed
                            )
                            ops.add(
                                BatchWriteOp.SetOp(
                                    storeHistoryCollection().document(oldHistDoc.id),
                                    payload
                                )
                            )
                        }
                    }
                    commitChunkedOps(ops)
                } else if (existingStoreReturns.isEmpty && !workspace.seededSampleData) {
                    val ops = mutableListOf<BatchWriteOp>()
                    val samples = ReturnPresets.createSampleReturns(
                        userId = uid,
                        defaultStaffName = safeDisplayName,
                        ownerEmail = activeOwnerEmail,
                        allowedEmails = normalizedAllowed
                    )
                    samples.forEach { sample ->
                        val docRef = storeReturnsCollection().document()
                        ops.add(
                            BatchWriteOp.SetOp(
                                docRef,
                                buildCreatePayload(
                                    uid = uid,
                                    item = sample,
                                    ownerEmail = activeOwnerEmail,
                                    allowedEmails = normalizedAllowed
                                )
                            )
                        )
                        ReturnPresets.buildSampleHistoryEntries(
                            userId = uid,
                            returnId = docRef.id,
                            sample = sample,
                            ownerEmail = activeOwnerEmail,
                            allowedEmails = normalizedAllowed
                        ).forEach { hist ->
                            val histRef = storeHistoryCollection().document()
                            ops.add(
                                BatchWriteOp.SetOp(
                                    histRef,
                                    buildHistoryPayload(
                                        uid = uid,
                                        history = hist,
                                        ownerEmail = activeOwnerEmail,
                                        allowedEmails = normalizedAllowed
                                    )
                                )
                            )
                        }
                    }
                    commitChunkedOps(ops)
                    seededSamples = true
                }

                storeRef.update(
                    mapOf(
                        "allowedEmails" to normalizedAllowed,
                        "migratedLegacyReturns" to true,
                        "seededSampleData" to true,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                ).await()

                workspace = workspace.copy(
                    ownerEmail = activeOwnerEmail,
                    allowedEmails = normalizedAllowed,
                    migratedLegacyReturns = true,
                    seededSampleData = true
                )
            }

            Result.success(
                StoreInitResult.Authorized(
                    store = workspace,
                    isAdmin = true,
                    migratedCount = migratedCount,
                    seededSamples = seededSamples
                )
            )
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.WRITE, storePath)
            Result.failure(e)
        }
    }

    suspend fun updateStoreName(rawStoreName: String): Result<String> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            requireUserId()
            val cleanName = rawStoreName.trim()
            require(cleanName.length in 2..80) {
                "Nama toko harus 2–80 karakter."
            }

            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
            val snapshot = storeRef.get().await()
            val workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: throw IllegalStateException("Ruang kerja toko belum diinisialisasi.")
            val ownerEmail = workspace.normalizedOwnerEmail()
            check(currentEmailLower() == ownerEmail) {
                "Hanya Admin Utama yang dapat mengubah nama toko."
            }

            storeRef.update(
                mapOf(
                    "storeName" to cleanName,
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(cleanName)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, storePath)
            Result.failure(e)
        }
    }

    suspend fun addStoreMemberEmail(
        rawEmail: String,
        initialPermissions: MemberPermissions = MemberPermissions()
    ): Result<List<String>> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            requireUserId()
            val normalized = rawEmail.trim().lowercase()
            require(EMAIL_REGEX.matches(normalized)) {
                "Format email Google tidak valid."
            }

            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
            val snapshot = storeRef.get().await()
            val workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: throw IllegalStateException("Ruang kerja toko belum diinisialisasi.")
            val ownerEmail = workspace.normalizedOwnerEmail()
            check(currentEmailLower() == ownerEmail) {
                "Hanya Admin Utama yang dapat menambah anggota."
            }

            val currentList = normalizeAllowedEmails(workspace.allowedEmails, ownerEmail)
            require(normalized !in currentList) { "Email $normalized sudah terdaftar." }
            require(currentList.size < StoreConstants.MAX_ALLOWED_MEMBERS) {
                "Maksimal ${StoreConstants.MAX_ALLOWED_MEMBERS} anggota kasir/staf."
            }

            val updatedList = currentList + normalized
            val updatedPerms = sanitizeMemberPermissions(
                raw = workspace.memberPermissions,
                allowedEmails = updatedList,
                ownerEmail = ownerEmail
            ).toMutableMap()
            updatedPerms[normalized] = initialPermissions

            syncAllowedEmailsEverywhere(
                callerEmail = ownerEmail,
                updatedAllowed = updatedList,
                updatedPermissions = updatedPerms,
                ownerEmail = ownerEmail
            )
            Result.success(updatedList)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, storePath)
            Result.failure(e)
        }
    }

    suspend fun updateMemberPermissions(
        rawMemberEmail: String,
        permissions: MemberPermissions
    ): Result<Map<String, MemberPermissions>> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            requireUserId()
            val normalized = rawMemberEmail.trim().lowercase()
            require(EMAIL_REGEX.matches(normalized)) { "Format email anggota tidak valid." }

            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
            val snapshot = storeRef.get().await()
            val workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: throw IllegalStateException("Ruang kerja toko belum diinisialisasi.")
            val ownerEmail = workspace.normalizedOwnerEmail()
            check(currentEmailLower() == ownerEmail) {
                "Hanya Admin Utama yang dapat mengatur hak tugas anggota."
            }
            require(normalized != ownerEmail) {
                "Admin Utama selalu memiliki seluruh hak akses."
            }

            val currentList = normalizeAllowedEmails(workspace.allowedEmails, ownerEmail)
            require(normalized in currentList) {
                "Email $normalized belum terdaftar di toko."
            }

            val updatedPerms = sanitizeMemberPermissions(
                raw = workspace.memberPermissions,
                allowedEmails = currentList,
                ownerEmail = ownerEmail
            ).toMutableMap()
            updatedPerms[normalized] = permissions

            storeRef.update(
                mapOf(
                    "memberPermissions" to serializeMemberPermissions(updatedPerms),
                    "updatedAt" to FieldValue.serverTimestamp()
                )
            ).await()
            Result.success(updatedPerms)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, storePath)
            Result.failure(e)
        }
    }

    suspend fun removeStoreMemberEmail(rawEmail: String): Result<List<String>> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            requireUserId()
            val normalized = rawEmail.trim().lowercase()

            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
            val snapshot = storeRef.get().await()
            val workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: throw IllegalStateException("Ruang kerja toko belum diinisialisasi.")
            val ownerEmail = workspace.normalizedOwnerEmail()
            check(currentEmailLower() == ownerEmail) {
                "Hanya Admin Utama yang dapat mencabut akses anggota."
            }
            require(normalized != ownerEmail) {
                "Akun Admin Utama tidak dapat dihapus."
            }

            val currentList = normalizeAllowedEmails(workspace.allowedEmails, ownerEmail)
            val updatedList = currentList.filterNot { it == normalized }
            val updatedPerms = sanitizeMemberPermissions(
                raw = workspace.memberPermissions,
                allowedEmails = updatedList,
                ownerEmail = ownerEmail
            ) - normalized

            syncAllowedEmailsEverywhere(
                callerEmail = ownerEmail,
                updatedAllowed = updatedList,
                updatedPermissions = updatedPerms,
                ownerEmail = ownerEmail
            )
            Result.success(updatedList)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, storePath)
            Result.failure(e)
        }
    }

    suspend fun transferStoreOwnership(rawTargetEmail: String): Result<Unit> {
        val storePath = "stores/${StoreConstants.MAIN_STORE_ID}"
        return try {
            requireUserId()
            val callerEmail = currentEmailLower()
            val targetEmail = rawTargetEmail.trim().lowercase()
            require(EMAIL_REGEX.matches(targetEmail)) { "Format email tujuan tidak valid." }

            val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
            val snapshot = storeRef.get().await()
            val workspace = snapshot.toObject(StoreWorkspace::class.java)
                ?: throw IllegalStateException("Ruang kerja toko belum diinisialisasi.")
            val currentOwnerEmail = workspace.normalizedOwnerEmail()
            check(callerEmail == currentOwnerEmail) {
                "Hanya Admin Utama saat ini yang dapat mentransfer kepemilikan."
            }
            require(targetEmail != currentOwnerEmail) {
                "Pilih anggota lain untuk menerima kepemilikan Admin Utama."
            }

            val currentList = normalizeAllowedEmails(workspace.allowedEmails, currentOwnerEmail)
            require(targetEmail in currentList) {
                "Akun $targetEmail harus terdaftar sebagai anggota terlebih dahulu."
            }

            val returnsSnap = storeReturnsCollection()
                .whereArrayContains("allowedEmails", callerEmail)
                .get()
                .await()
            val historySnap = storeHistoryCollection()
                .whereArrayContains("allowedEmails", callerEmail)
                .get()
                .await()

            val reorderedAllowed = normalizeAllowedEmails(currentList, targetEmail)
            val nextPerms = sanitizeMemberPermissions(
                raw = workspace.memberPermissions,
                allowedEmails = reorderedAllowed,
                ownerEmail = targetEmail
            ).toMutableMap()
            nextPerms.remove(targetEmail)
            nextPerms[currentOwnerEmail] = MemberPermissions()

            val storeUpdatePayload = mapOf(
                "ownerEmail" to targetEmail,
                "allowedEmails" to reorderedAllowed,
                "memberPermissions" to serializeMemberPermissions(nextPerms),
                "updatedAt" to FieldValue.serverTimestamp()
            )

            val childOps = mutableListOf<BatchWriteOp>()
            returnsSnap.documents.forEach { doc ->
                childOps.add(
                    BatchWriteOp.UpdateOp(
                        doc.reference,
                        mapOf(
                            "ownerEmail" to targetEmail,
                            "updatedAt" to FieldValue.serverTimestamp()
                        )
                    )
                )
            }
            historySnap.documents.forEach { doc ->
                childOps.add(
                    BatchWriteOp.UpdateOp(
                        doc.reference,
                        mapOf("ownerEmail" to targetEmail)
                    )
                )
            }

            // Use a single atomic WriteBatch when total ops fit within chunk limit (pre-batch rules see active owner)
            if (childOps.size + 1 <= BATCH_CHUNK_SIZE) {
                commitChunkedOps(childOps + BatchWriteOp.UpdateOp(storeRef, storeUpdatePayload))
            } else {
                // Step 1: While caller is still store.ownerEmail in Firestore, update ownerEmail on returns & history
                commitChunkedOps(childOps)
                // Step 2: Transfer /stores/toko_utama ownership
                storeRef.update(storeUpdatePayload).await()
            }

            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.UPDATE, storePath)
            Result.failure(e)
        }
    }

    private suspend fun syncAllowedEmailsEverywhere(
        callerEmail: String,
        updatedAllowed: List<String>,
        updatedPermissions: Map<String, MemberPermissions>,
        ownerEmail: String
    ) {
        val normalized = normalizeAllowedEmails(updatedAllowed, ownerEmail)
        val storeRef = storeDocRef(StoreConstants.MAIN_STORE_ID)
        val storeUpdatePayload = mapOf(
            "allowedEmails" to normalized,
            "memberPermissions" to serializeMemberPermissions(updatedPermissions),
            "updatedAt" to FieldValue.serverTimestamp()
        )

        val returnsSnap = storeReturnsCollection()
            .whereArrayContains("allowedEmails", callerEmail)
            .get()
            .await()
        val historySnap = storeHistoryCollection()
            .whereArrayContains("allowedEmails", callerEmail)
            .get()
            .await()

        val childOps = mutableListOf<BatchWriteOp>()
        returnsSnap.documents.forEach { doc ->
            childOps.add(
                BatchWriteOp.UpdateOp(
                    doc.reference,
                    mapOf(
                        "allowedEmails" to normalized,
                        "updatedAt" to FieldValue.serverTimestamp()
                    )
                )
            )
        }
        historySnap.documents.forEach { doc ->
            childOps.add(
                BatchWriteOp.UpdateOp(
                    doc.reference,
                    mapOf("allowedEmails" to normalized)
                )
            )
        }

        if (childOps.size + 1 <= BATCH_CHUNK_SIZE) {
            commitChunkedOps(listOf(BatchWriteOp.UpdateOp(storeRef, storeUpdatePayload)) + childOps)
        } else {
            // Update store doc FIRST so security rules' get() sees the latest list for subsequent batches
            storeRef.update(storeUpdatePayload).await()
            commitChunkedOps(childOps)
        }
    }

    private suspend fun fetchActiveStoreMembership(): ActiveStoreMembership {
        val snapshot = storeDocRef(StoreConstants.MAIN_STORE_ID).get().await()
        val workspace = snapshot.toObject(StoreWorkspace::class.java)
            ?: throw IllegalStateException("Ruang kerja toko tidak ditemukan.")
        val ownerEmail = workspace.normalizedOwnerEmail()
        val allowed = normalizeAllowedEmails(workspace.allowedEmails, ownerEmail)
        val caller = currentEmailLower()
        require(caller in allowed) { "Akun Anda belum terdaftar di toko ini." }
        return ActiveStoreMembership(
            ownerEmail = ownerEmail,
            allowedEmails = allowed,
            permissions = workspace.effectivePermissions(caller)
        )
    }

    suspend fun addReturnItem(item: ReturnItem): Result<Unit> {
        var docPath = "stores/${StoreConstants.MAIN_STORE_ID}/returns"
        return try {
            val uid = requireUserId()
            validateReturnItemInput(item)
            val membership = fetchActiveStoreMembership()
            check(membership.permissions.create) {
                "Akun Anda tidak memiliki izin untuk mencatat retur baru."
            }
            val ownerEmail = membership.ownerEmail
            val allowedEmails = membership.allowedEmails

            val docRef = storeReturnsCollection().document()
            docPath = docRef.path
            val histRef = storeHistoryCollection().document()
            val initialHist = ReturnStatusHistory(
                userId = uid,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
                returnId = docRef.id,
                returnNumber = item.returnNumber.trim().take(40),
                previousStatus = "NONE",
                newStatus = item.safeStatus().name,
                resolutionType = item.safeResolutionType().name,
                followUpNote = item.followUpNote.trim().ifBlank { "Pengajuan retur baru dicatat" }.take(500),
                changedBy = item.staffName.trim().take(80)
            )

            val batch = db.batch()
            batch.set(docRef, buildCreatePayload(uid, item, ownerEmail, allowedEmails))
            batch.set(histRef, buildHistoryPayload(uid, initialHist, ownerEmail, allowedEmails))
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
        var docPath = "stores/${StoreConstants.MAIN_STORE_ID}/returns/${item.id}"
        return try {
            val uid = requireUserId()
            require(item.id.isNotBlank()) { "ID dokumen retur tidak valid." }
            validateReturnItemInput(item)
            val membership = fetchActiveStoreMembership()
            check(membership.permissions.edit) {
                "Akun Anda tidak memiliki izin untuk mengedit data retur."
            }
            val statusChanged = previousStatus != null && previousStatus != item.safeStatus()
            if (statusChanged) {
                check(membership.permissions.updateStatus) {
                    "Akun Anda tidak memiliki izin untuk mengubah status retur."
                }
            }
            val ownerEmail = membership.ownerEmail
            val allowedEmails = membership.allowedEmails

            val docRef = storeReturnsCollection().document(item.id)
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
                "photoBase64" to sanitizePhotoBase64(item.photoBase64),
                "resolutionType" to item.safeResolutionType().name,
                "followUpNote" to item.followUpNote.trim().take(500),
                "updatedAt" to FieldValue.serverTimestamp()
            )
            val batch = db.batch()
            batch.update(docRef, updatePayload)
            if (statusChanged && previousStatus != null) {
                val histRef = storeHistoryCollection().document()
                val entry = ReturnStatusHistory(
                    userId = uid,
                    ownerEmail = ownerEmail,
                    allowedEmails = allowedEmails,
                    returnId = item.id,
                    returnNumber = item.returnNumber.trim().take(40),
                    previousStatus = previousStatus.name,
                    newStatus = item.safeStatus().name,
                    resolutionType = item.safeResolutionType().name,
                    followUpNote = item.followUpNote.trim().take(500),
                    changedBy = (changedBy ?: item.staffName).trim().ifBlank { "Kasir Toko" }.take(80)
                )
                batch.set(histRef, buildHistoryPayload(uid, entry, ownerEmail, allowedEmails))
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
        var docPath = "stores/${StoreConstants.MAIN_STORE_ID}/returns/${item.id}"
        return try {
            val uid = requireUserId()
            require(item.id.isNotBlank()) { "ID dokumen retur tidak valid." }
            val membership = fetchActiveStoreMembership()
            check(membership.permissions.updateStatus) {
                "Akun Anda tidak memiliki izin untuk mengubah status retur."
            }
            val ownerEmail = membership.ownerEmail
            val allowedEmails = membership.allowedEmails

            val docRef = storeReturnsCollection().document(item.id)
            docPath = docRef.path
            val trimmedNote = followUpNote.trim().take(500)
            val safeActor = changedBy.trim().ifBlank { item.staffName }.ifBlank { "Kasir Toko" }.take(80)
            val histRef = storeHistoryCollection().document()
            val histEntry = ReturnStatusHistory(
                userId = uid,
                ownerEmail = ownerEmail,
                allowedEmails = allowedEmails,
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
            batch.set(histRef, buildHistoryPayload(uid, histEntry, ownerEmail, allowedEmails))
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
        var docPath = "stores/${StoreConstants.MAIN_STORE_ID}/returns/$returnId"
        return try {
            requireUserId()
            val callerEmail = currentEmailLower()
            val membership = fetchActiveStoreMembership()
            check(callerEmail == membership.ownerEmail) {
                "Hanya Admin Utama yang diizinkan menghapus data retur."
            }
            require(returnId.isNotBlank()) { "ID dokumen retur tidak valid." }
            val docRef = storeReturnsCollection().document(returnId)
            docPath = docRef.path

            // Query using array-contains on allowedEmails (index-free) then filter returnId in memory
            val allHistorySnap = storeHistoryCollection()
                .whereArrayContains("allowedEmails", callerEmail)
                .get()
                .await()

            val ops = mutableListOf<BatchWriteOp>()
            ops.add(BatchWriteOp.DeleteOp(docRef))
            allHistorySnap.documents
                .filter { it.getString("returnId") == returnId }
                .forEach { histDoc -> ops.add(BatchWriteOp.DeleteOp(histDoc.reference)) }

            commitChunkedOps(ops)
            Result.success(Unit)
        } catch (e: CancellationException) {
            throw e
        } catch (e: Exception) {
            handleFirestoreError(e, OperationType.DELETE, docPath)
            Result.failure(e)
        }
    }

    private suspend fun commitChunkedOps(ops: List<BatchWriteOp>) {
        if (ops.isEmpty()) return
        ops.chunked(BATCH_CHUNK_SIZE).forEach { chunk ->
            val batch = db.batch()
            chunk.forEach { op ->
                when (op) {
                    is BatchWriteOp.SetOp -> batch.set(op.ref, op.data)
                    is BatchWriteOp.UpdateOp -> batch.update(op.ref, op.data)
                    is BatchWriteOp.DeleteOp -> batch.delete(op.ref)
                }
            }
            batch.commit().await()
        }
    }

    private fun normalizeAllowedEmails(
        rawList: List<String>,
        ownerEmail: String = StoreConstants.ADMIN_EMAIL
    ): List<String> {
        val cleanOwner = ownerEmail.trim().lowercase().ifBlank { StoreConstants.ADMIN_EMAIL }
        val cleaned = rawList
            .map { it.trim().lowercase() }
            .filter { it.isNotBlank() }
            .distinct()
        return if (cleanOwner in cleaned) {
            cleaned.take(StoreConstants.MAX_ALLOWED_MEMBERS)
        } else {
            (listOf(cleanOwner) + cleaned).take(StoreConstants.MAX_ALLOWED_MEMBERS)
        }
    }

    private fun sanitizeMemberPermissions(
        raw: Map<String, MemberPermissions>,
        allowedEmails: List<String>,
        ownerEmail: String
    ): Map<String, MemberPermissions> {
        val allowedSet = allowedEmails.map { it.trim().lowercase() }.toSet()
        val cleanOwner = ownerEmail.trim().lowercase()
        val out = linkedMapOf<String, MemberPermissions>()
        raw.forEach { (emailKey, perms) ->
            val cleanKey = emailKey.trim().lowercase()
            if (cleanKey in allowedSet && cleanKey != cleanOwner) {
                out[cleanKey] = perms
            }
        }
        return out
    }

    private fun serializeMemberPermissions(
        perms: Map<String, MemberPermissions>
    ): Map<String, Map<String, Boolean>> =
        perms.entries.associate { (email, p) ->
            email.trim().lowercase() to p.toFirestoreMap()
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
        val cleanPhoto = item.photoBase64.trim()
        require(cleanPhoto.length <= 250000) { "Ukuran foto bukti melebihi batas." }
        require(PHOTO_BASE64_REGEX.matches(cleanPhoto)) { "Format foto bukti tidak valid." }
    }

    private fun sanitizePhotoBase64(raw: String): String {
        val trimmed = raw.trim().take(250000)
        return if (PHOTO_BASE64_REGEX.matches(trimmed)) trimmed else ""
    }

    private fun buildCreatePayload(
        uid: String,
        item: ReturnItem,
        ownerEmail: String,
        allowedEmails: List<String>
    ): Map<String, Any> {
        val total = item.quantity * item.unitPrice
        return mapOf(
            "userId" to uid,
            "ownerEmail" to ownerEmail,
            "allowedEmails" to allowedEmails,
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
            "photoBase64" to sanitizePhotoBase64(item.photoBase64),
            "resolutionType" to item.safeResolutionType().name,
            "followUpNote" to item.followUpNote.trim().take(500),
            "createdAt" to FieldValue.serverTimestamp(),
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    private fun buildMigratedReturnPayload(
        uid: String,
        item: ReturnItem,
        oldCreatedAt: Timestamp?,
        ownerEmail: String,
        allowedEmails: List<String>
    ): Map<String, Any> {
        val safeQty = item.quantity.coerceIn(1L, 1000000L)
        val safePrice = item.unitPrice.coerceIn(0L, 1000000000L)
        val safeEpochDay = item.requestDateEpochDay.coerceIn(0L, 100000L)
        val safeCreatedAt: Any = if (oldCreatedAt != null && oldCreatedAt.seconds <= Timestamp.now().seconds) {
            oldCreatedAt
        } else {
            FieldValue.serverTimestamp()
        }
        return mapOf(
            "userId" to uid,
            "ownerEmail" to ownerEmail,
            "allowedEmails" to allowedEmails,
            "returnNumber" to item.returnNumber.trim().ifBlank { "RTR-MIGRASI" }.take(40),
            "requestDateEpochDay" to safeEpochDay,
            "staffName" to item.staffName.trim().ifBlank { "Kasir Toko" }.take(80),
            "returnType" to item.safeReturnType().name,
            "partnerName" to item.partnerName.trim().ifBlank { "-" }.take(120),
            "itemName" to item.itemName.trim().ifBlank { "-" }.take(150),
            "sku" to item.sku.trim().ifBlank { "-" }.take(60),
            "quantity" to safeQty,
            "unit" to item.unit.trim().ifBlank { "pcs" }.take(30),
            "unitPrice" to safePrice,
            "totalValue" to (safeQty * safePrice).coerceIn(0L, 100000000000L),
            "reason" to item.reason.trim().ifBlank { "Retur barang" }.take(200),
            "status" to item.safeStatus().name,
            "notes" to item.notes.trim().take(1000),
            "photoBase64" to sanitizePhotoBase64(item.photoBase64),
            "resolutionType" to item.safeResolutionType().name,
            "followUpNote" to item.followUpNote.trim().take(500),
            "createdAt" to safeCreatedAt,
            "updatedAt" to FieldValue.serverTimestamp()
        )
    }

    private fun buildHistoryPayload(
        uid: String,
        history: ReturnStatusHistory,
        ownerEmail: String,
        allowedEmails: List<String>
    ): Map<String, Any> {
        return mapOf(
            "userId" to uid,
            "ownerEmail" to ownerEmail,
            "allowedEmails" to allowedEmails,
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

    private fun buildMigratedHistoryPayload(
        uid: String,
        history: ReturnStatusHistory,
        oldChangedAt: Timestamp?,
        ownerEmail: String,
        allowedEmails: List<String>
    ): Map<String, Any> {
        val safeChangedAt: Any = if (oldChangedAt != null && oldChangedAt.seconds <= Timestamp.now().seconds) {
            oldChangedAt
        } else {
            FieldValue.serverTimestamp()
        }
        val validPrev = if (history.previousStatus in VALID_PREVIOUS_STATUSES) {
            history.previousStatus
        } else {
            "NONE"
        }
        return mapOf(
            "userId" to uid,
            "ownerEmail" to ownerEmail,
            "allowedEmails" to allowedEmails,
            "returnId" to history.returnId,
            "returnNumber" to history.returnNumber.trim().ifBlank { "RTR-MIGRASI" }.take(40),
            "previousStatus" to validPrev,
            "newStatus" to history.safeNewStatus().name,
            "resolutionType" to history.safeResolutionType().name,
            "followUpNote" to history.followUpNote.trim().take(500),
            "changedBy" to history.changedBy.trim().ifBlank { "Kasir Toko" }.take(80),
            "changedAt" to safeChangedAt
        )
    }

    private companion object {
        const val BATCH_CHUNK_SIZE = 400
        val EMAIL_REGEX = Regex("^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\\.[A-Za-z]{2,}$")
        val PHOTO_BASE64_REGEX = Regex("^[A-Za-z0-9+/=]*$")
        val VALID_PREVIOUS_STATUSES = setOf(
            "NONE", "WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"
        )
    }
}
