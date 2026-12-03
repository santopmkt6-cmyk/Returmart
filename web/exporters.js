// Utilitas Ekspor CSV, Skrip SQL (MySQL & SQLite), Cetak Laporan PDF, dan Kompresi Foto
// Disesuaikan 1:1 dengan format ExportUtils.kt, SqlExporter.kt, dan PhotoUtils.kt di Android.

export const RETURN_TYPE_LABELS = {
  SUPPLIER: { full: "Retur ke Supplier", short: "Ke Supplier" },
  CUSTOMER: { full: "Retur Pelanggan", short: "Pelanggan" }
};

export const STATUS_LABELS = {
  WAITING: "Menunggu",
  SENT_TO_SUPPLIER: "Dikirim ke Supplier/Gudang",
  PROCESSING: "Diproses",
  COMPLETED: "Selesai",
  REJECTED: "Ditolak"
};

export const RESOLUTION_LABELS = {
  NONE: "Belum Ditentukan",
  EXCHANGE: "Tukar Guling (1:1)",
  CREDIT_NOTE: "Potong Nota / Faktur",
  REFUND: "Refund Tunai / Transfer",
  WRITE_OFF: "Hangus / Musnahkan (Non-Returable)"
};

export function todayEpochDay() {
  const now = new Date();
  const utc = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  return Math.floor(utc / 86400000);
}

export function epochDayToDate(epochDay) {
  return new Date(Number(epochDay || 0) * 86400000);
}

export function formatIsoDate(epochDay) {
  const d = epochDayToDate(epochDay);
  const y = d.getUTCFullYear();
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const day = String(d.getUTCDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export function parseIsoDateToEpochDay(isoString) {
  if (!isoString) return todayEpochDay();
  const [y, m, d] = isoString.split("-").map(Number);
  if (!y || !m || !d) return todayEpochDay();
  return Math.floor(Date.UTC(y, m - 1, d) / 86400000);
}

export function formatCompactDate(epochDay) {
  return formatIsoDate(epochDay).replace(/-/g, "");
}

export function formatShortDate(epochDay) {
  const d = epochDayToDate(epochDay);
  const day = String(d.getUTCDate()).padStart(2, "0");
  const m = String(d.getUTCMonth() + 1).padStart(2, "0");
  const y = d.getUTCFullYear();
  return `${day}/${m}/${y}`;
}

export function formatDisplayDate(epochDay) {
  const d = epochDayToDate(epochDay);
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    timeZone: "UTC"
  }).format(d);
}

export function formatDisplayDateTime(ts) {
  if (!ts) return "Baru saja";
  const date = typeof ts.toDate === "function" ? ts.toDate() : new Date(ts);
  if (Number.isNaN(date.getTime())) return "Baru saja";
  return new Intl.DateTimeFormat("id-ID", {
    day: "2-digit",
    month: "short",
    year: "numeric",
    hour: "2-digit",
    minute: "2-digit"
  }).format(date);
}

export function formatSqlDateTime(ts, fallbackEpochDay) {
  let date;
  if (ts && typeof ts.toDate === "function") {
    date = ts.toDate();
  } else if (ts instanceof Date) {
    date = ts;
  } else {
    date = epochDayToDate(fallbackEpochDay);
  }
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, "0");
  const d = String(date.getDate()).padStart(2, "0");
  const hh = String(date.getHours()).padStart(2, "0");
  const mm = String(date.getMinutes()).padStart(2, "0");
  const ss = String(date.getSeconds()).padStart(2, "0");
  return `${y}-${m}-${d} ${hh}:${mm}:${ss}`;
}

export function formatRupiah(amount) {
  const num = Number(amount || 0);
  return "Rp " + new Intl.NumberFormat("id-ID").format(num);
}

export function escapeHtml(str) {
  return String(str ?? "")
    .replace(/&/g, "&amp;")
    .replace(/</g, "&lt;")
    .replace(/>/g, "&gt;")
    .replace(/"/g, "&quot;")
    .replace(/'/g, "&#39;");
}

const BASE64_PHOTO_REGEX = /^[A-Za-z0-9+/=]+$/;

function escapeCsv(value) {
  const clean = String(value ?? "").replace(/\r\n/g, " ").replace(/\n/g, " ").replace(/\r/g, " ");
  const trimmedStart = clean.replace(/^[ \u00A0]+/, "");
  const formulaSafe =
    trimmedStart.length > 0 && ["=", "+", "-", "@", "\t", "\r"].includes(trimmedStart[0])
      ? `'${clean}`
      : clean;
  if (formulaSafe.includes(",") || formulaSafe.includes('"') || formulaSafe.includes(";")) {
    return `"${formulaSafe.replace(/"/g, '""')}"`;
  }
  return formulaSafe;
}

export function buildCsvContent(items) {
  const header = [
    "Nomor Retur",
    "Tanggal Pengajuan",
    "Petugas / Kasir",
    "Jenis Retur",
    "Nama Supplier / Pelanggan",
    "Nama Barang",
    "SKU / Barcode",
    "Jumlah",
    "Satuan",
    "Harga Satuan (Rp)",
    "Total Nilai (Rp)",
    "Alasan Retur",
    "Status",
    "Jenis Kompensasi",
    "No. Faktur Pemotong",
    "Batas Klaim / Expired",
    "No. WA Sales",
    "Catatan Tindak Lanjut",
    "Catatan Tambahan"
  ].map(escapeCsv).join(",");

  const rows = items.map((item) => {
    const typeLabel = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).full;
    const statusLabel = STATUS_LABELS[item.status] || STATUS_LABELS.WAITING;
    const resLabel = item.resolutionType && item.resolutionType !== "NONE"
      ? (RESOLUTION_LABELS[item.resolutionType] || "-")
      : "-";
    const deadlineText =
      item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined
        ? formatShortDate(item.claimDeadlineEpochDay)
        : "-";

    return [
      item.returnNumber,
      formatShortDate(item.requestDateEpochDay),
      item.staffName,
      typeLabel,
      item.partnerName,
      item.itemName,
      item.sku,
      String(item.quantity),
      item.unit,
      String(item.unitPrice),
      String(item.totalValue),
      item.reason,
      statusLabel,
      resLabel,
      item.deductionInvoiceNo || "",
      deadlineText,
      item.salesWhatsapp || "",
      item.followUpNote || "",
      item.notes || ""
    ].map(escapeCsv).join(",");
  });

  return "\uFEFF" + [header, ...rows].join("\r\n") + "\r\n";
}

function sqlStr(raw) {
  const cleaned = String(raw ?? "")
    .replace(/\r\n/g, " ")
    .replace(/\n/g, " ")
    .replace(/\r/g, " ")
    .replace(/'/g, "''");
  return `'${cleaned}'`;
}

export function buildSqlScript(dialect, items, historyItems) {
  const label = dialect === "mysql" ? "MySQL / MariaDB" : "SQLite";
  const lines = [
    "-- ============================================================================",
    `-- ReturMart SQL Export (${label})`,
    `-- Diekspor pada: ${formatDisplayDate(todayEpochDay())}`,
    `-- Jumlah data retur: ${items.length}`,
    "-- ============================================================================",
    ""
  ];

  if (dialect === "mysql") {
    lines.push(
      "CREATE DATABASE IF NOT EXISTS returmart_db",
      "  CHARACTER SET utf8mb4",
      "  COLLATE utf8mb4_unicode_ci;",
      "",
      "USE returmart_db;",
      "",
      "CREATE TABLE IF NOT EXISTS returns (",
      "  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,",
      "  return_number VARCHAR(40) NOT NULL,",
      "  request_date DATE NOT NULL,",
      "  staff_name VARCHAR(80) NOT NULL,",
      "  return_type ENUM('SUPPLIER', 'CUSTOMER') NOT NULL,",
      "  partner_name VARCHAR(120) NOT NULL,",
      "  item_name VARCHAR(150) NOT NULL,",
      "  sku VARCHAR(60) NOT NULL,",
      "  quantity INT UNSIGNED NOT NULL,",
      "  unit VARCHAR(30) NOT NULL,",
      "  unit_price BIGINT UNSIGNED NOT NULL DEFAULT 0,",
      "  total_value BIGINT UNSIGNED NOT NULL DEFAULT 0,",
      "  reason VARCHAR(200) NOT NULL,",
      "  status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'WAITING',",
      "  resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF') NOT NULL DEFAULT 'NONE',",
      "  deduction_invoice_no VARCHAR(60) NOT NULL DEFAULT '',",
      "  claim_deadline_date DATE NULL,",
      "  sales_whatsapp VARCHAR(30) NOT NULL DEFAULT '',",
      "  follow_up_note VARCHAR(500) NOT NULL DEFAULT '',",
      "  notes TEXT NOT NULL,",
      "  has_photo TINYINT(1) NOT NULL DEFAULT 0,",
      "  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,",
      "  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,",
      "  PRIMARY KEY (id),",
      "  UNIQUE KEY uk_returns_number (return_number),",
      "  KEY idx_returns_date (request_date),",
      "  KEY idx_returns_status (status),",
      "  KEY idx_returns_type (return_type),",
      "  KEY idx_returns_sku (sku)",
      ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;",
      "",
      "CREATE TABLE IF NOT EXISTS return_status_history (",
      "  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,",
      "  return_id BIGINT UNSIGNED NOT NULL,",
      "  return_number VARCHAR(40) NOT NULL,",
      "  previous_status ENUM('NONE', 'WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'NONE',",
      "  new_status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL,",
      "  resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF') NOT NULL DEFAULT 'NONE',",
      "  follow_up_note VARCHAR(500) NOT NULL DEFAULT '',",
      "  changed_by VARCHAR(80) NOT NULL,",
      "  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,",
      "  PRIMARY KEY (id),",
      "  KEY idx_history_return_id (return_id),",
      "  KEY idx_history_changed_at (changed_at),",
      "  CONSTRAINT fk_history_return",
      "    FOREIGN KEY (return_id) REFERENCES returns (id)",
      "    ON DELETE CASCADE",
      "    ON UPDATE CASCADE",
      ") ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;"
    );
  } else {
    lines.push(
      "PRAGMA foreign_keys = ON;",
      "",
      "CREATE TABLE IF NOT EXISTS returns (",
      "  id INTEGER PRIMARY KEY AUTOINCREMENT,",
      "  return_number TEXT NOT NULL UNIQUE,",
      "  request_date TEXT NOT NULL,",
      "  staff_name TEXT NOT NULL,",
      "  return_type TEXT NOT NULL CHECK (return_type IN ('SUPPLIER', 'CUSTOMER')),",
      "  partner_name TEXT NOT NULL,",
      "  item_name TEXT NOT NULL,",
      "  sku TEXT NOT NULL,",
      "  quantity INTEGER NOT NULL CHECK (quantity >= 1),",
      "  unit TEXT NOT NULL,",
      "  unit_price INTEGER NOT NULL DEFAULT 0 CHECK (unit_price >= 0),",
      "  total_value INTEGER NOT NULL DEFAULT 0 CHECK (total_value >= 0),",
      "  reason TEXT NOT NULL,",
      "  status TEXT NOT NULL DEFAULT 'WAITING' CHECK (status IN ('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),",
      "  resolution_type TEXT NOT NULL DEFAULT 'NONE' CHECK (resolution_type IN ('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF')),",
      "  deduction_invoice_no TEXT NOT NULL DEFAULT '',",
      "  claim_deadline_date TEXT NULL,",
      "  sales_whatsapp TEXT NOT NULL DEFAULT '',",
      "  follow_up_note TEXT NOT NULL DEFAULT '',",
      "  notes TEXT NOT NULL DEFAULT '',",
      "  has_photo INTEGER NOT NULL DEFAULT 0 CHECK (has_photo IN (0, 1)),",
      "  created_at TEXT NOT NULL DEFAULT (datetime('now')),",
      "  updated_at TEXT NOT NULL DEFAULT (datetime('now'))",
      ");",
      "",
      "CREATE INDEX IF NOT EXISTS idx_returns_date ON returns(request_date);",
      "CREATE INDEX IF NOT EXISTS idx_returns_status ON returns(status);",
      "CREATE INDEX IF NOT EXISTS idx_returns_type ON returns(return_type);",
      "CREATE INDEX IF NOT EXISTS idx_returns_sku ON returns(sku);",
      "",
      "CREATE TABLE IF NOT EXISTS return_status_history (",
      "  id INTEGER PRIMARY KEY AUTOINCREMENT,",
      "  return_id INTEGER NOT NULL,",
      "  return_number TEXT NOT NULL,",
      "  previous_status TEXT NOT NULL DEFAULT 'NONE' CHECK (previous_status IN ('NONE', 'WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),",
      "  new_status TEXT NOT NULL CHECK (new_status IN ('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED')),",
      "  resolution_type TEXT NOT NULL DEFAULT 'NONE' CHECK (resolution_type IN ('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE', 'WRITE_OFF')),",
      "  follow_up_note TEXT NOT NULL DEFAULT '',",
      "  changed_by TEXT NOT NULL,",
      "  changed_at TEXT NOT NULL DEFAULT (datetime('now')),",
      "  FOREIGN KEY (return_id) REFERENCES returns(id) ON DELETE CASCADE ON UPDATE CASCADE",
      ");",
      "",
      "CREATE INDEX IF NOT EXISTS idx_history_return_id ON return_status_history(return_id);",
      "CREATE INDEX IF NOT EXISTS idx_history_changed_at ON return_status_history(changed_at);"
    );
  }

  if (items.length > 0) {
    lines.push("", "-- Data Tabel `returns`");
    items.forEach((item, idx) => {
      const sqlId = idx + 1;
      const createdStr = formatSqlDateTime(item.createdAt, item.requestDateEpochDay);
      const updatedStr = formatSqlDateTime(item.updatedAt, item.requestDateEpochDay);
      const hasPhoto = item.photoBase64 ? 1 : 0;

      const hasDead = item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined;
      const deadSql = hasDead ? sqlStr(formatIsoDate(item.claimDeadlineEpochDay)) : "NULL";

      lines.push(
        "INSERT INTO returns (" +
          "id, return_number, request_date, staff_name, return_type, partner_name, " +
          "item_name, sku, quantity, unit, unit_price, total_value, reason, " +
          "status, resolution_type, deduction_invoice_no, claim_deadline_date, sales_whatsapp, follow_up_note, notes, has_photo, created_at, updated_at" +
          ") VALUES (" +
          `${sqlId}, ${sqlStr(item.returnNumber)}, ${sqlStr(formatIsoDate(item.requestDateEpochDay))}, ` +
          `${sqlStr(item.staffName)}, ${sqlStr(item.returnType)}, ${sqlStr(item.partnerName)}, ` +
          `${sqlStr(item.itemName)}, ${sqlStr(item.sku)}, ${item.quantity}, ${sqlStr(item.unit)}, ` +
          `${item.unitPrice}, ${item.totalValue}, ${sqlStr(item.reason)}, ` +
          `${sqlStr(item.status)}, ${sqlStr(item.resolutionType || "NONE")}, ` +
          `${sqlStr(item.deductionInvoiceNo || "")}, ${deadSql}, ${sqlStr(item.salesWhatsapp || "")}, ` +
          `${sqlStr(item.followUpNote || "")}, ${sqlStr(item.notes || "")}, ${hasPhoto}, ${sqlStr(createdStr)}, ${sqlStr(updatedStr)}` +
          ");"
      );
    });

    lines.push("", "-- Data Tabel `return_status_history`");
    items.forEach((item, idx) => {
      const sqlId = idx + 1;
      const matching = historyItems
        .filter((h) => (item.id && h.returnId === item.id) || h.returnNumber === item.returnNumber)
        .sort((a, b) => (a.changedAt?.seconds || 0) - (b.changedAt?.seconds || 0));

      const entries = matching.length > 0
        ? matching
        : [{
            returnNumber: item.returnNumber,
            previousStatus: "NONE",
            newStatus: item.status,
            resolutionType: item.resolutionType || "NONE",
            followUpNote: item.followUpNote || "Status saat ekspor",
            changedBy: item.staffName || "Kasir Toko",
            changedAt: item.updatedAt || item.createdAt
          }];

      entries.forEach((h) => {
        const changedStr = formatSqlDateTime(h.changedAt, item.requestDateEpochDay);
        lines.push(
          "INSERT INTO return_status_history (" +
            "return_id, return_number, previous_status, new_status, " +
            "resolution_type, follow_up_note, changed_by, changed_at" +
            ") VALUES (" +
            `${sqlId}, ${sqlStr(h.returnNumber)}, ${sqlStr(h.previousStatus || "NONE")}, ${sqlStr(h.newStatus)}, ` +
            `${sqlStr(h.resolutionType || "NONE")}, ${sqlStr(h.followUpNote || "")}, ` +
            `${sqlStr(h.changedBy || "Kasir Toko")}, ${sqlStr(changedStr)}` +
            ");"
        );
      });
    });
  }

  return lines.join("\n") + "\n";
}

export function downloadTextFile(filename, content, mimeType) {
  const blob = new Blob([content], { type: mimeType });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function printReportHtml(items, filterSummary) {
  const printRoot = document.getElementById("print-root");
  if (!printRoot) return;

  const totalNilai = items.reduce((acc, item) => acc + Number(item.totalValue || 0), 0);
  const waitingCount = items.filter((i) => i.status === "WAITING").length;
  const processCount = items.filter((i) => i.status === "SENT_TO_SUPPLIER" || i.status === "PROCESSING").length;
  const completedCount = items.filter((i) => i.status === "COMPLETED").length;
  const rejectedCount = items.filter((i) => i.status === "REJECTED").length;

  const rowsHtml = items.map((item) => {
    const typeShort = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).short;
    const statusLabel = STATUS_LABELS[item.status] || item.status;
    return `
      <tr>
        <td class="mono">${escapeHtml(item.returnNumber)}</td>
        <td>${escapeHtml(formatShortDate(item.requestDateEpochDay))}</td>
        <td>${escapeHtml(typeShort)}<br><small>${escapeHtml(item.partnerName)}</small></td>
        <td><strong>${escapeHtml(item.itemName)}</strong><br><small class="mono">SKU: ${escapeHtml(item.sku)}</small></td>
        <td style="text-align:right;">${item.quantity} ${escapeHtml(item.unit)}</td>
        <td style="text-align:right;" class="mono">${escapeHtml(formatRupiah(item.totalValue))}</td>
        <td>${escapeHtml(statusLabel)}</td>
        <td>${escapeHtml(item.followUpNote || "-")}</td>
      </tr>
    `;
  }).join("");

  printRoot.innerHTML = `
    <h1>ReturMart — Laporan Retur Barang</h1>
    <div class="print-meta">Dicetak: ${escapeHtml(formatDisplayDate(todayEpochDay()))} &bull; Filter: ${escapeHtml(filterSummary)}</div>
    <div class="print-kpis">
      <div class="print-kpi"><div>Total Pengajuan</div><strong>${items.length} item (${escapeHtml(formatRupiah(totalNilai))})</strong></div>
      <div class="print-kpi"><div>Menunggu</div><strong>${waitingCount}</strong></div>
      <div class="print-kpi"><div>Dikirim / Diproses</div><strong>${processCount}</strong></div>
      <div class="print-kpi"><div>Selesai</div><strong>${completedCount}</strong></div>
      <div class="print-kpi"><div>Ditolak</div><strong>${rejectedCount}</strong></div>
    </div>
    <table>
      <thead>
        <tr>
          <th>No. Retur</th>
          <th>Tanggal</th>
          <th>Jenis &amp; Mitra</th>
          <th>Barang &amp; SKU</th>
          <th style="text-align:right;">Qty</th>
          <th style="text-align:right;">Total Nilai</th>
          <th>Status</th>
          <th>Tindak Lanjut</th>
        </tr>
      </thead>
      <tbody>${rowsHtml}</tbody>
    </table>
  `;
  window.print();
}

export function printSingleReturnHtml(item, historyList) {
  const printRoot = document.getElementById("print-root");
  if (!printRoot) return;

  const typeLabel = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).full;
  const statusLabel = STATUS_LABELS[item.status] || item.status;
  const resLabel = item.resolutionType && item.resolutionType !== "NONE"
    ? (RESOLUTION_LABELS[item.resolutionType] || "-")
    : "-";

  const cleanPhoto = typeof item.photoBase64 === "string" ? item.photoBase64.trim() : "";
  const photoHtml = cleanPhoto && BASE64_PHOTO_REGEX.test(cleanPhoto)
    ? `<div style="margin-top:14px;"><strong>Bukti Foto:</strong><br><img src="data:image/jpeg;base64,${escapeHtml(cleanPhoto)}" style="max-width:240px;border-radius:8px;margin-top:6px;border:1px solid #CBD5E1;" /></div>`
    : "";

  const historyHtml = historyList.length > 0
    ? `<div style="margin-top:16px;"><strong>Riwayat Perubahan Status:</strong><table><thead><tr><th>Waktu</th><th>Status</th><th>Tindak Lanjut</th><th>Petugas</th></tr></thead><tbody>` +
      historyList.map((h) => `
        <tr>
          <td>${escapeHtml(formatDisplayDateTime(h.changedAt))}</td>
          <td>${escapeHtml(STATUS_LABELS[h.newStatus] || h.newStatus)}</td>
          <td>${escapeHtml(h.followUpNote || "-")}</td>
          <td>${escapeHtml(h.changedBy || "-")}</td>
        </tr>
      `).join("") +
      `</tbody></table></div>`
    : "";

  printRoot.innerHTML = `
    <div style="border-bottom:2px solid #1565C0;padding-bottom:10px;margin-bottom:14px;">
      <h1>Bukti Pengajuan Retur Barang — ReturMart</h1>
      <div>Nomor Retur: <strong class="mono">${escapeHtml(item.returnNumber)}</strong> &bull; Status: <strong>${escapeHtml(statusLabel)}</strong></div>
    </div>
    <table>
      <tr><td style="width:36%;font-weight:600;">Tanggal Pengajuan</td><td>${escapeHtml(formatDisplayDate(item.requestDateEpochDay))}</td></tr>
      <tr><td style="font-weight:600;">Petugas / Kasir</td><td>${escapeHtml(item.staffName)}</td></tr>
      <tr><td style="font-weight:600;">Jenis Retur</td><td>${escapeHtml(typeLabel)}</td></tr>
      <tr><td style="font-weight:600;">Supplier / Pelanggan</td><td>${escapeHtml(item.partnerName)}</td></tr>
      <tr><td style="font-weight:600;">Nama Barang</td><td><strong>${escapeHtml(item.itemName)}</strong></td></tr>
      <tr><td style="font-weight:600;">SKU / Barcode</td><td class="mono">${escapeHtml(item.sku)}</td></tr>
      <tr><td style="font-weight:600;">Jumlah &amp; Harga Satuan</td><td>${item.quantity} ${escapeHtml(item.unit)} &times; ${escapeHtml(formatRupiah(item.unitPrice))}</td></tr>
      <tr><td style="font-weight:600;">Total Nilai Retur</td><td><strong class="mono">${escapeHtml(formatRupiah(item.totalValue))}</strong></td></tr>
      <tr><td style="font-weight:600;">Alasan Retur</td><td>${escapeHtml(item.reason)}</td></tr>
      <tr><td style="font-weight:600;">Jenis Kompensasi</td><td>${escapeHtml(resLabel)}${item.deductionInvoiceNo ? ` (Faktur: <span class="mono">${escapeHtml(item.deductionInvoiceNo)}</span>)` : ""}</td></tr>
      <tr><td style="font-weight:600;">Batas Klaim / Expired</td><td>${item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined ? escapeHtml(formatDisplayDate(item.claimDeadlineEpochDay)) : "-"}</td></tr>
      <tr><td style="font-weight:600;">No. WA Sales</td><td>${escapeHtml(item.salesWhatsapp || "-")}</td></tr>
      <tr><td style="font-weight:600;">Catatan Tindak Lanjut</td><td>${escapeHtml(item.followUpNote || "-")}</td></tr>
      <tr><td style="font-weight:600;">Catatan Tambahan</td><td>${escapeHtml(item.notes || "-")}</td></tr>
    </table>
    ${photoHtml}
    ${historyHtml}
  `;
  window.print();
}

// Kompres gambar menjadi raw Base64 JPEG (tanpa prefix data:image/...) agar 100% kompatibel dengan Android PhotoUtils.kt
export function compressImageFileToRawBase64(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error("Gagal membaca berkas gambar."));
    reader.onload = () => {
      const img = new Image();
      img.onerror = () => reject(new Error("Format gambar tidak didukung."));
      img.onload = () => {
        const MAX_DIM = 480;
        const MAX_B64_LEN = 180000;
        let width = img.naturalWidth || img.width;
        let height = img.naturalHeight || img.height;

        const maxSide = Math.max(width, height);
        if (maxSide > MAX_DIM) {
          const scale = MAX_DIM / maxSide;
          width = Math.max(1, Math.round(width * scale));
          height = Math.max(1, Math.round(height * scale));
        }

        const canvas = document.createElement("canvas");
        canvas.width = width;
        canvas.height = height;
        const ctx = canvas.getContext("2d");
        ctx.fillStyle = "#FFFFFF";
        ctx.fillRect(0, 0, width, height);
        ctx.drawImage(img, 0, 0, width, height);

        let quality = 0.78;
        let rawBase64 = "";
        while (quality >= 0.30) {
          const dataUrl = canvas.toDataURL("image/jpeg", quality);
          const candidate = dataUrl.split(",")[1] || "";
          if (candidate.length <= MAX_B64_LEN || quality <= 0.32) {
            rawBase64 = candidate;
            break;
          }
          quality -= 0.12;
        }

        if (!rawBase64 || rawBase64.length > 240000 || !BASE64_PHOTO_REGEX.test(rawBase64)) {
          reject(new Error("Ukuran foto masih terlalu besar atau format tidak valid setelah kompresi."));
        } else {
          resolve(rawBase64);
        }
      };
      img.src = reader.result;
    };
    reader.readAsDataURL(file);
  });
}
