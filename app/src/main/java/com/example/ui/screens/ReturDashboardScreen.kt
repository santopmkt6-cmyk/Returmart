package com.example.ui.screens

import androidx.activity.compose.rememberLauncherForActivityResult
import androidx.activity.result.contract.ActivityResultContracts
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.Column
import androidx.compose.foundation.layout.Spacer
import androidx.compose.foundation.layout.WindowInsets
import androidx.compose.foundation.layout.fillMaxSize
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.safeDrawing
import androidx.compose.foundation.layout.widthIn
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material.icons.Icons
import androidx.compose.material.icons.filled.Add
import androidx.compose.material3.Button
import androidx.compose.material3.ButtonDefaults
import androidx.compose.material3.CircularProgressIndicator
import androidx.compose.material3.ExtendedFloatingActionButton
import androidx.compose.material3.Icon
import androidx.compose.material3.MaterialTheme
import androidx.compose.material3.Scaffold
import androidx.compose.material3.SnackbarHost
import androidx.compose.material3.SnackbarHostState
import androidx.compose.material3.Surface
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.LaunchedEffect
import androidx.compose.runtime.getValue
import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.remember
import androidx.compose.runtime.rememberCoroutineScope
import androidx.compose.runtime.setValue
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.graphics.Color
import androidx.compose.ui.platform.LocalContext
import androidx.compose.ui.platform.testTag
import androidx.compose.ui.res.stringResource
import androidx.compose.ui.unit.dp
import androidx.credentials.CredentialManager
import androidx.lifecycle.compose.collectAsStateWithLifecycle
import com.example.R
import com.example.data.ReturnItem
import com.example.data.StoreConstants
import com.example.ui.ReturViewModel
import com.example.ui.StoreAccessState
import com.example.ui.UiState
import com.example.ui.auth.AuthHelper
import com.example.ui.components.AdaptiveReturnListSection
import com.example.ui.components.DeleteConfirmDialog
import com.example.ui.components.ExportReportDialog
import com.example.ui.components.NoStoreAccessScreen
import com.example.ui.components.QuickStatusDialog
import com.example.ui.components.ReturTopHeader
import com.example.ui.components.ReturnDetailDialog
import com.example.ui.components.ReturnFormDialog
import com.example.ui.components.SearchAndFilterPanel
import com.example.ui.components.StoreTeamDialog
import com.example.ui.components.SummaryKpiStrip
import com.example.ui.theme.RetailBlue
import com.example.ui.theme.TextSecondary
import com.example.util.DateUtil
import com.example.util.ExportUtils
import com.example.util.SqlDialect
import com.example.util.SqlExporter

@Composable
fun ReturDashboardScreen(
    viewModel: ReturViewModel,
    userEmail: String?
) {
    val context = LocalContext.current
    val scope = rememberCoroutineScope()
    val credentialManager = remember(context) { CredentialManager.create(context) }

    val uiState by viewModel.dashboardState.collectAsStateWithLifecycle()
    val snackbarMessage by viewModel.snackbarMessage.collectAsStateWithLifecycle()
    val snackbarHostState = remember { SnackbarHostState() }

    var showFormDialog by remember { mutableStateOf(false) }
    var editingItem by remember { mutableStateOf<ReturnItem?>(null) }
    var detailItem by remember { mutableStateOf<ReturnItem?>(null) }
    var quickStatusItem by remember { mutableStateOf<ReturnItem?>(null) }
    var deleteItem by remember { mutableStateOf<ReturnItem?>(null) }
    var showExportDialog by remember { mutableStateOf(false) }
    var showTeamDialog by remember { mutableStateOf(false) }
    var pendingSqlDialect by remember { mutableStateOf(SqlDialect.MYSQL) }

    val isAuthorized = uiState.storeAccessState is StoreAccessState.Authorized
    val perms = uiState.currentPermissions
    val canCreate = isAuthorized && (uiState.isAdmin || perms.create)
    val canEdit = isAuthorized && (uiState.isAdmin || perms.edit)
    val canUpdateStatus = isAuthorized && (uiState.isAdmin || perms.updateStatus)
    val canExport = isAuthorized && (uiState.isAdmin || perms.export)
    val canDelete = isAuthorized && uiState.isAdmin

    val saveCsvLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("text/csv")
    ) { uri ->
        if (uri != null) {
            ExportUtils.writeCsvToUri(context, uri, uiState.filteredItems)
                .onSuccess {
                    viewModel.postMessage("Laporan CSV berhasil disimpan.")
                }
                .onFailure { err ->
                    viewModel.postMessage(err.localizedMessage ?: "Gagal menyimpan CSV.")
                }
        }
    }

    val saveSqlLauncher = rememberLauncherForActivityResult(
        contract = ActivityResultContracts.CreateDocument("application/sql")
    ) { uri ->
        if (uri != null) {
            SqlExporter.writeSqlToUri(
                context = context,
                uri = uri,
                dialect = pendingSqlDialect,
                items = uiState.filteredItems,
                historyItems = uiState.allHistory
            ).onSuccess {
                viewModel.postMessage("Skrip SQL (${pendingSqlDialect.labelId}) berhasil disimpan.")
            }.onFailure { err ->
                viewModel.postMessage(err.localizedMessage ?: "Gagal menyimpan skrip SQL.")
            }
        }
    }

    LaunchedEffect(snackbarMessage) {
        val msg = snackbarMessage ?: return@LaunchedEffect
        snackbarHostState.showSnackbar(msg)
        viewModel.clearSnackbar()
    }

    Scaffold(
        modifier = Modifier.fillMaxSize(),
        containerColor = MaterialTheme.colorScheme.background,
        contentWindowInsets = WindowInsets.safeDrawing,
        snackbarHost = { SnackbarHost(hostState = snackbarHostState) },
        floatingActionButton = {
            if (canCreate) {
                ExtendedFloatingActionButton(
                    onClick = {
                        editingItem = null
                        showFormDialog = true
                    },
                    containerColor = RetailBlue,
                    contentColor = Color.White,
                    shape = RoundedCornerShape(16.dp),
                    modifier = Modifier.testTag("add_return_fab")
                ) {
                    Icon(
                        imageVector = Icons.Filled.Add,
                        contentDescription = stringResource(R.string.action_add_return)
                    )
                    Text(
                        text = "Catat Retur",
                        modifier = Modifier.padding(start = 8.dp)
                    )
                }
            }
        }
    ) { innerPadding ->
        Column(
            modifier = Modifier
                .fillMaxSize()
                .padding(innerPadding)
        ) {
            ReturTopHeader(
                userName = viewModel.currentUserName,
                userEmail = userEmail,
                storeName = uiState.storeWorkspace?.storeName ?: StoreConstants.MAIN_STORE_NAME,
                isAuthorized = isAuthorized,
                isAdmin = uiState.isAdmin,
                canExport = canExport,
                memberCount = uiState.allowedEmails.size,
                onTeamClick = { showTeamDialog = true },
                onExportClick = { showExportDialog = true },
                onSignOutClick = {
                    AuthHelper.signOut(credentialManager = credentialManager, scope = scope)
                }
            )

            when (val access = uiState.storeAccessState) {
                StoreAccessState.Loading -> {
                    LoadingCenteredView("Menghubungkan ke Toko Utama...")
                }

                is StoreAccessState.AccessDenied -> {
                    NoStoreAccessScreen(
                        userEmail = access.userEmail,
                        adminEmail = access.adminEmail,
                        onCopyEmailSuccess = {
                            viewModel.postMessage("Email ${access.userEmail} berhasil disalin.")
                        },
                        onRetryAccess = { viewModel.refreshStoreAccess() },
                        onSignOut = {
                            AuthHelper.signOut(credentialManager = credentialManager, scope = scope)
                        }
                    )
                }

                is StoreAccessState.Error -> {
                    ErrorCenteredView(
                        title = "Gagal Terhubung ke Toko Utama",
                        message = access.message,
                        onRetry = { viewModel.refreshStoreAccess() }
                    )
                }

                is StoreAccessState.Authorized -> {
                    when (val returnsState = uiState.returnsUiState) {
                        UiState.Loading -> {
                            LoadingCenteredView("Memuat data retur Toko Utama...")
                        }

                        is UiState.Error -> {
                            ErrorCenteredView(
                                title = "Gagal Memuat Data Retur",
                                message = returnsState.message,
                                onRetry = { viewModel.refreshStoreAccess() }
                            )
                        }

                        is UiState.Success -> {
                            Box(
                                modifier = Modifier.fillMaxSize(),
                                contentAlignment = Alignment.TopCenter
                            ) {
                                AdaptiveReturnListSection(
                                    items = uiState.filteredItems,
                                    hasActiveFilters = uiState.filter.hasActiveFilters,
                                    canCreate = canCreate,
                                    canEdit = canEdit,
                                    canUpdateStatus = canUpdateStatus,
                                    canDelete = canDelete,
                                    onAddClick = {
                                        editingItem = null
                                        showFormDialog = true
                                    },
                                    onResetFilters = { viewModel.resetFilters() },
                                    onViewDetail = { detailItem = it },
                                    onQuickStatus = { quickStatusItem = it },
                                    onEdit = {
                                        editingItem = it
                                        showFormDialog = true
                                    },
                                    onDelete = { deleteItem = it },
                                    headerContent = {
                                        Column(
                                            modifier = Modifier
                                                .fillMaxWidth()
                                                .padding(top = 14.dp),
                                            verticalArrangement = Arrangement.spacedBy(14.dp)
                                        ) {
                                            SummaryKpiStrip(
                                                metrics = uiState.metrics,
                                                selectedStatus = uiState.filter.statusFilter,
                                                onSelectStatus = { viewModel.setStatusFilterExact(it) }
                                            )
                                            SearchAndFilterPanel(
                                                filter = uiState.filter,
                                                filteredCount = uiState.filteredItems.size,
                                                totalCount = uiState.allItems.size,
                                                onSearchChanged = viewModel::onSearchQueryChanged,
                                                onStatusSelected = viewModel::setStatusFilterExact,
                                                onTypeSelected = viewModel::onTypeFilterSelected,
                                                onDatePresetSelected = viewModel::onDatePresetSelected,
                                                onCustomDateRangeSelected = viewModel::onCustomDateRangeSelected,
                                                onResetFilters = viewModel::resetFilters
                                            )
                                            Spacer(Modifier.height(2.dp))
                                        }
                                    },
                                    modifier = Modifier
                                        .widthIn(max = 1120.dp)
                                        .fillMaxSize()
                                )
                            }
                        }
                    }
                }
            }
        }
    }

    if (showFormDialog && isAuthorized && ((editingItem == null && canCreate) || (editingItem != null && canEdit))) {
        ReturnFormDialog(
            initialItem = editingItem,
            existingItems = uiState.allItems,
            defaultStaffName = viewModel.currentUserName,
            isSubmitting = uiState.isSubmitting,
            onDismiss = {
                showFormDialog = false
                editingItem = null
            },
            onSave = { item, isEdit ->
                viewModel.saveReturnItem(
                    item = item,
                    isEdit = isEdit,
                    previousStatus = editingItem?.safeStatus()
                ) {
                    showFormDialog = false
                    editingItem = null
                }
            }
        )
    }

    detailItem?.let { currentDetail ->
        val latestDetail = uiState.allItems.firstOrNull { it.id == currentDetail.id } ?: currentDetail
        val itemHistory = remember(uiState.allHistory, latestDetail.id, latestDetail.returnNumber) {
            uiState.allHistory.filter { h ->
                (latestDetail.id.isNotBlank() && h.returnId == latestDetail.id) ||
                    h.returnNumber == latestDetail.returnNumber
            }
        }
        ReturnDetailDialog(
            item = latestDetail,
            historyList = itemHistory,
            canEdit = canEdit,
            canUpdateStatus = canUpdateStatus,
            canExport = canExport,
            canDelete = canDelete,
            onDismiss = { detailItem = null },
            onPrintNotaPdf = {
                ExportUtils.printSingleReturnPdf(context, latestDetail)
            },
            onQuickStatus = {
                detailItem = null
                quickStatusItem = latestDetail
            },
            onEdit = {
                detailItem = null
                editingItem = latestDetail
                showFormDialog = true
            },
            onDelete = {
                detailItem = null
                deleteItem = latestDetail
            }
        )
    }

    quickStatusItem?.let { target ->
        if (canUpdateStatus) {
            QuickStatusDialog(
                item = target,
                isSubmitting = uiState.isSubmitting,
                onDismiss = { quickStatusItem = null },
                onConfirm = { newStatus, resolution, note ->
                    viewModel.updateReturnStatus(
                        item = target,
                        newStatus = newStatus,
                        resolutionType = resolution,
                        followUpNote = note
                    ) {
                        quickStatusItem = null
                    }
                }
            )
        }
    }

    deleteItem?.let { target ->
        if (canDelete) {
            DeleteConfirmDialog(
                item = target,
                isSubmitting = uiState.isSubmitting,
                onDismiss = { deleteItem = null },
                onConfirm = {
                    viewModel.deleteReturnItem(target) {
                        deleteItem = null
                    }
                }
            )
        }
    }

    if (showTeamDialog && uiState.isAdmin) {
        StoreTeamDialog(
            storeName = uiState.storeWorkspace?.storeName ?: StoreConstants.MAIN_STORE_NAME,
            ownerEmail = uiState.storeOwnerEmail,
            allowedEmails = uiState.allowedEmails,
            memberPermissions = uiState.memberPermissions,
            isManagingTeam = uiState.isManagingTeam,
            onUpdateStoreName = { newName ->
                viewModel.updateStoreName(newName)
            },
            onAddMember = { email, initialPerms, onSuccess ->
                viewModel.addStoreMemberEmail(email, initialPerms, onSuccess)
            },
            onUpdateMemberPermissions = { email, nextPerms ->
                viewModel.updateMemberPermissions(email, nextPerms)
            },
            onTransferOwnership = { targetEmail, onSuccess ->
                viewModel.transferStoreOwnership(targetEmail, onSuccess)
            },
            onRemoveMember = { email ->
                viewModel.removeStoreMemberEmail(email)
            },
            onDismiss = { showTeamDialog = false }
        )
    }

    if (showExportDialog && canExport) {
        ExportReportDialog(
            itemCount = uiState.filteredItems.size,
            onDismiss = { showExportDialog = false },
            onSaveSql = { dialect ->
                pendingSqlDialect = dialect
                showExportDialog = false
                val fileName = "returmart_${dialect.fileSlug}_${DateUtil.formatCompactDate(DateUtil.todayEpochDay())}.sql"
                saveSqlLauncher.launch(fileName)
            },
            onShareSql = { dialect ->
                showExportDialog = false
                SqlExporter.shareSqlFile(
                    context = context,
                    dialect = dialect,
                    items = uiState.filteredItems,
                    historyItems = uiState.allHistory
                ).onFailure { err ->
                    viewModel.postMessage(err.localizedMessage ?: "Gagal membagikan skrip SQL.")
                }
            },
            onSaveCsv = {
                showExportDialog = false
                val fileName = "retur_mart_${DateUtil.formatCompactDate(DateUtil.todayEpochDay())}.csv"
                saveCsvLauncher.launch(fileName)
            },
            onShareCsv = {
                showExportDialog = false
                ExportUtils.shareCsvFile(context, uiState.filteredItems)
                    .onFailure { err ->
                        viewModel.postMessage(err.localizedMessage ?: "Gagal membagikan CSV.")
                    }
            },
            onPrintPdf = {
                showExportDialog = false
                val statusText = uiState.filter.statusFilter?.labelId ?: "Semua Status"
                val typeText = uiState.filter.typeFilter?.labelId ?: "Semua Jenis"
                ExportUtils.printReturnsPdf(
                    context = context,
                    items = uiState.filteredItems,
                    filterSummary = "$statusText • $typeText"
                )
            }
        )
    }
}

@Composable
private fun LoadingCenteredView(message: String) {
    Box(
        modifier = Modifier.fillMaxSize(),
        contentAlignment = Alignment.Center
    ) {
        Column(
            horizontalAlignment = Alignment.CenterHorizontally,
            verticalArrangement = Arrangement.spacedBy(12.dp)
        ) {
            CircularProgressIndicator(color = RetailBlue)
            Text(
                text = message,
                style = MaterialTheme.typography.bodyMedium,
                color = TextSecondary
            )
        }
    }
}

@Composable
private fun ErrorCenteredView(
    title: String,
    message: String,
    onRetry: () -> Unit
) {
    Box(
        modifier = Modifier
            .fillMaxSize()
            .padding(24.dp),
        contentAlignment = Alignment.Center
    ) {
        Surface(
            shape = RoundedCornerShape(18.dp),
            color = MaterialTheme.colorScheme.surface,
            modifier = Modifier.widthIn(max = 460.dp)
        ) {
            Column(
                modifier = Modifier.padding(20.dp),
                horizontalAlignment = Alignment.CenterHorizontally,
                verticalArrangement = Arrangement.spacedBy(10.dp)
            ) {
                Text(
                    text = title,
                    style = MaterialTheme.typography.titleMedium,
                    color = MaterialTheme.colorScheme.error
                )
                Text(
                    text = message,
                    style = MaterialTheme.typography.bodyMedium,
                    color = TextSecondary
                )
                Button(
                    onClick = onRetry,
                    colors = ButtonDefaults.buttonColors(containerColor = RetailBlue)
                ) {
                    Text("Muat Ulang")
                }
            }
        }
    }
}
