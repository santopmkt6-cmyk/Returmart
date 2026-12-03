import { html, useState, useEffect, Icons } from "../react-deps.js";
import {
  todayEpochDay,
  formatIsoDate,
  parseIsoDateToEpochDay,
  formatRupiah,
  compressImageFileToRawBase64
} from "../exporters.js";
import {
  COMPENSATION_CHOICES,
  lookupProductBySku,
  sanitizeWhatsappInput
} from "../storage.js";

const UNIT_OPTIONS = ["pcs", "dus", "pack", "karton", "botol", "renceng", "kg"];
const REASON_PRESETS = [
  "Barang rusak / penyok",
  "Mendekati / lewat tanggal kedaluwarsa",
  "Salah kirim barang / varian",
  "Tidak laku sesuai perjanjian konsinyasi",
  "Kemasan bocor / segel terbuka"
];
const BASE64_REGEX = /^[A-Za-z0-9+/=]*$/;

export function ReturnFormModal({
  isOpen,
  editingItem,
  nextReturnNumber,
  defaultStaffName,
  canUpdateStatus,
  returnsList,
  scannedSkuBridge,
  onClearScannedBridge,
  onOpenScanner,
  onClose,
  onSubmit,
  onToast
}) {
  const [returnNumber, setReturnNumber] = useState("");
  const [requestDateIso, setRequestDateIso] = useState("");
  const [staffName, setStaffName] = useState("");
  const [returnType, setReturnType] = useState("SUPPLIER");
  const [partnerName, setPartnerName] = useState("");
  const [itemName, setItemName] = useState("");
  const [sku, setSku] = useState("");
  const [quantity, setQuantity] = useState("1");
  const [unit, setUnit] = useState("pcs");
  const [unitPrice, setUnitPrice] = useState("0");
  const [reasonPreset, setReasonPreset] = useState(REASON_PRESETS[0]);
  const [reasonCustom, setReasonCustom] = useState("");
  const [status, setStatus] = useState("WAITING");
  const [resolutionType, setResolutionType] = useState("");
  const [deductionInvoiceNo, setDeductionInvoiceNo] = useState("");
  const [claimDeadlineIso, setClaimDeadlineIso] = useState("");
  const [salesWhatsapp, setSalesWhatsapp] = useState("");
  const [followUpNote, setFollowUpNote] = useState("");
  const [notes, setNotes] = useState("");
  const [photoBase64, setPhotoBase64] = useState("");
  const [autoFillHint, setAutoFillHint] = useState("");
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!isOpen) return;
    setAutoFillHint("");
    setSaving(false);

    if (editingItem) {
      setReturnNumber(editingItem.returnNumber || "");
      setRequestDateIso(formatIsoDate(editingItem.requestDateEpochDay));
      setStaffName(editingItem.staffName || "");
      setReturnType(editingItem.returnType || "SUPPLIER");
      setPartnerName(editingItem.partnerName || "");
      setItemName(editingItem.itemName || "");
      setSku(editingItem.sku || "");
      setQuantity(String(editingItem.quantity || 1));
      setUnit(UNIT_OPTIONS.includes(editingItem.unit) ? editingItem.unit : "pcs");
      setUnitPrice(String(editingItem.unitPrice || 0));
      if (REASON_PRESETS.includes(editingItem.reason)) {
        setReasonPreset(editingItem.reason);
        setReasonCustom("");
      } else {
        setReasonPreset("CUSTOM");
        setReasonCustom(editingItem.reason || "");
      }
      setStatus(editingItem.status || "WAITING");
      setResolutionType(
        editingItem.resolutionType && editingItem.resolutionType !== "NONE"
          ? editingItem.resolutionType
          : ""
      );
      setDeductionInvoiceNo(editingItem.deductionInvoiceNo || "");
      setClaimDeadlineIso(
        editingItem.claimDeadlineEpochDay !== null && editingItem.claimDeadlineEpochDay !== undefined
          ? formatIsoDate(editingItem.claimDeadlineEpochDay)
          : ""
      );
      setSalesWhatsapp(editingItem.salesWhatsapp || "");
      setFollowUpNote(editingItem.followUpNote || "");
      setNotes(editingItem.notes || "");
      const cleanPhoto = typeof editingItem.photoBase64 === "string" ? editingItem.photoBase64.trim() : "";
      setPhotoBase64(cleanPhoto && BASE64_REGEX.test(cleanPhoto) ? cleanPhoto : "");
    } else {
      const today = todayEpochDay();
      setReturnNumber(nextReturnNumber);
      setRequestDateIso(formatIsoDate(today));
      setStaffName(defaultStaffName || "Kasir Toko");
      setReturnType("SUPPLIER");
      setPartnerName("");
      setItemName("");
      setSku("");
      setQuantity("1");
      setUnit("pcs");
      setUnitPrice("0");
      setReasonPreset(REASON_PRESETS[0]);
      setReasonCustom("");
      setStatus("WAITING");
      setResolutionType("");
      setDeductionInvoiceNo("");
      setClaimDeadlineIso("");
      setSalesWhatsapp("");
      setFollowUpNote("");
      setNotes("");
      setPhotoBase64("");
    }
  }, [isOpen, editingItem, nextReturnNumber, defaultStaffName]);

  const applySkuLookup = (code, showMissingInfo = false) => {
    const clean = String(code || "").trim();
    if (!clean) return;
    const match = lookupProductBySku(clean, returnsList);
    if (match) {
      if (match.itemName) setItemName(match.itemName);
      if (match.unit && UNIT_OPTIONS.includes(match.unit)) setUnit(match.unit);
      if (match.partnerName) setPartnerName(match.partnerName);
      if (Number(match.unitPrice) > 0 && (!unitPrice || unitPrice === "0")) {
        setUnitPrice(String(match.unitPrice));
      }
      if (match.salesWhatsapp && !salesWhatsapp) {
        setSalesWhatsapp(match.salesWhatsapp);
      }
      setAutoFillHint(`Data master ditemukan untuk SKU ${clean} (${match.itemName}).`);
    } else if (showMissingInfo) {
      setAutoFillHint(`Barcode ${clean} terbaca. Silakan lengkapi nama barang (otomatis tersimpan ke master lokal).`);
    }
  };

  useEffect(() => {
    if (isOpen && scannedSkuBridge && scannedSkuBridge.code) {
      const code = scannedSkuBridge.code;
      setSku(code);
      applySkuLookup(code, true);
      onClearScannedBridge();
    }
  }, [isOpen, scannedSkuBridge]);

  if (!isOpen) return null;

  const qtyNum = Math.max(0, Math.trunc(Number(quantity || 0)));
  const priceNum = Math.max(0, Math.trunc(Number(unitPrice || 0)));
  const totalPreview = qtyNum * priceNum;
  const statusControlsLocked = Boolean(editingItem && !canUpdateStatus);

  const handlePhotoChange = async (e) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const raw = await compressImageFileToRawBase64(file);
      setPhotoBase64(raw);
      onToast("Foto bukti dikompresi dan siap disimpan.", "info");
    } catch (err) {
      onToast(err.message || "Gagal memproses foto.", "error");
      setPhotoBase64("");
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    const cleanReturnNo = returnNumber.trim().slice(0, 40);
    const cleanStaff = staffName.trim().slice(0, 80);
    const cleanPartner = partnerName.trim().slice(0, 120);
    const cleanItem = itemName.trim().slice(0, 150);
    const cleanSku = sku.trim().slice(0, 60);
    const cleanReason = (reasonPreset === "CUSTOM" ? reasonCustom : reasonPreset).trim().slice(0, 200);
    const cleanInvoice = deductionInvoiceNo.trim().slice(0, 60);
    const cleanWa = sanitizeWhatsappInput(salesWhatsapp);

    if (cleanReturnNo.length < 3) return onToast("Nomor retur minimal 3 karakter.", "error");
    if (!cleanStaff || !cleanPartner || !cleanItem || !cleanSku || !cleanReason) {
      return onToast("Lengkapi semua kolom wajib terlebih dahulu.", "error");
    }
    if (!Number.isFinite(qtyNum) || qtyNum < 1 || qtyNum > 1000000) {
      return onToast("Jumlah barang harus antara 1 sampai 1.000.000.", "error");
    }
    if (!Number.isFinite(priceNum) || priceNum < 0 || priceNum > 1000000000) {
      return onToast("Harga satuan tidak valid.", "error");
    }
    if (!statusControlsLocked && !resolutionType) {
      return onToast("Pilih Jenis Kompensasi (Settlement) terlebih dahulu.", "error");
    }
    if (!statusControlsLocked && resolutionType === "CREDIT_NOTE" && !cleanInvoice) {
      return onToast("No. Faktur Pemotong wajib diisi untuk kompensasi Potong Nota / Faktur.", "error");
    }
    if (photoBase64 && !BASE64_REGEX.test(photoBase64)) {
      return onToast("Format foto bukti tidak valid.", "error");
    }

    const claimDeadlineEpochDay = claimDeadlineIso
      ? parseIsoDateToEpochDay(claimDeadlineIso)
      : null;

    setSaving(true);
    try {
      const ok = await onSubmit({
        editingId: editingItem?.id || null,
        existingItem: editingItem || null,
        payload: {
          returnNumber: cleanReturnNo,
          requestDateEpochDay: parseIsoDateToEpochDay(requestDateIso),
          staffName: cleanStaff,
          returnType,
          partnerName: cleanPartner,
          itemName: cleanItem,
          sku: cleanSku,
          quantity: qtyNum,
          unit: unit.trim().slice(0, 30) || "pcs",
          unitPrice: priceNum,
          totalValue: qtyNum * priceNum,
          reason: cleanReason,
          status,
          resolutionType: resolutionType || "NONE",
          deductionInvoiceNo: resolutionType === "CREDIT_NOTE" ? cleanInvoice : "",
          claimDeadlineEpochDay,
          salesWhatsapp: cleanWa,
          followUpNote: followUpNote.trim().slice(0, 500),
          notes: notes.trim().slice(0, 1000),
          photoBase64
        }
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
      <div className="animate-modal-in w-full max-w-3xl max-h-[92dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">
              ${editingItem ? `Edit Retur (${editingItem.returnNumber})` : "Catat Retur Baru"}
            </h3>
            <p className="text-xs text-slate-500">
              Scan barcode untuk isi otomatis dari master lokal &amp; pilih jenis kompensasi.
            </p>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 flex items-center justify-center"
            aria-label="Tutup form retur"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit=${handleSubmit} className="flex-1 overflow-y-auto p-4 sm:p-5 space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nomor Retur *</label>
              <input
                type="text"
                required
                maxLength=${40}
                value=${returnNumber}
                onChange=${(e) => setReturnNumber(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Tanggal Pengajuan *</label>
              <input
                type="date"
                required
                value=${requestDateIso}
                onChange=${(e) => setRequestDateIso(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Petugas / Kasir *</label>
              <input
                type="text"
                required
                maxLength=${80}
                value=${staffName}
                onChange=${(e) => setStaffName(e.target.value)}
                placeholder="Nama kasir atau staf gudang"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jenis Retur *</label>
              <select
                value=${returnType}
                onChange=${(e) => setReturnType(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                <option value="SUPPLIER">Retur ke Supplier</option>
                <option value="CUSTOMER">Retur Pelanggan</option>
              </select>
            </div>
          </div>

          <div className="rounded-xl border border-blue-100 bg-blue-50/40 p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <label className="block text-xs font-bold text-blue-950">
                Kode Barang / SKU (Barcode) *
              </label>
              <span className="text-[11px] font-medium text-blue-700">
                Auto-fill Nama, Satuan &amp; Supplier jika sudah terdaftar
              </span>
            </div>
            <div className="flex gap-2">
              <input
                type="text"
                required
                maxLength=${60}
                value=${sku}
                onChange=${(e) => setSku(e.target.value)}
                onBlur=${() => applySkuLookup(sku, false)}
                placeholder="Scan atau ketik kode barcode..."
                className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="button"
                onClick=${onOpenScanner}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-xs sm:text-sm font-bold shadow-sm transition shrink-0"
                title="Scan Barcode Kamera HP"
              >
                <${Icons.ScanBarcode} className="w-4 h-4" />
                <span>Scan Barcode</span>
              </button>
            </div>
            ${autoFillHint && html`
              <div className="flex items-center gap-2 text-xs font-semibold text-emerald-700 bg-emerald-50 border border-emerald-200 rounded-lg px-2.5 py-1.5">
                <${Icons.Sparkles} className="w-3.5 h-3.5 shrink-0" />
                <span>${autoFillHint}</span>
              </div>
            `}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Nama Barang *</label>
              <input
                type="text"
                required
                maxLength=${150}
                value=${itemName}
                onChange=${(e) => setItemName(e.target.value)}
                placeholder="Contoh: Indomie Goreng Spesial 85g"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                ${returnType === "CUSTOMER" ? "Nama Pelanggan *" : "Nama Supplier *"}
              </label>
              <input
                type="text"
                required
                maxLength=${120}
                value=${partnerName}
                onChange=${(e) => setPartnerName(e.target.value)}
                placeholder=${returnType === "CUSTOMER" ? "Contoh: Ibu Dewi Lestari" : "Contoh: PT Indomarco Adi Prima"}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Jumlah *</label>
              <input
                type="number"
                required
                min=${1}
                max=${1000000}
                value=${quantity}
                onChange=${(e) => setQuantity(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Satuan *</label>
              <select
                value=${unit}
                onChange=${(e) => setUnit(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              >
                ${UNIT_OPTIONS.map((u) => html`<option key=${u} value=${u}>${u}</option>`)}
              </select>
            </div>
            <div className="col-span-2 sm:col-span-1">
              <label className="block text-xs font-bold text-slate-700 mb-1">Harga Satuan (Rp) *</label>
              <input
                type="number"
                required
                min=${0}
                max=${1000000000}
                value=${unitPrice}
                onChange=${(e) => setUnitPrice(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
          </div>

          <div className="rounded-xl bg-slate-50 border border-slate-200 px-4 py-2.5 flex items-center justify-between">
            <span className="text-xs font-semibold text-slate-600">Estimasi Total Nilai Retur</span>
            <span className="font-mono text-base font-extrabold text-blue-700 tabular-nums">
              ${formatRupiah(totalPreview)}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                Batas Waktu Klaim / Tgl Expired (Opsional)
              </label>
              <input
                type="date"
                value=${claimDeadlineIso}
                onChange=${(e) => setClaimDeadlineIso(e.target.value)}
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Alarm H-7 otomatis aktif jika tanggal diisi.
              </p>
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">
                No. WA Sales / Supplier (Opsional)
              </label>
              <input
                type="tel"
                maxLength=${30}
                value=${salesWhatsapp}
                onChange=${(e) => setSalesWhatsapp(sanitizeWhatsappInput(e.target.value))}
                placeholder="Contoh: 081234567890"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <p className="text-[11px] text-slate-500 mt-1">
                Kosongkan untuk pilih kontak manual saat klik Follow-up WA.
              </p>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Alasan Retur *</label>
            <select
              value=${reasonPreset}
              onChange=${(e) => setReasonPreset(e.target.value)}
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            >
              ${REASON_PRESETS.map((r) => html`<option key=${r} value=${r}>${r}</option>`)}
              <option value="CUSTOM">Alasan Lainnya...</option>
            </select>
            ${reasonPreset === "CUSTOM" && html`
              <input
                type="text"
                required
                maxLength=${200}
                value=${reasonCustom}
                onChange=${(e) => setReasonCustom(e.target.value)}
                placeholder="Tulis alasan retur secara singkat..."
                className="mt-2 w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            `}
          </div>

          <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-3.5 space-y-3">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">Status Retur *</label>
                <select
                  value=${status}
                  disabled=${statusControlsLocked}
                  onChange=${(e) => setStatus(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="WAITING">Menunggu Dijemput</option>
                  <option value="SENT_TO_SUPPLIER">Dikirim ke Supplier/Gudang</option>
                  <option value="PROCESSING">Diproses Supplier</option>
                  <option value="COMPLETED">Selesai</option>
                  <option value="REJECTED">Ditolak</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-bold text-slate-700 mb-1">
                  Jenis Kompensasi (Settlement) *
                </label>
                <select
                  required=${!statusControlsLocked}
                  disabled=${statusControlsLocked}
                  value=${resolutionType}
                  onChange=${(e) => setResolutionType(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm bg-white disabled:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
                >
                  <option value="">-- Wajib Pilih Jenis Kompensasi --</option>
                  ${COMPENSATION_CHOICES.map((opt) => html`
                    <option key=${opt.key} value=${opt.key}>${opt.label}</option>
                  `)}
                </select>
              </div>
            </div>

            ${resolutionType === "CREDIT_NOTE" && html`
              <div className="rounded-xl bg-violet-50 border border-violet-200 p-3">
                <label className="block text-xs font-bold text-violet-900 mb-1">
                  No. Faktur Pemotong *
                </label>
                <input
                  type="text"
                  required=${!statusControlsLocked}
                  disabled=${statusControlsLocked}
                  maxLength=${60}
                  value=${deductionInvoiceNo}
                  onChange=${(e) => setDeductionInvoiceNo(e.target.value)}
                  placeholder="Contoh: FKT-IND-2026-0419"
                  className="w-full rounded-xl border border-violet-300 bg-white px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-violet-500/30 focus:border-violet-600"
                />
                <p className="text-[11px] text-violet-800 mt-1">
                  Wajib diisi agar nilai retur memotong tagihan faktur pembelian berikutnya.
                </p>
              </div>
            `}

            ${resolutionType === "WRITE_OFF" && html`
              <div className="rounded-xl bg-rose-50 border border-rose-200 px-3 py-2 text-xs text-rose-800 font-semibold flex items-center gap-2">
                <${Icons.AlertTriangle} className="w-4 h-4 shrink-0 text-rose-600" />
                <span>Nominal retur ini akan otomatis dihitung pada kartu Total Kerugian (Hangus).</span>
              </div>
            `}
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Tindak Lanjut</label>
              <input
                type="text"
                maxLength=${500}
                value=${followUpNote}
                onChange=${(e) => setFollowUpNote(e.target.value)}
                placeholder="Contoh: Surat jalan SJ-019 / nama sales"
                className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
            </div>
            <div>
              <label className="block text-xs font-bold text-slate-700 mb-1">Foto Bukti Barang</label>
              <div className="flex items-center gap-2 flex-wrap">
                <label className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl border border-slate-300 bg-white hover:bg-slate-50 text-xs font-semibold text-slate-700 cursor-pointer">
                  <${Icons.Camera} className="w-4 h-4 text-slate-500" />
                  <span>${photoBase64 ? "Ganti Foto" : "Pilih Foto"}</span>
                  <input
                    type="file"
                    accept="image/*"
                    onChange=${handlePhotoChange}
                    className="hidden"
                  />
                </label>
                ${photoBase64 && html`
                  <div className="flex items-center gap-2">
                    <img
                      src=${`data:image/jpeg;base64,${photoBase64}`}
                      alt="Preview bukti"
                      className="w-10 h-10 rounded-lg object-cover border border-slate-200"
                    />
                    <button
                      type="button"
                      onClick=${() => setPhotoBase64("")}
                      className="text-xs font-semibold text-rose-600 hover:underline"
                    >
                      Hapus
                    </button>
                  </div>
                `}
              </div>
            </div>
          </div>

          <div>
            <label className="block text-xs font-bold text-slate-700 mb-1">Catatan Tambahan</label>
            <textarea
              rows=${2}
              maxLength=${1000}
              value=${notes}
              onChange=${(e) => setNotes(e.target.value)}
              placeholder="Detail kondisi kemasan, batch, atau keterangan lain..."
              className="w-full rounded-xl border border-slate-300 px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
            ></textarea>
          </div>

          <div className="flex items-center justify-end gap-2.5 pt-3 border-t border-slate-100">
            <button
              type="button"
              onClick=${onClose}
              className="px-4 py-2.5 rounded-xl border border-slate-200 bg-white hover:bg-slate-50 text-sm font-semibold text-slate-700"
            >
              Batal
            </button>
            <button
              type="submit"
              disabled=${saving}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-sm font-bold shadow-sm transition"
            >
              <${Icons.Save} className="w-4 h-4" />
              <span>${saving ? "Menyimpan..." : editingItem ? "Simpan Perubahan" : "Simpan Retur"}</span>
            </button>
          </div>
        </form>
      </div>
    </div>
  `;
}
