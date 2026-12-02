package com.example.ui.components

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Edit
import androidx.compose.material.icons.filled.FileDownload
import androidx.compose.material.icons.filled.History
import androidx.compose.material.icons.filled.PictureAsPdf
import androidx.compose.material.icons.filled.Print
import androidx.compose.material.icons.filled.Share
import androidx.compose.material.icons.filled.Storage
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.RadioButton
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.graphics.vector.ImageVector
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.data.ReturnStatus
import com.example.data.ReturnStatusHistory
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
import com.example.util.PhotoUtils
import com.example.util.SqlDialect

@Composable
fun ReturnDetailDialog(
    item: ReturnItem,
    historyList: List<ReturnStatusHistory>,
    canEdit: Boolean,
    canUpdateStatus: Boolean,
    canExport: Boolean,
    canDelete: Boolean,
    onDismiss: () -> Unit,
    onPrintNotaPdf: () -> Unit,
    onQuickStatus: () -> Unit,
    onEdit: () -> Unit,
    onDelete: () -> Unit
) {
    val photoBitmap = remember(item.photoBase64) {
        PhotoUtils.decodeBase64ToImageBitmap(item.photoBase64)
    }

    BackHandler(onBack = onDismiss)

    Dialog(
        onDismissRequest = onDismiss,
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .padding(14.dp)
                .widthIn(max = 580.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(RetailBlueLight.copy(alpha = 0.45f))
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                        Text(
                            text = item.returnNumber,
                            style = MonoCodeStyle.copy(fontWeight = FontWeight.Bold),
                            color = RetailBlueDark
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            StatusBadge(status = item.safeStatus())
                            ReturnTypeBadge(returnType = item.safeReturnType())
                        }
                    }
                    IconButton(onClick = onDismiss, modifier = Modifier.size(48.dp)) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Tutup detail",
                            tint = TextSecondary
                        )
                    }
                }

                HorizontalDivider(color = BorderHairline)

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(12.dp)
                ) {
                    Text(
                        text = item.itemName,
                        style = MaterialTheme.typography.titleLarge,
                        color = MaterialTheme.colorScheme.onSurface
                    )

                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = SubtleSurface,
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            DetailRow("SKU / Barcode", item.sku, mono = true)
                            DetailRow("Tanggal Pengajuan", DateUtil.formatDisplayDate(item.requestDateEpochDay))
                            DetailRow("Petugas / Kasir", item.staffName)
                            DetailRow("Supplier / Pelanggan", item.partnerName)
                            DetailRow(
                                "Jumlah & Harga",
                                "${item.quantity} ${item.unit} × ${CurrencyUtil.formatRupiah(item.unitPrice)}"
                            )
                            DetailRow(
                                "Total Nilai Retur",
                                CurrencyUtil.formatRupiah(item.totalValue),
                                mono = true,
                                highlight = true
                            )
                        }
                    }

                    DetailBlock("Alasan Retur", item.reason)

                    val resolution = item.safeResolutionType()
                    if (resolution != ResolutionType.NONE || item.followUpNote.isNotBlank()) {
                        Surface(
                            shape = RoundedCornerShape(12.dp),
                            color = RetailBlueLight.copy(alpha = 0.45f),
                            border = BorderStroke(1.dp, RetailBlue.copy(alpha = 0.25f)),
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Column(
                                modifier = Modifier.padding(12.dp),
                                verticalArrangement = Arrangement.spacedBy(4.dp)
                            ) {
                                Text(
                                    text = "Tindak Lanjut & Penyelesaian",
                                    style = MaterialTheme.typography.labelMedium,
                                    color = RetailBlueDark
                                )
                                if (resolution != ResolutionType.NONE) {
                                    Text(
                                        text = "Metode: ${resolution.labelId}",
                                        style = MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.SemiBold),
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                                if (item.followUpNote.isNotBlank()) {
                                    Text(
                                        text = item.followUpNote,
                                        style = MaterialTheme.typography.bodyMedium,
                                        color = MaterialTheme.colorScheme.onSurface
                                    )
                                }
                            }
                        }
                    }

                    if (item.notes.isNotBlank()) {
                        DetailBlock("Catatan Tambahan", item.notes)
                    }

                    if (photoBitmap != null) {
                        Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                            Text(
                                text = "Bukti Foto",
                                style = MaterialTheme.typography.labelMedium,
                                color = TextSecondary
                            )
                            Image(
                                bitmap = photoBitmap,
                                contentDescription = "Bukti foto ${item.itemName}",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(200.dp)
                                    .clip(RoundedCornerShape(14.dp))
                                    .background(SubtleSurface)
                            )
                        }
                    }

                    // Riwayat Perubahan Status (Tabel return_status_history)
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(6.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.History,
                                contentDescription = null,
                                tint = RetailBlueDark,
                                modifier = Modifier.size(18.dp)
                            )
                            Text(
                                text = "Riwayat Perubahan Status",
                                style = MaterialTheme.typography.titleSmall,
                                color = RetailBlueDark
                            )
                        }

                        if (historyList.isEmpty()) {
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = SubtleSurface,
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Text(
                                    text = "Status awal tercatat sebagai ${item.safeStatus().labelId} oleh ${item.staffName}.",
                                    style = MaterialTheme.typography.bodySmall,
                                    color = TextSecondary,
                                    modifier = Modifier.padding(12.dp)
                                )
                            }
                        } else {
                            historyList.forEach { entry ->
                                Surface(
                                    shape = RoundedCornerShape(12.dp),
                                    color = SubtleSurface,
                                    border = BorderStroke(0.5.dp, BorderHairline),
                                    modifier = Modifier.fillMaxWidth()
                                ) {
                                    Column(
                                        modifier = Modifier.padding(12.dp),
                                        verticalArrangement = Arrangement.spacedBy(4.dp)
                                    ) {
                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.SpaceBetween,
                                            verticalAlignment = Alignment.CenterVertically
                                        ) {
                                            val prev = entry.safePreviousStatus()
                                            val transitionText = if (prev == null) {
                                                "Awal: ${entry.safeNewStatus().labelId}"
                                            } else {
                                                "${prev.shortLabelId} → ${entry.safeNewStatus().labelId}"
                                            }
                                            Text(
                                                text = transitionText,
                                                style = MaterialTheme.typography.labelLarge,
                                                color = RetailBlueDark
                                            )
                                            Text(
                                                text = DateUtil.formatDisplayDateTime(entry.changedAt),
                                                style = MaterialTheme.typography.bodySmall,
                                                color = TextMuted
                                            )
                                        }
                                        Text(
                                            text = "Petugas: ${entry.changedBy}",
                                            style = MaterialTheme.typography.bodySmall,
                                            color = TextSecondary
                                        )
                                        if (entry.followUpNote.isNotBlank()) {
                                            Text(
                                                text = entry.followUpNote,
                                                style = MaterialTheme.typography.bodySmall,
                                                color = MaterialTheme.colorScheme.onSurface
                                            )
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                if (canUpdateStatus || canExport || canEdit || canDelete) {
                    HorizontalDivider(color = BorderHairline)

                    Column(
                        modifier = Modifier
                            .fillMaxWidth()
                            .padding(horizontal = 16.dp, vertical = 12.dp),
                        verticalArrangement = Arrangement.spacedBy(8.dp)
                    ) {
                        if (canUpdateStatus || canExport) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                if (canUpdateStatus) {
                                    Button(
                                        onClick = onQuickStatus,
                                        colors = ButtonDefaults.buttonColors(containerColor = RetailBlue),
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Filled.SwapHoriz, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Ubah Status")
                                    }
                                }
                                if (canExport) {
                                    OutlinedButton(
                                        onClick = onPrintNotaPdf,
                                        modifier = Modifier.weight(1f)
                                    ) {
                                        Icon(Icons.Filled.Print, contentDescription = null, modifier = Modifier.size(18.dp))
                                        Spacer(Modifier.width(6.dp))
                                        Text("Cetak PDF")
                                    }
                                }
                            }
                        }
                        if (canDelete || canEdit) {
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                horizontalArrangement = if (canDelete && canEdit) Arrangement.SpaceBetween else Arrangement.End
                            ) {
                                if (canDelete) {
                                    TextButton(onClick = onDelete) {
                                        Icon(
                                            Icons.Filled.DeleteOutline,
                                            contentDescription = null,
                                            tint = StatusRejectedText,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(Modifier.width(4.dp))
                                        Text("Hapus", color = StatusRejectedText)
                                    }
                                }
                                if (canEdit) {
                                    TextButton(onClick = onEdit) {
                                        Icon(
                                            Icons.Filled.Edit,
                                            contentDescription = null,
                                            tint = RetailBlue,
                                            modifier = Modifier.size(18.dp)
                                        )
                                        Spacer(Modifier.width(4.dp))
                                        Text("Edit Data", color = RetailBlue)
                                    }
                                }
                            }
                        }
                    }
                }
            }
        }
    }
}

@Composable
private fun DetailRow(
    label: String,
    value: String,
    mono: Boolean = false,
    highlight: Boolean = false
) {
    Row(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.SpaceBetween,
        verticalAlignment = Alignment.Top
    ) {
        Text(
            text = label,
            style = MaterialTheme.typography.bodySmall,
            color = TextSecondary,
            modifier = Modifier.weight(0.9f)
        )
        Spacer(Modifier.width(8.dp))
        Text(
            text = value,
            style = if (mono) {
                MonoNumberStyle.copy(fontWeight = if (highlight) FontWeight.Bold else FontWeight.Medium)
            } else {
                MaterialTheme.typography.bodyMedium.copy(fontWeight = FontWeight.Medium)
            },
            color = if (highlight) RetailBlueDark else MaterialTheme.colorScheme.onSurface,
            modifier = Modifier.weight(1.1f)
        )
    }
}

@Composable
private fun DetailBlock(title: String, body: String) {
    Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
        Text(
            text = title,
            style = MaterialTheme.typography.labelMedium,
            color = TextSecondary
        )
        Text(
            text = body,
            style = MaterialTheme.typography.bodyMedium,
            color = MaterialTheme.colorScheme.onSurface
        )
    }
}

@Composable
fun QuickStatusDialog(
    item: ReturnItem,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onConfirm: (ReturnStatus, ResolutionType, String) -> Unit
) {
    var selectedStatus by remember(item) { mutableStateOf(item.safeStatus()) }
    var selectedResolution by remember(item) { mutableStateOf(item.safeResolutionType()) }
    var followUpNote by remember(item) { mutableStateOf(item.followUpNote) }

    BackHandler(enabled = !isSubmitting, onBack = onDismiss)

    Dialog(onDismissRequest = { if (!isSubmitting) onDismiss() }) {
        Surface(
            modifier = Modifier
                .widthIn(max = 480.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Ubah Status Retur",
                    style = MaterialTheme.typography.titleLarge,
                    color = RetailBlueDark
                )
                Text(
                    text = "${item.returnNumber} • ${item.itemName}",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Pilih Status Baru",
                        style = MaterialTheme.typography.labelMedium,
                        color = TextSecondary
                    )
                    ReturnStatus.entries.forEach { status ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(10.dp))
                                .clickable { selectedStatus = status }
                                .padding(vertical = 4.dp)
                                .testTag("status_option_${status.name.lowercase()}"),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(
                                selected = selectedStatus == status,
                                onClick = { selectedStatus = status }
                            )
                            Spacer(Modifier.width(6.dp))
                            StatusBadge(status = status)
                        }
                    }
                }

                Column(verticalArrangement = Arrangement.spacedBy(4.dp)) {
                    Text(
                        text = "Metode Penyelesaian (Opsional)",
                        style = MaterialTheme.typography.labelMedium,
                        color = TextSecondary
                    )
                    ResolutionType.entries.forEach { res ->
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .clip(RoundedCornerShape(8.dp))
                                .clickable { selectedResolution = res }
                                .padding(vertical = 2.dp),
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            RadioButton(
                                selected = selectedResolution == res,
                                onClick = { selectedResolution = res }
                            )
                            Spacer(Modifier.width(6.dp))
                            Text(
                                text = res.labelId,
                                style = MaterialTheme.typography.bodyMedium
                            )
                        }
                    }
                }

                OutlinedTextField(
                    value = followUpNote,
                    onValueChange = { followUpNote = it },
                    label = { Text("Catatan Tindak Lanjut") },
                    placeholder = { Text("Misal: No. Surat Jalan SJ-001, Nota Kredit, atau alasan ditolak") },
                    minLines = 2,
                    maxLines = 3,
                    modifier = Modifier
                        .fillMaxWidth()
                        .testTag("quick_status_followup_input")
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss, enabled = !isSubmitting) {
                        Text("Batal")
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = { onConfirm(selectedStatus, selectedResolution, followUpNote) },
                        enabled = !isSubmitting,
                        colors = ButtonDefaults.buttonColors(containerColor = RetailBlue),
                        modifier = Modifier.testTag("quick_status_save_button")
                    ) {
                        if (isSubmitting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(16.dp),
                                color = Color.White,
                                strokeWidth = 2.dp
                            )
                            Spacer(Modifier.width(6.dp))
                        }
                        Text("Simpan Status")
                    }
                }
            }
        }
    }
}

@Composable
fun DeleteConfirmDialog(
    item: ReturnItem,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onConfirm: () -> Unit
) {
    AlertDialog(
        onDismissRequest = { if (!isSubmitting) onDismiss() },
        title = { Text("Hapus Data Retur?") },
        text = {
            Text(
                "Data retur ${item.returnNumber} (${item.itemName}) beserta riwayat statusnya akan dihapus permanen."
            )
        },
        confirmButton = {
            Button(
                onClick = onConfirm,
                enabled = !isSubmitting,
                colors = ButtonDefaults.buttonColors(
                    containerColor = StatusRejectedText,
                    contentColor = Color.White
                ),
                modifier = Modifier.testTag("confirm_delete_button")
            ) {
                Text("Hapus")
            }
        },
        dismissButton = {
            TextButton(onClick = onDismiss, enabled = !isSubmitting) {
                Text("Batal")
            }
        }
    )
}

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ExportReportDialog(
    itemCount: Int,
    onDismiss: () -> Unit,
    onSaveCsv: () -> Unit,
    onShareCsv: () -> Unit,
    onPrintPdf: () -> Unit,
    onSaveSql: (SqlDialect) -> Unit,
    onShareSql: (SqlDialect) -> Unit
) {
    var selectedDialect by remember { mutableStateOf(SqlDialect.MYSQL) }

    BackHandler(onBack = onDismiss)

    Dialog(onDismissRequest = onDismiss) {
        Surface(
            modifier = Modifier
                .widthIn(max = 460.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(20.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(
                modifier = Modifier
                    .verticalScroll(rememberScrollState())
                    .padding(20.dp),
                verticalArrangement = Arrangement.spacedBy(12.dp)
            ) {
                Text(
                    text = "Ekspor & Cetak Laporan",
                    style = MaterialTheme.typography.titleLarge,
                    color = RetailBlueDark
                )
                Text(
                    text = "Mencakup $itemCount data retur beserta riwayat status sesuai filter aktif.",
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )

                Text(
                    text = "Database SQL (.sql) — 2 Tabel Relasional",
                    style = MaterialTheme.typography.labelMedium,
                    color = RetailBlueDark
                )

                SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                    SqlDialect.entries.forEachIndexed { index, dialect ->
                        SegmentedButton(
                            selected = selectedDialect == dialect,
                            onClick = { selectedDialect = dialect },
                            shape = SegmentedButtonDefaults.itemShape(
                                index = index,
                                count = SqlDialect.entries.size
                            ),
                            modifier = Modifier.testTag("sql_dialect_${dialect.fileSlug}")
                        ) {
                            Text(dialect.labelId)
                        }
                    }
                }

                ExportOptionCard(
                    icon = Icons.Filled.Storage,
                    title = "Simpan Skrip SQL (.sql)",
                    subtitle = "Unduh CREATE TABLE returns & return_status_history + INSERT (${selectedDialect.labelId}).",
                    onClick = { onSaveSql(selectedDialect) },
                    testTag = "export_save_sql_option"
                )
                ExportOptionCard(
                    icon = Icons.Filled.Share,
                    title = "Bagikan Skrip SQL (.sql)",
                    subtitle = "Kirim berkas .sql siap impor ke komputer atau tim IT.",
                    onClick = { onShareSql(selectedDialect) },
                    testTag = "export_share_sql_option"
                )

                HorizontalDivider(color = BorderHairline)

                Text(
                    text = "Laporan Spreadsheet & Cetak",
                    style = MaterialTheme.typography.labelMedium,
                    color = TextSecondary
                )

                ExportOptionCard(
                    icon = Icons.Filled.FileDownload,
                    title = "Simpan File CSV (Excel)",
                    subtitle = "Simpan berkas .csv ke folder Unduhan atau Drive perangkat.",
                    onClick = onSaveCsv,
                    testTag = "export_save_csv_option"
                )
                ExportOptionCard(
                    icon = Icons.Filled.Share,
                    title = "Bagikan CSV ke WhatsApp / Email",
                    subtitle = "Kirim langsung berkas .csv ke supplier atau tim gudang.",
                    onClick = onShareCsv,
                    testTag = "export_share_csv_option"
                )
                ExportOptionCard(
                    icon = Icons.Filled.PictureAsPdf,
                    title = "Cetak / Simpan PDF Laporan",
                    subtitle = "Buka dialog cetak Android untuk print atau simpan sebagai PDF.",
                    onClick = onPrintPdf,
                    testTag = "export_print_pdf_option"
                )

                Row(
                    modifier = Modifier.fillMaxWidth(),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(onClick = onDismiss) {
                        Text("Tutup")
                    }
                }
            }
        }
    }
}

@Composable
private fun ExportOptionCard(
    icon: ImageVector,
    title: String,
    subtitle: String,
    onClick: () -> Unit,
    testTag: String
) {
    Surface(
        onClick = onClick,
        shape = RoundedCornerShape(14.dp),
        color = SubtleSurface,
        border = BorderStroke(1.dp, BorderHairline),
        modifier = Modifier
            .fillMaxWidth()
            .testTag(testTag)
    ) {
        Row(
            modifier = Modifier.padding(14.dp),
            verticalAlignment = Alignment.CenterVertically,
            horizontalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            Box(
                modifier = Modifier
                    .size(40.dp)
                    .clip(RoundedCornerShape(10.dp))
                    .background(RetailBlueLight),
                contentAlignment = Alignment.Center
            ) {
                Icon(
                    imageVector = icon,
                    contentDescription = null,
                    tint = RetailBlueDark,
                    modifier = Modifier.size(20.dp)
                )
            }
            Column(modifier = Modifier.weight(1f)) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleSmall,
                    color = MaterialTheme.colorScheme.onSurface
                )
                Text(
                    text = subtitle,
                    style = MaterialTheme.typography.bodySmall,
                    color = TextSecondary
                )
            }
        }
    }
}
