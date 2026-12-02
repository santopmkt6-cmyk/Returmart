package com.example.ui.components

import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.BoxWithConstraints
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.PaddingValues
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.lazy.LazyColumn
import androidx.compose.foundation.lazy.itemsIndexed
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.Image
import androidx.compose.material.icons.filled.Inventory2
import androidx.compose.material.icons.filled.SearchOff
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material.icons.filled.Visibility
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.Card
import androidx.compose.material3.CardDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.style.TextAlign
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import com.example.R
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.ui.theme.BorderHairline
import com.example.ui.theme.MonoCodeStyle
import com.example.ui.theme.MonoNumberStyle
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.StatusRejectedText
import com.example.ui.theme.SubtleSurface
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextSecondary
import com.example.util.CurrencyUtil
import com.example.util.DateUtil

@Composable
fun AdaptiveReturnListSection(
    items: List<ReturnItem>,
    hasActiveFilters: Boolean,
    canCreate: Boolean,
    canEdit: Boolean,
    canUpdateStatus: Boolean,
    canDelete: Boolean,
    onAddClick: () -> Unit,
    onResetFilters: () -> Unit,
    onViewDetail: (ReturnItem) -> Unit,
    onQuickStatus: (ReturnItem) -> Unit,
    onEdit: (ReturnItem) -> Unit,
    onDelete: (ReturnItem) -> Unit,
    headerContent: @Composable () -> Unit,
    modifier: Modifier = Modifier
) {
    BoxWithConstraints(modifier = modifier) {
        val isWideTable = maxWidth >= 720.dp
        val actionCount = 1 +
            (if (canUpdateStatus) 1 else 0) +
            (if (canEdit) 1 else 0) +
            (if (canDelete) 1 else 0)

        LazyColumn(
            contentPadding = PaddingValues(bottom = 96.dp),
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            item(key = "dashboard_header") {
                headerContent()
            }

            if (items.isEmpty()) {
                item(key = "empty_state") {
                    EmptyReturnStateCard(
                        hasActiveFilters = hasActiveFilters,
                        canCreate = canCreate,
                        onAddClick = onAddClick,
                        onResetFilters = onResetFilters,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
            } else if (isWideTable) {
                item(key = "table_header") {
                    ReturnTableHeader(
                        actionCount = actionCount,
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
                itemsIndexed(
                    items = items,
                    key = { _, item -> item.id.ifBlank { item.returnNumber } }
                ) { index, item ->
                    ReturnTableRow(
                        item = item,
                        striped = index % 2 == 1,
                        actionCount = actionCount,
                        canEdit = canEdit,
                        canUpdateStatus = canUpdateStatus,
                        canDelete = canDelete,
                        onViewDetail = { onViewDetail(item) },
                        onQuickStatus = { onQuickStatus(item) },
                        onEdit = { onEdit(item) },
                        onDelete = { onDelete(item) },
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
            } else {
                itemsIndexed(
                    items = items,
                    key = { _, item -> item.id.ifBlank { item.returnNumber } }
                ) { _, item ->
                    ReturnMobileCard(
                        item = item,
                        canEdit = canEdit,
                        canUpdateStatus = canUpdateStatus,
                        canDelete = canDelete,
                        onViewDetail = { onViewDetail(item) },
                        onQuickStatus = { onQuickStatus(item) },
                        onEdit = { onEdit(item) },
                        onDelete = { onDelete(item) },
                        modifier = Modifier.padding(horizontal = 16.dp)
                    )
                }
            }
        }
    }
}

@Composable
private fun ReturnMobileCard(
    item: ReturnItem,
    canEdit: Boolean,
    canUpdateStatus: Boolean,
    canDelete: Boolean,
    onViewDetail: () -> Unit,
    onQuickStatus: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val status = item.safeStatus()
    val returnType = item.safeReturnType()
    val resolution = item.safeResolutionType()

    Card(
        modifier = modifier
            .fillMaxWidth()
            .testTag("return_card_${item.returnNumber}"),
        shape = RoundedCornerShape(16.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, BorderHairline),
        elevation = CardDefaults.cardElevation(defaultElevation = 0.dp)
    ) {
        Column(
            modifier = Modifier
                .clickable(onClick = onViewDetail)
                .padding(14.dp),
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp),
                    modifier = Modifier.weight(1f)
                ) {
                    Text(
                        text = item.returnNumber,
                        style = MonoCodeStyle.copy(fontWeight = FontWeight.SemiBold),
                        color = RetailBlueDark,
                        maxLines = 1
                    )
                    ReturnTypeBadge(returnType = returnType)
                }
                StatusBadge(status = status, compact = true)
            }

            Column(verticalArrangement = Arrangement.spacedBy(3.dp)) {
                Text(
                    text = item.itemName,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
                Row(
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.spacedBy(8.dp)
                ) {
                    Text(
                        text = "SKU: ${item.sku}",
                        style = MonoCodeStyle,
                        color = TextMuted
                    )
                    if (item.photoBase64.isNotBlank()) {
                        Icon(
                            imageVector = Icons.Filled.Image,
                            contentDescription = "Ada bukti foto",
                            tint = RetailBlue,
                            modifier = Modifier.size(15.dp)
                        )
                    }
                }
            }

            Surface(
                shape = RoundedCornerShape(10.dp),
                color = SubtleSurface,
                modifier = Modifier.fillMaxWidth()
            ) {
                Row(
                    modifier = Modifier.padding(horizontal = 12.dp, vertical = 9.dp),
                    horizontalArrangement = Arrangement.SpaceBetween,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    Column(modifier = Modifier.weight(1f)) {
                        Text(
                            text = item.partnerName,
                            style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium),
                            color = MaterialTheme.colorScheme.onSurface,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                        Text(
                            text = "${DateUtil.formatDisplayDate(item.requestDateEpochDay)} • ${item.staffName}",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary,
                            maxLines = 1,
                            overflow = TextOverflow.Ellipsis
                        )
                    }
                    Spacer(Modifier.width(8.dp))
                    Column(horizontalAlignment = Alignment.End) {
                        Text(
                            text = "${item.quantity} ${item.unit}",
                            style = MaterialTheme.typography.labelMedium,
                            color = TextSecondary
                        )
                        Text(
                            text = CurrencyUtil.formatRupiah(item.totalValue),
                            style = MonoNumberStyle,
                            color = RetailBlueDark
                        )
                    }
                }
            }

            Text(
                text = "Alasan: ${item.reason}",
                style = MaterialTheme.typography.bodySmall,
                color = TextSecondary,
                maxLines = 2,
                overflow = TextOverflow.Ellipsis
            )

            if (item.followUpNote.isNotBlank() || resolution != ResolutionType.NONE) {
                val infoParts = buildList {
                    if (resolution != ResolutionType.NONE) add(resolution.labelId)
                    if (item.followUpNote.isNotBlank()) add(item.followUpNote)
                }
                Text(
                    text = "Tindak lanjut: ${infoParts.joinToString(" • ")}",
                    style = MaterialTheme.typography.bodySmall.copy(fontWeight = FontWeight.Medium),
                    color = RetailBlue,
                    maxLines = 2,
                    overflow = TextOverflow.Ellipsis
                )
            }

            HorizontalDivider(color = BorderHairline)

            Row(
                modifier = Modifier.fillMaxWidth(),
                horizontalArrangement = Arrangement.SpaceBetween,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (canUpdateStatus) {
                    Surface(
                        onClick = onQuickStatus,
                        shape = RoundedCornerShape(10.dp),
                        color = RetailBlueLight,
                        modifier = Modifier.testTag("quick_status_btn_${item.returnNumber}")
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 12.dp, vertical = 8.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.SwapHoriz,
                                contentDescription = "Ubah status",
                                tint = RetailBlueDark,
                                modifier = Modifier.size(16.dp)
                            )
                            Text(
                                text = "Ubah Status",
                                style = MaterialTheme.typography.labelMedium.copy(fontWeight = FontWeight.SemiBold),
                                color = RetailBlueDark
                            )
                        }
                    }
                } else {
                    Spacer(Modifier.width(4.dp))
                }

                Row(horizontalArrangement = Arrangement.spacedBy(2.dp)) {
                    IconButton(
                        onClick = onViewDetail,
                        modifier = Modifier
                            .size(48.dp)
                            .testTag("detail_btn_${item.returnNumber}")
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Visibility,
                            contentDescription = "Lihat detail",
                            tint = TextSecondary,
                            modifier = Modifier.size(20.dp)
                        )
                    }
                    if (canEdit) {
                        IconButton(
                            onClick = onEdit,
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("edit_btn_${item.returnNumber}")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Edit,
                                contentDescription = "Edit data",
                                tint = RetailBlue,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                    if (canDelete) {
                        IconButton(
                            onClick = onDelete,
                            modifier = Modifier
                                .size(48.dp)
                                .testTag("delete_btn_${item.returnNumber}")
                        ) {
                            Icon(
                                imageVector = Icons.Filled.DeleteOutline,
                                contentDescription = "Hapus data",
                                tint = StatusRejectedText,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun ReturnTableHeader(
    actionCount: Int,
    modifier: Modifier = Modifier
) {
    Surface(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(topStart = 14.dp, topEnd = 14.dp),
        color = RetailBlueDark
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 12.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Text(
                text = "No. Retur & Tgl",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                modifier = Modifier.weight(1.2f)
            )
            Text(
                text = "Barang & SKU",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                modifier = Modifier.weight(1.6f)
            )
            Text(
                text = "Jenis & Mitra",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                modifier = Modifier.weight(1.3f)
            )
            Text(
                text = "Qty & Nilai",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                textAlign = TextAlign.End,
                modifier = Modifier.weight(1.0f)
            )
            Text(
                text = "Status",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                modifier = Modifier.weight(1.3f)
            )
            Text(
                text = "Aksi",
                style = MaterialTheme.typography.labelMedium,
                color = Color.White,
                textAlign = TextAlign.End,
                modifier = Modifier.width((actionCount.coerceAtLeast(1) * 48 + 4).dp)
            )
        }
    }
}

@Composable
private fun ReturnTableRow(
    item: ReturnItem,
    striped: Boolean,
    actionCount: Int,
    canEdit: Boolean,
    canUpdateStatus: Boolean,
    canDelete: Boolean,
    onViewDetail: () -> Unit,
    onQuickStatus: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit,
    modifier: Modifier = Modifier
) {
    val bg = if (striped) SubtleSurface else MaterialTheme.colorScheme.surface
    Surface(
        modifier = modifier
            .fillMaxWidth()
            .clickable(onClick = onViewDetail)
            .testTag("return_row_${item.returnNumber}"),
        color = bg,
        border = BorderStroke(0.5.dp, BorderHairline)
    ) {
        Row(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 14.dp, vertical = 10.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Column(modifier = Modifier.weight(1.2f)) {
                Text(
                    text = item.returnNumber,
                    style = MonoCodeStyle.copy(fontWeight = FontWeight.SemiBold),
                    color = RetailBlueDark,
                    maxLines = 1
                )
                Text(
                    text = "${DateUtil.formatShortDate(item.requestDateEpochDay)} • ${item.staffName}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Column(modifier = Modifier.weight(1.6f)) {
                Text(
                    text = item.itemName,
                    style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
                Text(
                    text = "SKU: ${item.sku} • ${item.reason}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextMuted,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Column(
                modifier = Modifier.weight(1.3f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                ReturnTypeBadge(returnType = item.safeReturnType())
                Text(
                    text = item.partnerName,
                    style = MaterialTheme.typography.bodySmall,
                    color = MaterialTheme.colorScheme.onSurface,
                    maxLines = 1,
                    overflow = TextOverflow.Ellipsis
                )
            }

            Column(
                modifier = Modifier.weight(1.0f),
                horizontalAlignment = Alignment.End
            ) {
                Text(
                    text = "${item.quantity} ${item.unit}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
                Text(
                    text = CurrencyUtil.formatRupiah(item.totalValue),
                    style = MonoNumberStyle,
                    color = RetailBlueDark
                )
            }

            Column(
                modifier = Modifier.weight(1.3f),
                verticalArrangement = Arrangement.spacedBy(3.dp)
            ) {
                StatusBadge(status = item.safeStatus())
                if (item.followUpNote.isNotBlank()) {
                    Text(
                        text = item.followUpNote,
                        style = MaterialTheme.typography.bodySmall,
                        color = TextSecondary,
                        maxLines = 1,
                        overflow = TextOverflow.Ellipsis
                    )
                }
            }

            Row(
                modifier = Modifier.width((actionCount.coerceAtLeast(1) * 48 + 4).dp),
                horizontalArrangement = Arrangement.End,
                verticalAlignment = Alignment.CenterVertically
            ) {
                if (canUpdateStatus) {
                    IconButton(
                        onClick = onQuickStatus,
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.SwapHoriz,
                            contentDescription = "Ubah status",
                            tint = RetailBlueDark
                        )
                    }
                }
                IconButton(
                    onClick = onViewDetail,
                    modifier = Modifier.size(48.dp)
                ) {
                    Icon(
                        imageVector = Icons.Filled.Visibility,
                        contentDescription = "Lihat detail",
                        tint = TextSecondary
                    )
                }
                if (canEdit) {
                    IconButton(
                        onClick = onEdit,
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Edit,
                            contentDescription = "Edit data",
                            tint = RetailBlue
                        )
                    }
                }
                if (canDelete) {
                    IconButton(
                        onClick = onDelete,
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.DeleteOutline,
                            contentDescription = "Hapus data",
                            tint = StatusRejectedText
                        )
                    }
                }
            }
        }
    }
}

@Composable
private fun EmptyReturnStateCard(
    hasActiveFilters: Boolean,
    canCreate: Boolean,
    onAddClick: () -> Unit,
    onResetFilters: () -> Unit,
    modifier: Modifier = Modifier
) {
    Card(
        modifier = modifier.fillMaxWidth(),
        shape = RoundedCornerShape(18.dp),
        colors = CardDefaults.cardColors(containerColor = MaterialTheme.colorScheme.surface),
        border = BorderStroke(1.dp, BorderHairline)
    ) {
        Column(
            modifier = Modifier
                .fillMaxWidth()
                .padding(horizontal = 24.dp, vertical = 32.dp),
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(10.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(56.dp)
                    .clip(RoundedCornerShape(16.dp))
                    .background(RetailBlueLight),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = if (hasActiveFilters) Icons.Filled.SearchOff else Icons.Filled.Inventory2,
                    contentDescription = null,
                    tint = RetailBlueDark,
                    modifier = Modifier.size(28.dp)
                )
            }
            Text(
                text = stringResource(
                    if (hasActiveFilters) R.string.empty_filter_title else R.string.empty_returns_title
                ),
                style = MaterialTheme.typography.titleMedium,
                color = MaterialTheme.colorScheme.onSurface,
                textAlign = TextAlign.Center
            )
            Text(
                text = stringResource(
                    if (hasActiveFilters) R.string.empty_filter_desc else R.string.empty_returns_desc
                ),
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary,
                textAlign = TextAlign.Center
            )
            Spacer(Modifier.height(4.dp))
            if (hasActiveFilters) {
                OutlinedButton(onClick = onResetFilters) {
                    Text(stringResource(R.string.action_reset_filter))
                }
            } else if (canCreate) {
                Button(
                    onClick = onAddClick,
                    colors = ButtonDefaults.buttonColors(containerColor = RetailBlue)
                ) {
                    Icon(Icons.Filled.Add, contentDescription = null, modifier = Modifier.size(18.dp))
                    Spacer(Modifier.width(6.dp))
                    Text(stringResource(R.string.action_add_return))
                }
            }
        }
    }
}
