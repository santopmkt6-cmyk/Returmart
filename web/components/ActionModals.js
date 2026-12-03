import { html, useState, useEffect, Icons } from "../react-deps.js";
import {
  formatDisplayDate,
  formatDisplayDateTime,
  formatRupiah,
  RETURN_TYPE_LABELS
} from "../exporters.js";
import {
  COMPENSATION_CHOICES,
  getCompensationInfo,
  getStatusInfo,
  getUrgentInfo,
  buildWhatsAppUrl
} from "../storage.js";

const BASE64_REGEX = /^[A-Za-z0-9+/=]*$/;

export function StatusUpdateModal({
  item,
  defaultActor,
  onClose,
  onSubmit,
  onToast
}) {
  const [status, setStatus] = useState("WAITING");
  const [resolutionType, setResolutionType] = useState("");
  const [deductionInvoiceNo, setDeductionInvoiceNo] = useState("");
  const [changedBy, setChangedBy] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!item) return;
    setStatus(item.status || "WAITING");
    setResolutionType(
      item.resolutionType && item.resolutionType !== "NONE" ? item.resolutionType : ""
    );
    setDeductionInvoiceNo(item.deductionInvoiceNo || "");
    setChangedBy(defaultActor || item.staffName || "Kasir Toko");
    setFollowUpNote(item.followUpNote || "");
    setSaving(false);
  }, [item, defaultActor]);

  if (!item) return null;

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!resolutionType) {
      return onToast("Pilih Jenis Kompensasi terlebih dahulu.", "error");
    }
    const cleanInvoice = deductionInvoiceNo.trim().slice(0, 60);
    if (resolutionType === "CREDIT_NOTE" && !cleanInvoice) {
      return onToast("No. Faktur Pemotong wajib diisi untuk Potong Nota / Faktur.", "error");
    }
    setSaving(true);
    try {
      const ok = await onSubmit(item, {
        status,
        resolutionType,
        deductionInvoiceNo: resolutionType === "CREDIT_NOTE" ? cleanInvoice : "",
        followUpNote: followUpNote.trim().slice(0, 500),
        changedBy: changedBy.trim().slice(0, 80) || "Kasir Toko"
      });
      if (ok) onClose();
    } finally {
      setSaving(false);
    }
  };

  return html`
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Perbarui Status &amp; Kompensasi</h3>
            <p className="text-xs text-slate-500 font-medium">${item.returnNumber} — ${item.itemName}</p>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit=${handleSubmit} className="p-5 space-y-3.5">
          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Status Baru *</label>
            <select
              value=${status}
              onChange=${(e) => setStatus(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              <option value="WAITING">Menunggu Dijemput</option>
              <option value="SENT_TO_SUPPLIER">Dikirim ke Supplier/Gudang</option>
              <option value="PROCESSING">Diproses Supplier</option>
              <option value="COMPLETED">Selesai</option>
              <option value="REJECTED">Ditolak</option>
            </select>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Kompensasi (Settlement) *</label>
            <select
              required
              value=${resolutionType}
              onChange=${(e) => setResolutionType(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              <option value="">-- Wajib Pilih Jenis Kompensasi --</option>
              ${COMPENSATION_CHOICES.map((opt) => html`
                <option key=${opt.key} value=${opt.key}>${opt.label}</option>
              `)}
            </select>
          </div>

          ${resolutionType === "CREDIT_NOTE" && html`
            <div className="rounded-xl bg-violet-50 border border-violet-200 p-3">
              <label className="block text-xs font-bold text-violet-900 mb-1">No. Faktur Pemotong *</label>
              <input
                type="text"
                required
                maxLength=${60}
                value=${deductionInvoiceNo}
                onChange=${(e) => setDeductionInvoiceNo(e.target.value)}
                placeholder="Contoh: FKT-IND-2026-0419"
                className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-600"
              />
            </div>
          `}

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Diubah Oleh *</label>
            <input
              type="text"
              required
              maxLength=${80}
              value=${changedBy}
              onChange=${(e) => setChangedBy(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            />
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Tindak Lanjut</label>
            <textarea
              rows=${3}
              maxLength=${500}
              value=${followUpNote}
              onChange=${(e) => setFollowUpNote(e.target.value)}
              placeholder="Contoh: Sudah diserahkan ke sales / nomor resi / nota kredit"
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            ></textarea>
          </div>

          <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100">
            <button
              type="button"
              onClick=${onClose}
              className="px-4 py-2 rounded-xl border border-slate-200 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled=${saving}
              className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold"
            >
              ${saving ? "Menyimpan..." : "Simpan Status"}
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}

export function DetailModal({
  item,
  historyItems,
  storeName,
  canExport,
  canUpdateStatus,
  canEdit,
  onClose,
  onPrint,
  onOpenStatus,
  onOpenEdit
}) {
  if (!item) return null;

  const st = getStatusInfo(item.status);
  const comp = getCompensationInfo(item.resolutionType);
  const urgent = getUrgentInfo(item);
  const typeLabel = (RETURN_TYPE_LABELS[item.returnType] || RETURN_TYPE_LABELS.SUPPLIER).full;
  const cleanPhoto = typeof item.photoBase64 === "string" ? item.photoBase64.trim() : "";
  const validPhoto = cleanPhoto && BASE64_REGEX.test(cleanPhoto) ? cleanPhoto : "";
  const waUrl = buildWhatsAppUrl(item, storeName);

  const itemHistory = historyItems
    .filter((h) => h.returnId === item.id || h.returnNumber === item.returnNumber)
    .sort((a, b) => (b.changedAt?.seconds || 0) - (a.changedAt?.seconds || 0));

  return html`
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div className="flex items-center gap-2.5 flex-wrap">
            <h3 className="text-base sm:text-lg font-extrabold font-mono text-slate-900">${item.returnNumber}</h3>
            <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${st.badgeClass}`}>
              ${st.label}
            </span>
            <span className=${`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-bold border ${comp.badgeClass}`}>
              ${comp.shortLabel}
            </span>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          ${urgent.isUrgent && html`
            <div className="rounded-xl bg-rose-50 border border-rose-200 px-3.5 py-2.5 text-xs font-bold text-rose-800 flex items-center gap-2">
              <${Icons.AlertTriangle} className="w-4 h-4 text-rose-600 shrink-0" />
              <span>Peringatan Mendesak: ${urgent.reasons.join(" • ")}</span>
            </div>
          `}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-sm">
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Tanggal Pengajuan</div>
              <div className="font-bold text-slate-900 mt-0.5">${formatDisplayDate(item.requestDateEpochDay)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Petugas / Kasir</div>
              <div className="font-bold text-slate-900 mt-0.5">${item.staffName}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Jenis &amp; Mitra</div>
              <div className="font-bold text-slate-900 mt-0.5">${typeLabel} — ${item.partnerName}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Barang &amp; SKU</div>
              <div className="font-bold text-slate-900 mt-0.5">${item.itemName}</div>
              <div className="font-mono text-xs text-slate-500">SKU: ${item.sku}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Jumlah &amp; Total Nilai</div>
              <div className="font-bold text-slate-900 mt-0.5">
                ${item.quantity} ${item.unit} × <span className="font-mono">${formatRupiah(item.unitPrice)}</span>
              </div>
              <div className="font-mono font-extrabold text-blue-700">${formatRupiah(item.totalValue)}</div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Jenis Kompensasi</div>
              <div className="font-bold text-slate-900 mt-0.5">${comp.label}</div>
              ${item.deductionInvoiceNo && html`
                <div className="font-mono text-xs text-violet-700 mt-0.5">Faktur: ${item.deductionInvoiceNo}</div>
              `}
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Batas Klaim / Expired</div>
              <div className="font-bold text-slate-900 mt-0.5">
                ${item.claimDeadlineEpochDay !== null && item.claimDeadlineEpochDay !== undefined
                  ? formatDisplayDate(item.claimDeadlineEpochDay)
                  : "-"}
              </div>
            </div>
            <div className="rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">No. WA Sales</div>
              <div className="font-mono font-bold text-slate-900 mt-0.5">${item.salesWhatsapp || "-"}</div>
            </div>
            <div className="sm:col-span-2 rounded-xl bg-slate-50 border border-slate-200/80 p-3">
              <div className="text-[11px] font-semibold uppercase tracking-wide text-slate-500">Alasan &amp; Catatan</div>
              <div className="font-semibold text-slate-900 mt-0.5">${item.reason}</div>
              <div className="text-xs text-slate-600 mt-1">Tindak lanjut: ${item.followUpNote || "-"}</div>
              <div className="text-xs text-slate-500 mt-0.5">Catatan: ${item.notes || "-"}</div>
            </div>
          </div>

          ${validPhoto && html`
            <div>
              <div className="text-xs font-bold text-slate-700 mb-1.5">Bukti Foto Barang</div>
              <img
                src=${`data:image/jpeg;base64,${validPhoto}`}
                alt="Bukti foto retur"
                className="max-w-full max-h-64 rounded-xl border border-slate-200"
              />
            </div>
          `}

          <div>
            <div className="text-xs font-bold text-slate-700 mb-2">Riwayat Perubahan Status</div>
            ${itemHistory.length === 0
              ? html`<div className="text-xs text-slate-500">Belum ada catatan riwayat perubahan status.</div>`
              : html`
                  <div className="space-y-2 border-l-2 border-blue-200 pl-3.5">
                    ${itemHistory.map((h) => {
                      const prevInfo = h.previousStatus && h.previousStatus !== "NONE"
                        ? getStatusInfo(h.previousStatus).label
                        : "Pencatatan Awal";
                      const newInfo = getStatusInfo(h.newStatus);
                      return html`
                        <div key=${h.id || `${h.returnId}_${h.newStatus}_${h.changedAt?.seconds || 0}`} className="rounded-xl border border-slate-200 bg-slate-50/70 p-2.5 text-xs">
                          <div className="flex items-center gap-2 flex-wrap font-semibold text-slate-700">
                            <span>${prevInfo} &rarr;</span>
                            <span className=${`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${newInfo.badgeClass}`}>
                              ${newInfo.label}
                            </span>
                          </div>
                          <div className="text-slate-700 mt-1">${h.followUpNote || "-"}</div>
                          <div className="text-[11px] text-slate-500 mt-1">
                            Oleh <strong>${h.changedBy || "Kasir Toko"}</strong> • ${formatDisplayDateTime(h.changedAt)}
                          </div>
                        </div>
                      `;
                    })}
                  </div>
                `}
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 flex-wrap px-5 py-3.5 border-t border-slate-100 bg-slate-50/70">
          <a
            href=${waUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-bold transition"
          >
            <${Icons.MessageCircle} className="w-4 h-4" />
            <span>Follow-up WA</span>
          </a>

          <div className="flex items-center gap-2 flex-wrap">
            ${canExport && html`
              <button
                type="button"
                onClick=${() => onPrint(item, itemHistory)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                <${Icons.Printer} className="w-3.5 h-3.5" />
                <span>Cetak Nota</span>
              </button>
            `}
            ${canUpdateStatus && html`
              <button
                type="button"
                onClick=${() => {
                  onClose();
                  onOpenStatus(item);
                }}
                className="px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-700"
              >
                Ubah Status
              </button>
            `}
            ${canEdit && html`
              <button
                type="button"
                onClick=${() => {
                  onClose();
                  onOpenEdit(item);
                }}
                className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold"
              >
                Edit Data
              </button>
            `}
          </div>
        </div>
      </div>
    </div>
  `;
}

export function DeleteConfirmModal({ item, onClose, onConfirm }) {
  const [deleting, setDeleting] = useState(false);

  if (!item) return null;

  const handleDelete = async () => {
    setDeleting(true);
    try {
      const ok = await onConfirm(item);
      if (ok) onClose();
    } finally {
      setDeleting(false);
    }
  };

  return html`
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 p-5 space-y-4">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-rose-100 text-rose-600 flex items-center justify-center shrink-0">
            <${Icons.Trash2} className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Hapus Data Retur?</h3>
            <p className="text-xs text-slate-600 mt-1 leading-relaxed">
              Hapus retur <strong className="font-mono">${item.returnNumber}</strong> (${item.itemName}) beserta riwayat statusnya secara permanen dari semua perangkat?
            </p>
          </div>
        </div>
        <div className="flex justify-end gap-2">
          <button
            type="button"
            onClick=${onClose}
            className="px-4 py-2 rounded-xl border border-slate-200 text-xs font-bold text-slate-700 hover:bg-slate-50"
          >
            Batal
          </button>
          <button
            type="button"
            disabled=${deleting}
            onClick=${handleDelete}
            className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 disabled:opacity-60 text-white text-xs font-bold"
          >
            ${deleting ? "Menghapus..." : "Hapus Permanen"}
          </button>
        </div>
      </div>
    </div>
  `;
}

export function ExportModal({
  isOpen,
  filteredCount,
  filterSummary,
  sqlDialect,
  onChangeSqlDialect,
  onExportCsv,
  onExportPdf,
  onExportSql,
  onClose
}) {
  if (!isOpen) return null;

  return html`
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-lg rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-base font-extrabold text-slate-900">Ekspor &amp; Cetak Laporan</h3>
            <p className="text-xs text-slate-500">
              Menyiapkan <strong>${filteredCount}</strong> data retur (${filterSummary})
            </p>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3">
          <div className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">Spreadsheet CSV (Excel / Sheets)</div>
              <p className="text-xs text-slate-500">Dilengkapi kolom jenis kompensasi, no. faktur, &amp; batas klaim.</p>
            </div>
            <button
              type="button"
              onClick=${onExportCsv}
              className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs font-bold shrink-0"
            >
              Unduh CSV
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 flex items-center justify-between gap-3">
            <div>
              <div className="text-sm font-bold text-slate-900">Cetak / Simpan PDF</div>
              <p className="text-xs text-slate-500">Tampilan laporan rapi siap cetak ke kertas atau PDF.</p>
            </div>
            <button
              type="button"
              onClick=${onExportPdf}
              className="px-3.5 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 text-white text-xs font-bold shrink-0"
            >
              Cetak PDF
            </button>
          </div>

          <div className="rounded-xl border border-slate-200 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="text-sm font-bold text-slate-900">Ekspor Skrip SQL (.sql)</div>
                <p className="text-xs text-slate-500">Skema lengkap + data retur &amp; riwayat status.</p>
              </div>
              <button
                type="button"
                onClick=${onExportSql}
                className="px-3.5 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-bold text-slate-800 shrink-0"
              >
                Unduh SQL
              </button>
            </div>
            <div className="flex gap-2">
              <button
                type="button"
                onClick=${() => onChangeSqlDialect("mysql")}
                className=${`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  sqlDialect === "mysql"
                    ? "bg-blue-50 text-blue-700 border-blue-300"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                MySQL / MariaDB
              </button>
              <button
                type="button"
                onClick=${() => onChangeSqlDialect("sqlite")}
                className=${`px-3 py-1.5 rounded-lg text-xs font-bold border ${
                  sqlDialect === "sqlite"
                    ? "bg-blue-50 text-blue-700 border-blue-300"
                    : "bg-slate-50 text-slate-600 border-slate-200"
                }`}
              >
                SQLite
              </button>
            </div>
          </div>
        </div>
      </div>
    </div>
  `;
}
