package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.horizontalScroll
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.lazy.LazyRow
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.automirrored.filled.AssignmentReturn
import androidx.compose.material.icons.automirrored.filled.ExitToApp
import androidx.compose.material.icons.filled.CalendarMonth
import androidx.compose.material.icons.filled.Cancel
import androidx.compose.material.icons.filled.CheckCircle
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.FileDownload
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.HourglassTop
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.LocalShipping
import androidx.compose.material.icons.filled.Search
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.DatePickerDefaults
import androidx.compose.material3.DateRangePicker
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.OutlinedTextFieldDefaults
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDateRangePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Brush
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.R
import com.example.data.DateRangePreset
import com.example.data.ReturnStatus
import com.example.data.ReturnType
import com.example.ui.ReturnFilterState
import com.example.ui.ReturnSummaryMetrics
import com.example.ui.theme.BorderHairline
import com.example.ui.theme.MonoNumberStyle
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.StatusCompletedBg
import com.example.ui.theme.StatusCompletedText
import com.example.ui.theme.StatusProcessingBg
import com.example.ui.theme.StatusProcessingText
import com.example.ui.theme.StatusRejectedBg
import com.example.ui.theme.StatusRejectedText
import com.example.ui.theme.StatusSentBg
import com.example.ui.theme.StatusSentText
import com.example.ui.theme.StatusWaitingBg
import com.example.ui.theme.StatusWaitingText
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextSecondary
import com.example.util.CurrencyUtil
import com.example.util.DateUtil

@Composable
fun ReturTopHeader(
    userName: String,
    userEmail: String?,
    storeName: String,
    isAuthorized: Boolean,
    isAdmin: Boolean,
    canExport: Boolean,
    memberCount: Int,
    onTeamClick: () -> Unit,
    onExportClick: () -> Unit,
    onSignOutClick: () -> Unit
) {
    Surface(
        color = MaterialTheme.colorScheme.surface,
        shadowElevation = 1.dp,
        modifier = Modifier.fillMaxWidth()
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 16.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(12.dp),
                modifier = Modifier.weight(1f)
            ) {
                Box(
                    modifier = Modifier
                        .size(42.dp)
                        .clip(RoundedCornerShape(12.dp))
                        .background(Brush.linearGradient(listOf(RetailBlue, RetailBlueDark))),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.AssignmentReturn,
                        contentDescription = null,
                        tint = Color.White,
                        modifier = Modifier.size(22.dp)
                    )
                }
                Column(verticalArrangement = Arrangement.spacedBy(2.dp)) {
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(6.dp)
                    ) {
                        Text(
                            text = stringResource(R.string.app_name),
                            style = MaterialTheme.typography.titleLarge,
                            color = RetailBlueDark,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        if (isAuthorized) {
                            Surface(
                                shape = RoundedCornerShape(999.dp),
                                color = if (isAdmin) RetailBlueLight else StatusSentBg
                            ) {
                                Text(
                                    text = if (isAdmin) "Admin Toko" else "Staf Kasir",
                                    style = MaterialTheme.typography.labelSmall.copy(fontWeight = FontWeight.Bold),
                                    color = if (isAdmin) RetailBlueDark else StatusSentText,
                                    modifier = Modifier.padding(horizontal = 8.dp, vertical = 2.dp),
                                    maxLines = 1
                                )
                            }
                        }
                    }
                    val accountLabel = userName.ifBlank { userEmail ?: stringResource(R.string.app_subtitle) }
                    val subtitle = if (isAuthorized) "$storeName • $accountLabel" else accountLabel
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(4.dp)
                    ) {
                        Text(
                            text = subtitle,
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis,
                            modifier = Modifier.weight(1f, fill = false)
                        )
                        if (isAuthorized && isAdmin) {
                            Surface(
                                onClick = onTeamClick,
                                shape = RoundedCornerShape(6.dp),
                                color = RetailBlueLight.copy(alpha = 0.65f),
                                modifier = Modifier.testTag("edit_store_name_badge")
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Edit,
                                    contentDescription = "Ubah nama toko & anggota",
                                    tint = RetailBlueDark,
                                    modifier = Modifier
                                        .padding(4.dp)
                                        .size(12.dp)
                                )
                            }
                        }
                    }
                }
            }

            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(6.dp)
            ) {
                if (isAuthorized && isAdmin) {
                    Surface(
                        onClick = onTeamClick,
                        shape = RoundedCornerShape(10.dp),
                        color = MaterialTheme.colorScheme.surface,
                        border = BorderStroke(1.dp, BorderHairline),
                        modifier = Modifier.testTag("store_team_button")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 10.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(5.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Group,
                                contentDescription = "Kelola Toko & Anggota",
                                tint = RetailBlueDark,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Kelola ($memberCount)",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RetailBlueDark
                            )
                        }
                    }
                }

                if (isAuthorized && canExport) {
                    Surface(
                        onClick = onExportClick,
                        shape = RoundedCornerShape(10.dp),
                        color = RetailBlueLight,
                        modifier = Modifier.testTag("export_report_button")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 10.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.FileDownload,
                                contentDescription = "Ekspor & Cetak",
                                tint = RetailBlueDark,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Ekspor",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RetailBlueDark
                            )
                        }
                    }
                }

                IconButton(
                    onClick = onSignOutClick,
                    modifier = Modifier
                        .size(48.dp)
                        .testTag("sign_out_button")
                ) {
                    Icon(
                        imageVector = Icons.AutoMirrored.Filled.ExitToApp,
                        contentDescription = stringResource(R.string.auth_sign_out),
                        tint = TextSecondary
                    )
                }
            }
        }
    }
}

@Composable
fun SummaryKpiStrip(
    metrics: ReturnSummaryMetrics,
    selectedStatus: ReturnStatus?,
    onSelectStatus: (ReturnStatus?) -> Unit
) {
    LazyRow(
        contentPadding = PaddingValues(horizontal = 16.dp),
        horizontalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        item {
            KpiCard(
                title = "Total Pengajuan",
                countText = "${metrics.totalCount} retur",
                subtitle = CurrencyUtil.formatRupiah(metrics.totalValue),
                icon = Icons.Filled.Inventory2,
                accentColor = RetailBlue,
                accentBg = RetailBlueLight,
                isSelected = selectedStatus == null,
                onClick = { onSelectStatus(null) },
                testTag = "kpi_total_card"
            )
        }
        item {
            KpiCard(
                title = "Menunggu Verifikasi",
                countText = "${metrics.waitingCount}",
                subtitle = "Perlu dicek/kirim",
                icon = Icons.Filled.HourglassTop,
                accentColor = StatusWaitingText,
                accentBg = StatusWaitingBg,
                isSelected = selectedStatus == ReturnStatus.WAITING,
                onClick = { onSelectStatus(ReturnStatus.WAITING) },
                testTag = "kpi_waiting_card"
            )
        }
        item {
            KpiCard(
                title = "Dikirim Supplier",
                countText = "${metrics.sentCount}",
                subtitle = "Dalam perjalanan",
                icon = Icons.Filled.LocalShipping,
                accentColor = StatusSentText,
                accentBg = StatusSentBg,
                isSelected = selectedStatus == ReturnStatus.SENT_TO_SUPPLIER,
                onClick = { onSelectStatus(ReturnStatus.SENT_TO_SUPPLIER) },
                testTag = "kpi_sent_card"
            )
        }
        item {
            KpiCard(
                title = "Diproses Gudang",
                countText = "${metrics.processingCount}",
                subtitle = "Verifikasi supplier",
                icon = Icons.Filled.LocalShipping,
                accentColor = StatusProcessingText,
                accentBg = StatusProcessingBg,
                isSelected = selectedStatus == ReturnStatus.PROCESSING,
                onClick = { onSelectStatus(ReturnStatus.PROCESSING) },
                testTag = "kpi_processing_card"
            )
        }
        item {
            KpiCard(
                title = "Selesai",
                countText = "${metrics.completedCount}",
                subtitle = "Refund/tukar/nota",
                icon = Icons.Filled.CheckCircle,
                accentColor = StatusCompletedText,
                accentBg = StatusCompletedBg,
                isSelected = selectedStatus == ReturnStatus.COMPLETED,
                onClick = { onSelectStatus(ReturnStatus.COMPLETED) },
                testTag = "kpi_completed_card"
            )
        }
        item {
            KpiCard(
                title = "Ditolak",
                countText = "${metrics.rejectedCount}",
                subtitle = "Tidak disetujui",
                icon = Icons.Filled.Cancel,
                accentColor = StatusRejectedText,
                accentBg = StatusRejectedBg,
                isSelected = selectedStatus == ReturnStatus.REJECTED,
                onClick = { onSelectStatus(ReturnStatus.REJECTED) },
                testTag = "kpi_rejected_card"
            )
        }
    }
}

@Composable
private fun KpiCard(
    title: String,
    countText: String,
    subtitle: String,
    icon: ImageVector,
    accentColor: Color,
    accentBg: Color,
    isSelected: Boolean,
    onClick: () -> Unit,
    testTag: String
) {
    Card(
        onClick = onClick,
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(
            containerColor = MaterialTheme.colorScheme.surface
        ),
        border = BorderStroke(
            width = if (isSelected) 2.dp else 1.dp,
            color = if (isSelected) accentColor else BorderHairline
        ),
        elevation = CardDefaults.cardElevation(defaultElevation = if (isSelected) 2.dp else 0.dp),
        modifier = Modifier
            .widthIn(min = 152.dp)
            .testTag(testTag)
    ) {
        Column(
            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
            verticalArrangement = Arrangement.spacedBy(6.dp)
        ) {
            Row(
                verticalAlignment = Alignment.CenterVertically,
                horizontalArrangement = Arrangement.spacedBy(8.dp)
            ) {
                Box(
                    modifier = Modifier
                        .size(28.dp)
                        .clip(RoundedCornerShape(8.dp))
                        .background(accentBg),
                    contentAlignment = Alignment.Center
                ) {
                    Icon(
                        imageVector = icon,
                        contentDescription = null,
                        tint = accentColor,
                        modifier = Modifier.size(16.dp)
                    )
                }
                Text(
                    text = title,
                    style = MaterialTheme.typography.labelMedium,
                    color = TextSecondary,
                    maxLines = 1
                )
            }
            Text(
                text = countText,
                style = MaterialTheme.typography.titleLarge.merge(MonoNumberStyle),
                color = MaterialTheme.colorScheme.onSurface
            )
            Text(
                text = subtitle,
                style = MaterialTheme.typography.bodySmall,
                color = if (isSelected) accentColor else TextMuted,
                maxLines = 1
            )
        }
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun SearchAndFilterPanel(
    filter: ReturnFilterState,
    filteredCount: Int,
    totalCount: Int,
    onSearchChanged: (String) -> Unit,
    onStatusSelected: (ReturnStatus?) -> Unit,
    onTypeSelected: (ReturnType?) -> Unit,
    onDatePresetSelected: (DateRangePreset) -> Unit,
    onCustomDateRangeSelected: (Long?, Long?) -> Unit,
    onResetFilters: () -> Unit
) {
    var showDateRangeDialog by remember { mutableStateOf(false) }

    Column(
        modifier = Modifier
            .fillMaxWidth()
            .padding(horizontal = 16.dp),
        verticalArrangement = Arrangement.spacedBy(10.dp)
    ) {
        OutlinedTextField(
            value = filter.searchQuery,
            onValueChange = onSearchChanged,
            placeholder = {
                Text(
                    text = stringResource(R.string.search_placeholder),
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            },
            leadingIcon = {
                Icon(
                    imageVector = Icons.Filled.Search,
                    contentDescription = "Cari",
                    tint = RetailBlue
                )
            },
            trailingIcon = {
                if (filter.searchQuery.isNotEmpty()) {
                    IconButton(
                        onClick = { onSearchChanged("") },
                        modifier = Modifier.testTag("clear_search_button")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Hapus pencarian",
                            tint = TextSecondary
                        )
                    }
                }
            },
            singleLine = true,
            shape = RoundedCornerShape(14.dp),
            colors = OutlinedTextFieldDefaults.colors(
                focusedContainerColor = MaterialTheme.colorScheme.surface,
                unfocusedContainerColor = MaterialTheme.colorScheme.surface,
                focusedBorderColor = RetailBlue,
                unfocusedBorderColor = BorderHairline
            ),
            modifier = Modifier
                .fillMaxWidth()
                .testTag("search_input")
        )

        // Status filter row
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            FilterChip(
                selected = filter.statusFilter == null,
                onClick = { onStatusSelected(null) },
                label = { Text("Semua Status") },
                colors = FilterChipDefaults.filterChipColors(
                    selectedContainerColor = RetailBlueLight,
                    selectedLabelColor = RetailBlueDark
                ),
                modifier = Modifier.testTag("filter_status_all")
            )
            ReturnStatus.entries.forEach { status ->
                val tokens = statusTokens(status)
                FilterChip(
                    selected = filter.statusFilter == status,
                    onClick = { onStatusSelected(status) },
                    label = { Text(status.shortLabelId) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = tokens.bgColor,
                        selectedLabelColor = tokens.textColor
                    ),
                    modifier = Modifier.testTag("filter_status_${status.name.lowercase()}")
                )
            }
        }

        // Return type + Date range row
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .horizontalScroll(rememberScrollState()),
            horizontalArrangement = Arrangement.spacedBy(8.dp),
            verticalAlignment = Alignment.CenterVertically
        ) {
            ReturnType.entries.forEach { type ->
                FilterChip(
                    selected = filter.typeFilter == type,
                    onClick = { onTypeSelected(type) },
                    label = { Text(type.labelId) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = RetailBlueLight,
                        selectedLabelColor = RetailBlueDark
                    ),
                    modifier = Modifier.testTag("filter_type_${type.name.lowercase()}")
                )
            }

            Spacer(Modifier.width(4.dp))

            DateRangePreset.entries.forEach { preset ->
                val isCustom = preset == DateRangePreset.CUSTOM
                val customLabel = if (isCustom && filter.customStartEpochDay != null && filter.customEndEpochDay != null) {
                    "${DateUtil.formatShortDate(filter.customStartEpochDay)} - ${DateUtil.formatShortDate(filter.customEndEpochDay)}"
                } else {
                    preset.labelId
                }
                FilterChip(
                    selected = filter.datePreset == preset,
                    onClick = {
                        if (isCustom) {
                            showDateRangeDialog = true
                        } else {
                            onDatePresetSelected(preset)
                        }
                    },
                    leadingIcon = if (isCustom) {
                        {
                            Icon(
                                imageVector = Icons.Filled.CalendarMonth,
                                contentDescription = null,
                                modifier = Modifier.size(16.dp)
                            )
                        }
                    } else null,
                    label = { Text(customLabel) },
                    colors = FilterChipDefaults.filterChipColors(
                        selectedContainerColor = RetailBlueLight,
                        selectedLabelColor = RetailBlueDark
                    ),
                    modifier = Modifier.testTag("filter_date_${preset.name.lowercase()}")
                )
            }
        }

        Row(
            modifier = Modifier.fillMaxWidth(),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.SpaceBetween
        ) {
            Text(
                text = "Menampilkan $filteredCount dari $totalCount data retur",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary
            )
            if (filter.hasActiveFilters) {
                TextButton(
                    onClick = onResetFilters,
                    modifier = Modifier.testTag("reset_filters_button")
                ) {
                    Text(
                        text = stringResource(R.string.action_reset_filter),
                        style = MaterialTheme.typography.labelMedium,
                        color = RetailBlue
                    )
                }
            }
        }
    }

    if (showDateRangeDialog) {
        CustomDateRangePickerDialog(
            initialStartEpochDay = filter.customStartEpochDay,
            initialEndEpochDay = filter.customEndEpochDay,
            onDismiss = { showDateRangeDialog = false },
            onConfirm = { startDay, endDay ->
                onCustomDateRangeSelected(startDay, endDay)
                showDateRangeDialog = false
            }
        )
    }
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
private fun CustomDateRangePickerDialog(
    initialStartEpochDay: Long?,
    initialEndEpochDay: Long?,
    onDismiss: () -> Unit,
    onConfirm: (Long?, Long?) -> Unit
) {
    val pickerState = rememberDateRangePickerState(
        initialSelectedStartDateMillis = initialStartEpochDay?.let { DateUtil.epochDayToUtcMillis(it) },
        initialSelectedEndDateMillis = initialEndEpochDay?.let { DateUtil.epochDayToUtcMillis(it) }
    )

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .padding(16.dp)
                .widthIn(max = 520.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(modifier = Modifier.padding(16.dp)) {
                Text(
                    text = "Pilih Rentang Tanggal Pengajuan",
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Spacer(Modifier.height(8.dp))
                DateRangePicker(
                    state = pickerState,
                    modifier = Modifier.height(420.dp),
                    colors = DatePickerDefaults.colors(
                        containerColor = MaterialTheme.colorScheme.surface
                    )
                )
                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) {
                        Text("Batal")
                    }
                    TextButton(
                        onClick = {
                            val start = pickerState.selectedStartDateMillis?.let {
                                DateUtil.utcMillisToEpochDay(it)
                            }
                            val end = (pickerState.selectedEndDateMillis
                                ?: pickerState.selectedStartDateMillis)?.let {
                                DateUtil.utcMillisToEpochDay(it)
                            }
                            onConfirm(start, end)
                        },
                        enabled = pickerState.selectedStartDateMillis != null
                    ) {
                        Text("Terapkan", color = RetailBlue)
                    }
                }
            }
        }
    }
}
