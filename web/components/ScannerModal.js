import { html, useState, useEffect, useRef, Icons } from "../react-deps.js";
import { Html5Qrcode, Html5QrcodeSupportedFormats } from "https://esm.sh/html5-qrcode@2.3.8";
import { playBarcodeBeep } from "../audio.js";

const SCANNER_ELEMENT_ID = "qr-reader-container";

export function ScannerModal({ isOpen, targetLabel, onClose, onDetected }) {
  const [status, setStatus] = useState("starting"); // "starting" | "scanning" | "error"
  const [errorMsg, setErrorMsg] = useState("");
  const [manualCode, setManualCode] = useState("");
  const scannerRef = useRef(null);
  const handledRef = useRef(false);

  const stopScannerSafe = async () => {
    const inst = scannerRef.current;
    scannerRef.current = null;
    if (!inst) return;
    try {
      if (inst.isScanning) {
        await inst.stop();
      }
    } catch {
      // ignore stop race
    }
    try {
      await inst.clear();
    } catch {
      // ignore clear race
    }
  };

  useEffect(() => {
    if (!isOpen) {
      stopScannerSafe();
      return;
    }

    let cancelled = false;
    handledRef.current = false;
    setStatus("starting");
    setErrorMsg("");
    setManualCode("");

    const timer = setTimeout(async () => {
      if (cancelled) return;
      const mountEl = document.getElementById(SCANNER_ELEMENT_ID);
      if (!mountEl) return;

      try {
        const html5Qr = new Html5Qrcode(SCANNER_ELEMENT_ID, {
          formatsToSupport: [
            Html5QrcodeSupportedFormats.EAN_13,
            Html5QrcodeSupportedFormats.EAN_8,
            Html5QrcodeSupportedFormats.UPC_A,
            Html5QrcodeSupportedFormats.UPC_E,
            Html5QrcodeSupportedFormats.CODE_128,
            Html5QrcodeSupportedFormats.CODE_39,
            Html5QrcodeSupportedFormats.ITF,
            Html5QrcodeSupportedFormats.QR_CODE
          ],
          verbose: false
        });
        scannerRef.current = html5Qr;

        await html5Qr.start(
          { facingMode: "environment" },
          {
            fps: 12,
            qrbox: (viewW, viewH) => {
              const w = Math.max(200, Math.min(340, Math.floor(viewW * 0.82)));
              const h = Math.max(120, Math.min(200, Math.floor(viewH * 0.52)));
              return { width: w, height: h };
            },
            aspectRatio: 1.333334
          },
          async (decodedText) => {
            if (handledRef.current || cancelled) return;
            const code = String(decodedText || "").trim();
            if (!code) return;
            handledRef.current = true;
            await playBarcodeBeep();
            await stopScannerSafe();
            onDetected(code);
          },
          () => {
            // Frame scan error ignored while scanning continuously
          }
        );

        if (!cancelled) {
          setStatus("scanning");
        }
      } catch (err) {
        if (!cancelled) {
          setStatus("error");
          const raw = String(err?.message || err || "");
          if (raw.toLowerCase().includes("permission") || raw.toLowerCase().includes("notallowed")) {
            setErrorMsg("Izin kamera ditolak browser. Aktifkan izin kamera pada ikon gembok/alamat URL, lalu coba lagi.");
          } else if (raw.toLowerCase().includes("notfound") || raw.toLowerCase().includes("requested device")) {
            setErrorMsg("Kamera tidak ditemukan pada perangkat ini. Anda tetap bisa mengetik kode SKU/barcode di bawah.");
          } else {
            setErrorMsg(raw || "Gagal mengaktifkan kamera scanner. Pastikan halaman dibuka melalui HTTPS.");
          }
        }
      }
    }, 80);

    return () => {
      cancelled = true;
      clearTimeout(timer);
      stopScannerSafe();
    };
  }, [isOpen]);

  if (!isOpen) return null;

  const handleManualSubmit = async (e) => {
    e.preventDefault();
    const clean = manualCode.trim();
    if (!clean) return;
    await playBarcodeBeep();
    await stopScannerSafe();
    onDetected(clean);
  };

  return html`
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/70 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-md rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/80">
          <div className="flex items-center gap-2.5">
            <div className="w-9 h-9 rounded-xl bg-blue-100 text-blue-700 flex items-center justify-center">
              <${Icons.ScanBarcode} className="w-5 h-5" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Scan Barcode Kamera</h3>
              <p className="text-xs text-slate-500">
                ${targetLabel || "Arahkan kamera ke barcode kemasan produk"}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick=${onClose}
            className="w-9 h-9 rounded-lg border border-slate-200 bg-white text-slate-500 hover:text-slate-900 hover:bg-slate-100 flex items-center justify-center"
            aria-label="Tutup kamera scanner"
          >
            <${Icons.X} className="w-4 h-4" />
          </button>
        </div>

        <div className="p-4 sm:p-5 space-y-4">
          <div className="relative w-full aspect-[4/3] rounded-xl bg-slate-950 overflow-hidden border border-slate-800 flex items-center justify-center">
            <div id=${SCANNER_ELEMENT_ID} className="w-full h-full"></div>

            ${status === "starting" && html`
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-950/90 text-white gap-2 px-4 text-center">
                <${Icons.Loader2} className="w-7 h-7 animate-spin text-sky-400" />
                <span className="text-sm font-medium">Menyiapkan kamera belakang...</span>
              </div>
            `}

            ${status === "scanning" && html`
              <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-end pb-3">
                <span className="px-3 py-1 rounded-full bg-slate-900/75 text-sky-200 text-xs font-medium border border-sky-400/30">
                  Posisikan barcode di dalam kotak bidik
                </span>
              </div>
            `}

            ${status === "error" && html`
              <div className="absolute inset-0 flex flex-col items-center justify-center bg-slate-900 text-white gap-2.5 p-5 text-center">
                <div className="w-11 h-11 rounded-full bg-rose-500/20 text-rose-300 flex items-center justify-center">
                  <${Icons.CameraOff} className="w-5 h-5" />
                </div>
                <div className="text-sm font-semibold text-rose-200">Kamera Tidak Aktif</div>
                <p className="text-xs text-slate-300 leading-relaxed">${errorMsg}</p>
              </div>
            `}
          </div>

          <form onSubmit=${handleManualSubmit} className="pt-1 border-t border-slate-100">
            <label className="block text-xs font-semibold text-slate-600 mb-1.5">
              Atau input / tempel kode SKU manual:
            </label>
            <div className="flex gap-2">
              <input
                type="text"
                value=${manualCode}
                onChange=${(e) => setManualCode(e.target.value)}
                placeholder="Contoh: 8998866200011"
                className="flex-1 min-w-0 rounded-xl border border-slate-300 px-3 py-2 text-sm font-mono focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="submit"
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white text-sm font-semibold transition"
              >
                Pakai
              </button>
            </div>
          </form>
        </div>
      </div>
    </div>
  `;
}
