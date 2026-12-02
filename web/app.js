import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
import {
  initializeAppCheck,
  ReCaptchaV3Provider
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app-check.js";
import {
  getAuth,
  GoogleAuthProvider,
  onAuthStateChanged,
  signInWithPopup,
  signInWithRedirect,
  getRedirectResult,
  signOut
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-auth.js";
import {
  getFirestore,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  writeBatch,
  where
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

import {
  FIREBASE_CONFIG,
  APP_CHECK_RECAPTCHA_SITE_KEY,
  FIRESTORE_DATABASE_ID
} from "./firebase-config.js";
import {
  RETURN_TYPE_LABELS,
  STATUS_LABELS,
  RESOLUTION_LABELS,
  todayEpochDay,
  formatIsoDate,
  parseIsoDateToEpochDay,
  formatCompactDate,
  formatShortDate,
  formatDisplayDate,
  formatDisplayDateTime,
  formatRupiah,
  escapeHtml,
  buildCsvContent,
  buildSqlScript,
  downloadTextFile,
  printReportHtml,
  printSingleReturnHtml,
  compressImageFileToRawBase64
} from "./exporters.js";

// Inisialisasi Firebase menggunakan named database yang sama persis dengan Android
const app = initializeApp(FIREBASE_CONFIG);
if (typeof APP_CHECK_RECAPTCHA_SITE_KEY === "string" && APP_CHECK_RECAPTCHA_SITE_KEY.trim().length > 0) {
  try {
    initializeAppCheck(app, {
      provider: new ReCaptchaV3Provider(APP_CHECK_RECAPTCHA_SITE_KEY.trim()),
      isTokenAutoRefreshEnabled: true
    });
  } catch (err) {
    console.warn("App Check initialization warning:", err);
  }
}
const auth = getAuth(app);
const db = getFirestore(app, FIRESTORE_DATABASE_ID);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

const MAIN_STORE_ID = "toko_utama";
const MAIN_STORE_NAME = "Toko Utama";
const ADMIN_EMAIL = "santopmkt6@gmail.com";
const MAX_ALLOWED_MEMBERS = 25;
const BATCH_CHUNK_SIZE = 400;
const EMAIL_REGEX = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const BASE64_REGEX = /^[A-Za-z0-9+/=]*$/;

function readOnlyPermissions() {
  return { create: false, edit: false, updateStatus: false, export: false };
}

// State Aplikasi
const state = {
  user: null,
  accessStatus: "loading", // "loading" | "authorized" | "denied" | "error"
  storeWorkspace: null,
  ownerEmail: ADMIN_EMAIL,
  isAdmin: false,
  allowedEmails: [],
  memberPermissions: {},
  permissions: readOnlyPermissions(),
  returns: [],
  history: [],
  loading: true,
  loadError: null,
  searchQuery: "",
  typeFilter: "ALL",
  statusFilter: "ALL",
  datePreset: "ALL",
  customStartIso: formatIsoDate(todayEpochDay() - 7),
  customEndIso: formatIsoDate(todayEpochDay()),
  editingId: null,
  activeDetailId: null,
  activeStatusId: null,
  activeDeleteId: null,
  formPhotoBase64: "",
  sqlDialect: "mysql",
  unsubStore: null,
  unsubReturns: null,
  unsubHistory: null
};

// Elemen DOM
const el = {
  authView: document.getElementById("auth-view"),
  appView: document.getElementById("app-view"),
  noAccessView: document.getElementById("no-access-view"),
  dashboardMain: document.getElementById("dashboard-main"),
  noAccessAdminEmail: document.getElementById("no-access-admin-email"),
  noAccessEmail: document.getElementById("no-access-email"),
  btnCopyUserEmail: document.getElementById("btn-copy-user-email"),
  btnRetryAccess: document.getElementById("btn-retry-access"),
  btnNoAccessSignOut: document.getElementById("btn-no-access-signout"),

  btnGoogleSignIn: document.getElementById("btn-google-signin"),
  btnGoogleSignInText: document.getElementById("btn-google-signin-text"),
  authError: document.getElementById("auth-error"),
  roleBadge: document.getElementById("role-badge"),
  storeNameLabel: document.getElementById("store-name-label"),
  btnQuickEditStore: document.getElementById("btn-quick-edit-store"),
  syncPill: document.getElementById("sync-pill"),
  syncPillText: document.getElementById("sync-pill-text"),
  userAvatar: document.getElementById("user-avatar"),
  userName: document.getElementById("user-name"),
  btnOpenTeam: document.getElementById("btn-open-team"),
  teamCountBadge: document.getElementById("team-count-badge"),
  btnSignOut: document.getElementById("btn-signout"),
  btnOpenCreate: document.getElementById("btn-open-create"),
  btnOpenExport: document.getElementById("btn-open-export"),

  kpiTotal: document.getElementById("kpi-total"),
  kpiTotalVal: document.getElementById("kpi-total-val"),
  kpiWaiting: document.getElementById("kpi-waiting"),
  kpiProcess: document.getElementById("kpi-process"),
  kpiCompleted: document.getElementById("kpi-completed"),
  kpiRejected: document.getElementById("kpi-rejected"),

  searchInput: document.getElementById("search-input"),
  statusFilter: document.getElementById("status-filter"),
  dateFilter: document.getElementById("date-filter"),
  customDateRow: document.getElementById("custom-date-row"),
  dateStart: document.getElementById("date-start"),
  dateEnd: document.getElementById("date-end"),
  resultSummary: document.getElementById("result-summary"),
  btnResetFilters: document.getElementById("btn-reset-filters"),

  stateBox: document.getElementById("state-box"),
  stateTitle: document.getElementById("state-title"),
  stateDesc: document.getElementById("state-desc"),
  stateActionBtn: document.getElementById("state-action-btn"),
  desktopTableCard: document.getElementById("desktop-table-card"),
  returnsTableBody: document.getElementById("returns-table-body"),
  returnsMobileList: document.getElementById("returns-mobile-list"),

  formModal: document.getElementById("form-modal"),
  formModalTitle: document.getElementById("form-modal-title"),
  returnForm: document.getElementById("return-form"),
  fReturnNumber: document.getElementById("f-return-number"),
  fRequestDate: document.getElementById("f-request-date"),
  fStaffName: document.getElementById("f-staff-name"),
  fReturnType: document.getElementById("f-return-type"),
  fPartnerLabel: document.getElementById("f-partner-label"),
  fPartnerName: document.getElementById("f-partner-name"),
  fItemName: document.getElementById("f-item-name"),
  fSku: document.getElementById("f-sku"),
  fQuantity: document.getElementById("f-quantity"),
  fUnit: document.getElementById("f-unit"),
  fUnitPrice: document.getElementById("f-unit-price"),
  fTotalPreview: document.getElementById("f-total-preview"),
  fReasonPreset: document.getElementById("f-reason-preset"),
  fReasonCustom: document.getElementById("f-reason-custom"),
  fStatus: document.getElementById("f-status"),
  fResolution: document.getElementById("f-resolution"),
  fFollowUp: document.getElementById("f-followup"),
  fNotes: document.getElementById("f-notes"),
  fPhoto: document.getElementById("f-photo"),
  fPhotoPreview: document.getElementById("f-photo-preview"),
  fPhotoClear: document.getElementById("f-photo-clear"),
  btnSaveReturn: document.getElementById("btn-save-return"),

  detailModal: document.getElementById("detail-modal"),
  detailModalTitle: document.getElementById("detail-modal-title"),
  detailStatusWrap: document.getElementById("detail-status-wrap"),
  detailModalBody: document.getElementById("detail-modal-body"),
  btnDetailPrint: document.getElementById("btn-detail-print"),
  btnDetailStatus: document.getElementById("btn-detail-status"),
  btnDetailEdit: document.getElementById("btn-detail-edit"),

  statusModal: document.getElementById("status-modal"),
  statusForm: document.getElementById("status-form"),
  sItemSubtitle: document.getElementById("s-item-subtitle"),
  sStatus: document.getElementById("s-status"),
  sResolution: document.getElementById("s-resolution"),
  sActor: document.getElementById("s-actor"),
  sFollowUp: document.getElementById("s-followup"),
  btnSaveStatus: document.getElementById("btn-save-status"),

  deleteModal: document.getElementById("delete-modal"),
  deleteModalDesc: document.getElementById("delete-modal-desc"),
  btnConfirmDelete: document.getElementById("btn-confirm-delete"),

  exportModal: document.getElementById("export-modal"),
  exportCountInfo: document.getElementById("export-count-info"),
  btnExportCsv: document.getElementById("btn-export-csv"),
  btnExportPdf: document.getElementById("btn-export-pdf"),
  btnExportSql: document.getElementById("btn-export-sql"),

  teamModal: document.getElementById("team-modal"),
  teamMemberCount: document.getElementById("team-member-count"),
  storeNameForm: document.getElementById("store-name-form"),
  storeNameInput: document.getElementById("store-name-input"),
  btnSaveStoreName: document.getElementById("btn-save-store-name"),
  teamAddForm: document.getElementById("team-add-form"),
  teamEmailInput: document.getElementById("team-email-input"),
  newPermCreate: document.getElementById("new-perm-create"),
  newPermEdit: document.getElementById("new-perm-edit"),
  newPermStatus: document.getElementById("new-perm-status"),
  newPermExport: document.getElementById("new-perm-export"),
  btnAddMember: document.getElementById("btn-add-member"),
  teamMemberList: document.getElementById("team-member-list"),

  toastContainer: document.getElementById("toast-container")
};

// Toast Helper
function showToast(message, variant = "info") {
  const node = document.createElement("div");
  node.className = `toast ${variant}`;
  node.textContent = message;
  el.toastContainer.appendChild(node);
  setTimeout(() => {
    node.remove();
  }, 3600);
}

// Network / Sync Indicator
function updateOnlineStatus() {
  if (navigator.onLine) {
    el.syncPill.classList.remove("offline");
    el.syncPillText.textContent = "Sinkron Real-Time";
  } else {
    el.syncPill.classList.add("offline");
    el.syncPillText.textContent = "Mode Offline";
  }
}
window.addEventListener("online", updateOnlineStatus);
window.addEventListener("offline", updateOnlineStatus);
updateOnlineStatus();

// Modal Helpers
function openModal(id) {
  document.getElementById(id)?.classList.remove("hidden");
}
function closeModal(id) {
  document.getElementById(id)?.classList.add("hidden");
}
document.querySelectorAll("[data-close-modal]").forEach((btn) => {
  btn.addEventListener("click", () => closeModal(btn.dataset.closeModal));
});
document.querySelectorAll(".modal-backdrop").forEach((backdrop) => {
  backdrop.addEventListener("click", (e) => {
    if (e.target === backdrop) closeModal(backdrop.id);
  });
});

// Sample Seed Data (6 data contoh minimarket, identik dengan Android ReturnPresets)
function createSampleReturns(userId, defaultStaffName, ownerEmail, allowedEmails) {
  const today = todayEpochDay();
  const staff = (defaultStaffName || "").trim().slice(0, 80) || "Kasir Toko";
  return [
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today)}-001`,
      requestDateEpochDay: today,
      staffName: staff,
      returnType: "SUPPLIER",
      partnerName: "PT Indomarco Adi Prima",
      itemName: "Indomie Goreng Spesial 85g",
      sku: "8998866200011",
      quantity: 3,
      unit: "dus",
      unitPrice: 114000,
      totalValue: 342000,
      reason: "Barang rusak / penyok",
      status: "WAITING",
      notes: "3 dus kardus bagian bawah penyok dan remuk saat bongkar muat.",
      photoBase64: "",
      resolutionType: "NONE",
      followUpNote: ""
    },
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today)}-002`,
      requestDateEpochDay: today,
      staffName: "Rina Kasir",
      returnType: "CUSTOMER",
      partnerName: "Ibu Dewi Lestari",
      itemName: "Susu UHT Ultra Milk Cokelat 1L",
      sku: "8998009010125",
      quantity: 2,
      unit: "pcs",
      unitPrice: 19500,
      totalValue: 39000,
      reason: "Kemasan bocor / segel terbuka",
      status: "COMPLETED",
      notes: "Pelanggan bawa struk asli, kemasan bocor di bagian tutup.",
      photoBase64: "",
      resolutionType: "EXCHANGE",
      followUpNote: "Ditukar 2 pcs baru di Kasir 1"
    },
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today - 1)}-001`,
      requestDateEpochDay: today - 1,
      staffName: "Andi Gudang",
      returnType: "SUPPLIER",
      partnerName: "PT Unilever Indonesia Tbk",
      itemName: "Lifebuoy Sabun Cair Total 10 Refill 400ml",
      sku: "8999999528416",
      quantity: 12,
      unit: "pack",
      unitPrice: 24500,
      totalValue: 294000,
      reason: "Salah kirim barang / varian",
      status: "SENT_TO_SUPPLIER",
      notes: "Pesan varian Lemon Fresh, terkirim Total 10.",
      photoBase64: "",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "SJ-RET/2026/12/019 - Dibawa sales Pak Hendra"
    },
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today - 2)}-001`,
      requestDateEpochDay: today - 2,
      staffName: "Andi Gudang",
      returnType: "SUPPLIER",
      partnerName: "PT Nippon Indosari Corpindo",
      itemName: "Sari Roti Tawar Kupas 200g",
      sku: "8992775210018",
      quantity: 15,
      unit: "pcs",
      unitPrice: 14500,
      totalValue: 217500,
      reason: "Mendekati / lewat tanggal kedaluwarsa",
      status: "PROCESSING",
      notes: "Tarik stok rak pagi hari H-1 kedaluwarsa.",
      photoBase64: "",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "Sedang verifikasi nota kredit gudang supplier"
    },
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today - 4)}-001`,
      requestDateEpochDay: today - 4,
      staffName: staff,
      returnType: "SUPPLIER",
      partnerName: "PT Sinar Sosro",
      itemName: "Teh Botol Sosro Kotak 250ml (Isi 24)",
      sku: "8996001301012",
      quantity: 2,
      unit: "karton",
      unitPrice: 78000,
      totalValue: 156000,
      reason: "Tidak laku sesuai perjanjian konsinyasi",
      status: "COMPLETED",
      notes: "Retur stok promo akhir bulan sesuai kesepakatan sales.",
      photoBase64: "",
      resolutionType: "CREDIT_NOTE",
      followUpNote: "NK-SSR-2026-4412 (Potong nota tagihan)"
    },
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnNumber: `RTR-${formatCompactDate(today - 6)}-001`,
      requestDateEpochDay: today - 6,
      staffName: "Rina Kasir",
      returnType: "CUSTOMER",
      partnerName: "Bpk. Agus Pratama",
      itemName: "Minyak Goreng Bimoli Pouch 2L",
      sku: "8992696401129",
      quantity: 1,
      unit: "pcs",
      unitPrice: 38500,
      totalValue: 38500,
      reason: "Barang rusak / penyok",
      status: "REJECTED",
      notes: "Pembelian tercatat lebih dari 14 hari lalu tanpa struk.",
      photoBase64: "",
      resolutionType: "NONE",
      followUpNote: "Ditolak: melewati batas waktu retur pelanggan 3 hari & kemasan sudah dibuka"
    }
  ];
}

function buildSampleHistoryEntries(userId, returnId, sample, ownerEmail, allowedEmails) {
  const initialEntry = {
    userId,
    ownerEmail,
    allowedEmails,
    returnId,
    returnNumber: sample.returnNumber,
    previousStatus: "NONE",
    newStatus: "WAITING",
    resolutionType: "NONE",
    followUpNote: "Pengajuan retur awal dicatat",
    changedBy: sample.staffName
  };
  if (sample.status === "WAITING") {
    return [initialEntry];
  }
  if (sample.status === "PROCESSING") {
    return [
      initialEntry,
      {
        userId,
        ownerEmail,
        allowedEmails,
        returnId,
        returnNumber: sample.returnNumber,
        previousStatus: "WAITING",
        newStatus: "SENT_TO_SUPPLIER",
        resolutionType: "NONE",
        followUpNote: "Barang dikirim ke gudang supplier",
        changedBy: sample.staffName
      },
      {
        userId,
        ownerEmail,
        allowedEmails,
        returnId,
        returnNumber: sample.returnNumber,
        previousStatus: "SENT_TO_SUPPLIER",
        newStatus: "PROCESSING",
        resolutionType: sample.resolutionType,
        followUpNote: sample.followUpNote,
        changedBy: sample.staffName
      }
    ];
  }
  return [
    initialEntry,
    {
      userId,
      ownerEmail,
      allowedEmails,
      returnId,
      returnNumber: sample.returnNumber,
      previousStatus: "WAITING",
      newStatus: sample.status,
      resolutionType: sample.resolutionType,
      followUpNote: sample.followUpNote,
      changedBy: sample.staffName
    }
  ];
}

function normalizeAllowedEmails(rawList, ownerEmail = ADMIN_EMAIL) {
  const cleanOwner = String(ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
  const cleaned = Array.from(
    new Set(
      (Array.isArray(rawList) ? rawList : [])
        .map((e) => String(e || "").trim().toLowerCase())
        .filter((e) => e.length > 0)
    )
  );
  if (!cleaned.includes(cleanOwner)) {
    cleaned.unshift(cleanOwner);
  }
  return cleaned.slice(0, MAX_ALLOWED_MEMBERS);
}

function fullPermissions() {
  return { create: true, edit: true, updateStatus: true, export: true };
}

function normalizePermissionsObj(raw) {
  if (!raw || typeof raw !== "object") return readOnlyPermissions();
  return {
    create: raw.create === true,
    edit: raw.edit === true,
    updateStatus: raw.updateStatus === true,
    export: raw.export === true
  };
}

function sanitizeMemberPermissionsMap(rawMap, allowedEmails, ownerEmail) {
  const allowedSet = new Set((allowedEmails || []).map((e) => String(e || "").trim().toLowerCase()));
  const cleanOwner = String(ownerEmail || ADMIN_EMAIL).trim().toLowerCase();
  const out = {};
  if (rawMap && typeof rawMap === "object") {
    Object.entries(rawMap).forEach(([emailKey, val]) => {
      const k = String(emailKey || "").trim().toLowerCase();
      if (allowedSet.has(k) && k !== cleanOwner) {
        out[k] = normalizePermissionsObj(val);
      }
    });
  }
  return out;
}

function getEffectiveMemberPermissions(storeData, emailLower) {
  const cleanEmail = String(emailLower || "").trim().toLowerCase();
  const cleanOwner = String(storeData?.ownerEmail || ADMIN_EMAIL).trim().toLowerCase();
  if (cleanEmail && cleanEmail === cleanOwner) return fullPermissions();
  const map = storeData?.memberPermissions;
  if (!map || typeof map !== "object" || !(cleanEmail in map)) {
    return readOnlyPermissions();
  }
  return normalizePermissionsObj(map[cleanEmail]);
}

function formatPermissionsSummary(perms) {
  const labels = [];
  if (perms.create) labels.push("Catat");
  if (perms.edit) labels.push("Edit");
  if (perms.updateStatus) labels.push("Ubah Status");
  if (perms.export) labels.push("Ekspor");
  if (labels.length === 4) return "Semua Tugas Staf";
  if (labels.length === 0) return "Lihat Saja";
  return labels.join(", ");
}

async function commitChunkedOps(ops) {
  for (let i = 0; i < ops.length; i += BATCH_CHUNK_SIZE) {
    const chunk = ops.slice(i, i + BATCH_CHUNK_SIZE);
    const batch = writeBatch(db);
    chunk.forEach((op) => {
      if (op.type === "set") batch.set(op.ref, op.data);
      else if (op.type === "update") batch.update(op.ref, op.data);
      else if (op.type === "delete") batch.delete(op.ref);
    });
    await batch.commit();
  }
}

function buildMigratedReturnPayload(uid, oldData, ownerEmail, allowedEmails) {
  const qty = Math.max(1, Math.min(1000000, Math.trunc(Number(oldData.quantity || 1))));
  const unitPrice = Math.max(0, Math.min(1000000000, Math.trunc(Number(oldData.unitPrice || 0))));
  const epochDay = Math.max(0, Math.min(100000, Math.trunc(Number(oldData.requestDateEpochDay || todayEpochDay()))));
  const validTypes = ["SUPPLIER", "CUSTOMER"];
  const validStatuses = ["WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validRes = ["NONE", "REFUND", "EXCHANGE", "CREDIT_NOTE"];

  const nowSec = Timestamp.now().seconds;
  const createdAt =
    oldData.createdAt && typeof oldData.createdAt.seconds === "number" && oldData.createdAt.seconds <= nowSec
      ? oldData.createdAt
      : serverTimestamp();

  return {
    userId: uid,
    ownerEmail,
    allowedEmails,
    returnNumber: String(oldData.returnNumber || "RTR-MIGRASI").trim().slice(0, 40) || "RTR-MIGRASI",
    requestDateEpochDay: epochDay,
    staffName: String(oldData.staffName || "Kasir Toko").trim().slice(0, 80) || "Kasir Toko",
    returnType: validTypes.includes(oldData.returnType) ? oldData.returnType : "SUPPLIER",
    partnerName: String(oldData.partnerName || "-").trim().slice(0, 120) || "-",
    itemName: String(oldData.itemName || "-").trim().slice(0, 150) || "-",
    sku: String(oldData.sku || "-").trim().slice(0, 60) || "-",
    quantity: qty,
    unit: String(oldData.unit || "pcs").trim().slice(0, 30) || "pcs",
    unitPrice,
    totalValue: Math.min(100000000000, qty * unitPrice),
    reason: String(oldData.reason || "Retur barang").trim().slice(0, 200) || "Retur barang",
    status: validStatuses.includes(oldData.status) ? oldData.status : "WAITING",
    notes: String(oldData.notes || "").trim().slice(0, 1000),
    photoBase64: String(oldData.photoBase64 || "").slice(0, 250000),
    resolutionType: validRes.includes(oldData.resolutionType) ? oldData.resolutionType : "NONE",
    followUpNote: String(oldData.followUpNote || "").trim().slice(0, 500),
    createdAt,
    updatedAt: serverTimestamp()
  };
}

function buildMigratedHistoryPayload(uid, oldData, ownerEmail, allowedEmails) {
  const validPrev = ["NONE", "WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validNew = ["WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validRes = ["NONE", "REFUND", "EXCHANGE", "CREDIT_NOTE"];
  const nowSec = Timestamp.now().seconds;
  const changedAt =
    oldData.changedAt && typeof oldData.changedAt.seconds === "number" && oldData.changedAt.seconds <= nowSec
      ? oldData.changedAt
      : serverTimestamp();

  return {
    userId: uid,
    ownerEmail,
    allowedEmails,
    returnId: String(oldData.returnId || ""),
    returnNumber: String(oldData.returnNumber || "RTR-MIGRASI").trim().slice(0, 40) || "RTR-MIGRASI",
    previousStatus: validPrev.includes(oldData.previousStatus) ? oldData.previousStatus : "NONE",
    newStatus: validNew.includes(oldData.newStatus) ? oldData.newStatus : "WAITING",
    resolutionType: validRes.includes(oldData.resolutionType) ? oldData.resolutionType : "NONE",
    followUpNote: String(oldData.followUpNote || "").trim().slice(0, 500),
    changedBy: String(oldData.changedBy || "Kasir Toko").trim().slice(0, 80) || "Kasir Toko",
    changedAt
  };
}

async function ensureMainStoreAndMigrateIfNeeded(user) {
  const uid = user.uid;
  const emailLower = String(user.email || "").trim().toLowerCase();
  const hasGoogleProvider = Array.isArray(user.providerData)
    && user.providerData.some((p) => p?.providerId === "google.com");
  if (!emailLower || user.emailVerified === false || !hasGoogleProvider) {
    return { status: "denied", userEmail: emailLower, adminEmail: ADMIN_EMAIL };
  }

  const isBootstrappedAdmin = emailLower === ADMIN_EMAIL;
  const storeRef = doc(db, "stores", MAIN_STORE_ID);
  const storeReturnsCol = collection(db, "stores", MAIN_STORE_ID, "returns");
  const storeHistoryCol = collection(db, "stores", MAIN_STORE_ID, "return_history");

  let snap;
  try {
    snap = await getDoc(storeRef);
  } catch (err) {
    if (err?.code === "permission-denied") {
      return { status: "denied", userEmail: emailLower, adminEmail: ADMIN_EMAIL };
    }
    throw err;
  }

  if (!snap.exists()) {
    if (!isBootstrappedAdmin) {
      return { status: "denied", userEmail: emailLower, adminEmail: ADMIN_EMAIL };
    }
    const initialMembers = [ADMIN_EMAIL];
    await setDoc(storeRef, {
      storeId: MAIN_STORE_ID,
      storeName: MAIN_STORE_NAME,
      ownerUid: uid,
      ownerEmail: ADMIN_EMAIL,
      allowedEmails: initialMembers,
      memberPermissions: {},
      migratedLegacyReturns: false,
      seededSampleData: false,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
    snap = await getDoc(storeRef);
  }

  let workspace = snap.data() || {
    storeId: MAIN_STORE_ID,
    storeName: MAIN_STORE_NAME,
    ownerUid: uid,
    ownerEmail: ADMIN_EMAIL,
    allowedEmails: [ADMIN_EMAIL],
    memberPermissions: {},
    migratedLegacyReturns: false,
    seededSampleData: false
  };

  const activeOwnerEmail = String(workspace.ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
  const normalizedAllowed = normalizeAllowedEmails(workspace.allowedEmails, activeOwnerEmail);
  const sanitizedPerms = sanitizeMemberPermissionsMap(
    workspace.memberPermissions,
    normalizedAllowed,
    activeOwnerEmail
  );
  const isAdmin = emailLower === activeOwnerEmail;

  if (!isAdmin && !normalizedAllowed.includes(emailLower)) {
    return { status: "denied", userEmail: emailLower, adminEmail: activeOwnerEmail };
  }

  if (!isAdmin) {
    return {
      status: "authorized",
      isAdmin: false,
      ownerEmail: activeOwnerEmail,
      store: {
        ...workspace,
        ownerEmail: activeOwnerEmail,
        allowedEmails: normalizedAllowed,
        memberPermissions: sanitizedPerms
      },
      allowedEmails: normalizedAllowed,
      memberPermissions: sanitizedPerms,
      permissions: getEffectiveMemberPermissions(workspace, emailLower)
    };
  }

  // Active Admin: claim ownerUid if ownership was transferred to this account
  if (workspace.ownerUid !== uid) {
    await updateDoc(storeRef, {
      ownerUid: uid,
      updatedAt: serverTimestamp()
    });
    workspace = { ...workspace, ownerUid: uid };
  }

  const safeDisplayName = (user.displayName || "").trim().slice(0, 100);
  if (workspace.migratedLegacyReturns !== true) {
    const existingStoreReturns = await getDocs(
      query(storeReturnsCol, where("allowedEmails", "array-contains", activeOwnerEmail), limit(1))
    );
    const legacyReturnsSnap = await getDocs(collection(db, "users", uid, "returns"));
    const legacyHistorySnap = await getDocs(collection(db, "users", uid, "return_history"));

    if (!legacyReturnsSnap.empty && existingStoreReturns.empty) {
      const ops = [];
      let migratedCount = 0;
      legacyReturnsSnap.forEach((oldDoc) => {
        const d = oldDoc.data();
        if (d && d.returnNumber) {
          ops.push({
            type: "set",
            ref: doc(storeReturnsCol, oldDoc.id),
            data: buildMigratedReturnPayload(uid, d, activeOwnerEmail, normalizedAllowed)
          });
          migratedCount++;
        }
      });
      legacyHistorySnap.forEach((oldHistDoc) => {
        const d = oldHistDoc.data();
        if (d && d.returnId) {
          ops.push({
            type: "set",
            ref: doc(storeHistoryCol, oldHistDoc.id),
            data: buildMigratedHistoryPayload(uid, d, activeOwnerEmail, normalizedAllowed)
          });
        }
      });
      await commitChunkedOps(ops);
      if (migratedCount > 0) {
        showToast(`${migratedCount} data retur lama disalin ke Toko Utama.`, "success");
      }
    } else if (existingStoreReturns.empty && workspace.seededSampleData !== true) {
      const ops = [];
      const samples = createSampleReturns(uid, safeDisplayName, activeOwnerEmail, normalizedAllowed);
      samples.forEach((sample) => {
        const docRef = doc(storeReturnsCol);
        ops.push({
          type: "set",
          ref: docRef,
          data: {
            ...sample,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp()
          }
        });
        buildSampleHistoryEntries(uid, docRef.id, sample, activeOwnerEmail, normalizedAllowed).forEach((hist) => {
          ops.push({
            type: "set",
            ref: doc(storeHistoryCol),
            data: {
              ...hist,
              changedAt: serverTimestamp()
            }
          });
        });
      });
      await commitChunkedOps(ops);
      showToast("6 contoh data retur minimarket siap digunakan di Toko Utama.", "success");
    }

    await updateDoc(storeRef, {
      allowedEmails: normalizedAllowed,
      migratedLegacyReturns: true,
      seededSampleData: true,
      updatedAt: serverTimestamp()
    });
    workspace = {
      ...workspace,
      ownerEmail: activeOwnerEmail,
      allowedEmails: normalizedAllowed,
      memberPermissions: sanitizedPerms,
      migratedLegacyReturns: true,
      seededSampleData: true
    };
  }

  return {
    status: "authorized",
    isAdmin: true,
    ownerEmail: activeOwnerEmail,
    store: {
      ...workspace,
      ownerEmail: activeOwnerEmail,
      allowedEmails: normalizedAllowed,
      memberPermissions: sanitizedPerms
    },
    allowedEmails: normalizedAllowed,
    memberPermissions: sanitizedPerms,
    permissions: fullPermissions()
  };
}

// Auth Handling
getRedirectResult(auth).catch((err) => {
  if (err?.code) {
    renderAuthError(err);
  }
});

el.btnGoogleSignIn.addEventListener("click", async () => {
  el.authError.classList.add("hidden");
  el.btnGoogleSignIn.disabled = true;
  el.btnGoogleSignInText.textContent = "Menghubungkan ke Google...";
  try {
    await signInWithPopup(auth, googleProvider);
  } catch (err) {
    if (err.code === "auth/popup-blocked" || err.code === "auth/operation-not-supported-in-this-environment") {
      await signInWithRedirect(auth, googleProvider);
      return;
    }
    renderAuthError(err);
  } finally {
    el.btnGoogleSignIn.disabled = false;
    el.btnGoogleSignInText.textContent = "Masuk dengan Google";
  }
});

async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Lanjut ke fallback textarea
    }
  }
  const ta = document.createElement("textarea");
  ta.value = text;
  ta.setAttribute("readonly", "");
  ta.style.position = "fixed";
  ta.style.opacity = "0";
  document.body.appendChild(ta);
  ta.select();
  let ok = false;
  try {
    ok = document.execCommand("copy");
  } catch {
    ok = false;
  }
  document.body.removeChild(ta);
  return ok;
}

function renderAuthError(err) {
  el.authError.classList.remove("hidden");
  if (err?.code === "auth/unauthorized-domain") {
    const host = window.location.hostname || window.location.host || "returmart.vercel.app";
    const projectId = FIREBASE_CONFIG.projectId || "";
    const consoleUrl = `https://console.firebase.google.com/project/${encodeURIComponent(projectId)}/authentication/settings`;
    const hostingUrl = `https://${projectId}.web.app`;

    el.authError.innerHTML = `
      <div class="auth-error-title">Domain belum diizinkan oleh Firebase Authentication</div>
      <div class="domain-copy-row">
        <span class="domain-copy-value">${escapeHtml(host)}</span>
        <button id="btn-copy-domain" type="button" class="btn-copy-domain">Salin Domain</button>
      </div>
      <ol class="auth-error-steps">
        <li>Di Firebase Console, buka menu kiri <strong>Build &rarr; Authentication</strong>, lalu tab <strong>Settings</strong> (di HP ketuk ikon menu di atas jika tersembunyi).</li>
        <li>Pilih submenu <strong>Authorized domains</strong>, ketuk <strong>Add domain</strong>, tempel <code>${escapeHtml(host)}</code>, lalu simpan.</li>
        <li>Atau deploy ke Firebase Hosting agar Login Google otomatis aktif di <code>${escapeHtml(projectId)}.web.app</code>.</li>
      </ol>
      <a class="auth-console-link" href="${escapeHtml(consoleUrl)}" target="_blank" rel="noopener noreferrer">
        Buka Pengaturan Firebase (${escapeHtml(projectId)})
      </a>
      <a class="auth-hosting-link" href="${escapeHtml(hostingUrl)}" target="_blank" rel="noopener noreferrer">
        Buka Versi Firebase Hosting (${escapeHtml(projectId)}.web.app)
      </a>
    `;

    const copyBtn = document.getElementById("btn-copy-domain");
    if (copyBtn) {
      copyBtn.addEventListener("click", async () => {
        const copied = await copyTextSafe(host);
        if (copied) {
          copyBtn.textContent = "Tersalin ✓";
          showToast(`Domain ${host} berhasil disalin.`, "success");
          setTimeout(() => {
            if (copyBtn.isConnected) copyBtn.textContent = "Salin Domain";
          }, 2200);
        } else {
          showToast("Silakan salin nama domain secara manual.", "error");
        }
      });
    }
    return;
  }

  el.authError.textContent = mapAuthError(err);
}

function mapAuthError(err) {
  if (err?.code === "auth/popup-closed-by-user") {
    return "Jendela masuk Google ditutup sebelum selesai.";
  }
  return err?.message || "Gagal masuk dengan akun Google.";
}

function clearSensitiveWorkspaceState() {
  state.accessStatus = "loading";
  state.storeWorkspace = null;
  state.ownerEmail = ADMIN_EMAIL;
  state.isAdmin = false;
  state.allowedEmails = [];
  state.memberPermissions = {};
  state.permissions = readOnlyPermissions();
  state.returns = [];
  state.history = [];
  state.loading = false;
  state.loadError = null;
  state.editingId = null;
  state.activeDetailId = null;
  state.activeStatusId = null;
  state.activeDeleteId = null;
  state.formPhotoBase64 = "";

  el.returnsTableBody.innerHTML = "";
  el.returnsMobileList.innerHTML = "";
  el.teamMemberList.innerHTML = "";
  el.detailModalBody.innerHTML = "";
  el.userAvatar.textContent = "";
  el.userName.textContent = "";
  ["form-modal", "detail-modal", "status-modal", "delete-modal", "export-modal", "team-modal"].forEach(closeModal);
}

async function handleSignOut() {
  stopListeners();
  clearSensitiveWorkspaceState();
  await signOut(auth);
  showToast("Berhasil keluar dari akun Google.");
}

el.btnSignOut.addEventListener("click", handleSignOut);
el.btnNoAccessSignOut.addEventListener("click", handleSignOut);

el.btnCopyUserEmail.addEventListener("click", async () => {
  const email = (state.user?.email || "").trim().toLowerCase();
  if (!email) return;
  const ok = await copyTextSafe(email);
  if (ok) {
    el.btnCopyUserEmail.textContent = "Tersalin ✓";
    showToast(`Email ${email} berhasil disalin.`, "success");
    setTimeout(() => {
      if (el.btnCopyUserEmail.isConnected) el.btnCopyUserEmail.textContent = "Salin Email";
    }, 2200);
  }
});

el.btnRetryAccess.addEventListener("click", () => {
  if (state.user) initializeSessionWorkspace(state.user);
});

function stopListeners() {
  if (typeof state.unsubStore === "function") {
    state.unsubStore();
    state.unsubStore = null;
  }
  if (typeof state.unsubReturns === "function") {
    state.unsubReturns();
    state.unsubReturns = null;
  }
  if (typeof state.unsubHistory === "function") {
    state.unsubHistory();
    state.unsubHistory = null;
  }
}

function updateHeaderRoleUi() {
  const authorized = state.accessStatus === "authorized";
  const canCreate = authorized && (state.isAdmin || state.permissions.create);
  const canExport = authorized && (state.isAdmin || state.permissions.export);

  el.storeNameLabel.textContent = state.storeWorkspace?.storeName || MAIN_STORE_NAME;
  el.btnQuickEditStore.classList.toggle("hidden", !(authorized && state.isAdmin));
  el.btnOpenExport.classList.toggle("hidden", !canExport);
  el.btnOpenCreate.classList.toggle("hidden", !canCreate);
  el.btnOpenTeam.classList.toggle("hidden", !(authorized && state.isAdmin));
  el.roleBadge.classList.toggle("hidden", !authorized);

  if (authorized) {
    el.roleBadge.textContent = state.isAdmin ? "Admin Toko" : "Staf Kasir";
    el.roleBadge.classList.toggle("staff", !state.isAdmin);
    el.teamCountBadge.textContent = String(state.allowedEmails.length || 1);
  }

  if (el.noAccessAdminEmail) {
    el.noAccessAdminEmail.textContent = state.ownerEmail || ADMIN_EMAIL;
  }
  el.noAccessView.classList.toggle("hidden", state.accessStatus !== "denied");
  el.dashboardMain.classList.toggle("hidden", state.accessStatus === "denied");
}

async function initializeSessionWorkspace(user) {
  stopListeners();
  const emailLower = String(user.email || "").trim().toLowerCase();
  state.accessStatus = "loading";
  state.loading = true;
  state.loadError = null;
  state.returns = [];
  state.history = [];
  state.storeWorkspace = null;
  state.ownerEmail = ADMIN_EMAIL;
  state.isAdmin = false;
  state.allowedEmails = [];
  state.memberPermissions = {};
  state.permissions = readOnlyPermissions();
  el.noAccessEmail.textContent = emailLower || "(Email tidak tersedia)";
  updateHeaderRoleUi();
  renderDashboard();

  try {
    const res = await ensureMainStoreAndMigrateIfNeeded(user);
    if (res.status === "denied") {
      state.accessStatus = "denied";
      state.ownerEmail = res.adminEmail || ADMIN_EMAIL;
      state.loading = false;
      updateHeaderRoleUi();
      return;
    }

    state.accessStatus = "authorized";
    state.ownerEmail = res.ownerEmail || ADMIN_EMAIL;
    state.isAdmin = res.isAdmin;
    state.storeWorkspace = res.store;
    state.allowedEmails = res.allowedEmails;
    state.memberPermissions = res.memberPermissions || {};
    state.permissions = res.permissions || readOnlyPermissions();
    updateHeaderRoleUi();
    startFirestoreListeners(emailLower);
  } catch (err) {
    state.accessStatus = "error";
    state.loading = false;
    state.loadError = err?.message || "Gagal menginisialisasi ruang kerja toko.";
    updateHeaderRoleUi();
    renderDashboard();
  }
}

onAuthStateChanged(auth, async (user) => {
  stopListeners();
  state.user = user;

  if (!user) {
    clearSensitiveWorkspaceState();
    el.appView.classList.add("hidden");
    el.authView.classList.remove("hidden");
    return;
  }

  state.returns = [];
  state.history = [];
  el.authView.classList.add("hidden");
  el.appView.classList.remove("hidden");

  const displayName = user.displayName || user.email || "Kasir Toko";
  el.userName.textContent = displayName;
  el.userAvatar.textContent = "";
  const photoUrl = typeof user.photoURL === "string" ? user.photoURL.trim() : "";
  if (photoUrl.startsWith("https://")) {
    const img = document.createElement("img");
    img.src = photoUrl;
    img.alt = "Avatar";
    el.userAvatar.appendChild(img);
  } else {
    el.userAvatar.textContent = displayName.charAt(0).toUpperCase();
  }

  await initializeSessionWorkspace(user);
});

function startFirestoreListeners(emailLower) {
  const storeRef = doc(db, "stores", MAIN_STORE_ID);
  const returnsQuery = query(
    collection(db, "stores", MAIN_STORE_ID, "returns"),
    where("allowedEmails", "array-contains", emailLower)
  );
  const historyQuery = query(
    collection(db, "stores", MAIN_STORE_ID, "return_history"),
    where("allowedEmails", "array-contains", emailLower)
  );

  state.unsubStore = onSnapshot(
    storeRef,
    (snapshot) => {
      if (!snapshot.exists()) {
        if (!state.isAdmin) {
          stopListeners();
          state.accessStatus = "denied";
          updateHeaderRoleUi();
        }
        return;
      }
      const data = snapshot.data() || {};
      const activeOwnerEmail = String(data.ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
      const allowed = normalizeAllowedEmails(data.allowedEmails, activeOwnerEmail);
      const isAdmin = emailLower === activeOwnerEmail;
      state.storeWorkspace = data;
      state.ownerEmail = activeOwnerEmail;
      state.isAdmin = isAdmin;
      state.allowedEmails = allowed;
      state.memberPermissions = sanitizeMemberPermissionsMap(
        data.memberPermissions,
        allowed,
        activeOwnerEmail
      );
      state.permissions = isAdmin
        ? fullPermissions()
        : getEffectiveMemberPermissions(data, emailLower);

      if (!isAdmin && !allowed.includes(emailLower)) {
        stopListeners();
        state.accessStatus = "denied";
        closeModal("team-modal");
        updateHeaderRoleUi();
        return;
      }

      if (!isAdmin && !el.teamModal.classList.contains("hidden")) {
        closeModal("team-modal");
      }

      updateHeaderRoleUi();
      renderDashboard();
      if (!el.detailModal.classList.contains("hidden") && state.activeDetailId) {
        const item = state.returns.find((r) => r.id === state.activeDetailId);
        if (item) renderDetailModalContent(item);
      }
      if (!el.teamModal.classList.contains("hidden") && state.isAdmin) {
        renderTeamMembersModal();
      }
    },
    (err) => {
      if (err?.code === "permission-denied" && !state.isAdmin) {
        stopListeners();
        state.accessStatus = "denied";
        closeModal("team-modal");
        updateHeaderRoleUi();
      }
    }
  );

  state.unsubReturns = onSnapshot(
    returnsQuery,
    (snapshot) => {
      state.returns = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => {
          const dateDiff = Number(b.requestDateEpochDay || 0) - Number(a.requestDateEpochDay || 0);
          if (dateDiff !== 0) return dateDiff;
          return String(b.returnNumber || "").localeCompare(String(a.returnNumber || ""));
        });
      state.loading = false;
      state.loadError = null;
      renderDashboard();
    },
    (error) => {
      state.loading = false;
      state.loadError = error?.message || "Gagal memuat data retur Toko Utama.";
      renderDashboard();
    }
  );

  state.unsubHistory = onSnapshot(
    historyQuery,
    (snapshot) => {
      state.history = snapshot.docs
        .map((d) => ({ id: d.id, ...d.data() }))
        .sort((a, b) => (b.changedAt?.seconds || 0) - (a.changedAt?.seconds || 0));
      if (!el.detailModal.classList.contains("hidden") && state.activeDetailId) {
        const item = state.returns.find((r) => r.id === state.activeDetailId);
        if (item) renderDetailModalContent(item);
      }
    },
    (error) => {
      console.warn("History listener warning:", error);
    }
  );
}

// Filtering & Metrics
function getFilteredReturns() {
  const qText = state.searchQuery.trim().toLowerCase();
  const today = todayEpochDay();

  return state.returns.filter((item) => {
    if (state.typeFilter !== "ALL" && item.returnType !== state.typeFilter) return false;
    if (state.statusFilter !== "ALL" && item.status !== state.statusFilter) return false;

    const d = Number(item.requestDateEpochDay || 0);
    if (state.datePreset === "TODAY" && d !== today) return false;
    if (state.datePreset === "LAST_7_DAYS" && (d < today - 6 || d > today)) return false;
    if (state.datePreset === "LAST_30_DAYS" && (d < today - 29 || d > today)) return false;
    if (state.datePreset === "CUSTOM") {
      const startDay = parseIsoDateToEpochDay(state.customStartIso);
      const endDay = parseIsoDateToEpochDay(state.customEndIso);
      const minD = Math.min(startDay, endDay);
      const maxD = Math.max(startDay, endDay);
      if (d < minD || d > maxD) return false;
    }

    if (qText) {
      const hay = [
        item.returnNumber,
        item.itemName,
        item.sku,
        item.partnerName,
        item.staffName,
        item.reason
      ].join(" ").toLowerCase();
      if (!hay.includes(qText)) return false;
    }

    return true;
  });
}

function getFilterSummaryText() {
  const parts = [];
  if (state.typeFilter !== "ALL") parts.push(RETURN_TYPE_LABELS[state.typeFilter]?.full || state.typeFilter);
  if (state.statusFilter !== "ALL") parts.push(STATUS_LABELS[state.statusFilter] || state.statusFilter);
  if (state.datePreset !== "ALL") {
    const map = {
      TODAY: "Hari Ini",
      LAST_7_DAYS: "7 Hari Terakhir",
      LAST_30_DAYS: "30 Hari Terakhir",
      CUSTOM: `${state.customStartIso} s/d ${state.customEndIso}`
    };
    parts.push(map[state.datePreset] || state.datePreset);
  }
  if (state.searchQuery.trim()) parts.push(`Cari: "${state.searchQuery.trim()}"`);
  return parts.length > 0 ? parts.join(" • ") : "Semua Data Retur";
}

function renderDashboard() {
  const items = state.returns;
  const filtered = getFilteredReturns();

  // KPIs reflect overall store pipeline
  const totalVal = items.reduce((acc, i) => acc + Number(i.totalValue || 0), 0);
  el.kpiTotal.textContent = String(items.length);
  el.kpiTotalVal.textContent = formatRupiah(totalVal);
  el.kpiWaiting.textContent = String(items.filter((i) => i.status === "WAITING").length);
  el.kpiProcess.textContent = String(
    items.filter((i) => i.status === "SENT_TO_SUPPLIER" || i.status === "PROCESSING").length
  );
  el.kpiCompleted.textContent = String(items.filter((i) => i.status === "COMPLETED").length);
  el.kpiRejected.textContent = String(items.filter((i) => i.status === "REJECTED").length);

  const hasActiveFilters =
    state.searchQuery.trim() !== "" ||
    state.typeFilter !== "ALL" ||
    state.statusFilter !== "ALL" ||
    state.datePreset !== "ALL";
  el.btnResetFilters.classList.toggle("hidden", !hasActiveFilters);

  const filteredVal = filtered.reduce((acc, i) => acc + Number(i.totalValue || 0), 0);
  el.resultSummary.textContent = `Menampilkan ${filtered.length} dari ${items.length} retur (${formatRupiah(filteredVal)})`;

  if (state.loading) {
    el.stateBox.classList.remove("hidden");
    el.stateTitle.textContent = "Menghubungkan ke Cloud Firestore...";
    el.stateDesc.textContent = "Sedang menyinkronkan data retur toko Anda.";
    el.stateActionBtn.classList.add("hidden");
    el.desktopTableCard.classList.add("hidden");
    el.returnsMobileList.classList.add("hidden");
    return;
  }

  if (state.loadError) {
    el.stateBox.classList.remove("hidden");
    el.stateTitle.textContent = "Gagal Memuat Data";
    el.stateDesc.textContent = state.loadError;
    el.stateActionBtn.textContent = "Coba Lagi";
    el.stateActionBtn.classList.remove("hidden");
    el.desktopTableCard.classList.add("hidden");
    el.returnsMobileList.classList.add("hidden");
    return;
  }

  if (filtered.length === 0) {
    el.stateBox.classList.remove("hidden");
    el.stateTitle.textContent = items.length === 0 ? "Belum Ada Data Retur" : "Tidak Ada Data yang Cocok";
    el.stateDesc.textContent = items.length === 0
      ? "Klik tombol '+ Catat Retur' untuk membuat pengajuan retur pertama."
      : "Coba ubah kata kunci pencarian atau reset filter yang sedang aktif.";
    el.stateActionBtn.classList.add("hidden");
    el.desktopTableCard.classList.add("hidden");
    el.returnsMobileList.classList.add("hidden");
    return;
  }

  el.stateBox.classList.add("hidden");
  el.desktopTableCard.classList.remove("hidden");
  el.returnsMobileList.classList.remove("hidden");

  renderDesktopTable(filtered);
  renderMobileCards(filtered);
}

function renderStatusBadgeHtml(status) {
  const label = STATUS_LABELS[status] || status;
  return `<span class="badge badge-${escapeHtml(status)}">${escapeHtml(label)}</span>`;
}

function renderDesktopTable(filtered) {
  const canEdit = state.isAdmin || state.permissions.edit;
  const canUpdateStatus = state.isAdmin || state.permissions.updateStatus;
  const canDelete = state.isAdmin;

  el.returnsTableBody.innerHTML = filtered.map((item) => {
    const typeInfo = RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER;
    const statusBtn = canUpdateStatus
      ? `<button type="button" class="icon-btn" title="Ubah Status Cepat" data-action="status" data-id="${escapeHtml(item.id)}">↻</button>`
      : "";
    const editBtn = canEdit
      ? `<button type="button" class="icon-btn" title="Edit Data Retur" data-action="edit" data-id="${escapeHtml(item.id)}">✎</button>`
      : "";
    const deleteBtn = canDelete
      ? `<button type="button" class="icon-btn danger" title="Hapus Data" data-action="delete" data-id="${escapeHtml(item.id)}">🗑</button>`
      : "";
    return `
      <tr>
        <td>
          <div class="cell-main mono">${escapeHtml(item.returnNumber)}</div>
          <div class="cell-sub">${escapeHtml(formatDisplayDate(item.requestDateEpochDay))} &bull; ${escapeHtml(item.staffName)}</div>
        </td>
        <td>
          <div class="cell-main">${escapeHtml(item.itemName)}</div>
          <div class="cell-sub mono">SKU: ${escapeHtml(item.sku)} &bull; ${escapeHtml(item.reason)}</div>
        </td>
        <td>
          <span class="type-pill ${escapeHtml(item.returnType)}">${escapeHtml(typeInfo.short)}</span>
          <div class="cell-sub">${escapeHtml(item.partnerName)}</div>
        </td>
        <td>
          <div class="cell-main">${item.quantity} ${escapeHtml(item.unit)}</div>
          <div class="cell-sub mono">${escapeHtml(formatRupiah(item.totalValue))}</div>
        </td>
        <td>
          ${renderStatusBadgeHtml(item.status)}
          <div class="cell-sub">${escapeHtml(item.followUpNote || "-")}</div>
        </td>
        <td>
          <div class="row-actions">
            <button type="button" class="icon-btn" title="Lihat Detail & Riwayat" data-action="detail" data-id="${escapeHtml(item.id)}">👁</button>
            ${statusBtn}
            ${editBtn}
            ${deleteBtn}
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function renderMobileCards(filtered) {
  const canEdit = state.isAdmin || state.permissions.edit;
  const canUpdateStatus = state.isAdmin || state.permissions.updateStatus;
  const canDelete = state.isAdmin;

  el.returnsMobileList.innerHTML = filtered.map((item) => {
    const typeInfo = RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER;
    const statusBtn = canUpdateStatus
      ? `<button type="button" class="btn btn-outline" style="min-height:36px;padding:6px 10px;" data-action="status" data-id="${escapeHtml(item.id)}">Status</button>`
      : "";
    const editBtn = canEdit
      ? `<button type="button" class="icon-btn" data-action="edit" data-id="${escapeHtml(item.id)}" aria-label="Edit">✎</button>`
      : "";
    const deleteBtn = canDelete
      ? `<button type="button" class="icon-btn danger" data-action="delete" data-id="${escapeHtml(item.id)}" aria-label="Hapus">🗑</button>`
      : "";
    return `
      <article class="return-card">
        <div class="return-card-head">
          <div>
            <div class="cell-main mono">${escapeHtml(item.returnNumber)}</div>
            <div class="cell-sub">${escapeHtml(formatDisplayDate(item.requestDateEpochDay))}</div>
          </div>
          ${renderStatusBadgeHtml(item.status)}
        </div>
        <div>
          <div class="cell-main">${escapeHtml(item.itemName)}</div>
          <div class="cell-sub">
            <span class="type-pill ${escapeHtml(item.returnType)}">${escapeHtml(typeInfo.short)}</span>
            &nbsp;${escapeHtml(item.partnerName)} &bull; <span class="mono">${escapeHtml(item.sku)}</span>
          </div>
        </div>
        <div class="return-card-meta">
          <div>
            <strong>${item.quantity} ${escapeHtml(item.unit)}</strong> &bull;
            <span class="mono">${escapeHtml(formatRupiah(item.totalValue))}</span>
          </div>
          <div class="row-actions">
            <button type="button" class="btn btn-outline" style="min-height:36px;padding:6px 10px;" data-action="detail" data-id="${escapeHtml(item.id)}">Detail</button>
            ${statusBtn}
            ${editBtn}
            ${deleteBtn}
          </div>
        </div>
      </article>
    `;
  }).join("");
}

// Delegated Action Clicks on Table & Mobile Cards
function handleListActionClick(e) {
  const btn = e.target.closest("[data-action]");
  if (!btn) return;
  const id = btn.dataset.id;
  const action = btn.dataset.action;
  const item = state.returns.find((r) => r.id === id);
  if (!item) return;

  if (action === "detail") openDetailModal(item);
  if (action === "status") openStatusModal(item);
  if (action === "edit") openEditModal(item);
  if (action === "delete") openDeleteModal(item);
}
el.returnsTableBody.addEventListener("click", handleListActionClick);
el.returnsMobileList.addEventListener("click", handleListActionClick);

// Filter Listeners
el.searchInput.addEventListener("input", (e) => {
  state.searchQuery = e.target.value;
  renderDashboard();
});

document.querySelectorAll("[data-type-filter]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-type-filter]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.typeFilter = btn.dataset.typeFilter;
    renderDashboard();
  });
});

el.statusFilter.addEventListener("change", (e) => {
  state.statusFilter = e.target.value;
  renderDashboard();
});

el.dateFilter.addEventListener("change", (e) => {
  state.datePreset = e.target.value;
  el.customDateRow.classList.toggle("hidden", state.datePreset !== "CUSTOM");
  el.dateStart.value = state.customStartIso;
  el.dateEnd.value = state.customEndIso;
  renderDashboard();
});

el.dateStart.addEventListener("change", (e) => {
  state.customStartIso = e.target.value || formatIsoDate(todayEpochDay());
  renderDashboard();
});
el.dateEnd.addEventListener("change", (e) => {
  state.customEndIso = e.target.value || formatIsoDate(todayEpochDay());
  renderDashboard();
});

el.btnResetFilters.addEventListener("click", () => {
  state.searchQuery = "";
  state.typeFilter = "ALL";
  state.statusFilter = "ALL";
  state.datePreset = "ALL";
  el.searchInput.value = "";
  el.statusFilter.value = "ALL";
  el.dateFilter.value = "ALL";
  el.customDateRow.classList.add("hidden");
  document.querySelectorAll("[data-type-filter]").forEach((b) => {
    b.classList.toggle("active", b.dataset.typeFilter === "ALL");
  });
  renderDashboard();
});

el.stateActionBtn.addEventListener("click", () => {
  if (state.user) {
    initializeSessionWorkspace(state.user);
  }
});

// Return Number Generator
function generateNextReturnNumber(epochDay) {
  const prefix = `RTR-${formatCompactDate(epochDay)}-`;
  let maxSeq = 0;
  state.returns.forEach((item) => {
    if (String(item.returnNumber || "").startsWith(prefix)) {
      const seq = Number.parseInt(item.returnNumber.slice(prefix.length), 10);
      if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
    }
  });
  return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
}

// Create / Edit Form Logic
function updatePartnerFieldLabel() {
  const isCustomer = el.fReturnType.value === "CUSTOMER";
  el.fPartnerLabel.textContent = isCustomer ? "Nama Pelanggan *" : "Nama Supplier *";
  el.fPartnerName.placeholder = isCustomer
    ? "Contoh: Ibu Dewi Lestari"
    : "Contoh: PT Indomarco Adi Prima";
}
el.fReturnType.addEventListener("change", updatePartnerFieldLabel);

function updateTotalPreview() {
  const qty = Math.max(0, Math.trunc(Number(el.fQuantity.value || 0)));
  const price = Math.max(0, Math.trunc(Number(el.fUnitPrice.value || 0)));
  el.fTotalPreview.textContent = formatRupiah(qty * price);
}
el.fQuantity.addEventListener("input", updateTotalPreview);
el.fUnitPrice.addEventListener("input", updateTotalPreview);

el.fReasonPreset.addEventListener("change", () => {
  const isCustom = el.fReasonPreset.value === "CUSTOM";
  el.fReasonCustom.classList.toggle("hidden", !isCustom);
  el.fReasonCustom.required = isCustom;
});

function setFormPhoto(rawBase64) {
  const candidate = typeof rawBase64 === "string" ? rawBase64.trim().slice(0, 250000) : "";
  state.formPhotoBase64 = candidate && BASE64_REGEX.test(candidate) ? candidate : "";
  if (state.formPhotoBase64) {
    el.fPhotoPreview.src = `data:image/jpeg;base64,${state.formPhotoBase64}`;
    el.fPhotoPreview.classList.remove("hidden");
    el.fPhotoClear.classList.remove("hidden");
  } else {
    el.fPhotoPreview.src = "";
    el.fPhotoPreview.classList.add("hidden");
    el.fPhotoClear.classList.add("hidden");
    el.fPhoto.value = "";
  }
}

el.fPhoto.addEventListener("change", async (e) => {
  const file = e.target.files?.[0];
  if (!file) return;
  try {
    const rawBase64 = await compressImageFileToRawBase64(file);
    setFormPhoto(rawBase64);
    showToast("Foto bukti dikompresi dan siap disimpan.");
  } catch (err) {
    showToast(err.message || "Gagal memproses foto.", "error");
    setFormPhoto("");
  }
});

el.fPhotoClear.addEventListener("click", () => setFormPhoto(""));

el.btnOpenCreate.addEventListener("click", () => {
  if (!state.isAdmin && !state.permissions.create) {
    return showToast("Akun Anda tidak memiliki izin mencatat retur baru.", "error");
  }
  const today = todayEpochDay();
  state.editingId = null;
  el.formModalTitle.textContent = "Catat Retur Baru";
  el.btnSaveReturn.textContent = "Simpan Retur";
  el.fReturnNumber.value = generateNextReturnNumber(today);
  el.fRequestDate.value = formatIsoDate(today);
  el.fStaffName.value = state.user?.displayName || "Kasir Toko";
  el.fReturnType.value = "SUPPLIER";
  updatePartnerFieldLabel();
  el.fPartnerName.value = "";
  el.fItemName.value = "";
  el.fSku.value = "";
  el.fQuantity.value = "1";
  el.fUnit.value = "pcs";
  el.fUnitPrice.value = "0";
  updateTotalPreview();
  el.fReasonPreset.value = "Barang rusak / penyok";
  el.fReasonCustom.classList.add("hidden");
  el.fReasonCustom.value = "";
  el.fReasonCustom.required = false;
  el.fStatus.disabled = false;
  el.fResolution.disabled = false;
  el.fStatus.value = "WAITING";
  el.fResolution.value = "NONE";
  el.fFollowUp.value = "";
  el.fNotes.value = "";
  setFormPhoto("");
  openModal("form-modal");
});

function openEditModal(item) {
  if (!state.isAdmin && !state.permissions.edit) {
    return showToast("Akun Anda tidak memiliki izin mengedit data retur.", "error");
  }
  state.editingId = item.id;
  el.formModalTitle.textContent = `Edit Retur (${item.returnNumber})`;
  el.btnSaveReturn.textContent = "Simpan Perubahan";
  el.fReturnNumber.value = item.returnNumber || "";
  el.fRequestDate.value = formatIsoDate(item.requestDateEpochDay);
  el.fStaffName.value = item.staffName || "";
  el.fReturnType.value = item.returnType || "SUPPLIER";
  updatePartnerFieldLabel();
  el.fPartnerName.value = item.partnerName || "";
  el.fItemName.value = item.itemName || "";
  el.fSku.value = item.sku || "";
  el.fQuantity.value = String(item.quantity || 1);
  el.fUnit.value = item.unit || "pcs";
  el.fUnitPrice.value = String(item.unitPrice || 0);
  updateTotalPreview();

  const presetValues = Array.from(el.fReasonPreset.options).map((o) => o.value);
  if (presetValues.includes(item.reason) && item.reason !== "CUSTOM") {
    el.fReasonPreset.value = item.reason;
    el.fReasonCustom.classList.add("hidden");
    el.fReasonCustom.value = "";
    el.fReasonCustom.required = false;
  } else {
    el.fReasonPreset.value = "CUSTOM";
    el.fReasonCustom.classList.remove("hidden");
    el.fReasonCustom.value = item.reason || "";
    el.fReasonCustom.required = true;
  }

  const canChangeStatus = state.isAdmin || state.permissions.updateStatus;
  el.fStatus.value = item.status || "WAITING";
  el.fResolution.value = item.resolutionType || "NONE";
  el.fStatus.disabled = !canChangeStatus;
  el.fResolution.disabled = !canChangeStatus;
  el.fFollowUp.value = item.followUpNote || "";
  el.fNotes.value = item.notes || "";
  setFormPhoto(item.photoBase64 || "");
  openModal("form-modal");
}

async function fetchActiveStoreMembership() {
  const storeSnap = await getDoc(doc(db, "stores", MAIN_STORE_ID));
  if (!storeSnap.exists()) {
    throw new Error("Ruang kerja toko tidak ditemukan.");
  }
  const data = storeSnap.data() || {};
  const ownerEmail = String(data.ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
  const allowedEmails = normalizeAllowedEmails(data.allowedEmails, ownerEmail);
  const caller = String(state.user?.email || "").trim().toLowerCase();
  if (!allowedEmails.includes(caller)) {
    throw new Error("Akun Anda belum terdaftar di toko ini.");
  }
  const permissions = getEffectiveMemberPermissions(data, caller);
  return { ownerEmail, allowedEmails, permissions };
}

el.returnForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.user || state.accessStatus !== "authorized") return;
  const uid = state.user.uid;

  const returnNumber = el.fReturnNumber.value.trim().slice(0, 40);
  const requestDateEpochDay = parseIsoDateToEpochDay(el.fRequestDate.value);
  const staffName = el.fStaffName.value.trim().slice(0, 80);
  const returnType = el.fReturnType.value;
  const partnerName = el.fPartnerName.value.trim().slice(0, 120);
  const itemName = el.fItemName.value.trim().slice(0, 150);
  const sku = el.fSku.value.trim().slice(0, 60);
  const quantity = Math.trunc(Number(el.fQuantity.value));
  const unit = el.fUnit.value.trim().slice(0, 30);
  const unitPrice = Math.trunc(Number(el.fUnitPrice.value));
  const totalValue = quantity * unitPrice;
  const reason = (
    el.fReasonPreset.value === "CUSTOM" ? el.fReasonCustom.value : el.fReasonPreset.value
  ).trim().slice(0, 200);
  const status = el.fStatus.value;
  const resolutionType = el.fResolution.value;
  const followUpNote = el.fFollowUp.value.trim().slice(0, 500);
  const notes = el.fNotes.value.trim().slice(0, 1000);
  const rawPhoto = typeof state.formPhotoBase64 === "string" ? state.formPhotoBase64.trim().slice(0, 250000) : "";
  if (rawPhoto && !BASE64_REGEX.test(rawPhoto)) {
    return showToast("Format foto bukti tidak valid.", "error");
  }
  const photoBase64 = rawPhoto;

  if (returnNumber.length < 3) return showToast("Nomor retur minimal 3 karakter.", "error");
  if (!staffName || !partnerName || !itemName || !sku || !reason) {
    return showToast("Lengkapi semua kolom wajib terlebih dahulu.", "error");
  }
  if (!Number.isFinite(quantity) || quantity < 1 || quantity > 1000000) {
    return showToast("Jumlah barang harus antara 1 sampai 1.000.000.", "error");
  }
  if (!Number.isFinite(unitPrice) || unitPrice < 0 || unitPrice > 1000000000) {
    return showToast("Harga satuan tidak valid.", "error");
  }

  el.btnSaveReturn.disabled = true;
  try {
    const { ownerEmail, allowedEmails, permissions } = await fetchActiveStoreMembership();
    const batch = writeBatch(db);
    const returnsCol = collection(db, "stores", MAIN_STORE_ID, "returns");
    const historyCol = collection(db, "stores", MAIN_STORE_ID, "return_history");

    if (!state.editingId) {
      if (!permissions.create) throw new Error("Akun Anda tidak memiliki izin mencatat retur baru.");
      const docRef = doc(returnsCol);
      const histRef = doc(historyCol);
      batch.set(docRef, {
        userId: uid,
        ownerEmail,
        allowedEmails,
        returnNumber,
        requestDateEpochDay,
        staffName,
        returnType,
        partnerName,
        itemName,
        sku,
        quantity,
        unit,
        unitPrice,
        totalValue,
        reason,
        status,
        notes,
        photoBase64,
        resolutionType,
        followUpNote,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      batch.set(histRef, {
        userId: uid,
        ownerEmail,
        allowedEmails,
        returnId: docRef.id,
        returnNumber,
        previousStatus: "NONE",
        newStatus: status,
        resolutionType,
        followUpNote: followUpNote || "Pengajuan retur baru dicatat",
        changedBy: staffName,
        changedAt: serverTimestamp()
      });
      await batch.commit();
      showToast("Data retur berhasil disimpan ke toko.", "success");
    } else {
      if (!permissions.edit) throw new Error("Akun Anda tidak memiliki izin mengedit data retur.");
      const existing = state.returns.find((r) => r.id === state.editingId);
      const effectiveStatus = permissions.updateStatus ? status : (existing?.status || status);
      const effectiveResolution = permissions.updateStatus ? resolutionType : (existing?.resolutionType || resolutionType);
      const docRef = doc(returnsCol, state.editingId);
      batch.update(docRef, {
        returnNumber,
        requestDateEpochDay,
        staffName,
        returnType,
        partnerName,
        itemName,
        sku,
        quantity,
        unit,
        unitPrice,
        totalValue,
        reason,
        status: effectiveStatus,
        notes,
        photoBase64,
        resolutionType: effectiveResolution,
        followUpNote,
        updatedAt: serverTimestamp()
      });
      if (existing && existing.status !== effectiveStatus) {
        const histRef = doc(historyCol);
        batch.set(histRef, {
          userId: uid,
          ownerEmail,
          allowedEmails,
          returnId: state.editingId,
          returnNumber,
          previousStatus: existing.status,
          newStatus: effectiveStatus,
          resolutionType: effectiveResolution,
          followUpNote,
          changedBy: (state.user.displayName || staffName || "Kasir Toko").slice(0, 80),
          changedAt: serverTimestamp()
        });
      }
      await batch.commit();
      showToast("Perubahan data retur tersinkron ke Toko Utama.", "success");
    }

    closeModal("form-modal");
  } catch (err) {
    showToast(`Gagal menyimpan: ${err.message}`, "error");
  } finally {
    el.btnSaveReturn.disabled = false;
  }
});

// Detail Modal + Status History Timeline
function getItemHistory(item) {
  return state.history
    .filter((h) => h.returnId === item.id || h.returnNumber === item.returnNumber)
    .sort((a, b) => (b.changedAt?.seconds || 0) - (a.changedAt?.seconds || 0));
}

function openDetailModal(item) {
  state.activeDetailId = item.id;
  renderDetailModalContent(item);
  openModal("detail-modal");
}

function renderDetailModalContent(item) {
  el.btnDetailPrint.classList.toggle("hidden", !(state.isAdmin || state.permissions.export));
  el.btnDetailStatus.classList.toggle("hidden", !(state.isAdmin || state.permissions.updateStatus));
  el.btnDetailEdit.classList.toggle("hidden", !(state.isAdmin || state.permissions.edit));
  el.detailModalTitle.textContent = item.returnNumber;
  el.detailStatusWrap.innerHTML = renderStatusBadgeHtml(item.status);
  const typeLabel = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).full;
  const resLabel = item.resolutionType && item.resolutionType !== "NONE"
    ? (RESOLUTION_LABELS[item.resolutionType] || "-")
    : "Belum Ditentukan";
  const itemHistory = getItemHistory(item);

  const cleanPhoto = typeof item.photoBase64 === "string" ? item.photoBase64.trim() : "";
  const photoSection = cleanPhoto && BASE64_REGEX.test(cleanPhoto)
    ? `
      <div>
        <div class="field"><label>Bukti Foto Barang</label></div>
        <img src="data:image/jpeg;base64,${escapeHtml(cleanPhoto)}" alt="Bukti foto retur" style="max-width:100%;max-height:260px;border-radius:12px;border:1px solid var(--border-hairline);margin-top:6px;" />
      </div>
    `
    : "";

  const timelineHtml = itemHistory.length > 0
    ? itemHistory.map((h) => `
        <div class="timeline-item">
          <div class="timeline-head">
            ${h.previousStatus && h.previousStatus !== "NONE"
              ? `<span>${escapeHtml(STATUS_LABELS[h.previousStatus] || h.previousStatus)} &rarr;</span>`
              : `<span>Pencatatan Awal &rarr;</span>`}
            ${renderStatusBadgeHtml(h.newStatus)}
          </div>
          <div class="timeline-note">${escapeHtml(h.followUpNote || "-")}</div>
          <div class="timeline-meta">
            Oleh <strong>${escapeHtml(h.changedBy || "Kasir Toko")}</strong> &bull; ${escapeHtml(formatDisplayDateTime(h.changedAt))}
          </div>
        </div>
      `).join("")
    : `<div class="cell-sub">Belum ada catatan riwayat perubahan status.</div>`;

  el.detailModalBody.innerHTML = `
    <div class="detail-grid">
      <div class="detail-item"><div class="lbl">Tanggal Pengajuan</div><div class="val">${escapeHtml(formatDisplayDate(item.requestDateEpochDay))}</div></div>
      <div class="detail-item"><div class="lbl">Petugas / Kasir</div><div class="val">${escapeHtml(item.staffName)}</div></div>
      <div class="detail-item"><div class="lbl">Jenis Retur</div><div class="val">${escapeHtml(typeLabel)}</div></div>
      <div class="detail-item"><div class="lbl">Supplier / Pelanggan</div><div class="val">${escapeHtml(item.partnerName)}</div></div>
      <div class="detail-item"><div class="lbl">Nama Barang</div><div class="val">${escapeHtml(item.itemName)}</div></div>
      <div class="detail-item"><div class="lbl">SKU / Barcode</div><div class="val mono">${escapeHtml(item.sku)}</div></div>
      <div class="detail-item"><div class="lbl">Jumlah &amp; Harga</div><div class="val">${item.quantity} ${escapeHtml(item.unit)} &times; <span class="mono">${escapeHtml(formatRupiah(item.unitPrice))}</span></div></div>
      <div class="detail-item"><div class="lbl">Total Nilai Retur</div><div class="val mono">${escapeHtml(formatRupiah(item.totalValue))}</div></div>
      <div class="detail-item"><div class="lbl">Alasan Retur</div><div class="val">${escapeHtml(item.reason)}</div></div>
      <div class="detail-item"><div class="lbl">Metode Penyelesaian</div><div class="val">${escapeHtml(resLabel)}</div></div>
      <div class="detail-item" style="grid-column:1 / -1;"><div class="lbl">Catatan Tindak Lanjut</div><div class="val">${escapeHtml(item.followUpNote || "-")}</div></div>
      <div class="detail-item" style="grid-column:1 / -1;"><div class="lbl">Catatan Tambahan</div><div class="val">${escapeHtml(item.notes || "-")}</div></div>
    </div>
    ${photoSection}
    <div>
      <div class="field"><label>Riwayat Perubahan Status</label></div>
      <div class="timeline">${timelineHtml}</div>
    </div>
  `;
}

el.btnDetailPrint.addEventListener("click", () => {
  const item = state.returns.find((r) => r.id === state.activeDetailId);
  if (item) printSingleReturnHtml(item, getItemHistory(item));
});

el.btnDetailStatus.addEventListener("click", () => {
  const item = state.returns.find((r) => r.id === state.activeDetailId);
  if (item) {
    closeModal("detail-modal");
    openStatusModal(item);
  }
});

el.btnDetailEdit.addEventListener("click", () => {
  const item = state.returns.find((r) => r.id === state.activeDetailId);
  if (item) {
    closeModal("detail-modal");
    openEditModal(item);
  }
});

// Quick Status Modal
function openStatusModal(item) {
  if (!state.isAdmin && !state.permissions.updateStatus) {
    return showToast("Akun Anda tidak memiliki izin mengubah status retur.", "error");
  }
  state.activeStatusId = item.id;
  el.sItemSubtitle.textContent = `${item.returnNumber} — ${item.itemName}`;
  el.sStatus.value = item.status || "WAITING";
  el.sResolution.value = item.resolutionType || "NONE";
  el.sActor.value = state.user?.displayName || item.staffName || "Kasir Toko";
  el.sFollowUp.value = item.followUpNote || "";
  openModal("status-modal");
}

el.statusForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.user || state.accessStatus !== "authorized" || !state.activeStatusId) return;
  const uid = state.user.uid;
  const item = state.returns.find((r) => r.id === state.activeStatusId);
  if (!item) return;

  const newStatus = el.sStatus.value;
  const resolutionType = el.sResolution.value;
  const followUpNote = el.sFollowUp.value.trim().slice(0, 500);
  const changedBy = el.sActor.value.trim().slice(0, 80) || "Kasir Toko";

  el.btnSaveStatus.disabled = true;
  try {
    const { ownerEmail, allowedEmails, permissions } = await fetchActiveStoreMembership();
    if (!permissions.updateStatus) {
      throw new Error("Akun Anda tidak memiliki izin mengubah status retur.");
    }
    const batch = writeBatch(db);
    const docRef = doc(db, "stores", MAIN_STORE_ID, "returns", item.id);
    const histRef = doc(collection(db, "stores", MAIN_STORE_ID, "return_history"));

    batch.update(docRef, {
      status: newStatus,
      resolutionType,
      followUpNote,
      updatedAt: serverTimestamp()
    });
    batch.set(histRef, {
      userId: uid,
      ownerEmail,
      allowedEmails,
      returnId: item.id,
      returnNumber: item.returnNumber,
      previousStatus: item.status || "WAITING",
      newStatus,
      resolutionType,
      followUpNote,
      changedBy,
      changedAt: serverTimestamp()
    });

    await batch.commit();
    closeModal("status-modal");
    showToast("Status retur & riwayat diperbarui.", "success");
  } catch (err) {
    showToast(`Gagal mengubah status: ${err.message}`, "error");
  } finally {
    el.btnSaveStatus.disabled = false;
  }
});

// Delete Confirmation Modal (Admin Only)
function openDeleteModal(item) {
  if (!state.isAdmin) {
    return showToast("Hanya Admin Toko Utama yang boleh menghapus data retur.", "error");
  }
  state.activeDeleteId = item.id;
  el.deleteModalDesc.textContent =
    `Hapus retur ${item.returnNumber} (${item.itemName}) beserta riwayat statusnya secara permanen dari semua perangkat?`;
  openModal("delete-modal");
}

el.btnConfirmDelete.addEventListener("click", async () => {
  if (!state.user || !state.isAdmin || !state.activeDeleteId) return;
  const targetId = state.activeDeleteId;
  const callerEmail = String(state.user.email || "").trim().toLowerCase();
  el.btnConfirmDelete.disabled = true;

  try {
    const docRef = doc(db, "stores", MAIN_STORE_ID, "returns", targetId);
    const allHistSnap = await getDocs(
      query(
        collection(db, "stores", MAIN_STORE_ID, "return_history"),
        where("allowedEmails", "array-contains", callerEmail)
      )
    );
    const ops = [{ type: "delete", ref: docRef }];
    allHistSnap.forEach((hDoc) => {
      if (hDoc.data()?.returnId === targetId) {
        ops.push({ type: "delete", ref: hDoc.ref });
      }
    });
    await commitChunkedOps(ops);

    closeModal("delete-modal");
    showToast("Data retur berhasil dihapus.", "success");
  } catch (err) {
    showToast(`Gagal menghapus data: ${err.message}`, "error");
  } finally {
    el.btnConfirmDelete.disabled = false;
  }
});

// Manajemen Toko, Hak Tugas Anggota & Transfer Admin Utama (Admin Only)
async function syncAllowedEmailsEverywhereWeb(updatedAllowed, updatedMemberPermissions) {
  const callerEmail = String(state.user?.email || state.ownerEmail || ADMIN_EMAIL).trim().toLowerCase();
  const normalized = normalizeAllowedEmails(updatedAllowed, state.ownerEmail);
  const sanitizedPerms = sanitizeMemberPermissionsMap(
    updatedMemberPermissions !== undefined ? updatedMemberPermissions : state.memberPermissions,
    normalized,
    state.ownerEmail
  );
  const storeRef = doc(db, "stores", MAIN_STORE_ID);
  const storeUpdatePayload = {
    allowedEmails: normalized,
    memberPermissions: sanitizedPerms,
    updatedAt: serverTimestamp()
  };

  const returnsSnap = await getDocs(
    query(
      collection(db, "stores", MAIN_STORE_ID, "returns"),
      where("allowedEmails", "array-contains", callerEmail)
    )
  );
  const histSnap = await getDocs(
    query(
      collection(db, "stores", MAIN_STORE_ID, "return_history"),
      where("allowedEmails", "array-contains", callerEmail)
    )
  );

  const childOps = [];
  returnsSnap.forEach((d) => {
    childOps.push({
      type: "update",
      ref: d.ref,
      data: { allowedEmails: normalized, updatedAt: serverTimestamp() }
    });
  });
  histSnap.forEach((d) => {
    childOps.push({
      type: "update",
      ref: d.ref,
      data: { allowedEmails: normalized }
    });
  });

  if (childOps.length + 1 <= BATCH_CHUNK_SIZE) {
    await commitChunkedOps([{ type: "update", ref: storeRef, data: storeUpdatePayload }, ...childOps]);
  } else {
    await updateDoc(storeRef, storeUpdatePayload);
    await commitChunkedOps(childOps);
  }
  state.allowedEmails = normalized;
  state.memberPermissions = sanitizedPerms;
  updateHeaderRoleUi();
}

function renderTeamMembersModal() {
  const activeOwner = state.ownerEmail || ADMIN_EMAIL;
  const members = state.allowedEmails.length > 0 ? state.allowedEmails : [activeOwner];
  el.storeNameInput.value = state.storeWorkspace?.storeName || MAIN_STORE_NAME;
  el.teamMemberCount.textContent = `${members.length}/${MAX_ALLOWED_MEMBERS} akun Google terhubung`;

  el.teamMemberList.innerHTML = members
    .map((email) => {
      const isOwner = email === activeOwner;
      const perms = isOwner
        ? fullPermissions()
        : normalizePermissionsObj(state.memberPermissions?.[email]);
      const roleText = isOwner
        ? "Admin Utama (Semua Hak + Hapus + Kelola Toko)"
        : `Tugas aktif: ${formatPermissionsSummary(perms)}`;

      const permTogglesHtml = isOwner
        ? ""
        : `
          <div class="team-perm-grid">
            <label class="perm-chip">
              <input type="checkbox" data-perm-email="${escapeHtml(email)}" data-perm-key="create" ${perms.create ? "checked" : ""} />
              <span>Catat Retur</span>
            </label>
            <label class="perm-chip">
              <input type="checkbox" data-perm-email="${escapeHtml(email)}" data-perm-key="edit" ${perms.edit ? "checked" : ""} />
              <span>Edit Data</span>
            </label>
            <label class="perm-chip">
              <input type="checkbox" data-perm-email="${escapeHtml(email)}" data-perm-key="updateStatus" ${perms.updateStatus ? "checked" : ""} />
              <span>Ubah Status</span>
            </label>
            <label class="perm-chip">
              <input type="checkbox" data-perm-email="${escapeHtml(email)}" data-perm-key="export" ${perms.export ? "checked" : ""} />
              <span>Ekspor &amp; Cetak</span>
            </label>
          </div>
          <div class="team-member-actions">
            <button type="button" class="btn-transfer-admin" data-transfer-owner="${escapeHtml(email)}">
              Jadikan Admin Utama
            </button>
            <button type="button" class="btn btn-outline" style="min-height:34px;padding:5px 10px;color:var(--status-rejected-text);" data-remove-member="${escapeHtml(email)}">
              Cabut
            </button>
          </div>
        `;

      return `
        <div class="team-member-row ${isOwner ? "owner" : ""}">
          <div class="team-member-top">
            <div>
              <div class="team-member-email">${escapeHtml(email)}</div>
              <div class="team-member-role">${escapeHtml(roleText)}</div>
            </div>
          </div>
          ${permTogglesHtml}
        </div>
      `;
    })
    .join("");
}

function openTeamManagementModal() {
  if (!state.isAdmin) return;
  renderTeamMembersModal();
  openModal("team-modal");
}

el.btnOpenTeam.addEventListener("click", openTeamManagementModal);
el.btnQuickEditStore.addEventListener("click", () => {
  openTeamManagementModal();
  setTimeout(() => el.storeNameInput?.focus(), 60);
});

el.storeNameForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.isAdmin) return;
  const cleanName = el.storeNameInput.value.trim();
  if (cleanName.length < 2 || cleanName.length > 80) {
    return showToast("Nama toko harus 2–80 karakter.", "error");
  }
  el.btnSaveStoreName.disabled = true;
  try {
    await updateDoc(doc(db, "stores", MAIN_STORE_ID), {
      storeName: cleanName,
      updatedAt: serverTimestamp()
    });
    if (state.storeWorkspace) {
      state.storeWorkspace = { ...state.storeWorkspace, storeName: cleanName };
    }
    updateHeaderRoleUi();
    showToast(`Nama toko diperbarui menjadi ${cleanName}.`, "success");
  } catch (err) {
    showToast(`Gagal mengubah nama toko: ${err.message}`, "error");
  } finally {
    el.btnSaveStoreName.disabled = false;
  }
});

el.teamAddForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.isAdmin) return;
  const email = el.teamEmailInput.value.trim().toLowerCase();
  if (!EMAIL_REGEX.test(email)) {
    return showToast("Format email Google tidak valid.", "error");
  }
  if (state.allowedEmails.includes(email)) {
    return showToast(`Email ${email} sudah terdaftar.`, "error");
  }
  if (state.allowedEmails.length >= MAX_ALLOWED_MEMBERS) {
    return showToast(`Maksimal ${MAX_ALLOWED_MEMBERS} anggota kasir/staf.`, "error");
  }

  const initialPerms = {
    create: !!el.newPermCreate.checked,
    edit: !!el.newPermEdit.checked,
    updateStatus: !!el.newPermStatus.checked,
    export: !!el.newPermExport.checked
  };

  el.btnAddMember.disabled = true;
  try {
    const nextPerms = {
      ...state.memberPermissions,
      [email]: initialPerms
    };
    await syncAllowedEmailsEverywhereWeb([...state.allowedEmails, email], nextPerms);
    el.teamEmailInput.value = "";
    el.newPermCreate.checked = true;
    el.newPermEdit.checked = true;
    el.newPermStatus.checked = true;
    el.newPermExport.checked = true;
    renderTeamMembersModal();
    showToast(`Email ${email} ditambahkan ke toko.`, "success");
  } catch (err) {
    showToast(`Gagal menambah anggota: ${err.message}`, "error");
  } finally {
    el.btnAddMember.disabled = false;
  }
});

el.teamMemberList.addEventListener("change", async (e) => {
  const checkbox = e.target.closest("input[data-perm-email][data-perm-key]");
  if (!checkbox || !state.isAdmin) return;
  const memberEmail = checkbox.dataset.permEmail;
  const permKey = checkbox.dataset.permKey;
  if (!memberEmail || memberEmail === state.ownerEmail) return;

  const currentPerms = normalizePermissionsObj(state.memberPermissions?.[memberEmail]);
  const updatedMemberPerms = {
    ...currentPerms,
    [permKey]: !!checkbox.checked
  };
  const nextMap = sanitizeMemberPermissionsMap(
    { ...state.memberPermissions, [memberEmail]: updatedMemberPerms },
    state.allowedEmails,
    state.ownerEmail
  );

  checkbox.disabled = true;
  try {
    await updateDoc(doc(db, "stores", MAIN_STORE_ID), {
      memberPermissions: nextMap,
      updatedAt: serverTimestamp()
    });
    state.memberPermissions = nextMap;
    renderTeamMembersModal();
    showToast(`Hak tugas ${memberEmail} diperbarui (${formatPermissionsSummary(updatedMemberPerms)}).`, "success");
  } catch (err) {
    checkbox.checked = !checkbox.checked;
    showToast(`Gagal mengubah hak tugas: ${err.message}`, "error");
  } finally {
    checkbox.disabled = false;
  }
});

el.teamMemberList.addEventListener("click", async (e) => {
  if (!state.isAdmin) return;

  const transferBtn = e.target.closest("[data-transfer-owner]");
  if (transferBtn) {
    const targetEmail = transferBtn.dataset.transferOwner;
    if (!targetEmail || targetEmail === state.ownerEmail) return;
    const confirmed = window.confirm(
      `Transfer kepemilikan Admin Utama ke ${targetEmail}?\n\nAkun tersebut akan mendapat kendali penuh (ubah nama toko, atur anggota/tugas, & hapus data), sedangkan akun Anda menjadi anggota staf biasa.`
    );
    if (!confirmed) return;

    transferBtn.disabled = true;
    try {
      const currentOwner = state.ownerEmail;
      const storeRef = doc(db, "stores", MAIN_STORE_ID);
      const returnsSnap = await getDocs(
        query(
          collection(db, "stores", MAIN_STORE_ID, "returns"),
          where("allowedEmails", "array-contains", currentOwner)
        )
      );
      const histSnap = await getDocs(
        query(
          collection(db, "stores", MAIN_STORE_ID, "return_history"),
          where("allowedEmails", "array-contains", currentOwner)
        )
      );
      const childOps = [];
      returnsSnap.forEach((d) => {
        childOps.push({
          type: "update",
          ref: d.ref,
          data: { ownerEmail: targetEmail, updatedAt: serverTimestamp() }
        });
      });
      histSnap.forEach((d) => {
        childOps.push({
          type: "update",
          ref: d.ref,
          data: { ownerEmail: targetEmail }
        });
      });

      const reorderedAllowed = normalizeAllowedEmails(state.allowedEmails, targetEmail);
      const nextPerms = sanitizeMemberPermissionsMap(
        { ...state.memberPermissions, [currentOwner]: fullPermissions() },
        reorderedAllowed,
        targetEmail
      );
      const storeUpdatePayload = {
        ownerEmail: targetEmail,
        allowedEmails: reorderedAllowed,
        memberPermissions: nextPerms,
        updatedAt: serverTimestamp()
      };

      if (childOps.length + 1 <= BATCH_CHUNK_SIZE) {
        await commitChunkedOps([...childOps, { type: "update", ref: storeRef, data: storeUpdatePayload }]);
      } else {
        await commitChunkedOps(childOps);
        await updateDoc(storeRef, storeUpdatePayload);
      }

      state.ownerEmail = targetEmail;
      state.isAdmin = false;
      state.allowedEmails = reorderedAllowed;
      state.memberPermissions = nextPerms;
      state.permissions = fullPermissions();
      closeModal("team-modal");
      updateHeaderRoleUi();
      renderDashboard();
      showToast(`Kepemilikan Admin Utama ditransfer ke ${targetEmail}.`, "success");
    } catch (err) {
      showToast(`Gagal mentransfer kepemilikan: ${err.message}`, "error");
    } finally {
      transferBtn.disabled = false;
    }
    return;
  }

  const removeBtn = e.target.closest("[data-remove-member]");
  if (!removeBtn) return;
  const emailToRemove = removeBtn.dataset.removeMember;
  if (!emailToRemove || emailToRemove === state.ownerEmail) return;
  if (!window.confirm(`Cabut akses anggota ${emailToRemove} dari toko?`)) return;

  removeBtn.disabled = true;
  try {
    const nextList = state.allowedEmails.filter((item) => item !== emailToRemove);
    const nextPerms = { ...state.memberPermissions };
    delete nextPerms[emailToRemove];
    await syncAllowedEmailsEverywhereWeb(nextList, nextPerms);
    renderTeamMembersModal();
    showToast(`Akses ${emailToRemove} dicabut dari toko.`, "success");
  } catch (err) {
    showToast(`Gagal mencabut akses: ${err.message}`, "error");
  } finally {
    removeBtn.disabled = false;
  }
});

// Export & Print Modal
el.btnOpenExport.addEventListener("click", () => {
  if (!state.isAdmin && !state.permissions.export) {
    return showToast("Akun Anda tidak memiliki izin mengekspor laporan.", "error");
  }
  const filtered = getFilteredReturns();
  el.exportCountInfo.textContent = `Menyiapkan ${filtered.length} data retur sesuai filter aktif (${getFilterSummaryText()}).`;
  openModal("export-modal");
});

document.querySelectorAll("[data-sql-dialect]").forEach((btn) => {
  btn.addEventListener("click", () => {
    document.querySelectorAll("[data-sql-dialect]").forEach((b) => b.classList.remove("active"));
    btn.classList.add("active");
    state.sqlDialect = btn.dataset.sqlDialect;
  });
});

el.btnExportCsv.addEventListener("click", () => {
  const filtered = getFilteredReturns();
  if (filtered.length === 0) return showToast("Tidak ada data retur untuk diekspor.", "error");
  const csv = buildCsvContent(filtered);
  const filename = `laporan_retur_${formatCompactDate(todayEpochDay())}.csv`;
  downloadTextFile(filename, csv, "text/csv;charset=utf-8");
  showToast(`File ${filename} berhasil diunduh.`, "success");
});

el.btnExportPdf.addEventListener("click", () => {
  const filtered = getFilteredReturns();
  if (filtered.length === 0) return showToast("Tidak ada data retur untuk dicetak.", "error");
  closeModal("export-modal");
  printReportHtml(filtered, getFilterSummaryText());
});

el.btnExportSql.addEventListener("click", () => {
  const filtered = getFilteredReturns();
  if (filtered.length === 0) return showToast("Tidak ada data retur untuk diekspor ke SQL.", "error");
  const sql = buildSqlScript(state.sqlDialect, filtered, state.history);
  const filename = `returmart_${state.sqlDialect}_${formatCompactDate(todayEpochDay())}.sql`;
  downloadTextFile(filename, sql, "application/sql;charset=utf-8");
  showToast(`Skrip SQL (${state.sqlDialect.toUpperCase()}) berhasil diunduh.`, "success");
});
