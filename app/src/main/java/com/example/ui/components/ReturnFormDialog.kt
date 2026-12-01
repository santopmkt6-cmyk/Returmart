package com.example.ui.components

import androidx.activity.compose.BackHandler
import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.PickVisualMediaRequest
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.Image
import androidx.compose.foundation.background
import androidx.compose.foundation.clickable
import androidx.compose.foundation.horizontalScroll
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
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AddPhotoAlternate
import androidx.compose.material.icons.filled.CalendarToday
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.Delete
import androidx.compose.material.icons.filled.Save
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.DatePicker
import androidx.compose.material3.DatePickerDialog
import androidx.compose.material3.ExperimentalMaterial3Api
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
import androidx.compose.material3.SegmentedButton
import androidx.compose.material3.SegmentedButtonDefaults
import androidx.compose.material3.SingleChoiceSegmentedButtonRow
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.material3.TextButton
import androidx.compose.material3.rememberDatePickerState
import androidx.compose.runtime.Composable
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableLongStateOf
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.draw.clip
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.layout.ContentScale
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.data.ReturnPresets
import com.example.data.ReturnStatus
import com.example.data.ReturnType
import com.example.ui.theme.BorderHairline
import com.example.ui.theme.MonoCodeStyle
import com.example.ui.theme.MonoNumberStyle
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.SubtleSurface
import com.example.ui.theme.TextSecondary
import com.example.util.CurrencyUtil
import com.example.util.DateUtil
import com.example.util.PhotoUtils
import com.example.util.ReturnNumberUtil
import kotlinx.coroutines.launch

@OptIn(ExperimentalMaterial3Api::class)
@Composable
fun ReturnFormDialog(
    initialItem: ReturnItem?,
    existingItems: List<ReturnItem>,
    defaultStaffName: String,
    isSubmitting: Boolean,
    onDismiss: () -> Unit,
    onSave: (item: ReturnItem, isEdit: Boolean) -> Unit
) {
    val isEdit = initialItem != null
    val context = LocalContext.current
    val scope = rememberCoroutineScope()

    var epochDay by remember(initialItem) {
        mutableLongStateOf(initialItem?.requestDateEpochDay ?: DateUtil.todayEpochDay())
    }
    var returnNumber by remember(initialItem) {
        mutableStateOf(
            initialItem?.returnNumber ?: ReturnNumberUtil.generateNextReturnNumber(
                epochDay,
                existingItems
            )
        )
    }
    var staffName by remember(initialItem) {
        mutableStateOf(initialItem?.staffName ?: defaultStaffName.ifBlank { "Kasir Toko" })
    }
    var returnType by remember(initialItem) {
        mutableStateOf(initialItem?.safeReturnType() ?: ReturnType.SUPPLIER)
    }
    var partnerName by remember(initialItem) {
        mutableStateOf(initialItem?.partnerName ?: "")
    }
    var itemName by remember(initialItem) {
        mutableStateOf(initialItem?.itemName ?: "")
    }
    var sku by remember(initialItem) {
        mutableStateOf(initialItem?.sku ?: "")
    }
    var qtyText by remember(initialItem) {
        mutableStateOf((initialItem?.quantity ?: 1L).toString())
    }
    var unit by remember(initialItem) {
        mutableStateOf(initialItem?.unit ?: "pcs")
    }
    var unitPriceText by remember(initialItem) {
        mutableStateOf(initialItem?.unitPrice?.toString() ?: "")
    }
    var reason by remember(initialItem) {
        mutableStateOf(initialItem?.reason ?: ReturnPresets.reasons.first())
    }
    var notes by remember(initialItem) {
        mutableStateOf(initialItem?.notes ?: "")
    }
    var photoBase64 by remember(initialItem) {
        mutableStateOf(initialItem?.photoBase64 ?: "")
    }
    var status by remember(initialItem) {
        mutableStateOf(initialItem?.safeStatus() ?: ReturnStatus.WAITING)
    }
    var resolutionType by remember(initialItem) {
        mutableStateOf(initialItem?.safeResolutionType() ?: ResolutionType.NONE)
    }
    var followUpNote by remember(initialItem) {
        mutableStateOf(initialItem?.followUpNote ?: "")
    }

    var isEncodingPhoto by remember { mutableStateOf(false) }
    var showDatePicker by remember { mutableStateOf(false) }
    var validationError by remember { mutableStateOf<String?>(null) }

    val parsedQty = qtyText.toLongOrNull()?.coerceAtLeast(0L) ?: 0L
    val parsedPrice = unitPriceText.toLongOrNull()?.coerceAtLeast(0L) ?: 0L
    val computedTotal = parsedQty * parsedPrice

    val photoPreviewBitmap = remember(photoBase64) {
        PhotoUtils.decodeBase64ToImageBitmap(photoBase64)
    }

    val photoPickerLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.PickVisualMedia()
    ) { uri ->
        if (uri != null) {
            scope.launch {
                isEncodingPhoto = true
                val encoded = PhotoUtils.encodeUriToBase64(context, uri)
                isEncodingPhoto = false
                if (encoded != null) {
                    photoBase64 = encoded
                    validationError = null
                } else {
                    validationError = "Gagal memproses foto bukti. Pilih gambar lain yang lebih kecil."
                }
            }
        }
    }

    BackHandler(enabled = !isSubmitting) {
        onDismiss()
    }

    Dialog(
        onDismissRequest = { if (!isSubmitting) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .padding(12.dp)
                .widthIn(max = 620.dp)
                .fillMaxWidth(),
            shape = RoundedCornerShape(22.dp),
            color = MaterialTheme.colorScheme.surface
        ) {
            Column(modifier = Modifier.fillMaxWidth()) {
                // Header
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .background(RetailBlueLight.copy(alpha = 0.45f))
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    verticalAlignment = Alignment.CenterVertically,
                    horizontalArrangement = Arrangement.SpaceBetween
                ) {
                    Column {
                        Text(
                            text = if (isEdit) "Edit Data Retur" else "Catat Retur Baru",
                            style = MaterialTheme.typography.titleLarge,
                            color = RetailBlueDark
                        )
                        Text(
                            text = "Lengkapi detail barang dan alasan pengajuan retur",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary
                        )
                    }
                    IconButton(
                        onClick = { if (!isSubmitting) onDismiss() },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Tutup form",
                            tint = TextSecondary
                        )
                    }
                }

                HorizontalDivider(color = BorderHairline)

                Column(
                    modifier = Modifier
                        .weight(1f, fill = false)
                        .verticalScroll(rememberScrollState())
                        .padding(horizontal = 20.dp, vertical = 16.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    // Return Number & Date
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedTextField(
                            value = returnNumber,
                            onValueChange = { returnNumber = it },
                            label = { Text("Nomor Retur") },
                            textStyle = MonoCodeStyle.copy(fontWeight = FontWeight.SemiBold),
                            singleLine = true,
                            modifier = Modifier
                                .weight(1.1f)
                                .testTag("form_return_number")
                        )

                        OutlinedTextField(
                            value = DateUtil.formatDisplayDate(epochDay),
                            onValueChange = {},
                            readOnly = true,
                            label = { Text("Tanggal") },
                            trailingIcon = {
                                IconButton(onClick = { showDatePicker = true }) {
                                    Icon(
                                        imageVector = Icons.Filled.CalendarToday,
                                        contentDescription = "Pilih tanggal",
                                        tint = RetailBlue
                                    )
                                }
                            },
                            singleLine = true,
                            modifier = Modifier
                                .weight(1f)
                                .clickable { showDatePicker = true }
                                .testTag("form_date_field")
                        )
                    }

                    // Staff Name
                    OutlinedTextField(
                        value = staffName,
                        onValueChange = { staffName = it },
                        label = { Text("Nama Petugas / Kasir Penginput *") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("form_staff_name")
                    )

                    // Return Type Segmented Selector
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Jenis Retur *",
                            style = MaterialTheme.typography.labelMedium,
                            color = TextSecondary
                        )
                        SingleChoiceSegmentedButtonRow(modifier = Modifier.fillMaxWidth()) {
                            ReturnType.entries.forEachIndexed { index, type ->
                                SegmentedButton(
                                    selected = returnType == type,
                                    onClick = { returnType = type },
                                    shape = SegmentedButtonDefaults.itemShape(
                                        index = index,
                                        count = ReturnType.entries.size
                                    ),
                                    modifier = Modifier.testTag("form_type_${type.name.lowercase()}")
                                ) {
                                    Text(type.labelId)
                                }
                            }
                        }
                    }

                    // Supplier or Customer Name
                    OutlinedTextField(
                        value = partnerName,
                        onValueChange = { partnerName = it },
                        label = {
                            Text(
                                if (returnType == ReturnType.SUPPLIER) {
                                    "Nama Supplier / Distributor *"
                                } else {
                                    "Nama Pelanggan *"
                                }
                            )
                        },
                        placeholder = {
                            Text(
                                if (returnType == ReturnType.SUPPLIER) {
                                    "Contoh: PT Indomarco Adi Prima"
                                } else {
                                    "Contoh: Ibu Dewi / Pelanggan Tunai"
                                }
                            )
                        },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("form_partner_name")
                    )

                    // Item Name & SKU
                    OutlinedTextField(
                        value = itemName,
                        onValueChange = { itemName = it },
                        label = { Text("Nama Barang *") },
                        placeholder = { Text("Contoh: Indomie Goreng Spesial 85g") },
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("form_item_name")
                    )

                    OutlinedTextField(
                        value = sku,
                        onValueChange = { sku = it },
                        label = { Text("SKU / Barcode *") },
                        placeholder = { Text("Contoh: 8998866200011") },
                        textStyle = MonoCodeStyle,
                        singleLine = true,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("form_sku")
                    )

                    // Qty & Unit Price
                    Row(
                        modifier = Modifier.fillMaxWidth(),
                        horizontalArrangement = Arrangement.spacedBy(10.dp)
                    ) {
                        OutlinedTextField(
                            value = qtyText,
                            onValueChange = { input ->
                                if (input.all { it.isDigit() }) qtyText = input
                            },
                            label = { Text("Jumlah *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier
                                .weight(0.75f)
                                .testTag("form_qty")
                        )

                        OutlinedTextField(
                            value = unitPriceText,
                            onValueChange = { input ->
                                if (input.all { it.isDigit() }) unitPriceText = input
                            },
                            label = { Text("Harga Satuan (Rp) *") },
                            keyboardOptions = KeyboardOptions(keyboardType = KeyboardType.Number),
                            singleLine = true,
                            modifier = Modifier
                                .weight(1.25f)
                                .testTag("form_unit_price")
                        )
                    }

                    // Unit quick chips + custom
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Satuan Barang",
                            style = MaterialTheme.typography.labelMedium,
                            color = TextSecondary
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ReturnPresets.units.forEach { presetUnit ->
                                FilterChip(
                                    selected = unit.equals(presetUnit, ignoreCase = true),
                                    onClick = { unit = presetUnit },
                                    label = { Text(presetUnit) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = RetailBlueLight,
                                        selectedLabelColor = RetailBlueDark
                                    )
                                )
                            }
                        }
                    }

                    // Auto-calculated Total Value banner
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = RetailBlueLight.copy(alpha = 0.6f),
                        border = BorderStroke(1.dp, RetailBlue.copy(alpha = 0.25f)),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(horizontal = 14.dp, vertical = 12.dp),
                            horizontalArrangement = Arrangement.SpaceBetween,
                            verticalAlignment = Alignment.CenterVertically
                        ) {
                            Text(
                                text = "Total Nilai Retur",
                                style = MaterialTheme.typography.titleSmall,
                                color = RetailBlueDark
                            )
                            Text(
                                text = CurrencyUtil.formatRupiah(computedTotal),
                                style = MaterialTheme.typography.titleLarge.merge(MonoNumberStyle),
                                color = RetailBlueDark
                            )
                        }
                    }

                    // Quick reason chips + text
                    Column(verticalArrangement = Arrangement.spacedBy(6.dp)) {
                        Text(
                            text = "Alasan Retur *",
                            style = MaterialTheme.typography.labelMedium,
                            color = TextSecondary
                        )
                        Row(
                            modifier = Modifier
                                .fillMaxWidth()
                                .horizontalScroll(rememberScrollState()),
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            ReturnPresets.reasons.forEach { presetReason ->
                                FilterChip(
                                    selected = reason == presetReason,
                                    onClick = { reason = presetReason },
                                    label = { Text(presetReason) },
                                    colors = FilterChipDefaults.filterChipColors(
                                        selectedContainerColor = RetailBlueLight,
                                        selectedLabelColor = RetailBlueDark
                                    )
                                )
                            }
                        }
                        OutlinedTextField(
                            value = reason,
                            onValueChange = { reason = it },
                            placeholder = { Text("Tulis alasan retur barang...") },
                            singleLine = false,
                            maxLines = 2,
                            modifier = Modifier
                                .fillMaxWidth()
                                .testTag("form_reason")
                        )
                    }

                    // Optional Proof Photo via Android Photo Picker (Zero Permissions)
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Bukti Foto Barang (Opsional)",
                            style = MaterialTheme.typography.labelMedium,
                            color = TextSecondary
                        )
                        Row(
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            OutlinedButton(
                                onClick = {
                                    photoPickerLauncher.launch(
                                        PickVisualMediaRequest(ActivityResultContracts.PickVisualMedia.ImageOnly)
                                    )
                                },
                                enabled = !isEncodingPhoto,
                                modifier = Modifier.testTag("form_pick_photo_button")
                            ) {
                                if (isEncodingPhoto) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        strokeWidth = 2.dp
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Filled.AddPhotoAlternate,
                                        contentDescription = null,
                                        modifier = Modifier.size(18.dp)
                                    )
                                }
                                Spacer(Modifier.width(6.dp))
                                Text(if (photoBase64.isBlank()) "Pilih Foto" else "Ganti Foto")
                            }

                            if (photoBase64.isNotBlank()) {
                                TextButton(
                                    onClick = { photoBase64 = "" },
                                    modifier = Modifier.testTag("form_remove_photo_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Delete,
                                        contentDescription = "Hapus foto",
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text("Hapus")
                                }
                            }
                        }

                        if (photoPreviewBitmap != null) {
                            Image(
                                bitmap = photoPreviewBitmap,
                                contentDescription = "Pratinjau bukti foto retur",
                                contentScale = ContentScale.Crop,
                                modifier = Modifier
                                    .fillMaxWidth()
                                    .height(160.dp)
                                    .clip(RoundedCornerShape(12.dp))
                                    .background(SubtleSurface)
                            )
                        }
                    }

                    // Additional Notes
                    OutlinedTextField(
                        value = notes,
                        onValueChange = { notes = it },
                        label = { Text("Catatan Tambahan (Opsional)") },
                        placeholder = { Text("Misal: kondisi kemasan, nomor struk, nama sales...") },
                        minLines = 2,
                        maxLines = 4,
                        modifier = Modifier
                            .fillMaxWidth()
                            .testTag("form_notes")
                    )

                    if (isEdit) {
                        OutlinedTextField(
                            value = followUpNote,
                            onValueChange = { followUpNote = it },
                            label = { Text("Catatan Tindak Lanjut (Opsional)") },
                            placeholder = { Text("Nomor surat jalan / nota kredit...") },
                            singleLine = true,
                            modifier = Modifier.fillMaxWidth()
                        )
                    }

                    if (validationError != null) {
                        Surface(
                            shape = RoundedCornerShape(10.dp),
                            color = MaterialTheme.colorScheme.errorContainer,
                            modifier = Modifier.fillMaxWidth()
                        ) {
                            Text(
                                text = validationError!!,
                                style = MaterialTheme.typography.bodySmall,
                                color = MaterialTheme.colorScheme.onErrorContainer,
                                modifier = Modifier.padding(12.dp)
                            )
                        }
                    }
                }

                HorizontalDivider(color = BorderHairline)

                // Footer Buttons
                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 20.dp, vertical = 14.dp),
                    horizontalArrangement = Arrangement.End,
                    verticalAlignment = Alignment.CenterVertically
                ) {
                    TextButton(
                        onClick = onDismiss,
                        enabled = !isSubmitting
                    ) {
                        Text("Batal")
                    }
                    Spacer(Modifier.width(8.dp))
                    Button(
                        onClick = {
                            val err = validateForm(
                                returnNumber = returnNumber,
                                staffName = staffName,
                                partnerName = partnerName,
                                itemName = itemName,
                                sku = sku,
                                qty = parsedQty,
                                unit = unit,
                                unitPriceText = unitPriceText,
                                reason = reason
                            )
                            if (err != null) {
                                validationError = err
                                return@Button
                            }
                            validationError = null
                            val resultItem = (initialItem ?: ReturnItem()).copy(
                                returnNumber = returnNumber.trim(),
                                requestDateEpochDay = epochDay,
                                staffName = staffName.trim(),
                                returnType = returnType.name,
                                partnerName = partnerName.trim(),
                                itemName = itemName.trim(),
                                sku = sku.trim(),
                                quantity = parsedQty,
                                unit = unit.trim(),
                                unitPrice = parsedPrice,
                                totalValue = computedTotal,
                                reason = reason.trim(),
                                status = status.name,
                                notes = notes.trim(),
                                photoBase64 = photoBase64,
                                resolutionType = resolutionType.name,
                                followUpNote = followUpNote.trim()
                            )
                            onSave(resultItem, isEdit)
                        },
                        enabled = !isSubmitting && !isEncodingPhoto,
                        colors = ButtonDefaults.buttonColors(
                            containerColor = RetailBlue,
                            contentColor = Color.White
                        ),
                        modifier = Modifier.testTag("form_save_button")
                    ) {
                        if (isSubmitting) {
                            CircularProgressIndicator(
                                modifier = Modifier.size(18.dp),
                                color = Color.White,
                                strokeWidth = 2.dp
                            )
                        } else {
                            Icon(
                                imageVector = Icons.Filled.Save,
                                contentDescription = null,
                                modifier = Modifier.size(18.dp)
                            )
                        }
                        Spacer(Modifier.width(8.dp))
                        Text(if (isEdit) "Simpan Perubahan" else "Simpan Retur")
                    }
                }
            }
        }
    }

    if (showDatePicker) {
        val datePickerState = rememberDatePickerState(
            initialSelectedDateMillis = DateUtil.epochDayToUtcMillis(epochDay)
        )
        DatePickerDialog(
            onDismissRequest = { showDatePicker = false },
            confirmButton = {
                TextButton(
                    onClick = {
                        datePickerState.selectedDateMillis?.let { millis ->
                            val newDay = DateUtil.utcMillisToEpochDay(millis)
                            epochDay = newDay
                            if (!isEdit) {
                                returnNumber = ReturnNumberUtil.generateNextReturnNumber(
                                    newDay,
                                    existingItems
                                )
                            }
                        }
                        showDatePicker = false
                    }
                ) {
                    Text("Pilih", color = RetailBlue)
                }
            },
            dismissButton = {
                TextButton(onClick = { showDatePicker = false }) {
                    Text("Batal")
                }
            }
        ) {
            DatePicker(state = datePickerState)
        }
    }
}

private fun validateForm(
    returnNumber: String,
    staffName: String,
    partnerName: String,
    itemName: String,
    sku: String,
    qty: Long,
    unit: String,
    unitPriceText: String,
    reason: String
): String? = when {
    returnNumber.trim().length < 3 -> "Nomor retur minimal 3 karakter."
    staffName.trim().isEmpty() -> "Nama petugas / kasir wajib diisi."
    partnerName.trim().isEmpty() -> "Nama supplier atau pelanggan wajib diisi."
    itemName.trim().isEmpty() -> "Nama barang wajib diisi."
    sku.trim().isEmpty() -> "SKU / barcode barang wajib diisi."
    qty <= 0L -> "Jumlah barang harus minimal 1."
    unit.trim().isEmpty() -> "Satuan barang wajib diisi."
    unitPriceText.toLongOrNull() == null -> "Harga satuan harus berupa angka valid."
    reason.trim().isEmpty() -> "Alasan retur wajib diisi."
    else -> null
}
