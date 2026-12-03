import { todayEpochDay, formatIsoDate } from "./exporters.js";

const CACHE_KEY_PREFIX = "returmart_workspace_cache_v2_";
const CATALOG_KEY = "returmart_sku_catalog_v1";
const ALARM_PREFS_KEY = "returmart_alarm_prefs_v1";

export const COMPENSATION_META = {
  EXCHANGE: {
    key: "EXCHANGE",
    label: "Tukar Guling (1:1)",
    shortLabel: "Tukar Guling (1:1)",
    desc: "Barang diganti fisik dengan produk baru.",
    receivingAction: "Wajib tagih pengganti fisik barang baru (1:1) ke sales/kurir.",
    badgeClass: "bg-blue-50 text-blue-700 border-blue-200",
    isClaimable: true
  },
  CREDIT_NOTE: {
    key: "CREDIT_NOTE",
    label: "Potong Nota / Faktur",
    shortLabel: "Potong Nota",
    desc: "Nilai nominal retur memotong tagihan pembelian berikutnya.",
    receivingAction: "Wajib cek potongan nominal retur di faktur/nota tagihan baru.",
    badgeClass: "bg-violet-50 text-violet-700 border-violet-200",
    isClaimable: true
  },
  REFUND: {
    key: "REFUND",
    label: "Refund Tunai / Transfer",
    shortLabel: "Refund Dana",
    desc: "Pengembalian dana tunai atau transfer dari supplier.",
    receivingAction: "Wajib tagih pengembalian dana tunai / konfirmasi transfer supplier.",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200",
    isClaimable: true
  },
  WRITE_OFF: {
    key: "WRITE_OFF",
    label: "Hangus / Musnahkan (Non-Returable)",
    shortLabel: "Hangus (Kerugian)",
    desc: "Barang rusak kelalaian toko yang tidak bisa diklaim (masuk kerugian).",
    receivingAction: "Non-returable (Hangus). Tandai selesai/dimusnahkan agar stok bersih.",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200",
    isClaimable: false
  },
  NONE: {
    key: "NONE",
    label: "Belum Ditentukan",
    shortLabel: "Belum Ditentukan",
    desc: "Jenis kompensasi belum dipilih.",
    receivingAction: "Tentukan jenis kompensasi saat serah terima dengan supplier.",
    badgeClass: "bg-slate-100 text-slate-600 border-slate-200",
    isClaimable: false
  }
};

export const COMPENSATION_CHOICES = [
  COMPENSATION_META.EXCHANGE,
  COMPENSATION_META.CREDIT_NOTE,
  COMPENSATION_META.REFUND,
  COMPENSATION_META.WRITE_OFF
];

export const STATUS_META = {
  WAITING: {
    key: "WAITING",
    label: "Menunggu Dijemput",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200"
  },
  SENT_TO_SUPPLIER: {
    key: "SENT_TO_SUPPLIER",
    label: "Dikirim ke Supplier",
    badgeClass: "bg-sky-50 text-sky-700 border-sky-200"
  },
  PROCESSING: {
    key: "PROCESSING",
    label: "Diproses Supplier",
    badgeClass: "bg-teal-50 text-teal-700 border-teal-200"
  },
  COMPLETED: {
    key: "COMPLETED",
    label: "Selesai",
    badgeClass: "bg-emerald-50 text-emerald-700 border-emerald-200"
  },
  REJECTED: {
    key: "REJECTED",
    label: "Ditolak",
    badgeClass: "bg-rose-50 text-rose-700 border-rose-200"
  }
};

export function getCompensationInfo(code) {
  return COMPENSATION_META[code] || COMPENSATION_META.NONE;
}

export function getStatusInfo(code) {
  return STATUS_META[code] || STATUS_META.WAITING;
}

export function sanitizeWhatsappInput(raw) {
  return String(raw || "")
    .replace(/[^0-9+\-() ]/g, "")
    .trim()
    .slice(0, 30);
}

export function normalizeWhatsappDigits(raw) {
  const digits = String(raw || "").replace(/\D/g, "");
  if (!digits) return "";
  if (digits.startsWith("0")) {
    return `62${digits.slice(1)}`;
  }
  return digits;
}

export function buildWhatsAppUrl(item, storeName = "Toko Utama") {
  const comp = getCompensationInfo(item.resolutionType);
  const qtyText = `${item.quantity} ${item.unit || "pcs"}`;
  const priceTotal = new Intl.NumberFormat("id-ID").format(Number(item.totalValue || 0));
  const reqDate = formatIsoDate(item.requestDateEpochDay);
  const lines = [
    `Halo Bapak/Ibu Sales *${item.partnerName || "Supplier"}*,`,
    `Mohon tindak lanjut pengajuan retur barang dari *${storeName}*:`,
    `- No. Retur: ${item.returnNumber}`,
    `- Nama Barang: ${item.itemName}`,
    `- SKU/Barcode: ${item.sku}`,
    `- Jumlah: ${qtyText} (Estimasi Rp ${priceTotal})`,
    `- Tgl Pengajuan: ${reqDate}`,
    `- Jenis Kompensasi: ${comp.label}`
  ];
  if (item.deductionInvoiceNo) {
    lines.push(`- No. Faktur Pemotong: ${item.deductionInvoiceNo}`);
  }
  if (item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined) {
    lines.push(`- Batas Klaim/Expired: ${formatIsoDate(item.claimDeadlineEpochDay)}`);
  }
  lines.push("", "Mohon konfirmasi jadwal penjemputan/penggantiannya. Terima kasih.");
  const text = encodeURIComponent(lines.join("\n"));
  const waDigits = normalizeWhatsappDigits(item.salesWhatsapp);
  if (waDigits.length >= 8) {
    return `https://wa.me/${waDigits}?text=${text}`;
  }
  return `https://wa.me/?text=${text}`;
}

export function getUrgentInfo(item, todayDay = todayEpochDay()) {
  if (!item || item.status === "COMPLETED" || item.status === "REJECTED") {
    return {
      isUrgent: false,
      isDeadlineAlert: false,
      isExpired: false,
      daysUntilDeadline: null,
      isStale14Days: false,
      daysPending: Math.max(0, todayDay - Number(item?.requestDateEpochDay || todayDay)),
      reasons: []
    };
  }

  const reqDay = Number(item.requestDateEpochDay || todayDay);
  const daysPending = Math.max(0, todayDay - reqDay);
  const staleStatuses = ["WAITING", "SENT_TO_SUPPLIER", "PROCESSING"];
  const isStale14Days = staleStatuses.includes(item.status) && daysPending > 14;

  const hasDeadline =
    item.claimDeadlineEpochDay !== null &&
    item.claimDeadlineEpochDay !== undefined &&
    Number.isFinite(Number(item.claimDeadlineEpochDay));

  const deadlineDay = hasDeadline ? Number(item.claimDeadlineEpochDay) : null;
  const daysUntilDeadline = deadlineDay !== null ? deadlineDay - todayDay : null;
  const isExpired = daysUntilDeadline !== null && daysUntilDeadline < 0;
  const isDeadlineAlert = daysUntilDeadline !== null && daysUntilDeadline <= 7;

  const reasons = [];
  if (isExpired) {
    reasons.push(`Lewat batas klaim/expired (${Math.abs(daysUntilDeadline)} hr lalu)`);
  } else if (isDeadlineAlert) {
    reasons.push(
      daysUntilDeadline === 0
        ? "Batas klaim/expired HARI INI"
        : `Batas klaim/expired H-${daysUntilDeadline}`
    );
  }
  if (isStale14Days) {
    reasons.push(`Menggantung ${daysPending} hari (>14 hr)`);
  }

  return {
    isUrgent: isDeadlineAlert || isStale14Days,
    isDeadlineAlert,
    isExpired,
    daysUntilDeadline,
    isStale14Days,
    daysPending,
    reasons
  };
}

export function computeFinancialSummary(items) {
  let totalValue = 0;
  let claimedValue = 0;
  let claimedCount = 0;
  let lossValue = 0;
  let lossCount = 0;
  let waitingCount = 0;
  let processCount = 0;
  let completedCount = 0;
  let rejectedCount = 0;

  for (const item of items) {
    const val = Number(item.totalValue || 0);
    totalValue += val;
    if (item.resolutionType === "WRITE_OFF") {
      lossValue += val;
      lossCount++;
    } else if (["EXCHANGE", "CREDIT_NOTE", "REFUND"].includes(item.resolutionType)) {
      claimedValue += val;
      claimedCount++;
    }

    if (item.status === "WAITING") waitingCount++;
    else if (item.status === "SENT_TO_SUPPLIER" || item.status === "PROCESSING") processCount++;
    else if (item.status === "COMPLETED") completedCount++;
    else if (item.status === "REJECTED") rejectedCount++;
  }

  return {
    totalCount: items.length,
    totalValue,
    claimedValue,
    claimedCount,
    lossValue,
    lossCount,
    waitingCount,
    processCount,
    completedCount,
    rejectedCount
  };
}

export function buildSupplierReceivingGroups(items, todayDay = todayEpochDay()) {
  const bySupplier = new Map();
  for (const item of items) {
    if (item.status === "COMPLETED" || item.status === "REJECTED") continue;
    // Prioritaskan retur supplier yang belum selesai; retur pelanggan tidak ditagihkan saat pengiriman supplier
    if (item.returnType !== "SUPPLIER") continue;
    const rawName = String(item.partnerName || "Supplier Tanpa Nama").trim() || "Supplier Tanpa Nama";
    const key = rawName.toLowerCase();
    if (!bySupplier.has(key)) {
      bySupplier.set(key, {
        key,
        supplierName: rawName,
        items: [],
        totalValue: 0,
        urgentCount: 0,
        exchangeCount: 0,
        creditNoteCount: 0,
        refundCount: 0,
        writeOffCount: 0
      });
    }
    const group = bySupplier.get(key);
    group.items.push(item);
    group.totalValue += Number(item.totalValue || 0);
    if (getUrgentInfo(item, todayDay).isUrgent) group.urgentCount++;
    if (item.resolutionType === "EXCHANGE") group.exchangeCount++;
    else if (item.resolutionType === "CREDIT_NOTE") group.creditNoteCount++;
    else if (item.resolutionType === "REFUND") group.refundCount++;
    else if (item.resolutionType === "WRITE_OFF") group.writeOffCount++;
  }

  return Array.from(bySupplier.values()).sort((a, b) => {
    if (b.urgentCount !== a.urgentCount) return b.urgentCount - a.urgentCount;
    return b.items.length - a.items.length;
  });
}

// LocalStorage Workspace Cache
export function loadCachedWorkspace(emailLower) {
  if (!emailLower) return null;
  try {
    const raw = window.localStorage.getItem(`${CACHE_KEY_PREFIX}${emailLower}`);
    if (!raw) return null;
    const parsed = JSON.parse(raw);
    if (!parsed || typeof parsed !== "object") return null;
    return parsed;
  } catch {
    return null;
  }
}

export function saveCachedWorkspace(emailLower, payload) {
  if (!emailLower) return;
  try {
    // Strip oversized photos if quota gets tight
    const compactReturns = (payload.returns || []).map((r) => ({
      ...r,
      photoBase64: typeof r.photoBase64 === "string" && r.photoBase64.length > 60000 ? "" : (r.photoBase64 || "")
    }));
    window.localStorage.setItem(
      `${CACHE_KEY_PREFIX}${emailLower}`,
      JSON.stringify({
        ...payload,
        returns: compactReturns,
        cachedAt: Date.now()
      })
    );
  } catch {
    // Abaikan jika storage penuh
  }
}

export function clearCachedWorkspace(emailLower) {
  if (!emailLower) return;
  try {
    window.localStorage.removeItem(`${CACHE_KEY_PREFIX}${emailLower}`);
  } catch {
    // ignore
  }
}

// LocalStorage Master Produk / Barcode Catalog
export function loadSkuCatalog() {
  try {
    const raw = window.localStorage.getItem(CATALOG_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw);
    return parsed && typeof parsed === "object" ? parsed : {};
  } catch {
    return {};
  }
}

export function saveSkuCatalog(catalog) {
  try {
    window.localStorage.setItem(CATALOG_KEY, JSON.stringify(catalog));
  } catch {
    // ignore
  }
}

export function upsertCatalogEntries(items) {
  if (!Array.isArray(items) || items.length === 0) return loadSkuCatalog();
  const catalog = loadSkuCatalog();
  let changed = false;
  for (const item of items) {
    const skuKey = String(item?.sku || "").trim().toLowerCase();
    if (!skuKey || skuKey === "-") continue;
    const nextEntry = {
      sku: String(item.sku || "").trim(),
      itemName: String(item.itemName || "").trim(),
      unit: String(item.unit || "pcs").trim() || "pcs",
      partnerName: String(item.partnerName || "").trim(),
      unitPrice: Math.max(0, Math.trunc(Number(item.unitPrice || 0))),
      salesWhatsapp: sanitizeWhatsappInput(item.salesWhatsapp || ""),
      updatedAt: Date.now()
    };
    const prev = catalog[skuKey];
    if (
      !prev ||
      prev.itemName !== nextEntry.itemName ||
      prev.unit !== nextEntry.unit ||
      prev.partnerName !== nextEntry.partnerName ||
      prev.unitPrice !== nextEntry.unitPrice ||
      (nextEntry.salesWhatsapp && prev.salesWhatsapp !== nextEntry.salesWhatsapp)
    ) {
      catalog[skuKey] = {
        ...nextEntry,
        salesWhatsapp: nextEntry.salesWhatsapp || prev?.salesWhatsapp || ""
      };
      changed = true;
    }
  }
  if (changed) saveSkuCatalog(catalog);
  return catalog;
}

export function lookupProductBySku(rawSku, returnsList = []) {
  const skuKey = String(rawSku || "").trim().toLowerCase();
  if (!skuKey) return null;

  // Prioritaskan kecocokan terbaru di daftar retur aktif lalu katalog lokalStorage
  const fromReturns = returnsList.find(
    (r) => String(r?.sku || "").trim().toLowerCase() === skuKey
  );
  if (fromReturns) {
    return {
      sku: fromReturns.sku,
      itemName: fromReturns.itemName || "",
      unit: fromReturns.unit || "pcs",
      partnerName: fromReturns.partnerName || "",
      unitPrice: Number(fromReturns.unitPrice || 0),
      salesWhatsapp: fromReturns.salesWhatsapp || ""
    };
  }

  const catalog = loadSkuCatalog();
  return catalog[skuKey] || null;
}

export function loadAlarmPrefs() {
  try {
    const raw = window.localStorage.getItem(ALARM_PREFS_KEY);
    if (!raw) return { muted: false };
    const parsed = JSON.parse(raw);
    return { muted: parsed?.muted === true };
  } catch {
    return { muted: false };
  }
}

export function saveAlarmPrefs(prefs) {
  try {
    window.localStorage.setItem(ALARM_PREFS_KEY, JSON.stringify({ muted: prefs?.muted === true }));
  } catch {
    // ignore
  }
}
