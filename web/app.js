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
  todayEpochDay,
  formatIsoDate,
  formatCompactDate,
  formatDisplayDate,
  formatRupiah,
  buildCsvContent,
  buildSqlScript,
  downloadTextFile,
  printReportHtml,
  printSingleReturnHtml
} from "./exporters.js";
import {
  playAdminAlertChime
} from "./audio.js";
import {
  COMPENSATION_CHOICES,
  getCompensationInfo,
  getStatusInfo,
  getUrgentInfo,
  computeFinancialSummary,
  buildSupplierReceivingGroups,
  buildWhatsAppUrl,
  sanitizeWhatsappInput,
  loadCachedWorkspace,
  saveCachedWorkspace,
  clearCachedWorkspace,
  upsertCatalogEntries,
  loadAlarmPrefs,
  saveAlarmPrefs
} from "./storage.js";
import {
  html,
  useState,
  useEffect,
  useMemo,
  useRef,
  createRoot,
  Icons
} from "./react-deps.js";
import { ScannerModal } from "./components/ScannerModal.js";
import { ReceivingAlertModal } from "./components/ReceivingAlertModal.js";
import { ReturnFormModal } from "./components/ReturnFormModal.js";
import {
  StatusUpdateModal,
  DetailModal,
  DeleteConfirmModal,
  ExportModal
} from "./components/ActionModals.js";
import { TeamManagementModal } from "./components/TeamManagementModal.js";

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

function readOnlyPermissions() {
  return { create: false, edit: false, updateStatus: false, export: false };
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
      resolutionType: "EXCHANGE",
      deductionInvoiceNo: "",
      claimDeadlineEpochDay: today + 5,
      salesWhatsapp: "",
      followUpNote: "Siap ditukar 1:1 saat kiriman berikutnya"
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
      deductionInvoiceNo: "",
      claimDeadlineEpochDay: null,
      salesWhatsapp: "",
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
      deductionInvoiceNo: "FKT-UNL-2026-019",
      claimDeadlineEpochDay: today + 10,
      salesWhatsapp: "",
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
      deductionInvoiceNo: "FKT-SR-2026-114",
      claimDeadlineEpochDay: today + 2,
      salesWhatsapp: "",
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
      deductionInvoiceNo: "NK-SSR-2026-4412",
      claimDeadlineEpochDay: null,
      salesWhatsapp: "",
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
      status: "COMPLETED",
      notes: "Kemasan sobek akibat tergores cutter saat pembongkaran di toko.",
      photoBase64: "",
      resolutionType: "WRITE_OFF",
      deductionInvoiceNo: "",
      claimDeadlineEpochDay: null,
      salesWhatsapp: "",
      followUpNote: "Barang hangus / dimusnahkan (kelalaian operasional toko)"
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
  if (sample.status === "WAITING") return [initialEntry];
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

function buildMigratedReturnPayload(uid, oldData, ownerEmail, allowedEmails) {
  const qty = Math.max(1, Math.min(1000000, Math.trunc(Number(oldData.quantity || 1))));
  const unitPrice = Math.max(0, Math.min(1000000000, Math.trunc(Number(oldData.unitPrice || 0))));
  const epochDay = Math.max(0, Math.min(100000, Math.trunc(Number(oldData.requestDateEpochDay || todayEpochDay()))));
  const validTypes = ["SUPPLIER", "CUSTOMER"];
  const validStatuses = ["WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validRes = ["NONE", "REFUND", "EXCHANGE", "CREDIT_NOTE", "WRITE_OFF"];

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
    deductionInvoiceNo: String(oldData.deductionInvoiceNo || "").trim().slice(0, 60),
    claimDeadlineEpochDay:
      oldData.claimDeadlineEpochDay !== null && oldData.claimDeadlineEpochDay !== undefined
        ? Math.max(0, Math.min(100000, Math.trunc(Number(oldData.claimDeadlineEpochDay))))
        : null,
    salesWhatsapp: sanitizeWhatsappInput(oldData.salesWhatsapp || ""),
    followUpNote: String(oldData.followUpNote || "").trim().slice(0, 500),
    createdAt,
    updatedAt: serverTimestamp()
  };
}

function buildMigratedHistoryPayload(uid, oldData, ownerEmail, allowedEmails) {
  const validPrev = ["NONE", "WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validNew = ["WAITING", "SENT_TO_SUPPLIER", "PROCESSING", "COMPLETED", "REJECTED"];
  const validRes = ["NONE", "REFUND", "EXCHANGE", "CREDIT_NOTE", "WRITE_OFF"];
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

async function copyTextSafe(text) {
  if (navigator.clipboard && typeof navigator.clipboard.writeText === "function") {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fallback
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

function App() {
  const [user, setUser] = useState(undefined); // undefined = checking auth
  const [authBusy, setAuthBusy] = useState(false);
  const [authError, setAuthError] = useState(null);
  const [isOnline, setIsOnline] = useState(
    typeof navigator !== "undefined" ? navigator.onLine : true
  );

  const [accessStatus, setAccessStatus] = useState("loading"); // "loading" | "authorized" | "denied" | "error"
  const [storeWorkspace, setStoreWorkspace] = useState(null);
  const [ownerEmail, setOwnerEmail] = useState(ADMIN_EMAIL);
  const [isAdmin, setIsAdmin] = useState(false);
  const [allowedEmails, setAllowedEmails] = useState([]);
  const [memberPermissions, setMemberPermissions] = useState({});
  const [permissions, setPermissions] = useState(readOnlyPermissions());
  const [returns, setReturns] = useState([]);
  const [history, setHistory] = useState([]);
  const [loadingData, setLoadingData] = useState(true);
  const [loadError, setLoadError] = useState(null);
  const [usingCachedSnapshot, setUsingCachedSnapshot] = useState(false);

  // Filters
  const [searchQuery, setSearchQuery] = useState("");
  const [typeFilter, setTypeFilter] = useState("ALL");
  const [statusFilter, setStatusFilter] = useState("ALL");
  const [compFilter, setCompFilter] = useState("ALL");
  const [urgentOnly, setUrgentOnly] = useState(false);
  const [datePreset, setDatePreset] = useState("ALL");
  const [customStartIso, setCustomStartIso] = useState(() => formatIsoDate(todayEpochDay() - 7));
  const [customEndIso, setCustomEndIso] = useState(() => formatIsoDate(todayEpochDay()));

  // Modals
  const [formOpen, setFormOpen] = useState(false);
  const [editingItem, setEditingItem] = useState(null);
  const [detailItemId, setDetailItemId] = useState("");
  const [statusModalItemId, setStatusModalItemId] = useState("");
  const [deleteModalItemId, setDeleteModalItemId] = useState("");
  const [exportOpen, setExportOpen] = useState(false);
  const [teamOpen, setTeamOpen] = useState(false);
  const [receivingOpen, setReceivingOpen] = useState(false);
  const [sqlDialect, setSqlDialect] = useState("mysql");

  // Barcode Scanner
  const [scannerTarget, setScannerTarget] = useState(null); // null | "search" | "form"
  const [scannedSkuBridge, setScannedSkuBridge] = useState(null);

  // Admin Alarm & Toasts
  const [alarmMuted, setAlarmMuted] = useState(() => loadAlarmPrefs().muted);
  const [autoplayBlockedHint, setAutoplayBlockedHint] = useState(false);
  const [toasts, setToasts] = useState([]);

  const unsubRefs = useRef({ store: null, returns: null, history: null });
  const initialChimePlayedRef = useRef(false);
  const tableSectionRef = useRef(null);

  const showToast = (message, type = "info") => {
    const id = `${Date.now()}_${Math.random().toString(36).slice(2, 7)}`;
    setToasts((prev) => [...prev, { id, message, type }]);
    setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3600);
  };

  const stopListeners = () => {
    if (typeof unsubRefs.current.store === "function") {
      unsubRefs.current.store();
      unsubRefs.current.store = null;
    }
    if (typeof unsubRefs.current.returns === "function") {
      unsubRefs.current.returns();
      unsubRefs.current.returns = null;
    }
    if (typeof unsubRefs.current.history === "function") {
      unsubRefs.current.history();
      unsubRefs.current.history = null;
    }
  };

  useEffect(() => {
    const onOnline = () => setIsOnline(true);
    const onOffline = () => setIsOnline(false);
    window.addEventListener("online", onOnline);
    window.addEventListener("offline", onOffline);
    return () => {
      window.removeEventListener("online", onOnline);
      window.removeEventListener("offline", onOffline);
    };
  }, []);

  useEffect(() => {
    getRedirectResult(auth).catch((err) => {
      if (err?.code) setAuthError(err);
    });
  }, []);

  const clearWorkspaceState = () => {
    setAccessStatus("loading");
    setStoreWorkspace(null);
    setOwnerEmail(ADMIN_EMAIL);
    setIsAdmin(false);
    setAllowedEmails([]);
    setMemberPermissions({});
    setPermissions(readOnlyPermissions());
    setReturns([]);
    setHistory([]);
    setLoadingData(false);
    setLoadError(null);
    setUsingCachedSnapshot(false);
    setFormOpen(false);
    setEditingItem(null);
    setDetailItemId("");
    setStatusModalItemId("");
    setDeleteModalItemId("");
    setExportOpen(false);
    setTeamOpen(false);
    setReceivingOpen(false);
    setScannerTarget(null);
    initialChimePlayedRef.current = false;
  };

  const ensureMainStoreAndMigrateIfNeeded = async (activeUser) => {
    const uid = activeUser.uid;
    const emailLower = String(activeUser.email || "").trim().toLowerCase();
    const hasGoogleProvider =
      Array.isArray(activeUser.providerData) &&
      activeUser.providerData.some((p) => p?.providerId === "google.com");

    if (!emailLower || activeUser.emailVerified === false || !hasGoogleProvider) {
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
      await setDoc(storeRef, {
        storeId: MAIN_STORE_ID,
        storeName: MAIN_STORE_NAME,
        ownerUid: uid,
        ownerEmail: ADMIN_EMAIL,
        allowedEmails: [ADMIN_EMAIL],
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
    const callerIsAdmin = emailLower === activeOwnerEmail;

    if (!callerIsAdmin && !normalizedAllowed.includes(emailLower)) {
      return { status: "denied", userEmail: emailLower, adminEmail: activeOwnerEmail };
    }

    if (!callerIsAdmin) {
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

    if (workspace.ownerUid !== uid) {
      await updateDoc(storeRef, {
        ownerUid: uid,
        updatedAt: serverTimestamp()
      });
      workspace = { ...workspace, ownerUid: uid };
    }

    const safeDisplayName = (activeUser.displayName || "").trim().slice(0, 100);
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
  };

  const startFirestoreListeners = (emailLower) => {
    const storeRef = doc(db, "stores", MAIN_STORE_ID);
    const returnsQuery = query(
      collection(db, "stores", MAIN_STORE_ID, "returns"),
      where("allowedEmails", "array-contains", emailLower)
    );
    const historyQuery = query(
      collection(db, "stores", MAIN_STORE_ID, "return_history"),
      where("allowedEmails", "array-contains", emailLower)
    );

    unsubRefs.current.store = onSnapshot(
      storeRef,
      (snapshot) => {
        if (!snapshot.exists()) return;
        const data = snapshot.data() || {};
        const activeOwnerEmail = String(data.ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
        const allowed = normalizeAllowedEmails(data.allowedEmails, activeOwnerEmail);
        const callerIsAdmin = emailLower === activeOwnerEmail;
        const sanitized = sanitizeMemberPermissionsMap(data.memberPermissions, allowed, activeOwnerEmail);

        if (!callerIsAdmin && !allowed.includes(emailLower)) {
          stopListeners();
          clearCachedWorkspace(emailLower);
          setAccessStatus("denied");
          setTeamOpen(false);
          return;
        }

        if (!callerIsAdmin) setTeamOpen(false);
        setStoreWorkspace(data);
        setOwnerEmail(activeOwnerEmail);
        setIsAdmin(callerIsAdmin);
        setAllowedEmails(allowed);
        setMemberPermissions(sanitized);
        setPermissions(callerIsAdmin ? fullPermissions() : getEffectiveMemberPermissions(data, emailLower));
      },
      (err) => {
        if (err?.code === "permission-denied") {
          stopListeners();
          setAccessStatus("denied");
          setTeamOpen(false);
        }
      }
    );

    unsubRefs.current.returns = onSnapshot(
      returnsQuery,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => {
            const dateDiff = Number(b.requestDateEpochDay || 0) - Number(a.requestDateEpochDay || 0);
            if (dateDiff !== 0) return dateDiff;
            return String(b.returnNumber || "").localeCompare(String(a.returnNumber || ""));
          });
        setReturns(list);
        setLoadingData(false);
        setLoadError(null);
        setUsingCachedSnapshot(false);
        upsertCatalogEntries(list);
      },
      (error) => {
        setLoadingData(false);
        setLoadError(error?.message || "Gagal memuat data retur Toko Utama.");
      }
    );

    unsubRefs.current.history = onSnapshot(
      historyQuery,
      (snapshot) => {
        const list = snapshot.docs
          .map((d) => ({ id: d.id, ...d.data() }))
          .sort((a, b) => (b.changedAt?.seconds || 0) - (a.changedAt?.seconds || 0));
        setHistory(list);
      },
      (error) => {
        console.warn("History listener warning:", error);
      }
    );
  };

  const initializeSessionWorkspace = async (activeUser) => {
    stopListeners();
    const emailLower = String(activeUser.email || "").trim().toLowerCase();
    setAccessStatus("loading");
    setLoadingData(true);
    setLoadError(null);

    // Pre-hydrasi instan dari cache localStorage sambil menunggu Firestore real-time
    const cached = loadCachedWorkspace(emailLower);
    if (cached && Array.isArray(cached.returns)) {
      setReturns(cached.returns);
      setHistory(Array.isArray(cached.history) ? cached.history : []);
      if (cached.storeWorkspace) setStoreWorkspace(cached.storeWorkspace);
      if (cached.ownerEmail) setOwnerEmail(cached.ownerEmail);
      setIsAdmin(Boolean(cached.isAdmin));
      setAllowedEmails(Array.isArray(cached.allowedEmails) ? cached.allowedEmails : []);
      setMemberPermissions(cached.memberPermissions || {});
      setPermissions(cached.permissions || readOnlyPermissions());
      setUsingCachedSnapshot(true);
    } else {
      setReturns([]);
      setHistory([]);
    }

    try {
      const res = await ensureMainStoreAndMigrateIfNeeded(activeUser);
      if (res.status === "denied") {
        clearCachedWorkspace(emailLower);
        setAccessStatus("denied");
        setOwnerEmail(res.adminEmail || ADMIN_EMAIL);
        setLoadingData(false);
        setUsingCachedSnapshot(false);
        return;
      }

      setAccessStatus("authorized");
      setOwnerEmail(res.ownerEmail || ADMIN_EMAIL);
      setIsAdmin(res.isAdmin);
      setStoreWorkspace(res.store);
      setAllowedEmails(res.allowedEmails);
      setMemberPermissions(res.memberPermissions || {});
      setPermissions(res.permissions || readOnlyPermissions());
      startFirestoreListeners(emailLower);
    } catch (err) {
      if (cached && Array.isArray(cached.returns) && cached.returns.length > 0 && !navigator.onLine) {
        setAccessStatus("authorized");
        setLoadingData(false);
        setUsingCachedSnapshot(true);
        showToast("Menampilkan cache localStorage (mode offline).", "info");
      } else {
        setAccessStatus("error");
        setLoadingData(false);
        setLoadError(err?.message || "Gagal menginisialisasi ruang kerja toko.");
      }
    }
  };

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (nextUser) => {
      stopListeners();
      setUser(nextUser || null);
      setAuthError(null);
      if (!nextUser) {
        clearWorkspaceState();
        return;
      }
      await initializeSessionWorkspace(nextUser);
    });
    return () => {
      stopListeners();
      unsub();
    };
  }, []);

  // Persist snapshot terbaru ke localStorage setiap kali workspace atau retur berubah
  useEffect(() => {
    if (!user || accessStatus !== "authorized" || loadingData) return;
    const emailLower = String(user.email || "").trim().toLowerCase();
    saveCachedWorkspace(emailLower, {
      storeWorkspace,
      ownerEmail,
      isAdmin,
      allowedEmails,
      memberPermissions,
      permissions,
      returns,
      history
    });
  }, [user, accessStatus, loadingData, storeWorkspace, ownerEmail, isAdmin, allowedEmails, memberPermissions, permissions, returns, history]);

  // Derived data & Urgent alarm calculation
  const todayDay = todayEpochDay();

  const urgentItems = useMemo(
    () => returns.filter((item) => getUrgentInfo(item, todayDay).isUrgent),
    [returns, todayDay]
  );

  const urgentBreakdown = useMemo(() => {
    let deadlineCount = 0;
    let staleCount = 0;
    urgentItems.forEach((item) => {
      const info = getUrgentInfo(item, todayDay);
      if (info.isDeadlineAlert) deadlineCount++;
      if (info.isStale14Days) staleCount++;
    });
    return { deadlineCount, staleCount };
  }, [urgentItems, todayDay]);

  const supplierGroups = useMemo(
    () => buildSupplierReceivingGroups(returns, todayDay),
    [returns, todayDay]
  );

  // Mainkan nada alarm lembut saat halaman dibuka jika ada kasus mendesak dan tidak di-mute
  useEffect(() => {
    if (accessStatus !== "authorized" || loadingData || initialChimePlayedRef.current) return;
    if (urgentItems.length === 0) return;
    initialChimePlayedRef.current = true;
    if (alarmMuted) return;

    playAdminAlertChime().then((played) => {
      if (!played) {
        setAutoplayBlockedHint(true);
      }
    });
  }, [accessStatus, loadingData, urgentItems.length, alarmMuted]);

  const filteredReturns = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    let startEpoch = null;
    let endEpoch = null;

    if (datePreset === "TODAY") {
      startEpoch = todayDay;
      endEpoch = todayDay;
    } else if (datePreset === "LAST_7_DAYS") {
      startEpoch = todayDay - 6;
      endEpoch = todayDay;
    } else if (datePreset === "LAST_30_DAYS") {
      startEpoch = todayDay - 29;
      endEpoch = todayDay;
    } else if (datePreset === "CUSTOM") {
      const s = customStartIso ? Math.floor(Date.parse(customStartIso) / 86400000) : todayDay;
      const e = customEndIso ? Math.floor(Date.parse(customEndIso) / 86400000) : todayDay;
      startEpoch = Math.min(s, e);
      endEpoch = Math.max(s, e);
    }

    return returns.filter((item) => {
      if (typeFilter !== "ALL" && item.returnType !== typeFilter) return false;
      if (statusFilter !== "ALL" && item.status !== statusFilter) return false;
      if (compFilter !== "ALL" && (item.resolutionType || "NONE") !== compFilter) return false;
      if (urgentOnly && !getUrgentInfo(item, todayDay).isUrgent) return false;
      if (startEpoch !== null && endEpoch !== null) {
        const d = Number(item.requestDateEpochDay || 0);
        if (d < startEpoch || d > endEpoch) return false;
      }
      if (q) {
        const hay = [
          item.returnNumber,
          item.itemName,
          item.sku,
          item.partnerName,
          item.staffName,
          item.reason,
          item.deductionInvoiceNo
        ]
          .join(" ")
          .toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [
    returns,
    searchQuery,
    typeFilter,
    statusFilter,
    compFilter,
    urgentOnly,
    datePreset,
    customStartIso,
    customEndIso,
    todayDay
  ]);

  const financial = useMemo(() => computeFinancialSummary(filteredReturns), [filteredReturns]);

  // Actions
  const handleGoogleSignIn = async () => {
    setAuthError(null);
    setAuthBusy(true);
    try {
      await signInWithPopup(auth, googleProvider);
    } catch (err) {
      if (err?.code === "auth/popup-blocked" || err?.code === "auth/operation-not-supported-in-this-environment") {
        await signInWithRedirect(auth, googleProvider);
        return;
      }
      setAuthError(err);
    } finally {
      setAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    const emailLower = String(user?.email || "").trim().toLowerCase();
    stopListeners();
    clearCachedWorkspace(emailLower);
    clearWorkspaceState();
    await signOut(auth);
    showToast("Berhasil keluar dari akun Google.");
  };

  const fetchActiveStoreMembership = async () => {
    const storeSnap = await getDoc(doc(db, "stores", MAIN_STORE_ID));
    if (!storeSnap.exists()) throw new Error("Ruang kerja toko tidak ditemukan.");
    const data = storeSnap.data() || {};
    const activeOwner = String(data.ownerEmail || ADMIN_EMAIL).trim().toLowerCase() || ADMIN_EMAIL;
    const allowed = normalizeAllowedEmails(data.allowedEmails, activeOwner);
    const caller = String(user?.email || "").trim().toLowerCase();
    if (!allowed.includes(caller)) {
      throw new Error("Akun Anda belum terdaftar di toko ini.");
    }
    const callerPerms = getEffectiveMemberPermissions(data, caller);
    return { ownerEmail: activeOwner, allowedEmails: allowed, permissions: callerPerms };
  };

  const handleSaveReturn = async ({ editingId, existingItem, payload }) => {
    if (!user || accessStatus !== "authorized") return false;
    const uid = user.uid;
    try {
      const { ownerEmail: activeOwner, allowedEmails: allowed, permissions: freshPerms } =
        await fetchActiveStoreMembership();
      const batch = writeBatch(db);
      const returnsCol = collection(db, "stores", MAIN_STORE_ID, "returns");
      const historyCol = collection(db, "stores", MAIN_STORE_ID, "return_history");

      if (!editingId) {
        if (!freshPerms.create) throw new Error("Akun Anda tidak memiliki izin mencatat retur baru.");
        const docRef = doc(returnsCol);
        const histRef = doc(historyCol);
        batch.set(docRef, {
          userId: uid,
          ownerEmail: activeOwner,
          allowedEmails: allowed,
          ...payload,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp()
        });
        batch.set(histRef, {
          userId: uid,
          ownerEmail: activeOwner,
          allowedEmails: allowed,
          returnId: docRef.id,
          returnNumber: payload.returnNumber,
          previousStatus: "NONE",
          newStatus: payload.status,
          resolutionType: payload.resolutionType,
          followUpNote: payload.followUpNote || "Pengajuan retur baru dicatat",
          changedBy: payload.staffName,
          changedAt: serverTimestamp()
        });
        await batch.commit();
        upsertCatalogEntries([payload]);
        showToast("Data retur berhasil disimpan ke toko.", "success");
      } else {
        if (!freshPerms.edit) throw new Error("Akun Anda tidak memiliki izin mengedit data retur.");
        const effectiveStatus = freshPerms.updateStatus ? payload.status : (existingItem?.status || payload.status);
        const effectiveResolution = freshPerms.updateStatus
          ? payload.resolutionType
          : (existingItem?.resolutionType || payload.resolutionType);
        const effectiveInvoice = freshPerms.updateStatus
          ? payload.deductionInvoiceNo
          : (existingItem?.deductionInvoiceNo || "");

        const docRef = doc(returnsCol, editingId);
        batch.update(docRef, {
          ...payload,
          status: effectiveStatus,
          resolutionType: effectiveResolution,
          deductionInvoiceNo: effectiveInvoice,
          updatedAt: serverTimestamp()
        });

        if (existingItem && existingItem.status !== effectiveStatus) {
          const histRef = doc(historyCol);
          batch.set(histRef, {
            userId: uid,
            ownerEmail: activeOwner,
            allowedEmails: allowed,
            returnId: editingId,
            returnNumber: payload.returnNumber,
            previousStatus: existingItem.status,
            newStatus: effectiveStatus,
            resolutionType: effectiveResolution,
            followUpNote: payload.followUpNote,
            changedBy: (user.displayName || payload.staffName || "Kasir Toko").slice(0, 80),
            changedAt: serverTimestamp()
          });
        }
        await batch.commit();
        upsertCatalogEntries([payload]);
        showToast("Perubahan data retur tersinkron ke Toko Utama.", "success");
      }
      return true;
    } catch (err) {
      showToast(`Gagal menyimpan: ${err.message}`, "error");
      return false;
    }
  };

  const handleUpdateStatus = async (item, { status, resolutionType, deductionInvoiceNo, followUpNote, changedBy }) => {
    if (!user || accessStatus !== "authorized") return false;
    const uid = user.uid;
    try {
      const { ownerEmail: activeOwner, allowedEmails: allowed, permissions: freshPerms } =
        await fetchActiveStoreMembership();
      if (!freshPerms.updateStatus) {
        throw new Error("Akun Anda tidak memiliki izin mengubah status retur.");
      }
      const batch = writeBatch(db);
      const docRef = doc(db, "stores", MAIN_STORE_ID, "returns", item.id);
      const histRef = doc(collection(db, "stores", MAIN_STORE_ID, "return_history"));

      batch.update(docRef, {
        status,
        resolutionType,
        deductionInvoiceNo,
        followUpNote,
        updatedAt: serverTimestamp()
      });
      batch.set(histRef, {
        userId: uid,
        ownerEmail: activeOwner,
        allowedEmails: allowed,
        returnId: item.id,
        returnNumber: item.returnNumber,
        previousStatus: item.status || "WAITING",
        newStatus: status,
        resolutionType,
        followUpNote,
        changedBy,
        changedAt: serverTimestamp()
      });
      await batch.commit();
      showToast("Status retur & riwayat diperbarui.", "success");
      return true;
    } catch (err) {
      showToast(`Gagal mengubah status: ${err.message}`, "error");
      return false;
    }
  };

  const handleReceivingMarkCompleted = async (item, invoiceInput) => {
    const cleanResolution = item.resolutionType && item.resolutionType !== "NONE"
      ? item.resolutionType
      : "EXCHANGE";
    const cleanInvoice = cleanResolution === "CREDIT_NOTE"
      ? (invoiceInput || item.deductionInvoiceNo || "").trim().slice(0, 60)
      : (item.deductionInvoiceNo || "");
    const note = cleanResolution === "CREDIT_NOTE" && cleanInvoice
      ? `Selesai dicek saat barang datang (Potong Faktur: ${cleanInvoice})`
      : "Sudah dibawa / diselesaikan saat kedatangan barang supplier";

    return handleUpdateStatus(item, {
      status: "COMPLETED",
      resolutionType: cleanResolution,
      deductionInvoiceNo: cleanInvoice,
      followUpNote: note,
      changedBy: (user?.displayName || "Admin Toko").slice(0, 80)
    });
  };

  const handleDeleteReturn = async (item) => {
    if (!user || !isAdmin) {
      showToast("Hanya Admin Toko Utama yang boleh menghapus data retur.", "error");
      return false;
    }
    try {
      const callerEmail = String(user.email || "").trim().toLowerCase();
      const docRef = doc(db, "stores", MAIN_STORE_ID, "returns", item.id);
      const allHistSnap = await getDocs(
        query(
          collection(db, "stores", MAIN_STORE_ID, "return_history"),
          where("allowedEmails", "array-contains", callerEmail)
        )
      );
      const ops = [{ type: "delete", ref: docRef }];
      allHistSnap.forEach((hDoc) => {
        if (hDoc.data()?.returnId === item.id) {
          ops.push({ type: "delete", ref: hDoc.ref });
        }
      });
      await commitChunkedOps(ops);
      showToast("Data retur berhasil dihapus.", "success");
      return true;
    } catch (err) {
      showToast(`Gagal menghapus data: ${err.message}`, "error");
      return false;
    }
  };

  const syncAllowedEmailsEverywhere = async (updatedAllowed, updatedMemberPermissions) => {
    const callerEmail = String(user?.email || ownerEmail || ADMIN_EMAIL).trim().toLowerCase();
    const normalized = normalizeAllowedEmails(updatedAllowed, ownerEmail);
    const sanitizedPerms = sanitizeMemberPermissionsMap(
      updatedMemberPermissions !== undefined ? updatedMemberPermissions : memberPermissions,
      normalized,
      ownerEmail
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
    setAllowedEmails(normalized);
    setMemberPermissions(sanitizedPerms);
  };

  const handleRenameStore = async (cleanName) => {
    if (!isAdmin) return;
    try {
      await updateDoc(doc(db, "stores", MAIN_STORE_ID), {
        storeName: cleanName,
        updatedAt: serverTimestamp()
      });
      setStoreWorkspace((prev) => (prev ? { ...prev, storeName: cleanName } : prev));
      showToast(`Nama toko diperbarui menjadi ${cleanName}.`, "success");
    } catch (err) {
      showToast(`Gagal mengubah nama toko: ${err.message}`, "error");
    }
  };

  const handleAddMember = async (email, initialPerms) => {
    if (!isAdmin) return false;
    try {
      const nextPerms = { ...memberPermissions, [email]: initialPerms };
      await syncAllowedEmailsEverywhere([...allowedEmails, email], nextPerms);
      showToast(`Email ${email} ditambahkan ke toko.`, "success");
      return true;
    } catch (err) {
      showToast(`Gagal menambah anggota: ${err.message}`, "error");
      return false;
    }
  };

  const handleToggleMemberPerm = async (memberEmail, permKey, checked) => {
    if (!isAdmin || memberEmail === ownerEmail) return;
    const current = normalizePermissionsObj(memberPermissions?.[memberEmail]);
    const updated = { ...current, [permKey]: checked };
    const nextMap = sanitizeMemberPermissionsMap(
      { ...memberPermissions, [memberEmail]: updated },
      allowedEmails,
      ownerEmail
    );
    try {
      await updateDoc(doc(db, "stores", MAIN_STORE_ID), {
        memberPermissions: nextMap,
        updatedAt: serverTimestamp()
      });
      setMemberPermissions(nextMap);
      showToast(`Hak tugas ${memberEmail} diperbarui.`, "success");
    } catch (err) {
      showToast(`Gagal mengubah hak tugas: ${err.message}`, "error");
    }
  };

  const handleTransferOwnership = async (targetEmail) => {
    if (!isAdmin || !targetEmail || targetEmail === ownerEmail) return;
    try {
      const currentOwner = ownerEmail;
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

      const reorderedAllowed = normalizeAllowedEmails(allowedEmails, targetEmail);
      const nextPerms = sanitizeMemberPermissionsMap(
        { ...memberPermissions, [currentOwner]: fullPermissions() },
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

      setOwnerEmail(targetEmail);
      setIsAdmin(false);
      setAllowedEmails(reorderedAllowed);
      setMemberPermissions(nextPerms);
      setPermissions(fullPermissions());
      setTeamOpen(false);
      showToast(`Kepemilikan Admin Utama ditransfer ke ${targetEmail}.`, "success");
    } catch (err) {
      showToast(`Gagal mentransfer kepemilikan: ${err.message}`, "error");
    }
  };

  const handleRemoveMember = async (emailToRemove) => {
    if (!isAdmin || !emailToRemove || emailToRemove === ownerEmail) return;
    try {
      const nextList = allowedEmails.filter((item) => item !== emailToRemove);
      const nextPerms = { ...memberPermissions };
      delete nextPerms[emailToRemove];
      await syncAllowedEmailsEverywhere(nextList, nextPerms);
      showToast(`Akses ${emailToRemove} dicabut dari toko.`, "success");
    } catch (err) {
      showToast(`Gagal mencabut akses: ${err.message}`, "error");
    }
  };

  const toggleAlarmMuted = () => {
    const nextMuted = !alarmMuted;
    setAlarmMuted(nextMuted);
    saveAlarmPrefs({ muted: nextMuted });
    setAutoplayBlockedHint(false);
    showToast(nextMuted ? "Alarm suara admin dimatikan (Mute)." : "Alarm suara admin diaktifkan.", "info");
  };

  const handleTestAlarm = async () => {
    setAutoplayBlockedHint(false);
    const played = await playAdminAlertChime();
    if (played) {
      showToast("Nada alarm peringatan admin diputar.", "success");
    } else {
      showToast("Browser belum mendukung atau memblokir audio Web Audio API.", "error");
    }
  };

  const generateNextReturnNumber = (epochDay) => {
    const prefix = `RTR-${formatCompactDate(epochDay)}-`;
    let maxSeq = 0;
    returns.forEach((item) => {
      if (String(item.returnNumber || "").startsWith(prefix)) {
        const seq = Number.parseInt(item.returnNumber.slice(prefix.length), 10);
        if (Number.isFinite(seq) && seq > maxSeq) maxSeq = seq;
      }
    });
    return `${prefix}${String(maxSeq + 1).padStart(3, "0")}`;
  };

  const storeName = storeWorkspace?.storeName || MAIN_STORE_NAME;
  const canCreate = accessStatus === "authorized" && (isAdmin || permissions.create);
  const canEdit = accessStatus === "authorized" && (isAdmin || permissions.edit);
  const canUpdateStatus = accessStatus === "authorized" && (isAdmin || permissions.updateStatus);
  const canExport = accessStatus === "authorized" && (isAdmin || permissions.export);

  const detailItem = returns.find((r) => r.id === detailItemId) || null;
  const statusModalItem = returns.find((r) => r.id === statusModalItemId) || null;
  const deleteModalItem = returns.find((r) => r.id === deleteModalItemId) || null;

  const filterSummaryText = (() => {
    const parts = [];
    if (typeFilter === "SUPPLIER") parts.push("Ke Supplier");
    else if (typeFilter === "CUSTOMER") parts.push("Pelanggan");
    if (statusFilter !== "ALL") parts.push(getStatusInfo(statusFilter).label);
    if (compFilter !== "ALL") parts.push(getCompensationInfo(compFilter).shortLabel);
    if (urgentOnly) parts.push("Daftar Mendesak");
    if (datePreset !== "ALL") parts.push(datePreset);
    return parts.length > 0 ? parts.join(" • ") : "Semua Data";
  })();

  // Auth loading splash
  if (user === undefined) {
    return html`
      <div className="min-h-screen flex items-center justify-center p-6 bg-[#F4F7FB]">
        <div className="rounded-2xl bg-white border border-slate-200 px-6 py-5 shadow-sm flex items-center gap-3">
          <${Icons.Loader2} className="w-5 h-5 animate-spin text-blue-600" />
          <span className="text-sm font-semibold text-slate-700">Memeriksa sesi Google Toko Utama...</span>
        </div>
      </div>
    `;
  }

  // Google Sign-In screen
  if (user === null) {
    const unauthorizedHost = typeof window !== "undefined" ? (window.location.hostname || "returmart.vercel.app") : "";
    const projectId = FIREBASE_CONFIG.projectId || "";
    return html`
      <div className="min-h-screen flex items-center justify-center p-4 bg-gradient-to-br from-blue-50 via-[#F4F7FB] to-sky-100">
        <div className="w-full max-w-md rounded-3xl bg-white border border-slate-200/90 shadow-xl p-7 sm:p-8 text-center space-y-5">
          <div className="w-16 h-16 rounded-2xl bg-gradient-to-br from-blue-600 to-blue-800 text-white flex items-center justify-center mx-auto shadow-lg shadow-blue-600/25">
            <${Icons.PackageCheck} className="w-8 h-8" />
          </div>

          <div className="space-y-1.5">
            <h1 className="text-2xl font-extrabold text-slate-900 tracking-tight">ReturMart Online</h1>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Pantau retur barang minimarket real-time di browser maupun Android dengan Scan Barcode, Kompensasi, dan Alarm Kedatangan Supplier.
            </p>
          </div>

          <div className="rounded-2xl bg-slate-50 border border-slate-200/80 p-4 text-left space-y-2.5 text-xs text-slate-700">
            <div className="flex items-start gap-2.5">
              <${Icons.ScanBarcode} className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
              <span><strong>Scan Barcode Kamera HP</strong> dengan auto-fill nama barang &amp; supplier</span>
            </div>
            <div className="flex items-start gap-2.5">
              <${Icons.ShieldCheck} className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
              <span><strong>Lacak Kompensasi</strong> (Tukar Guling, Potong Nota, Refund, &amp; Hangus)</span>
            </div>
            <div className="flex items-start gap-2.5">
              <${Icons.BellRing} className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
              <span><strong>Alarm Admin &amp; Cek Barang Datang</strong> agar tidak ada klaim terlewat</span>
            </div>
          </div>

          <button
            type="button"
            disabled=${authBusy}
            onClick=${handleGoogleSignIn}
            className="w-full flex items-center justify-center gap-3 px-4 py-3.5 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 hover:border-slate-400 disabled:opacity-60 font-bold text-sm text-slate-800 shadow-sm transition"
          >
            <svg width="20" height="20" viewBox="0 0 48 48" aria-hidden="true">
              <path fill="#FFC107" d="M43.611 20.083H42V20H24v8h11.303c-1.649 4.657-6.08 8-11.303 8-6.627 0-12-5.373-12-12s5.373-12 12-12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 12.955 4 4 12.955 4 24s8.955 20 20 20 20-8.955 20-20c0-1.341-.138-2.65-.389-3.917z"/>
              <path fill="#FF3D00" d="m6.306 14.691 6.571 4.819C14.655 15.108 18.961 12 24 12c3.059 0 5.842 1.154 7.961 3.039l5.657-5.657C34.046 6.053 29.268 4 24 4 16.318 4 9.656 8.337 6.306 14.691z"/>
              <path fill="#4CAF50" d="M24 44c5.166 0 9.86-1.977 13.409-5.192l-6.19-5.238A11.91 11.91 0 0 1 24 36c-5.202 0-9.619-3.317-11.283-7.946l-6.522 5.025C9.505 39.556 16.227 44 24 44z"/>
              <path fill="#1976D2" d="M43.611 20.083H42V20H24v8h11.303a12.04 12.04 0 0 1-4.087 5.571l.003-.002 6.19 5.238C36.971 39.205 44 34 44 24c0-1.341-.138-2.65-.389-3.917z"/>
            </svg>
            <span>${authBusy ? "Menghubungkan ke Google..." : "Masuk dengan Google"}</span>
          </button>

          ${authError && html`
            <div className="rounded-xl border border-rose-200 bg-rose-50 p-3.5 text-left text-xs text-rose-800 space-y-2">
              ${authError?.code === "auth/unauthorized-domain"
                ? html`
                    <div className="font-bold">Domain belum diizinkan Firebase Authentication</div>
                    <div className="flex items-center justify-between gap-2 bg-white border border-rose-200 rounded-lg px-2.5 py-1.5">
                      <code className="font-mono text-[11px] truncate">${unauthorizedHost}</code>
                      <button
                        type="button"
                        onClick=${async () => {
                          const ok = await copyTextSafe(unauthorizedHost);
                          showToast(ok ? "Domain disalin." : "Salin domain manual.", ok ? "success" : "error");
                        }}
                        className="px-2 py-1 rounded bg-rose-600 text-white text-[11px] font-bold shrink-0"
                      >
                        Salin
                      </button>
                    </div>
                    <div>
                      Tambahkan domain ini di <strong>Firebase Console → Authentication → Settings → Authorized domains</strong>, atau akses melalui <code>${projectId}.web.app</code>.
                    </div>
                  `
                : html`<div>${authError?.code === "auth/popup-closed-by-user" ? "Jendela masuk Google ditutup sebelum selesai." : (authError?.message || "Gagal masuk dengan akun Google.")}</div>`}
            </div>
          `}
        </div>
      </div>
    `;
  }

  const userPhoto = typeof user.photoURL === "string" && user.photoURL.trim().startsWith("https://")
    ? user.photoURL.trim()
    : "";
  const userEmailLower = String(user.email || "").trim().toLowerCase();

  return html`
    <div className="min-h-screen flex flex-col bg-[#F4F7FB]">
      <!-- Top Navbar -->
      <header className="sticky top-0 z-30 bg-white/95 backdrop-blur border-b border-slate-200/80 shadow-xs">
        <div className="max-w-7xl mx-auto px-3 sm:px-6 py-3 flex items-center justify-between gap-3 flex-wrap">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-blue-600 to-blue-800 text-white flex items-center justify-center shadow-sm shrink-0">
              <${Icons.Package} className="w-5 h-5" />
            </div>
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h1 className="text-base sm:text-lg font-extrabold text-slate-900 tracking-tight truncate">
                  ReturMart Online
                </h1>
                ${accessStatus === "authorized" && html`
                  <span
                    className=${`px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${
                      isAdmin
                        ? "bg-blue-50 text-blue-700 border-blue-200"
                        : "bg-slate-100 text-slate-700 border-slate-200"
                    }`}
                  >
                    ${isAdmin ? "Admin Toko" : "Staf Kasir"}
                  </span>
                `}
              </div>
              <div className="flex items-center gap-2 text-xs text-slate-600 flex-wrap">
                <span className="font-semibold text-slate-800">${storeName}</span>
                ${accessStatus === "authorized" && isAdmin && html`
                  <button
                    type="button"
                    onClick=${() => setTeamOpen(true)}
                    className="text-blue-600 hover:text-blue-800 p-0.5"
                    title="Ubah Nama Toko"
                    aria-label="Ubah Nama Toko"
                  >
                    <${Icons.Pencil} className="w-3.5 h-3.5" />
                  </button>
                `}
                <span
                  className=${`inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-[11px] font-bold ${
                    isOnline && !usingCachedSnapshot
                      ? "bg-emerald-50 text-emerald-700"
                      : "bg-amber-50 text-amber-800"
                  }`}
                >
                  <span
                    className=${`w-1.5 h-1.5 rounded-full ${
                      isOnline && !usingCachedSnapshot ? "bg-emerald-500" : "bg-amber-500"
                    }`}
                  ></span>
                  ${!isOnline ? "Mode Offline (Cache Lokal)" : usingCachedSnapshot ? "Menyinkronkan..." : "Sinkron Real-Time"}
                </span>
              </div>
            </div>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <div className="hidden md:flex items-center gap-2 rounded-full border border-slate-200 bg-slate-50 pl-1.5 pr-3 py-1">
              <div className="w-7 h-7 rounded-full bg-blue-600 text-white text-xs font-bold flex items-center justify-center overflow-hidden">
                ${userPhoto
                  ? html`<img src=${userPhoto} alt="Avatar" className="w-full h-full object-cover" />`
                  : (user.displayName || userEmailLower || "R").charAt(0).toUpperCase()}
              </div>
              <span className="text-xs font-semibold text-slate-700 max-w-[140px] truncate">
                ${user.displayName || userEmailLower || "Akun Toko"}
              </span>
            </div>

            ${accessStatus === "authorized" && html`
              <button
                type="button"
                onClick=${() => setReceivingOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-amber-500 hover:bg-amber-600 text-white text-xs font-bold shadow-sm transition"
              >
                <${Icons.Truck} className="w-4 h-4" />
                <span>Cek Barang Datang (Supplier)</span>
                ${supplierGroups.length > 0 && html`
                  <span className="px-1.5 py-0.5 rounded-full bg-white text-amber-800 text-[10px] font-extrabold">
                    ${supplierGroups.length}
                  </span>
                `}
              </button>
            `}

            ${accessStatus === "authorized" && isAdmin && html`
              <button
                type="button"
                onClick=${() => setTeamOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <${Icons.Users} className="w-4 h-4 text-slate-500" />
                <span>Kelola Toko (${allowedEmails.length || 1})</span>
              </button>
            `}

            ${canExport && html`
              <button
                type="button"
                onClick=${() => setExportOpen(true)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <${Icons.Download} className="w-4 h-4 text-slate-500" />
                <span className="hidden sm:inline">Ekspor / Cetak</span>
              </button>
            `}

            ${canCreate && html`
              <button
                type="button"
                onClick=${() => {
                  setEditingItem(null);
                  setFormOpen(true);
                }}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shadow-sm transition"
              >
                <${Icons.Plus} className="w-4 h-4" />
                <span>Catat Retur</span>
              </button>
            `}

            <button
              type="button"
              onClick=${handleSignOut}
              className="inline-flex items-center gap-1 px-2.5 py-2 rounded-xl text-xs font-semibold text-slate-600 hover:text-rose-700 hover:bg-rose-50 transition"
              title="Keluar akun"
            >
              <${Icons.LogOut} className="w-4 h-4" />
              <span className="hidden sm:inline">Keluar</span>
            </button>
          </div>
        </div>
      </header>

      <!-- Access Denied Screen -->
      ${accessStatus === "denied" && html`
        <main className="flex-1 flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-3xl bg-white border border-slate-200 shadow-lg p-7 text-center space-y-4">
            <div className="w-14 h-14 rounded-2xl bg-amber-50 text-amber-600 flex items-center justify-center mx-auto">
              <${Icons.Lock} className="w-7 h-7" />
            </div>
            <h2 className="text-xl font-extrabold text-slate-900">Akses Toko Belum Diaktifkan</h2>
            <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
              Akun Google Anda belum terdaftar dalam daftar anggota toko. Minta Admin Utama (<code className="font-mono font-semibold">${ownerEmail}</code>) menambahkan email berikut di menu <strong>Kelola Toko &amp; Anggota</strong>:
            </p>
            <div className="flex items-center justify-between gap-2 rounded-xl border border-slate-200 bg-slate-50 px-3.5 py-2.5">
              <span className="font-mono text-xs sm:text-sm font-bold text-slate-800 truncate">${userEmailLower || "-"}</span>
              <button
                type="button"
                onClick=${async () => {
                  const ok = await copyTextSafe(userEmailLower);
                  showToast(ok ? "Email disalin." : "Gagal menyalin.", ok ? "success" : "error");
                }}
                className="px-3 py-1.5 rounded-lg bg-blue-600 text-white text-xs font-bold shrink-0"
              >
                Salin Email
              </button>
            </div>
            <div className="flex items-center justify-center gap-2 pt-2">
              <button
                type="button"
                onClick=${() => initializeSessionWorkspace(user)}
                className="px-4 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Periksa Izin Lagi
              </button>
              <button
                type="button"
                onClick=${handleSignOut}
                className="px-4 py-2.5 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
              >
                Ganti Akun Google
              </button>
            </div>
          </div>
        </main>
      `}

      <!-- Main Authorized Dashboard -->
      ${accessStatus !== "denied" && html`
        <main className="max-w-7xl w-full mx-auto px-3 sm:px-6 py-5 space-y-5 flex-1">
          <!-- Banner Darurat Kasus Mendesak + Kontrol Alarm Suara -->
          ${urgentItems.length > 0
            ? html`
                <section className="rounded-2xl bg-gradient-to-r from-rose-600 via-red-600 to-orange-600 text-white p-4 sm:p-5 shadow-lg shadow-rose-600/20 border border-rose-500/40">
                  <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
                    <div className="flex items-start gap-3.5">
                      <div className="w-11 h-11 rounded-xl bg-white/20 backdrop-blur flex items-center justify-center shrink-0">
                        <${Icons.Siren} className="w-6 h-6 text-white" />
                      </div>
                      <div className="space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <h2 className="text-sm sm:text-base font-extrabold tracking-tight">
                            PERINGATAN ADMIN: ${urgentItems.length} Kasus Retur Mendesak!
                          </h2>
                          <span className="px-2 py-0.5 rounded-full bg-white/20 text-[11px] font-bold">
                            Butuh Tindak Lanjut Segera
                          </span>
                        </div>
                        <p className="text-xs sm:text-sm text-rose-50/95 leading-relaxed">
                          ${urgentBreakdown.deadlineCount > 0 ? `${urgentBreakdown.deadlineCount} barang mendekati/lewat batas klaim/expired (≤H-7)` : ""}
                          ${urgentBreakdown.deadlineCount > 0 && urgentBreakdown.staleCount > 0 ? " • " : ""}
                          ${urgentBreakdown.staleCount > 0 ? `${urgentBreakdown.staleCount} retur menggantung >14 hari belum selesai` : ""}.
                          ${autoplayBlockedHint && !alarmMuted ? " (Ketuk 'Tes Alarm' agar browser mengizinkan suara)." : ""}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 flex-wrap shrink-0">
                      <button
                        type="button"
                        onClick=${() => {
                          setUrgentOnly((prev) => !prev);
                          tableSectionRef.current?.scrollIntoView({ behavior: "smooth", block: "start" });
                        }}
                        className=${`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-extrabold shadow-sm transition ${
                          urgentOnly
                            ? "bg-slate-900 text-white"
                            : "bg-white text-rose-700 hover:bg-rose-50"
                        }`}
                      >
                        <${Icons.AlertTriangle} className="w-4 h-4" />
                        <span>${urgentOnly ? "Tampilkan Semua Retur" : "Lihat Daftar Mendesak"}</span>
                      </button>

                      <button
                        type="button"
                        onClick=${toggleAlarmMuted}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 transition"
                        title=${alarmMuted ? "Aktifkan alarm suara" : "Matikan alarm suara"}
                      >
                        ${alarmMuted
                          ? html`<${Icons.VolumeX} className="w-4 h-4" /><span>Mute</span>`
                          : html`<${Icons.Volume2} className="w-4 h-4" /><span>Unmuted</span>`}
                      </button>

                      <button
                        type="button"
                        onClick=${handleTestAlarm}
                        className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-white/15 hover:bg-white/25 text-white text-xs font-bold border border-white/25 transition"
                      >
                        <${Icons.Bell} className="w-4 h-4" />
                        <span>Tes Alarm</span>
                      </button>
                    </div>
                  </div>
                </section>
              `
            : html`
                <section className="rounded-2xl bg-white border border-slate-200/90 px-4 py-3 flex items-center justify-between gap-3 flex-wrap shadow-xs">
                  <div className="flex items-center gap-2.5 text-xs text-slate-600">
                    <${Icons.ShieldCheck} className="w-4 h-4 text-emerald-600 shrink-0" />
                    <span>
                      <strong>Status Alarm Aman:</strong> Tidak ada retur mendekati batas klaim H-7 atau menggantung &gt;14 hari.
                    </span>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick=${toggleAlarmMuted}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50 hover:bg-slate-100 text-xs font-bold text-slate-700"
                    >
                      ${alarmMuted
                        ? html`<${Icons.VolumeX} className="w-3.5 h-3.5 text-slate-500" /><span>Alarm Mute</span>`
                        : html`<${Icons.Volume2} className="w-3.5 h-3.5 text-blue-600" /><span>Alarm Aktif</span>`}
                    </button>
                    <button
                      type="button"
                      onClick=${handleTestAlarm}
                      className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
                    >
                      <${Icons.Bell} className="w-3.5 h-3.5 text-amber-600" />
                      <span>Tes Alarm</span>
                    </button>
                  </div>
                </section>
              `}

          <!-- Kartu Ringkasan KPI & Pemisahan Nilai Klaim vs Kerugian -->
          <section className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-3">
            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-slate-500">
                <span>Total Pengajuan</span>
                <${Icons.ClipboardList} className="w-4 h-4 text-blue-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${financial.totalCount}</div>
              <div className="font-mono text-xs font-semibold text-slate-500 mt-0.5 tabular-nums">
                ${formatRupiah(financial.totalValue)}
              </div>
            </div>

            <div className="rounded-2xl bg-emerald-50/70 border border-emerald-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-emerald-800">
                <span>Berhasil Diklaim</span>
                <${Icons.BadgeCheck} className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-emerald-800 mt-1 tabular-nums">
                ${formatRupiah(financial.claimedValue)}
              </div>
              <div className="text-[11px] font-medium text-emerald-700 mt-0.5">
                ${financial.claimedCount} item (Tukar Guling / Potong Nota / Refund)
              </div>
            </div>

            <div className="rounded-2xl bg-rose-50/80 border border-rose-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-bold text-rose-800">
                <span>Total Kerugian (Hangus)</span>
                <${Icons.Flame} className="w-4 h-4 text-rose-600" />
              </div>
              <div className="font-mono text-lg sm:text-xl font-extrabold text-rose-700 mt-1 tabular-nums">
                ${formatRupiah(financial.lossValue)}
              </div>
              <div className="text-[11px] font-medium text-rose-700 mt-0.5">
                ${financial.lossCount} item non-returable
              </div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-amber-700">
                <span>Menunggu</span>
                <${Icons.Clock} className="w-4 h-4 text-amber-500" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${financial.waitingCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Menunggu penjemputan</div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-sky-700">
                <span>Dikirim / Diproses</span>
                <${Icons.RefreshCw} className="w-4 h-4 text-sky-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${financial.processCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">Sedang ditindaklanjuti</div>
            </div>

            <div className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs">
              <div className="flex items-center justify-between text-xs font-semibold text-emerald-700">
                <span>Selesai</span>
                <${Icons.CheckCircle2} className="w-4 h-4 text-emerald-600" />
              </div>
              <div className="text-2xl font-extrabold text-slate-900 mt-1 tabular-nums">${financial.completedCount}</div>
              <div className="text-[11px] text-slate-500 mt-0.5">${financial.rejectedCount} ditolak</div>
            </div>
          </section>

          <!-- Toolbar Pencarian (dengan Scan Barcode) & Filter -->
          <section className="rounded-2xl bg-white border border-slate-200 p-4 shadow-xs space-y-3">
            <div className="grid grid-cols-1 md:grid-cols-12 gap-2.5">
              <div className="md:col-span-5 flex gap-2">
                <div className="relative flex-1 min-w-0">
                  <${Icons.Search} className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="search"
                    value=${searchQuery}
                    onChange=${(e) => setSearchQuery(e.target.value)}
                    placeholder="Cari nama barang, SKU/barcode, supplier, no. retur, faktur..."
                    className="w-full rounded-xl border border-slate-300 pl-9 pr-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                  />
                </div>
                <button
                  type="button"
                  onClick=${() => setScannerTarget("search")}
                  className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold shrink-0 transition"
                  title="Scan Barcode untuk mencari barang"
                >
                  <${Icons.ScanBarcode} className="w-4 h-4" />
                  <span className="hidden sm:inline">Scan</span>
                </button>
              </div>

              <div className="md:col-span-2">
                <select
                  value=${statusFilter}
                  onChange=${(e) => setStatusFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="ALL">Semua Status</option>
                  <option value="WAITING">Menunggu Dijemput</option>
                  <option value="SENT_TO_SUPPLIER">Dikirim ke Supplier</option>
                  <option value="PROCESSING">Diproses Supplier</option>
                  <option value="COMPLETED">Selesai</option>
                  <option value="REJECTED">Ditolak</option>
                </select>
              </div>

              <div className="md:col-span-3">
                <select
                  value=${compFilter}
                  onChange=${(e) => setCompFilter(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="ALL">Semua Jenis Kompensasi</option>
                  ${COMPENSATION_CHOICES.map((opt) => html`
                    <option key=${opt.key} value=${opt.key}>${opt.label}</option>
                  `)}
                  <option value="NONE">Belum Ditentukan</option>
                </select>
              </div>

              <div className="md:col-span-2">
                <select
                  value=${datePreset}
                  onChange=${(e) => setDatePreset(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-xs sm:text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30"
                >
                  <option value="ALL">Semua Tanggal</option>
                  <option value="TODAY">Hari Ini</option>
                  <option value="LAST_7_DAYS">7 Hari Terakhir</option>
                  <option value="LAST_30_DAYS">30 Hari Terakhir</option>
                  <option value="CUSTOM">Pilih Tanggal...</option>
                </select>
              </div>
            </div>

            ${datePreset === "CUSTOM" && html`
              <div className="flex items-center gap-2 flex-wrap pt-1">
                <input
                  type="date"
                  value=${customStartIso}
                  onChange=${(e) => setCustomStartIso(e.target.value || formatIsoDate(todayDay))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
                <span className="text-xs text-slate-500 font-semibold">s/d</span>
                <input
                  type="date"
                  value=${customEndIso}
                  onChange=${(e) => setCustomEndIso(e.target.value || formatIsoDate(todayDay))}
                  className="rounded-lg border border-slate-300 px-2.5 py-1.5 text-xs"
                />
              </div>
            `}

            <div className="flex items-center justify-between gap-2 flex-wrap pt-1 border-t border-slate-100">
              <div className="flex items-center gap-1.5 flex-wrap">
                ${[
                  ["ALL", "Semua Jenis"],
                  ["SUPPLIER", "Ke Supplier"],
                  ["CUSTOMER", "Pelanggan"]
                ].map(([val, label]) => html`
                  <button
                    key=${val}
                    type="button"
                    onClick=${() => setTypeFilter(val)}
                    className=${`px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                      typeFilter === val
                        ? "bg-blue-600 text-white border-blue-600"
                        : "bg-slate-50 text-slate-600 border-slate-200 hover:bg-slate-100"
                    }`}
                  >
                    ${label}
                  </button>
                `)}
                <button
                  type="button"
                  onClick=${() => setUrgentOnly((prev) => !prev)}
                  className=${`inline-flex items-center gap-1 px-3 py-1.5 rounded-full text-xs font-bold border transition ${
                    urgentOnly
                      ? "bg-rose-600 text-white border-rose-600"
                      : "bg-rose-50 text-rose-700 border-rose-200 hover:bg-rose-100"
                  }`}
                >
                  <${Icons.AlertCircle} className="w-3.5 h-3.5" />
                  <span>Mendesak (${urgentItems.length})</span>
                </button>
              </div>

              <div className="flex items-center gap-3 text-xs text-slate-500">
                <span>Menampilkan <strong className="text-slate-800">${filteredReturns.length}</strong> data</span>
                <button
                  type="button"
                  onClick=${() => {
                    setSearchQuery("");
                    setTypeFilter("ALL");
                    setStatusFilter("ALL");
                    setCompFilter("ALL");
                    setUrgentOnly(false);
                    setDatePreset("ALL");
                  }}
                  className="font-bold text-blue-600 hover:underline"
                >
                  Reset Filter
                </button>
              </div>
            </div>
          </section>

          <!-- Daftar Retur (Desktop Table & Mobile Cards) -->
          <section ref=${tableSectionRef}>
            ${loadingData && returns.length === 0
              ? html`
                  <div className="rounded-2xl bg-white border border-slate-200 p-12 text-center space-y-2">
                    <${Icons.Loader2} className="w-7 h-7 animate-spin text-blue-600 mx-auto" />
                    <div className="text-sm font-bold text-slate-800">Memuat data retur Toko Utama...</div>
                  </div>
                `
              : loadError && returns.length === 0
                ? html`
                    <div className="rounded-2xl bg-white border border-rose-200 p-10 text-center space-y-3">
                      <${Icons.WifiOff} className="w-8 h-8 text-rose-500 mx-auto" />
                      <div className="text-sm font-bold text-slate-900">Gagal Memuat Data Retur</div>
                      <p className="text-xs text-slate-600">${loadError}</p>
                      <button
                        type="button"
                        onClick=${() => initializeSessionWorkspace(user)}
                        className="px-4 py-2 rounded-xl bg-blue-600 text-white text-xs font-bold"
                      >
                        Muat Ulang
                      </button>
                    </div>
                  `
                : filteredReturns.length === 0
                  ? html`
                      <div className="rounded-2xl bg-white border border-slate-200 p-10 text-center space-y-2">
                        <${Icons.PackageOpen} className="w-9 h-9 text-slate-400 mx-auto" />
                        <div className="text-sm font-bold text-slate-800">Tidak ada data retur ditemukan</div>
                        <p className="text-xs text-slate-500">
                          Coba ubah filter atau klik <strong>+ Catat Retur</strong> untuk menambah pencatatan baru.
                        </p>
                      </div>
                    `
                  : html`
                      <div>
                        <!-- Desktop Table -->
                        <div className="hidden lg:block rounded-2xl bg-white border border-slate-200 shadow-xs overflow-hidden">
                          <div className="overflow-x-auto">
                            <table className="w-full text-left border-collapse">
                              <thead>
                                <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                                  <th className="py-3 px-4">No. Retur &amp; Tgl</th>
                                  <th className="py-3 px-4">Barang &amp; SKU</th>
                                  <th className="py-3 px-4">Mitra / Supplier</th>
                                  <th className="py-3 px-4 text-right">Qty &amp; Nilai</th>
                                  <th className="py-3 px-4">Kompensasi</th>
                                  <th className="py-3 px-4">Status &amp; Pengingat</th>
                                  <th className="py-3 px-4 text-right">Aksi</th>
                                </tr>
                              </thead>
                              <tbody className="divide-y divide-slate-100 text-sm">
                                ${filteredReturns.map((item) => {
                                  const st = getStatusInfo(item.status);
                                  const comp = getCompensationInfo(item.resolutionType);
                                  const urgent = getUrgentInfo(item, todayDay);
                                  const waUrl = buildWhatsAppUrl(item, storeName);
                                  return html`
                                    <tr
                                      key=${item.id}
                                      className=${`hover:bg-slate-50/80 transition ${
                                        urgent.isUrgent ? "bg-rose-50/35" : ""
                                      }`}
                                    >
                                      <td className="py-3 px-4 align-top">
                                        <div className="font-mono text-xs font-bold text-blue-700">${item.returnNumber}</div>
                                        <div className="text-xs text-slate-500 mt-0.5">${formatDisplayDate(item.requestDateEpochDay)}</div>
                                        ${item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined && html`
                                          <div className="text-[11px] font-semibold text-slate-600 mt-0.5">
                                            Exp/Klaim: ${formatDisplayDate(item.claimDeadlineEpochDay)}
                                          </div>
                                        `}
                                      </td>
                                      <td className="py-3 px-4 align-top max-w-[230px]">
                                        <div className="font-bold text-slate-900 leading-snug">${item.itemName}</div>
                                        <div className="font-mono text-[11px] text-slate-500 mt-0.5">SKU: ${item.sku}</div>
                                        <div className="text-[11px] text-slate-500 truncate mt-0.5">${item.reason}</div>
                                      </td>
                                      <td className="py-3 px-4 align-top max-w-[180px]">
                                        <div className="font-semibold text-slate-800">${item.partnerName}</div>
                                        <div className="text-[11px] text-slate-500 mt-0.5">
                                          ${item.returnType === "CUSTOMER" ? "Pelanggan" : "Supplier"} • ${item.staffName}
                                        </div>
                                      </td>
                                      <td className="py-3 px-4 align-top text-right whitespace-nowrap">
                                        <div className="font-bold text-slate-800">${item.quantity} ${item.unit}</div>
                                        <div className="font-mono text-xs font-bold text-slate-900 tabular-nums mt-0.5">
                                          ${formatRupiah(item.totalValue)}
                                        </div>
                                      </td>
                                      <td className="py-3 px-4 align-top">
                                        <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${comp.badgeClass}`}>
                                          ${comp.shortLabel}
                                        </span>
                                        ${item.deductionInvoiceNo && html`
                                          <div className="font-mono text-[11px] font-semibold text-violet-700 mt-1">
                                            Faktur: ${item.deductionInvoiceNo}
                                          </div>
                                        `}
                                      </td>
                                      <td className="py-3 px-4 align-top space-y-1">
                                        <div>
                                          <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${st.badgeClass}`}>
                                            ${st.label}
                                          </span>
                                        </div>
                                        ${urgent.isUrgent && html`
                                          <div className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                                            <${Icons.AlertTriangle} className="w-3 h-3 shrink-0" />
                                            <span>${urgent.reasons[0]}</span>
                                          </div>
                                        `}
                                      </td>
                                      <td className="py-3 px-4 align-top text-right">
                                        <div className="inline-flex items-center justify-end gap-1.5 flex-wrap">
                                          <a
                                            href=${waUrl}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200 text-xs font-bold transition"
                                            title="Kirim pengingat WhatsApp ke Sales"
                                          >
                                            <${Icons.MessageCircle} className="w-3.5 h-3.5" />
                                            <span>Follow-up WA</span>
                                          </a>
                                          <button
                                            type="button"
                                            onClick=${() => setDetailItemId(item.id)}
                                            className="px-2.5 py-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700"
                                          >
                                            Detail
                                          </button>
                                          ${canUpdateStatus && html`
                                            <button
                                              type="button"
                                              onClick=${() => setStatusModalItemId(item.id)}
                                              className="px-2.5 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-xs font-bold text-blue-700"
                                            >
                                              Status
                                            </button>
                                          `}
                                          ${canEdit && html`
                                            <button
                                              type="button"
                                              onClick=${() => {
                                                setEditingItem(item);
                                                setFormOpen(true);
                                              }}
                                              className="p-1.5 rounded-lg border border-slate-200 bg-white hover:bg-slate-50 text-slate-600"
                                              title="Edit Data"
                                            >
                                              <${Icons.Pencil} className="w-3.5 h-3.5" />
                                            </button>
                                          `}
                                          ${isAdmin && html`
                                            <button
                                              type="button"
                                              onClick=${() => setDeleteModalItemId(item.id)}
                                              className="p-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-600"
                                              title="Hapus Data"
                                            >
                                              <${Icons.Trash2} className="w-3.5 h-3.5" />
                                            </button>
                                          `}
                                        </div>
                                      </td>
                                    </tr>
                                  `;
                                })}
                              </tbody>
                            </table>
                          </div>
                        </div>

                        <!-- Mobile / Tablet Cards -->
                        <div className="lg:hidden space-y-3">
                          ${filteredReturns.map((item) => {
                            const st = getStatusInfo(item.status);
                            const comp = getCompensationInfo(item.resolutionType);
                            const urgent = getUrgentInfo(item, todayDay);
                            const waUrl = buildWhatsAppUrl(item, storeName);
                            return html`
                              <div
                                key=${item.id}
                                className=${`rounded-2xl border p-4 shadow-xs space-y-3 ${
                                  urgent.isUrgent ? "bg-rose-50/50 border-rose-300" : "bg-white border-slate-200"
                                }`}
                              >
                                <div className="flex items-start justify-between gap-2">
                                  <div>
                                    <div className="font-mono text-xs font-bold text-blue-700">${item.returnNumber}</div>
                                    <div className="text-sm font-extrabold text-slate-900 mt-0.5">${item.itemName}</div>
                                    <div className="font-mono text-[11px] text-slate-500">SKU: ${item.sku}</div>
                                  </div>
                                  <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border shrink-0 ${st.badgeClass}`}>
                                    ${st.label}
                                  </span>
                                </div>

                                <div className="flex items-center gap-1.5 flex-wrap">
                                  <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-bold border ${comp.badgeClass}`}>
                                    ${comp.label}
                                  </span>
                                  ${item.deductionInvoiceNo && html`
                                    <span className="px-2 py-0.5 rounded-full bg-violet-100 text-violet-800 font-mono text-[11px] font-bold">
                                      Faktur: ${item.deductionInvoiceNo}
                                    </span>
                                  `}
                                  ${urgent.isUrgent && html`
                                    <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full bg-rose-100 text-rose-700 text-[11px] font-bold">
                                      <${Icons.AlertTriangle} className="w-3 h-3" />
                                      ${urgent.reasons[0]}
                                    </span>
                                  `}
                                </div>

                                <div className="grid grid-cols-2 gap-2 text-xs bg-slate-50/90 rounded-xl p-2.5 border border-slate-100">
                                  <div>
                                    <span className="text-slate-500 block text-[11px]">Mitra / Supplier</span>
                                    <strong className="text-slate-800">${item.partnerName}</strong>
                                  </div>
                                  <div className="text-right">
                                    <span className="text-slate-500 block text-[11px]">${item.quantity} ${item.unit}</span>
                                    <strong className="font-mono text-slate-900">${formatRupiah(item.totalValue)}</strong>
                                  </div>
                                </div>

                                <div className="flex items-center justify-between gap-2 flex-wrap pt-1">
                                  <a
                                    href=${waUrl}
                                    target="_blank"
                                    rel="noopener noreferrer"
                                    className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-emerald-600 text-white text-xs font-bold"
                                  >
                                    <${Icons.MessageCircle} className="w-3.5 h-3.5" />
                                    <span>Follow-up WA</span>
                                  </a>
                                  <div className="flex items-center gap-1.5">
                                    <button
                                      type="button"
                                      onClick=${() => setDetailItemId(item.id)}
                                      className="px-3 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                                    >
                                      Detail
                                    </button>
                                    ${canUpdateStatus && html`
                                      <button
                                        type="button"
                                        onClick=${() => setStatusModalItemId(item.id)}
                                        className="px-3 py-2 rounded-xl bg-blue-50 border border-blue-200 text-xs font-bold text-blue-700"
                                      >
                                        Status
                                      </button>
                                    `}
                                    ${canEdit && html`
                                      <button
                                        type="button"
                                        onClick=${() => {
                                          setEditingItem(item);
                                          setFormOpen(true);
                                        }}
                                        className="px-2.5 py-2 rounded-xl border border-slate-200 bg-white text-xs font-bold text-slate-700"
                                      >
                                        Edit
                                      </button>
                                    `}
                                    ${isAdmin && html`
                                      <button
                                        type="button"
                                        onClick=${() => setDeleteModalItemId(item.id)}
                                        className="px-2.5 py-2 rounded-xl border border-rose-200 bg-rose-50 text-xs font-bold text-rose-700"
                                      >
                                        Hapus
                                      </button>
                                    `}
                                  </div>
                                </div>
                              </div>
                            `;
                          })}
                        </div>
                      </div>
                    `}
          </section>
        </main>
      `}

      <!-- Modals -->
      <${ReturnFormModal}
        isOpen=${formOpen}
        editingItem=${editingItem}
        nextReturnNumber=${generateNextReturnNumber(todayDay)}
        defaultStaffName=${user.displayName || "Kasir Toko"}
        canUpdateStatus=${canUpdateStatus}
        returnsList=${returns}
        scannedSkuBridge=${scannedSkuBridge}
        onClearScannedBridge=${() => setScannedSkuBridge(null)}
        onOpenScanner=${() => setScannerTarget("form")}
        onClose=${() => {
          setFormOpen(false);
          setEditingItem(null);
        }}
        onSubmit=${handleSaveReturn}
        onToast=${showToast}
      />

      <${ScannerModal}
        isOpen=${scannerTarget !== null}
        targetLabel=${scannerTarget === "search"
          ? "Scan barcode untuk mencari riwayat retur barang"
          : "Scan barcode untuk isi otomatis SKU, Nama Barang & Supplier"}
        onClose=${() => setScannerTarget(null)}
        onDetected=${(code) => {
          const mode = scannerTarget;
          setScannerTarget(null);
          if (mode === "search") {
            setSearchQuery(code);
            showToast(`Mencari barcode: ${code}`, "info");
          } else {
            setScannedSkuBridge({ code, ts: Date.now() });
          }
        }}
      />

      <${ReceivingAlertModal}
        isOpen=${receivingOpen}
        supplierGroups=${supplierGroups}
        muted=${alarmMuted}
        canUpdateStatus=${canUpdateStatus}
        onClose=${() => setReceivingOpen(false)}
        onMarkCompleted=${handleReceivingMarkCompleted}
      />

      <${StatusUpdateModal}
        item=${statusModalItem}
        defaultActor=${user.displayName || "Kasir Toko"}
        onClose=${() => setStatusModalItemId("")}
        onSubmit=${handleUpdateStatus}
        onToast=${showToast}
      />

      <${DetailModal}
        item=${detailItem}
        historyItems=${history}
        storeName=${storeName}
        canExport=${canExport}
        canUpdateStatus=${canUpdateStatus}
        canEdit=${canEdit}
        onClose=${() => setDetailItemId("")}
        onPrint=${printSingleReturnHtml}
        onOpenStatus=${(it) => setStatusModalItemId(it.id)}
        onOpenEdit=${(it) => {
          setEditingItem(it);
          setFormOpen(true);
        }}
      />

      <${DeleteConfirmModal}
        item=${deleteModalItem}
        onClose=${() => setDeleteModalItemId("")}
        onConfirm=${handleDeleteReturn}
      />

      <${ExportModal}
        isOpen=${exportOpen}
        filteredCount=${filteredReturns.length}
        filterSummary=${filterSummaryText}
        sqlDialect=${sqlDialect}
        onChangeSqlDialect=${setSqlDialect}
        onExportCsv=${() => {
          if (filteredReturns.length === 0) return showToast("Tidak ada data retur untuk diekspor.", "error");
          const csv = buildCsvContent(filteredReturns);
          const filename = `laporan_retur_${formatCompactDate(todayDay)}.csv`;
          downloadTextFile(filename, csv, "text/csv;charset=utf-8");
          showToast(`File ${filename} berhasil diunduh.`, "success");
        }}
        onExportPdf=${() => {
          if (filteredReturns.length === 0) return showToast("Tidak ada data retur untuk dicetak.", "error");
          setExportOpen(false);
          printReportHtml(filteredReturns, filterSummaryText);
        }}
        onExportSql=${() => {
          if (filteredReturns.length === 0) return showToast("Tidak ada data retur untuk diekspor ke SQL.", "error");
          const sql = buildSqlScript(sqlDialect, filteredReturns, history);
          const filename = `returmart_${sqlDialect}_${formatCompactDate(todayDay)}.sql`;
          downloadTextFile(filename, sql, "application/sql;charset=utf-8");
          showToast(`Skrip SQL (${sqlDialect.toUpperCase()}) berhasil diunduh.`, "success");
        }}
        onClose=${() => setExportOpen(false)}
      />

      <${TeamManagementModal}
        isOpen=${teamOpen}
        storeName=${storeName}
        ownerEmail=${ownerEmail}
        allowedEmails=${allowedEmails}
        memberPermissions=${memberPermissions}
        onClose=${() => setTeamOpen(false)}
        onRenameStore=${handleRenameStore}
        onAddMember=${handleAddMember}
        onToggleMemberPerm=${handleToggleMemberPerm}
        onTransferOwnership=${handleTransferOwnership}
        onRemoveMember=${handleRemoveMember}
        onToast=${showToast}
      />

      <!-- Toast Container -->
      <div className="fixed bottom-4 right-4 z-50 flex flex-col gap-2 max-w-sm pointer-events-none">
        ${toasts.map((t) => html`
          <div
            key=${t.id}
            className=${`pointer-events-auto rounded-xl px-4 py-3 shadow-lg border text-xs font-bold flex items-center gap-2 ${
              t.type === "error"
                ? "bg-rose-600 text-white border-rose-500"
                : t.type === "success"
                  ? "bg-emerald-600 text-white border-emerald-500"
                  : "bg-slate-900 text-white border-slate-700"
            }`}
          >
            <span>${t.message}</span>
          </div>
        `)}
      </div>
    </div>
  `;
}

const rootEl = document.getElementById("root");
if (rootEl) {
  createRoot(rootEl).render(html`<${App} />`);
}
