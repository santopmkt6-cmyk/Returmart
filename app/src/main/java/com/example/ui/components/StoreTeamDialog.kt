package com.example.ui.components

import androidx.activity.compose.BackHandler
import androidx.compose.foundation.BorderStroke
import androidx.compose.foundation.background
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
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
import androidx.compose.material.icons.filled.Close
import androidx.compose.material.icons.filled.DeleteOutline
import androidx.compose.material.icons.filled.Group
import androidx.compose.material.icons.filled.PersonAdd
import androidx.compose.material.icons.filled.Storefront
import androidx.compose.material3.AlertDialog
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.HorizontalDivider
import androidx.compose.material3.Icon
import androidx.compose.material3.IconButton
import androidx.compose.material3.MaterialTheme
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
import com.example.data.StoreConstants
import com.example.ui.theme.BorderHairline
import com.example.ui.theme.MonoCodeStyle
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.RetailBlueDark
import com.example.ui.theme.RetailBlueLight
import com.example.ui.theme.StatusRejectedText
import com.example.ui.theme.SubtleSurface
import com.example.ui.theme.TextMuted
import com.example.ui.theme.TextSecondary

@Composable
fun StoreTeamDialog(
    storeName: String,
    ownerEmail: String,
    allowedEmails: List<String>,
    isManagingTeam: Boolean,
    onAddMember: (String, onSuccess: () -> Unit) -> Unit,
    onRemoveMember: (String) -> Unit,
    onDismiss: () -> Unit
) {
    var emailInput by remember { mutableStateOf("") }
    var pendingRemoveEmail by remember { mutableStateOf<String?>(null) }

    BackHandler(enabled = !isManagingTeam, onBack = onDismiss)

    Dialog(
        onDismissRequest = { if (!isManagingTeam) onDismiss() },
        properties = DialogProperties(usePlatformDefaultWidth = false)
    ) {
        Surface(
            modifier = Modifier
                .padding(16.dp)
                .widthIn(max = 520.dp)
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
                                text = "Anggota $storeName",
                                style = MaterialTheme.typography.titleMedium.copy(fontWeight = FontWeight.Bold),
                                color = RetailBlueDark
                            )
                            Text(
                                text = "${allowedEmails.size}/${StoreConstants.MAX_ALLOWED_MEMBERS} akun Google terhubung",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary
                            )
                        }
                    }
                    IconButton(
                        onClick = { if (!isManagingTeam) onDismiss() },
                        modifier = Modifier.size(48.dp)
                    ) {
                        Icon(
                            imageVector = Icons.Filled.Close,
                            contentDescription = "Tutup dialog anggota",
                            tint = TextSecondary
                        )
                    }
                }

                HorizontalDivider(color = BorderHairline)

                Column(
                    modifier = Modifier
                        .heightIn(max = 460.dp)
                        .verticalScroll(rememberScrollState())
                        .padding(20.dp),
                    verticalArrangement = Arrangement.spacedBy(14.dp)
                ) {
                    Surface(
                        shape = RoundedCornerShape(12.dp),
                        color = SubtleSurface,
                        border = BorderStroke(1.dp, BorderHairline),
                        modifier = Modifier.fillMaxWidth()
                    ) {
                        Row(
                            modifier = Modifier.padding(12.dp),
                            verticalAlignment = Alignment.CenterVertically,
                            horizontalArrangement = Arrangement.spacedBy(10.dp)
                        ) {
                            Icon(
                                imageVector = Icons.Filled.Storefront,
                                contentDescription = null,
                                tint = RetailBlueDark,
                                modifier = Modifier.size(20.dp)
                            )
                            Text(
                                text = "Email kasir/staf yang didaftarkan dapat langsung melihat, mencatat, dan memperbarui retur Toko Utama dari Android maupun Web. Hanya Admin yang dapat menghapus retur.",
                                style = MaterialTheme.typography.bodySmall,
                                color = TextSecondary
                            )
                        }
                    }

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
                                        onAddMember(emailInput) { emailInput = "" }
                                    }
                                }
                            ),
                            modifier = Modifier
                                .weight(1f)
                                .testTag("member_email_input")
                        )
                        Button(
                            onClick = {
                                onAddMember(emailInput) { emailInput = "" }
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
                        text = "Daftar Email Terdaftar",
                        style = MaterialTheme.typography.labelLarge,
                        color = RetailBlueDark
                    )

                    Column(verticalArrangement = Arrangement.spacedBy(8.dp)) {
                        allowedEmails.forEach { email ->
                            val isOwner = email.equals(ownerEmail, ignoreCase = true)
                            Surface(
                                shape = RoundedCornerShape(12.dp),
                                color = if (isOwner) RetailBlueLight.copy(alpha = 0.4f) else SubtleSurface,
                                border = BorderStroke(1.dp, BorderHairline),
                                modifier = Modifier.fillMaxWidth()
                            ) {
                                Row(
                                    modifier = Modifier
                                        .fillMaxWidth()
                                        .padding(horizontal = 12.dp, vertical = 10.dp),
                                    verticalAlignment = Alignment.CenterVertically,
                                    horizontalArrangement = Arrangement.SpaceBetween
                                ) {
                                    Column(
                                        modifier = Modifier.weight(1f),
                                        verticalArrangement = Arrangement.spacedBy(2.dp)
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
                                                text = if (isOwner) "Admin Toko Utama (Akses Penuh)" else "Kasir / Staf (Tanpa Hak Hapus)",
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
            title = { Text("Cabut Akses Kasir?") },
            text = {
                Text("Akun $emailToRemove tidak lagi bisa mengakses database Toko Utama sampai didaftarkan kembali.")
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
}
