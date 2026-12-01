import { initializeApp } from "https://www.gstatic.com/firebasejs/11.4.0/firebase-app.js";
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
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  writeBatch,
  where
} from "https://www.gstatic.com/firebasejs/11.4.0/firebase-firestore.js";

import { FIREBASE_CONFIG, FIRESTORE_DATABASE_ID } from "./firebase-config.js";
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
const auth = getAuth(app);
const db = getFirestore(app, FIRESTORE_DATABASE_ID);
const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: "select_account" });

// State Aplikasi
const state = {
  user: null,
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
  unsubReturns: null,
  unsubHistory: null
};

// Elemen DOM
const el = {
  authView: document.getElementById("auth-view"),
  appView: document.getElementById("app-view"),
  btnGoogleSignIn: document.getElementById("btn-google-signin"),
  btnGoogleSignInText: document.getElementById("btn-google-signin-text"),
  authError: document.getElementById("auth-error"),
  syncPill: document.getElementById("sync-pill"),
  syncPillText: document.getElementById("sync-pill-text"),
  userAvatar: document.getElementById("user-avatar"),
  userName: document.getElementById("user-name"),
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
function createSampleReturns(userId, defaultStaffName) {
  const today = todayEpochDay();
  const staff = (defaultStaffName || "").trim().slice(0, 80) || "Kasir Toko";
  return [
    {
      userId,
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

function buildSampleHistoryEntries(userId, returnId, sample) {
  const initialEntry = {
    userId,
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

async function ensureUserInitializedAndSeedIfNeeded(user) {
  const uid = user.uid;
  const userDocRef = doc(db, "users", uid);
  const snapshot = await getDoc(userDocRef);
  if (snapshot.exists() && snapshot.data()?.seededSampleData === true) {
    return;
  }

  const returnsCol = collection(db, "users", uid, "returns");
  const historyCol = collection(db, "users", uid, "return_history");
  const existingReturns = await getDocs(query(returnsCol, limit(1)));
  const safeDisplayName = (user.displayName || "").trim().slice(0, 100);

  if (!snapshot.exists()) {
    await setDoc(userDocRef, {
      userId: uid,
      displayName: safeDisplayName,
      seededSampleData: true,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp()
    });
  } else {
    await updateDoc(userDocRef, {
      seededSampleData: true,
      updatedAt: serverTimestamp()
    });
  }

  if (existingReturns.empty) {
    const samples = createSampleReturns(uid, safeDisplayName);
    const batch = writeBatch(db);
    samples.forEach((sample) => {
      const docRef = doc(returnsCol);
      batch.set(docRef, {
        ...sample,
        createdAt: serverTimestamp(),
        updatedAt: serverTimestamp()
      });
      buildSampleHistoryEntries(uid, docRef.id, sample).forEach((hist) => {
        const histRef = doc(historyCol);
        batch.set(histRef, {
          ...hist,
          changedAt: serverTimestamp()
        });
      });
    });
    await batch.commit();
    showToast("6 contoh data retur minimarket siap digunakan.", "success");
  }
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

el.btnSignOut.addEventListener("click", async () => {
  stopListeners();
  await signOut(auth);
  showToast("Berhasil keluar dari akun toko.");
});

function stopListeners() {
  if (typeof state.unsubReturns === "function") {
    state.unsubReturns();
    state.unsubReturns = null;
  }
  if (typeof state.unsubHistory === "function") {
    state.unsubHistory();
    state.unsubHistory = null;
  }
}

onAuthStateChanged(auth, async (user) => {
  stopListeners();
  state.user = user;
  state.returns = [];
  state.history = [];

  if (!user) {
    el.appView.classList.add("hidden");
    el.authView.classList.remove("hidden");
    return;
  }

  el.authView.classList.add("hidden");
  el.appView.classList.remove("hidden");

  const displayName = user.displayName || user.email || "Kasir Toko";
  el.userName.textContent = displayName;
  if (user.photoURL) {
    el.userAvatar.innerHTML = `<img src="${escapeHtml(user.photoURL)}" alt="Avatar" />`;
  } else {
    el.userAvatar.textContent = displayName.charAt(0).toUpperCase();
  }

  state.loading = true;
  state.loadError = null;
  renderDashboard();

  try {
    await ensureUserInitializedAndSeedIfNeeded(user);
    startFirestoreListeners(user.uid);
  } catch (err) {
    state.loading = false;
    state.loadError = err?.message || "Gagal menginisialisasi database Firestore.";
    renderDashboard();
  }
});

function startFirestoreListeners(uid) {
  const returnsQuery = query(
    collection(db, "users", uid, "returns"),
    orderBy("requestDateEpochDay", "desc")
  );
  const historyQuery = query(
    collection(db, "users", uid, "return_history"),
    orderBy("changedAt", "desc")
  );

  state.unsubReturns = onSnapshot(
    returnsQuery,
    (snapshot) => {
      state.returns = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
      state.loading = false;
      state.loadError = null;
      renderDashboard();
    },
    (error) => {
      state.loading = false;
      state.loadError = error?.message || "Gagal memuat data retur dari Firestore.";
      renderDashboard();
    }
  );

  state.unsubHistory = onSnapshot(
    historyQuery,
    (snapshot) => {
      state.history = snapshot.docs.map((d) => ({ id: d.id, ...d.data() }));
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
  el.returnsTableBody.innerHTML = filtered.map((item) => {
    const typeInfo = RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER;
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
            <button type="button" class="icon-btn" title="Ubah Status Cepat" data-action="status" data-id="${escapeHtml(item.id)}">↻</button>
            <button type="button" class="icon-btn" title="Edit Data Retur" data-action="edit" data-id="${escapeHtml(item.id)}">✎</button>
            <button type="button" class="icon-btn danger" title="Hapus Data" data-action="delete" data-id="${escapeHtml(item.id)}">🗑</button>
          </div>
        </td>
      </tr>
    `;
  }).join("");
}

function renderMobileCards(filtered) {
  el.returnsMobileList.innerHTML = filtered.map((item) => {
    const typeInfo = RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER;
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
            <button type="button" class="btn btn-outline" style="min-height:36px;padding:6px 10px;" data-action="status" data-id="${escapeHtml(item.id)}">Status</button>
            <button type="button" class="icon-btn" data-action="edit" data-id="${escapeHtml(item.id)}" aria-label="Edit">✎</button>
            <button type="button" class="icon-btn danger" data-action="delete" data-id="${escapeHtml(item.id)}" aria-label="Hapus">🗑</button>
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
    stopListeners();
    state.loading = true;
    state.loadError = null;
    renderDashboard();
    startFirestoreListeners(state.user.uid);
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
  state.formPhotoBase64 = rawBase64 || "";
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
  el.fStatus.value = "WAITING";
  el.fResolution.value = "NONE";
  el.fFollowUp.value = "";
  el.fNotes.value = "";
  setFormPhoto("");
  openModal("form-modal");
});

function openEditModal(item) {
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

  el.fStatus.value = item.status || "WAITING";
  el.fResolution.value = item.resolutionType || "NONE";
  el.fFollowUp.value = item.followUpNote || "";
  el.fNotes.value = item.notes || "";
  setFormPhoto(item.photoBase64 || "");
  openModal("form-modal");
}

el.returnForm.addEventListener("submit", async (e) => {
  e.preventDefault();
  if (!state.user) return;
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
  const photoBase64 = (state.formPhotoBase64 || "").slice(0, 250000);

  // Validasi ketat mengikuti firestore.rules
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
    const batch = writeBatch(db);
    const returnsCol = collection(db, "users", uid, "returns");
    const historyCol = collection(db, "users", uid, "return_history");

    if (!state.editingId) {
      const docRef = doc(returnsCol);
      const histRef = doc(historyCol);
      batch.set(docRef, {
        userId: uid,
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
      showToast("Data retur berhasil disimpan ke cloud.", "success");
    } else {
      const existing = state.returns.find((r) => r.id === state.editingId);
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
        status,
        notes,
        photoBase64,
        resolutionType,
        followUpNote,
        updatedAt: serverTimestamp()
      });
      if (existing && existing.status !== status) {
        const histRef = doc(historyCol);
        batch.set(histRef, {
          userId: uid,
          returnId: state.editingId,
          returnNumber,
          previousStatus: existing.status,
          newStatus: status,
          resolutionType,
          followUpNote,
          changedBy: (state.user.displayName || staffName || "Kasir Toko").slice(0, 80),
          changedAt: serverTimestamp()
        });
      }
      await batch.commit();
      showToast("Perubahan data retur tersinkron ke cloud.", "success");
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
  el.detailModalTitle.textContent = item.returnNumber;
  el.detailStatusWrap.innerHTML = renderStatusBadgeHtml(item.status);
  const typeLabel = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).full;
  const resLabel = item.resolutionType && item.resolutionType !== "NONE"
    ? (RESOLUTION_LABELS[item.resolutionType] || "-")
    : "Belum Ditentukan";
  const itemHistory = getItemHistory(item);

  const photoSection = item.photoBase64
    ? `
      <div>
        <div class="field"><label>Bukti Foto Barang</label></div>
        <img src="data:image/jpeg;base64,${escapeHtml(item.photoBase64)}" alt="Bukti foto retur" style="max-width:100%;max-height:260px;border-radius:12px;border:1px solid var(--border-hairline);margin-top:6px;" />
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
  if (!state.user || !state.activeStatusId) return;
  const uid = state.user.uid;
  const item = state.returns.find((r) => r.id === state.activeStatusId);
  if (!item) return;

  const newStatus = el.sStatus.value;
  const resolutionType = el.sResolution.value;
  const followUpNote = el.sFollowUp.value.trim().slice(0, 500);
  const changedBy = el.sActor.value.trim().slice(0, 80) || "Kasir Toko";

  el.btnSaveStatus.disabled = true;
  try {
    const batch = writeBatch(db);
    const docRef = doc(db, "users", uid, "returns", item.id);
    const histRef = doc(collection(db, "users", uid, "return_history"));

    batch.update(docRef, {
      status: newStatus,
      resolutionType,
      followUpNote,
      updatedAt: serverTimestamp()
    });
    batch.set(histRef, {
      userId: uid,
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

// Delete Confirmation Modal
function openDeleteModal(item) {
  state.activeDeleteId = item.id;
  el.deleteModalDesc.textContent =
    `Hapus retur ${item.returnNumber} (${item.itemName}) beserta riwayat statusnya secara permanen dari semua perangkat?`;
  openModal("delete-modal");
}

el.btnConfirmDelete.addEventListener("click", async () => {
  if (!state.user || !state.activeDeleteId) return;
  const uid = state.user.uid;
  const targetId = state.activeDeleteId;
  el.btnConfirmDelete.disabled = true;

  try {
    const docRef = doc(db, "users", uid, "returns", targetId);
    const histSnap = await getDocs(
      query(collection(db, "users", uid, "return_history"), where("returnId", "==", targetId))
    );
    const batch = writeBatch(db);
    batch.delete(docRef);
    histSnap.forEach((hDoc) => batch.delete(hDoc.ref));
    await batch.commit();

    closeModal("delete-modal");
    showToast("Data retur berhasil dihapus.", "success");
  } catch (err) {
    showToast(`Gagal menghapus data: ${err.message}`, "error");
  } finally {
    el.btnConfirmDelete.disabled = false;
  }
});

// Export & Print Modal
el.btnOpenExport.addEventListener("click", () => {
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
