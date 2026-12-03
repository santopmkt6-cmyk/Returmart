// Web Audio API Synthesizer untuk ReturMart Online (tanpa file audio eksternal)

let sharedAudioCtx = null;

function getAudioContext() {
  if (typeof window === "undefined") return null;
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return null;
  if (!sharedAudioCtx) {
    sharedAudioCtx = new Ctx();
  }
  return sharedAudioCtx;
}

async function ensureAudioReady() {
  const ctx = getAudioContext();
  if (!ctx) return null;
  if (ctx.state === "suspended") {
    try {
      await ctx.resume();
    } catch {
      return null;
    }
  }
  return ctx.state === "running" ? ctx : null;
}

function scheduleTone(ctx, { freq, startOffset = 0, duration = 0.14, gainPeak = 0.14, type = "sine" }) {
  const now = ctx.currentTime + startOffset;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, now);

  gain.gain.setValueAtTime(0.0001, now);
  gain.gain.exponentialRampToValueAtTime(gainPeak, now + 0.015);
  gain.gain.exponentialRampToValueAtTime(0.0001, now + duration);

  osc.connect(gain);
  gain.connect(ctx.destination);

  osc.start(now);
  osc.stop(now + duration + 0.02);
}

export async function playBarcodeBeep() {
  const ctx = await ensureAudioReady();
  if (!ctx) return false;
  scheduleTone(ctx, { freq: 1480, startOffset: 0, duration: 0.09, gainPeak: 0.18, type: "triangle" });
  scheduleTone(ctx, { freq: 1860, startOffset: 0.08, duration: 0.11, gainPeak: 0.15, type: "sine" });
  return true;
}

export async function playAdminAlertChime() {
  const ctx = await ensureAudioReady();
  if (!ctx) return false;
  // Nada lembut pengingat kasus mendesak (C5 -> E5 -> G5)
  scheduleTone(ctx, { freq: 523.25, startOffset: 0.0, duration: 0.22, gainPeak: 0.11, type: "sine" });
  scheduleTone(ctx, { freq: 659.25, startOffset: 0.16, duration: 0.24, gainPeak: 0.11, type: "sine" });
  scheduleTone(ctx, { freq: 783.99, startOffset: 0.34, duration: 0.34, gainPeak: 0.1, type: "sine" });
  return true;
}

export async function playReceivingWarningTone() {
  const ctx = await ensureAudioReady();
  if (!ctx) return false;
  // Nada peringatan jelas saat memeriksa supplier barang datang
  scheduleTone(ctx, { freq: 698.46, startOffset: 0.0, duration: 0.16, gainPeak: 0.15, type: "triangle" });
  scheduleTone(ctx, { freq: 880.0, startOffset: 0.15, duration: 0.18, gainPeak: 0.16, type: "triangle" });
  scheduleTone(ctx, { freq: 1046.5, startOffset: 0.31, duration: 0.26, gainPeak: 0.14, type: "sine" });
  return true;
}

export async function playSuccessChime() {
  const ctx = await ensureAudioReady();
  if (!ctx) return false;
  scheduleTone(ctx, { freq: 587.33, startOffset: 0.0, duration: 0.12, gainPeak: 0.11, type: "sine" });
  scheduleTone(ctx, { freq: 880.0, startOffset: 0.1, duration: 0.2, gainPeak: 0.12, type: "sine" });
  return true;
}
