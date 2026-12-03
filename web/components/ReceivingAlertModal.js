import { html, useState, useEffect, Icons } from "../react-deps.js";
import { playReceivingWarningTone, playSuccessChime } from "../audio.js";
import { getCompensationInfo, getUrgentInfo, getStatusInfo } from "../storage.js";
import { formatDisplayDate, formatRupiah } from "../exporters.js";

export function ReceivingAlertModal({
  isOpen,
  supplierGroups,
  muted,
  canUpdateStatus,
  onClose,
  onMarkCompleted
}) {
  const [selectedKey, setSelectedKey] = useState("");
  const [busyId, setBusyId] = useState("");
  const [invoiceDrafts, setInvoiceDrafts] = useState({});

  useEffect(() => {
    if (!isOpen) {
      setSelectedKey("");
      setBusyId("");
      setInvoiceDrafts({});
    }
  }, [isOpen]);

  if (!isOpen) return null;

  const selectedGroup = supplierGroups.find((g) => g.key === selectedKey) || null;

  const handleSelectSupplier = async (group) => {
    setSelectedKey(group.key);
    const nextDrafts = {};
    group.items.forEach((it) => {
      nextDrafts[it.id] = it.deductionInvoiceNo || "";
    });
    setInvoiceDrafts(nextDrafts);
    if (!muted) {
      await playReceivingWarningTone();
    }
  };

  const handleQuickComplete = async (item) => {
    if (!canUpdateStatus || busyId) return;
    setBusyId(item.id);
    try {
      const invoiceInput = String(invoiceDrafts[item.id] ?? item.deductionInvoiceNo ?? "").trim();
      const ok = await onMarkCompleted(item, invoiceInput);
      if (ok && !muted) {
        await playSuccessChime();
      }
    } finally {
      setBusyId("");
    }
  };

  return html`
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/65 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-amber-200 bg-gradient-to-r from-amber-50 to-orange-50">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-amber-500 text-white flex items-center justify-center shadow-sm">
              <${Icons.Truck} className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
                Cek Barang Datang (Supplier)
              </h3>
              <p className="text-xs text-amber-800 font-medium">
                Alarm wajib cek tagihan retur fisik / potong nota saat pengiriman tiba
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-amber-200 bg-white text-slate-600 hover:text-slate-900 flex items-center justify-center"
            aria-label="Tutup modal cek barang datang"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          ${supplierGroups.length === 0 && html`
            <div className="py-10 text-center space-y-2">
              <div className="w-12 h-12 rounded-2xl bg-emerald-50 text-emerald-600 flex items-center justify-center mx-auto">
                <${Icons.CheckCircle2} className="w-6 h-6" />
              </div>
              <div className="text-sm font-bold text-slate-900">Tidak Ada Tanggungan Retur Supplier</div>
              <p className="text-xs text-slate-500 max-w-sm mx-auto">
                Seluruh pengajuan retur supplier sudah berstatus Selesai atau Ditolak. Aman untuk menerima pengiriman baru.
              </p>
            </div>
          `}

          ${supplierGroups.length > 0 && !selectedGroup && html`
            <div className="space-y-3">
              <div className="rounded-xl bg-blue-50 border border-blue-200 p-3 flex items-start gap-2.5 text-xs text-blue-900">
                <${Icons.BellRing} className="w-4 h-4 text-blue-600 shrink-0 mt-0.5" />
                <span>
                  Pilih nama <strong>Supplier yang sedang mengantar barang</strong> ke toko untuk membunyikan peringatan dan melihat daftar tagihan retur aktifnya:
                </span>
              </div>

              <div className="grid gap-2.5">
                ${supplierGroups.map((group) => html`
                  <button
                    key=${group.key}
                    type="button"
                    onClick=${() => handleSelectSupplier(group)}
                    className="w-full text-left rounded-xl border border-slate-200 hover:border-amber-400 hover:bg-amber-50/40 p-3.5 transition flex items-center justify-between gap-3 group"
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="font-bold text-sm text-slate-900 group-hover:text-amber-900 truncate">
                          ${group.supplierName}
                        </span>
                        ${group.urgentCount > 0 && html`
                          <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700">
                            <${Icons.AlertTriangle} className="w-3 h-3" />
                            ${group.urgentCount} Mendesak
                          </span>
                        `}
                      </div>
                      <div className="text-xs text-slate-500 mt-1 flex flex-wrap gap-x-3 gap-y-1">
                        <span><strong>${group.items.length}</strong> retur belum selesai</span>
                        <span className="font-mono font-semibold text-slate-700">${formatRupiah(group.totalValue)}</span>
                      </div>
                    </div>
                    <div className="shrink-0 flex items-center gap-1.5 text-xs font-bold text-amber-700 bg-amber-100/80 px-3 py-2 rounded-lg">
                      <span>Periksa</span>
                      <${Icons.ChevronRight} className="w-4 h-4" />
                    </div>
                  </button>
                `)}
              </div>
            </div>
          `}

          ${selectedGroup && html`
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <button
                  type="button"
                  onClick=${() => setSelectedKey("")}
                  className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 hover:text-slate-900 px-2.5 py-1.5 rounded-lg border border-slate-200 bg-slate-50"
                >
                  <${Icons.ArrowLeft} className="w-3.5 h-3.5" />
                  Pilih Supplier Lain
                </button>
                <span className="text-xs font-semibold text-slate-500">
                  Total Tanggungan: <strong className="font-mono text-slate-900">${formatRupiah(selectedGroup.totalValue)}</strong>
                </span>
              </div>

              <div className="rounded-xl border-2 border-amber-400 bg-amber-50 p-3.5 flex items-start gap-3">
                <${Icons.Siren} className="w-6 h-6 text-amber-600 shrink-0 mt-0.5" />
                <div>
                  <div className="text-sm font-extrabold text-amber-950">
                    PERINGATAN SERAH TERIMA: ${selectedGroup.supplierName}
                  </div>
                  <p className="text-xs text-amber-900 mt-0.5 leading-relaxed">
                    Ada <strong>${selectedGroup.items.length} barang retur tertunggak</strong>. Pastikan penggantian fisik (Tukar Guling) atau potongan faktur (Potong Nota) sudah beres sebelum sales/sopir meninggalkan toko!
                  </p>
                </div>
              </div>

              <div className="space-y-3">
                ${selectedGroup.items.map((item) => {
                  const comp = getCompensationInfo(item.resolutionType);
                  const st = getStatusInfo(item.status);
                  const urgent = getUrgentInfo(item);
                  const isExchange = item.resolutionType === "EXCHANGE";
                  const isCreditNote = item.resolutionType === "CREDIT_NOTE";

                  return html`
                    <div
                      key=${item.id}
                      className=${`rounded-xl border p-3.5 space-y-2.5 ${
                        urgent.isUrgent ? "border-rose-300 bg-rose-50/40" : "border-slate-200 bg-white"
                      }`}
                    >
                      <div className="flex items-start justify-between gap-2 flex-wrap">
                        <div>
                          <div className="flex items-center gap-2 flex-wrap">
                            <span className="font-mono text-xs font-bold text-slate-500">${item.returnNumber}</span>
                            <span className=${`inline-flex items-center px-2 py-0.5 rounded-full text-[11px] font-bold border ${st.badgeClass}`}>
                              ${st.label}
                            </span>
                            ${urgent.isUrgent && html`
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-bold bg-rose-100 text-rose-700 border border-rose-200">
                                <${Icons.AlertCircle} className="w-3 h-3" />
                                ${urgent.reasons[0]}
                              </span>
                            `}
                          </div>
                          <h4 className="text-sm font-bold text-slate-900 mt-1">${item.itemName}</h4>
                          <div className="text-xs text-slate-500 flex flex-wrap gap-x-3 gap-y-0.5 mt-0.5">
                            <span className="font-mono">SKU: ${item.sku}</span>
                            <span>Qty: <strong>${item.quantity} ${item.unit}</strong></span>
                            <span className="font-mono font-semibold text-slate-800">${formatRupiah(item.totalValue)}</span>
                            <span>Diajukan: ${formatDisplayDate(item.requestDateEpochDay)}</span>
                          </div>
                        </div>

                        <span className=${`inline-flex items-center px-2.5 py-1 rounded-full text-xs font-bold border ${comp.badgeClass}`}>
                          ${comp.label}
                        </span>
                      </div>

                      <div
                        className=${`rounded-lg px-3 py-2 text-xs font-semibold flex items-start gap-2 ${
                          isExchange
                            ? "bg-blue-50 text-blue-900 border border-blue-200"
                            : isCreditNote
                              ? "bg-violet-50 text-violet-900 border border-violet-200"
                              : "bg-slate-100 text-slate-800 border border-slate-200"
                        }`}
                      >
                        <${Icons.ClipboardCheck} className="w-4 h-4 shrink-0 mt-0.5" />
                        <div>
                          <div>${comp.receivingAction}</div>
                          ${isCreditNote && item.deductionInvoiceNo && html`
                            <div className="mt-1 font-mono text-[11px]">
                              No. Faktur Pemotong tercatat: <strong>${item.deductionInvoiceNo}</strong>
                            </div>
                          `}
                        </div>
                      </div>

                      ${isCreditNote && canUpdateStatus && html`
                        <div className="flex items-center gap-2">
                          <label className="text-[11px] font-semibold text-violet-800 whitespace-nowrap">
                            No. Faktur Baru:
                          </label>
                          <input
                            type="text"
                            value=${invoiceDrafts[item.id] ?? ""}
                            onChange=${(e) =>
                              setInvoiceDrafts((prev) => ({ ...prev, [item.id]: e.target.value }))
                            }
                            placeholder="Isi No. Faktur Pemotong jika ada"
                            className="flex-1 min-w-0 rounded-lg border border-violet-200 bg-white px-2.5 py-1.5 text-xs font-mono focus:outline-none focus:ring-2 focus:ring-violet-400/40"
                          />
                        </div>
                      `}

                      <div className="flex items-center justify-end pt-1">
                        ${canUpdateStatus
                          ? html`
                              <button
                                type="button"
                                disabled=${busyId === item.id}
                                onClick=${() => handleQuickComplete(item)}
                                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-emerald-600 hover:bg-emerald-700 disabled:opacity-60 text-white text-xs font-bold shadow-sm transition"
                              >
                                <${Icons.CheckCheck} className="w-4 h-4" />
                                ${busyId === item.id ? "Menyimpan..." : "Tandai Sudah Dibawa / Selesai"}
                              </button>
                            `
                          : html`
                              <span className="text-[11px] font-medium text-slate-500">
                                Akun Anda mode lihat saja (izin Ubah Status belum aktif).
                              </span>
                            `}
                      </div>
                    </div>
                  `;
                })}
              </div>
            </div>
          `}
        </div>
      </div>
    </div>
  `;
}
