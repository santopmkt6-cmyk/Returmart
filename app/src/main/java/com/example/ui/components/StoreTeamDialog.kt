package com.example.ui.components

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.ExperimentalLayoutApi
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.Row
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.heightIn
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.size
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.foundation.text.KeyboardActions
import androidx.compose.foundation.text.KeyboardOptions
import androidx.compose.foundation.verticalScroll
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.AdminPanelSettings
import androidx.compose.material.icons.filled.Check
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Save
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material.icons.filled.SwapHoriz
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.FilterChip
import androidx.compose.material3.FilterChipDefaults
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.OutlinedButton
import androidx.compose.material3.OutlinedTextField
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
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.text.font.FontWeight
import androidx.compose.ui.text.input.ImeAction
import androidx.compose.ui.text.input.KeyboardType
import androidx.compose.ui.text.style.TextOverflow
import androidx.compose.ui.unit.dp
import androidx.compose.ui.window.Dialog
import androidx.compose.ui.window.DialogProperties
import com.example.data.MemberPermissions
import com.example.data.StoreConstants
import com.example.ui.theme.BorderHairline
import com.example.ui.theme.MonoCodeStyle
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.StatusCompletedBg
import com.example.ui.theme.StatusCompletedText
import com.example.ui.theme.StatusRejectedText
import com.example.ui.theme.SubtleSurface
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextSecondary

@OptIn(ExperimentalLayoutApi::class)
@Composable
fun StoreTeamDialog(
    storeName: String,
    ownerEmail: String,
    allowedEmails: List<String>,
    memberPermissions: Map<String, MemberPermissions>,
    isManagingTeam: Boolean,
    onUpdateStoreName: (String) -> Unit,
    onAddMember: (String, MemberPermissions, onSuccess: () -> Unit) -> Unit,
    onUpdateMemberPermissions: (String, MemberPermissions) -> Unit,
    onTransferOwnership: (String, onSuccess: () -> Unit) -> Unit,
    onRemoveMember: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var storeNameInput by remember(storeName) { mutableStateOf(storeName) }
    var emailInput by remember { mutableStateOf("") }
    var newMemberPerms by remember { mutableStateOf(MemberPermissions()) }
    var pendingRemoveEmail by remember { mutableStateOf<String?>(null) }
    var pendingTransferEmail by remember { mutableStateOf<String?>(null) }

    val cleanStoreInput = storeNameInput.trim()
    val canSaveStoreName = !isManagingTeam && cleanStoreInput.length in 2..80 && cleanStoreInput != storeName

    BackHandler(enabled = !isManagingTeam, onBack = onDismiss)

    Dialog(
        onDismissRequest = { if (!isManagingTeam) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .padding(14.dp)
                .widthIn(max = 560.dp)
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
                    Row(
                        verticalAlignment = Alignment.CenterVertically,
                        horizontalArrangement = Arrangement.spacedBy(10.dp),
                        modifier = Modifier.weight(1f)
                    ) {
                        Box(
                            modifier = Modifier
                                .size(38.dp)
                                .clip(RoundedCornerShape(10.dp))
                                .background(RetailBlue),
                            contentAlignment = Alignment.Center
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Group,
                                contentDescription = null,
                                tint = Color.White,
                                modifier = Modifier.size(20.dp)
                            )
                        }
                        Column {
                            Text(
                                text = "Kelola Toko & Anggota",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RetailBlueDark
                            )
                            Text(
                                text = "$storeName • ${allowedEmails.size}/${StoreConstants.MAX_ALLOWED_MEMBERS} akun terhubung",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary,
                                maxLines = 1,
                                overflow = TextOverflow.Ellipsis
                            )
                        }
                    }
                    IconButton(
                        onClick = { if (!isManagingTeam) onDismiss() },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Tutup dialog kelola toko",
                            tint = TextSecondary
                        )
                    }
                }

                HorizontalDivider(color = BorderHairline)

                Column(
                    modifier = Modifier
                        .heightIn(max = 520.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(16.dp)
                ) {
                    // Section 1: Edit Nama Toko
                    Surface(
                        shape = RoundedCornerShape(14.dp),
                        color = SubtleSurface,
                        border = BorderStroke(1.dp, BorderHairline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Column(
                            modifier = Modifier.padding(14.dp),
                            verticalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Row(
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                Icon(
                                    imageVector = Icons.Filled.Storefront,
                                    contentDescription = null,
                                    tint = RetailBlueDark,
                                    modifier = Modifier.size(18.dp)
                                )
                                Text(
                                    text = "Nama Toko",
                                    style = MaterialTheme.typography.labelLarge,
                                    color = RetailBlueDark
                                )
                            }
                            Row(
                                modifier = Modifier.fillMaxWidth(),
                                verticalAlignment = Alignment.CenterVertically,
                                horizontalArrangement = Arrangement.spacedBy(8.dp)
                            ) {
                                OutlinedTextField(
                                    value = storeNameInput,
                                    onValueChange = { if (it.length <= 80) storeNameInput = it },
                                    label = { Text("Nama Toko Utama") },
                                    placeholder = { Text("Contoh: Toko Berkah Jaya") },
                                    singleLine = true,
                                    enabled = !isManagingTeam,
                                    keyboardOptions = KeyboardOptions(imeAction = ImeAction.Done),
                                    keyboardActions = KeyboardActions(
                                        onDone = {
                                            if (canSaveStoreName) onUpdateStoreName(cleanStoreInput)
                                        }
                                    ),
                                    modifier = Modifier
                                        .weight(1f)
                                        .testTag("store_name_input")
                                )
                                Button(
                                    onClick = { onUpdateStoreName(cleanStoreInput) },
                                    enabled = canSaveStoreName,
                                    colors = ButtonDefaults.buttonColors(containerColor = RetailBlue),
                                    shape = RoundedCornerShape(12.dp),
                                    modifier = Modifier.testTag("save_store_name_button")
                                ) {
                                    Icon(
                                        imageVector = Icons.Filled.Save,
                                        contentDescription = "Simpan nama toko",
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text("Simpan")
                                }
                            }
                        }
                    }

                    // Section 2: Tambah Anggota & Hak Tugas Awal
                    Column(verticalArrangement = Arrangement.spacedBy(10.dp)) {
                        Text(
                            text = "Tambah Anggota & Tugas",
                            style = MaterialTheme.typography.labelLarge,
                            color = RetailBlueDark
                        )
                        Row(
                            modifier = Modifier.fillMaxWidth(),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(8.dp)
                        ) {
                            OutlinedTextField(
                                value = emailInput,
                                onValueChange = { emailInput = it },
                                label = { Text("Email Google Kasir / Staf") },
                                placeholder = { Text("contoh: kasir1@gmail.com") },
                                singleLine = true,
                                enabled = !isManagingTeam,
                                keyboardOptions = KeyboardOptions(
                                    keyboardType = KeyboardType.Email,
                                    imeAction = ImeAction.Done
                                ),
                                keyboardActions = KeyboardActions(
                                    onDone = {
                                        if (!isManagingTeam && emailInput.isNotBlank()) {
                                            onAddMember(emailInput, newMemberPerms) {
                                                emailInput = ""
                                                newMemberPerms = MemberPermissions()
                                            }
                                        }
                                    }
                                ),
                                modifier = Modifier
                                    .weight(1f)
                                    .testTag("member_email_input")
                            )
                            Button(
                                onClick = {
                                    onAddMember(emailInput, newMemberPerms) {
                                        emailInput = ""
                                        newMemberPerms = MemberPermissions()
                                    }
                                },
                                enabled = !isManagingTeam && emailInput.isNotBlank(),
                                colors = ButtonDefaults.buttonColors(containerColor = RetailBlue),
                                shape = RoundedCornerShape(12.dp),
                                modifier = Modifier.testTag("add_member_button")
                            ) {
                                if (isManagingTeam) {
                                    CircularProgressIndicator(
                                        modifier = Modifier.size(16.dp),
                                        color = Color.White,
                                        strokeWidth = 2.dp
                                    )
                                } else {
                                    Icon(
                                        imageVector = Icons.Filled.PersonAdd,
                                        contentDescription = "Tambah email anggota",
                                        modifier = Modifier.size(18.dp)
                                    )
                                    Spacer(Modifier.width(4.dp))
                                    Text("Tambah")
                                }
                            }
                        }

                        Text(
                            text = "Tugas awal untuk anggota baru (ubah kapan saja):",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary
                        )
                        PermissionChipsFlow(
                            permissions = newMemberPerms,
                            enabled = !isManagingTeam,
                            testTagPrefix = "new_member_perm",
                            onChange = { newMemberPerms = it }
                        )
                    }

                    HorizontalDivider(color = BorderHairline)

                    // Section 3: Daftar Anggota, Atur Tugas, & Transfer Admin Utama
                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        Text(
                            text = "Daftar Anggota & Izin Tugas",
                            style = MaterialTheme.typography.labelLarge,
                            color = RetailBlueDark
                        )
                        Text(
                            text = "Atur tugas tiap anggota atau transfer kepemilikan Admin Utama ke anggota terdaftar. Hak hapus data selalu khusus Admin Utama.",
                            style = MaterialTheme.typography.bodySmall,
                            color = TextSecondary
                        )

                        allowedEmails.forEach { email ->
                            val isOwner = email.equals(ownerEmail, ignoreCase = true)
                            val perms = if (isOwner) {
                                MemberPermissions()
                            } else {
                                memberPermissions.entries
                                    .firstOrNull { it.key.equals(email, ignoreCase = true) }
                                    ?.value ?: MemberPermissions.READ_ONLY
                            }

                            Surface(
                                shape = RoundedCornerShape(14.dp),
                                color = if (isOwner) RetailBlueLight.copy(alpha = 0.42f) else SubtleSurface,
                                border = BorderStroke(1.dp, BorderHairline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Column(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(12.dp),
                                    verticalArrangement = Arrangement.spacedBy(10.dp)
                                ) {
                                    Row(
                                        modifier = Modifier.fillMaxWidth(),
                                        verticalAlignment = Alignment.CenterVertically,
                                        horizontalArrangement = Arrangement.SpaceBetween
                                    ) {
                                        Column(
                                            modifier = Modifier.weight(1f),
                                            verticalArrangement = Arrangement.spacedBy(3.dp)
                                        ) {
                                            Text(
                                                text = email,
                                                style = MonoCodeStyle.copy(fontWeight = FontWeight.SemiBold),
                                                color = MaterialTheme.colorScheme.onSurface,
                                                maxLines = 1,
                                                overflow = TextOverflow.Ellipsis
                                            )
                                            Row(
                                                verticalAlignment = Alignment.CenterVertically,
                                                horizontalArrangement = Arrangement.spacedBy(4.dp)
                                            ) {
                                                if (isOwner) {
                                                    Icon(
                                                        imageVector = Icons.Filled.AdminPanelSettings,
                                                        contentDescription = null,
                                                        tint = RetailBlueDark,
                                                        modifier = Modifier.size(14.dp)
                                                    )
                                                }
                                                Text(
                                                    text = if (isOwner) {
                                                        "Admin Utama (Semua Hak + Hapus + Kelola Toko)"
                                                    } else {
                                                        "Tugas aktif: ${perms.summaryLabel()}"
                                                    },
                                                    style = MaterialTheme.typography.bodySmall,
                                                    color = if (isOwner) RetailBlueDark else TextMuted
                                                )
                                            }
                                        }

                                        if (!isOwner) {
                                            IconButton(
                                                onClick = { pendingRemoveEmail = email },
                                                enabled = !isManagingTeam,
                                                modifier = Modifier
                                                    .size(48.dp)
                                                    .testTag("remove_member_$email")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.DeleteOutline,
                                                    contentDescription = "Cabut akses $email",
                                                    tint = StatusRejectedText
                                                )
                                            }
                                        }
                                    }

                                    if (!isOwner) {
                                        PermissionChipsFlow(
                                            permissions = perms,
                                            enabled = !isManagingTeam,
                                            testTagPrefix = "member_perm_$email",
                                            onChange = { next ->
                                                onUpdateMemberPermissions(email, next)
                                            }
                                        )

                                        Row(
                                            modifier = Modifier.fillMaxWidth(),
                                            horizontalArrangement = Arrangement.End
                                        ) {
                                            OutlinedButton(
                                                onClick = { pendingTransferEmail = email },
                                                enabled = !isManagingTeam,
                                                shape = RoundedCornerShape(10.dp),
                                                border = BorderStroke(1.dp, RetailBlue.copy(alpha = 0.5f)),
                                                modifier = Modifier.testTag("transfer_owner_$email")
                                            ) {
                                                Icon(
                                                    imageVector = Icons.Filled.SwapHoriz,
                                                    contentDescription = null,
                                                    tint = RetailBlueDark,
                                                    modifier = Modifier.size(16.dp)
                                                )
                                                Spacer(Modifier.width(6.dp))
                                                Text(
                                                    text = "Jadikan Admin Utama",
                                                    style = MaterialTheme.typography.labelMedium,
                                                    color = RetailBlueDark
                                                )
                                            }
                                        }
                                    }
                                }
                            }
                        }
                    }
                }

                HorizontalDivider(color = BorderHairline)

                Row(
                    modifier = Modifier
                        .fillMaxWidth()
                        .padding(horizontal = 16.dp, vertical = 10.dp),
                    horizontalArrangement = Arrangement.End
                ) {
                    TextButton(
                        onClick = onDismiss,
                        enabled = !isManagingTeam
                    ) {
                        Text("Tutup")
                    }
                }
            }
        }
    }

    pendingRemoveEmail?.let { emailToRemove ->
        AlertDialog(
            onDismissRequest = { if (!isManagingTeam) pendingRemoveEmail = null },
            title = { Text("Cabut Akses Anggota?") },
            text = {
                Text("Akun $emailToRemove tidak lagi bisa mengakses database $storeName sampai didaftarkan kembali.")
            },
            confirmButton = {
                Button(
                    onClick = {
                        pendingRemoveEmail = null
                        onRemoveMember(emailToRemove)
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = StatusRejectedText,
                        contentColor = Color.White
                    )
                ) {
                    Text("Cabut Akses")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingRemoveEmail = null }) {
                    Text("Batal")
                }
            }
        )
    }

    pendingTransferEmail?.let { targetEmail ->
        AlertDialog(
            onDismissRequest = { if (!isManagingTeam) pendingTransferEmail = null },
            title = { Text("Transfer Kepemilikan Admin Utama?") },
            text = {
                Text(
                    "Akun $targetEmail akan menjadi Admin Utama baru untuk $storeName (berhak mengubah nama toko, mengatur anggota/tugas, dan menghapus data). Akun Anda akan menjadi anggota staf biasa."
                )
            },
            confirmButton = {
                Button(
                    onClick = {
                        pendingTransferEmail = null
                        onTransferOwnership(targetEmail) {
                            onDismiss()
                        }
                    },
                    colors = ButtonDefaults.buttonColors(
                        containerColor = RetailBlue,
                        contentColor = Color.White
                    ),
                    modifier = Modifier.testTag("confirm_transfer_ownership_button")
                ) {
                    Text("Ya, Transfer Admin")
                }
            },
            dismissButton = {
                TextButton(onClick = { pendingTransferEmail = null }) {
                    Text("Batal")
                }
            }
        )
    }
}

@OptIn(ExperimentalLayoutApi::class)
@Composable
private fun PermissionChipsFlow(
    permissions: MemberPermissions,
    enabled: Boolean,
    testTagPrefix: String,
    onChange: (MemberPermissions) -> Unit
) {
    FlowRow(
        modifier = Modifier.fillMaxWidth(),
        horizontalArrangement = Arrangement.spacedBy(8.dp),
        verticalArrangement = Arrangement.spacedBy(6.dp)
    ) {
        TaskPermissionChip(
            label = "Catat Retur",
            selected = permissions.create,
            enabled = enabled,
            testTag = "${testTagPrefix}_create",
            onClick = { onChange(permissions.copy(create = !permissions.create)) }
        )
        TaskPermissionChip(
            label = "Edit Data",
            selected = permissions.edit,
            enabled = enabled,
            testTag = "${testTagPrefix}_edit",
            onClick = { onChange(permissions.copy(edit = !permissions.edit)) }
        )
        TaskPermissionChip(
            label = "Ubah Status",
            selected = permissions.updateStatus,
            enabled = enabled,
            testTag = "${testTagPrefix}_status",
            onClick = { onChange(permissions.copy(updateStatus = !permissions.updateStatus)) }
        )
        TaskPermissionChip(
            label = "Ekspor & Cetak",
            selected = permissions.export,
            enabled = enabled,
            testTag = "${testTagPrefix}_export",
            onClick = { onChange(permissions.copy(export = !permissions.export)) }
        )
    }
}

@Composable
private fun TaskPermissionChip(
    label: String,
    selected: Boolean,
    enabled: Boolean,
    testTag: String,
    onClick: () -> Unit
) {
    FilterChip(
        selected = selected,
        onClick = onClick,
        enabled = enabled,
        leadingIcon = if (selected) {
            {
                Icon(
                    imageVector = Icons.Filled.Check,
                    contentDescription = null,
                    modifier = Modifier.size(16.dp)
                )
            }
        } else null,
        label = { Text(label) },
        colors = FilterChipDefaults.filterChipColors(
            selectedContainerColor = StatusCompletedBg,
            selectedLabelColor = StatusCompletedText,
            selectedLeadingIconColor = StatusCompletedText
        ),
        modifier = Modifier.testTag(testTag)
    )
}
