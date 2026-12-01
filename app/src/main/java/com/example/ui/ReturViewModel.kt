package com.example.ui

import android.util.Log
import androidx.lifecycle.ViewModel
import androidx.lifecycle.viewModelScope
import com.example.data.DateRangePreset
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.data.ReturnRepository
import com.example.data.ReturnStatus
import com.example.data.ReturnStatusHistory
import com.example.data.ReturnType
import com.example.util.DateUtil
import com.google.firebase.firestore.FirebaseFirestoreException
import kotlinx.coroutines.CancellationException
import kotlinx.coroutines.flow.MutableStateFlow
import kotlinx.coroutines.flow.SharingStarted
import kotlinx.coroutines.flow.StateFlow
import kotlinx.coroutines.flow.asStateFlow
import kotlinx.coroutines.flow.catch
import kotlinx.coroutines.flow.combine
import kotlinx.coroutines.flow.map
import kotlinx.coroutines.flow.stateIn
import kotlinx.coroutines.flow.update
import kotlinx.coroutines.launch

sealed interface UiState<out T> {
    data object Loading : UiState<Nothing>
    data class Success<T>(val data: T) : UiState<T>
    data class Error(val message: String) : UiState<Nothing>
}

data class ReturnFilterState(
    val searchQuery: String = "",
    val statusFilter: ReturnStatus? = null,
    val typeFilter: ReturnType? = null,
    val datePreset: DateRangePreset = DateRangePreset.ALL,
    val customStartEpochDay: Long? = null,
    val customEndEpochDay: Long? = null
) {
    val hasActiveFilters: Boolean
        get() = searchQuery.isNotBlank() ||
            statusFilter != null ||
            typeFilter != null ||
            datePreset != DateRangePreset.ALL
}

data class ReturnSummaryMetrics(
    val totalCount: Int = 0,
    val totalValue: Long = 0L,
    val waitingCount: Int = 0,
    val approvedOrProcessingCount: Int = 0,
    val sentCount: Int = 0,
    val processingCount: Int = 0,
    val completedCount: Int = 0,
    val rejectedCount: Int = 0
)

data class ReturDashboardUiState(
    val returnsUiState: UiState<List<ReturnItem>> = UiState.Loading,
    val allItems: List<ReturnItem> = emptyList(),
    val allHistory: List<ReturnStatusHistory> = emptyList(),
    val filteredItems: List<ReturnItem> = emptyList(),
    val metrics: ReturnSummaryMetrics = ReturnSummaryMetrics(),
    val filter: ReturnFilterState = ReturnFilterState(),
    val isSubmitting: Boolean = false
)

class ReturViewModel(
    private val repository: ReturnRepository,
    val currentUserId: String,
    val currentUserName: String
) : ViewModel() {

    private val _filterState = MutableStateFlow(ReturnFilterState())
    private val _isSubmitting = MutableStateFlow(false)
    private val _snackbarMessage = MutableStateFlow<String?>(null)
    val snackbarMessage: StateFlow<String?> = _snackbarMessage.asStateFlow()

    private val rawReturnsState: StateFlow<UiState<List<ReturnItem>>> =
        repository.observeReturns(currentUserId)
            .map<List<ReturnItem>, UiState<List<ReturnItem>>> { items -> UiState.Success(items) }
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                val rootError = firestoreError ?: error
                Log.w(TAG, "Error observing returns", rootError)
                emit(UiState.Error(rootError.localizedMessage ?: "Gagal memuat data retur."))
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
                initialValue = UiState.Loading
            )

    private val rawHistoryState: StateFlow<List<ReturnStatusHistory>> =
        repository.observeAllReturnHistory(currentUserId)
            .catch { error ->
                val firestoreError = generateSequence(error) { it.cause }
                    .filterIsInstance<FirebaseFirestoreException>()
                    .firstOrNull()
                if (firestoreError == null && error is CancellationException) throw error
                Log.w(TAG, "Error observing return history", firestoreError ?: error)
                emit(emptyList())
            }
            .stateIn(
                scope = viewModelScope,
                started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
                initialValue = emptyList()
            )

    val dashboardState: StateFlow<ReturDashboardUiState> = combine(
        rawReturnsState,
        rawHistoryState,
        _filterState,
        _isSubmitting
    ) { returnsState, historyList, filter, submitting ->
        val allItems = (returnsState as? UiState.Success)?.data ?: emptyList()
        val metrics = computeMetrics(allItems)
        val filtered = applyFilters(allItems, filter)
        ReturDashboardUiState(
            returnsUiState = returnsState,
            allItems = allItems,
            allHistory = historyList,
            filteredItems = filtered,
            metrics = metrics,
            filter = filter,
            isSubmitting = submitting
        )
    }.stateIn(
        scope = viewModelScope,
        started = SharingStarted.WhileSubscribed(STOP_TIMEOUT_MILLIS),
        initialValue = ReturDashboardUiState()
    )

    init {
        viewModelScope.launch {
            val seedResult = repository.ensureUserInitializedAndSeedIfNeeded(
                userId = currentUserId,
                displayName = currentUserName
            )
            seedResult.onSuccess { seeded ->
                if (seeded) {
                    _snackbarMessage.value = "Contoh data retur minimarket berhasil dimuat."
                }
            }.onFailure { err ->
                Log.w(TAG, "Initial seed check skipped: ${err.message}")
            }
        }
    }

    fun onSearchQueryChanged(query: String) {
        _filterState.update { it.copy(searchQuery = query) }
    }

    fun setStatusFilterExact(status: ReturnStatus?) {
        _filterState.update { it.copy(statusFilter = status) }
    }

    fun onTypeFilterSelected(type: ReturnType?) {
        _filterState.update { current ->
            current.copy(typeFilter = if (current.typeFilter == type) null else type)
        }
    }

    fun onDatePresetSelected(preset: DateRangePreset) {
        _filterState.update {
            if (preset == DateRangePreset.CUSTOM) {
                it.copy(datePreset = preset)
            } else {
                it.copy(
                    datePreset = preset,
                    customStartEpochDay = null,
                    customEndEpochDay = null
                )
            }
        }
    }

    fun onCustomDateRangeSelected(startEpochDay: Long?, endEpochDay: Long?) {
        if (startEpochDay != null && endEpochDay != null) {
            val minDay = minOf(startEpochDay, endEpochDay)
            val maxDay = maxOf(startEpochDay, endEpochDay)
            _filterState.update {
                it.copy(
                    datePreset = DateRangePreset.CUSTOM,
                    customStartEpochDay = minDay,
                    customEndEpochDay = maxDay
                )
            }
        }
    }

    fun resetFilters() {
        _filterState.value = ReturnFilterState()
    }

    fun clearSnackbar() {
        _snackbarMessage.value = null
    }

    fun postMessage(message: String) {
        _snackbarMessage.value = message
    }

    fun saveReturnItem(
        item: ReturnItem,
        isEdit: Boolean,
        previousStatus: ReturnStatus? = null,
        onSuccess: () -> Unit
    ) {
        viewModelScope.launch {
            _isSubmitting.value = true
            val result = if (isEdit) {
                repository.updateReturnItem(
                    item = item,
                    previousStatus = previousStatus,
                    changedBy = currentUserName
                )
            } else {
                repository.addReturnItem(item)
            }
            _isSubmitting.value = false
            result.onSuccess {
                _snackbarMessage.value = if (isEdit) {
                    "Data retur ${item.returnNumber} diperbarui."
                } else {
                    "Retur ${item.returnNumber} berhasil dicatat."
                }
                onSuccess()
            }.onFailure { err ->
                _snackbarMessage.value = err.localizedMessage ?: "Gagal menyimpan data retur."
            }
        }
    }

    fun updateReturnStatus(
        item: ReturnItem,
        newStatus: ReturnStatus,
        resolutionType: ResolutionType,
        followUpNote: String,
        onSuccess: () -> Unit
    ) {
        viewModelScope.launch {
            _isSubmitting.value = true
            val result = repository.updateReturnStatus(
                item = item,
                newStatus = newStatus,
                resolutionType = resolutionType,
                followUpNote = followUpNote,
                changedBy = currentUserName
            )
            _isSubmitting.value = false
            result.onSuccess {
                _snackbarMessage.value = "Status ${item.returnNumber} diubah ke ${newStatus.labelId}."
                onSuccess()
            }.onFailure { err ->
                _snackbarMessage.value = err.localizedMessage ?: "Gagal memperbarui status."
            }
        }
    }

    fun deleteReturnItem(item: ReturnItem, onSuccess: () -> Unit) {
        viewModelScope.launch {
            _isSubmitting.value = true
            val result = repository.deleteReturnItem(item.id)
            _isSubmitting.value = false
            result.onSuccess {
                _snackbarMessage.value = "Data retur ${item.returnNumber} dihapus."
                onSuccess()
            }.onFailure { err ->
                _snackbarMessage.value = err.localizedMessage ?: "Gagal menghapus data retur."
            }
        }
    }

    private fun computeMetrics(items: List<ReturnItem>): ReturnSummaryMetrics {
        var waiting = 0
        var sent = 0
        var processing = 0
        var completed = 0
        var rejected = 0
        var totalVal = 0L

        items.forEach { item ->
            totalVal += item.totalValue
            when (item.safeStatus()) {
                ReturnStatus.WAITING -> waiting++
                ReturnStatus.SENT_TO_SUPPLIER -> sent++
                ReturnStatus.PROCESSING -> processing++
                ReturnStatus.COMPLETED -> completed++
                ReturnStatus.REJECTED -> rejected++
            }
        }
        return ReturnSummaryMetrics(
            totalCount = items.size,
            totalValue = totalVal,
            waitingCount = waiting,
            approvedOrProcessingCount = sent + processing,
            sentCount = sent,
            processingCount = processing,
            completedCount = completed,
            rejectedCount = rejected
        )
    }

    private fun applyFilters(
        items: List<ReturnItem>,
        filter: ReturnFilterState
    ): List<ReturnItem> {
        val query = filter.searchQuery.trim().lowercase()
        val today = DateUtil.todayEpochDay()

        return items.filter { item ->
            val matchesQuery = query.isEmpty() ||
                item.returnNumber.lowercase().contains(query) ||
                item.itemName.lowercase().contains(query) ||
                item.sku.lowercase().contains(query) ||
                item.partnerName.lowercase().contains(query) ||
                item.staffName.lowercase().contains(query)

            val matchesStatus = filter.statusFilter == null || item.safeStatus() == filter.statusFilter
            val matchesType = filter.typeFilter == null || item.safeReturnType() == filter.typeFilter

            val matchesDate = when (filter.datePreset) {
                DateRangePreset.ALL -> true
                DateRangePreset.TODAY -> item.requestDateEpochDay == today
                DateRangePreset.LAST_7_DAYS -> item.requestDateEpochDay in (today - 6)..today
                DateRangePreset.LAST_30_DAYS -> item.requestDateEpochDay in (today - 29)..today
                DateRangePreset.CUSTOM -> {
                    val start = filter.customStartEpochDay
                    val end = filter.customEndEpochDay
                    if (start != null && end != null) {
                        item.requestDateEpochDay in start..end
                    } else {
                        true
                    }
                }
            }

            matchesQuery && matchesStatus && matchesType && matchesDate
        }.sortedWith(
            compareByDescending<ReturnItem> { it.requestDateEpochDay }
                .thenByDescending { it.returnNumber }
        )
    }

    private companion object {
        const val TAG = "ReturVM"
        const val STOP_TIMEOUT_MILLIS = 5000L
    }
}
