import { html, useState, useEffect, Icons } from "../react-deps.js";

const EMAIL_REGEX = /^[A-Za-z0-9+_.-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$/;
const MAX_ALLOWED_MEMBERS = 25;

function readOnlyPerms() {
  return { create: false, edit: false, updateStatus: false, export: false };
}

function fullPerms() {
  return { create: true, edit: true, updateStatus: true, export: true };
}

function normalizePerms(raw) {
  if (!raw || typeof raw !== "object") return readOnlyPerms();
  return {
    create: raw.create === true,
    edit: raw.edit === true,
    updateStatus: raw.updateStatus === true,
    export: raw.export === true
  };
}

function formatPermSummary(perms) {
  const list = [];
  if (perms.create) list.push("Catat");
  if (perms.edit) list.push("Edit");
  if (perms.updateStatus) list.push("Ubah Status");
  if (perms.export) list.push("Ekspor");
  if (list.length === 4) return "Semua Tugas Staf";
  if (list.length === 0) return "Lihat Saja";
  return list.join(", ");
}

export function TeamManagementModal({
  isOpen,
  storeName,
  ownerEmail,
  allowedEmails,
  memberPermissions,
  onClose,
  onRenameStore,
  onAddMember,
  onToggleMemberPerm,
  onTransferOwnership,
  onRemoveMember,
  onToast
}) {
  const [nameInput, setNameInput] = useState(storeName || "Toko Utama");
  const [emailInput, setEmailInput] = useState("");
  const [newPerms, setNewPerms] = useState(fullPerms());
  const [busyAction, setBusyAction] = useState("");

  useEffect(() => {
    if (isOpen) {
      setNameInput(storeName || "Toko Utama");
      setEmailInput("");
      setNewPerms(fullPerms());
      setBusyAction("");
    }
  }, [isOpen, storeName]);

  if (!isOpen) return null;

  const members = allowedEmails.length > 0 ? allowedEmails : [ownerEmail];

  const handleRenameSubmit = async (e) => {
    e.preventDefault();
    const clean = nameInput.trim();
    if (clean.length < 2 || clean.length > 80) {
      return onToast("Nama toko harus 2–80 karakter.", "error");
    }
    setBusyAction("rename");
    try {
      await onRenameStore(clean);
    } finally {
      setBusyAction("");
    }
  };

  const handleAddSubmit = async (e) => {
    e.preventDefault();
    const cleanEmail = emailInput.trim().toLowerCase();
    if (!EMAIL_REGEX.test(cleanEmail)) {
      return onToast("Format email Google tidak valid.", "error");
    }
    if (members.includes(cleanEmail)) {
      return onToast(`Email ${cleanEmail} sudah terdaftar.`, "error");
    }
    if (members.length >= MAX_ALLOWED_MEMBERS) {
      return onToast(`Maksimal ${MAX_ALLOWED_MEMBERS} anggota kasir/staf.`, "error");
    }
    setBusyAction("add");
    try {
      const ok = await onAddMember(cleanEmail, newPerms);
      if (ok) {
        setEmailInput("");
        setNewPerms(fullPerms());
      }
    } finally {
      setBusyAction("");
    }
  };

  return html`
    <div
      className="fixed inset-0 z-40 flex items-center justify-center bg-slate-900/60 backdrop-blur-sm p-3 sm:p-4"
      onClick=${(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="animate-modal-in w-full max-w-2xl max-h-[92dvh] flex flex-col rounded-2xl bg-white shadow-2xl border border-slate-200 overflow-hidden">
        <div className="flex items-center justify-between px-5 py-4 border-b border-slate-100 bg-slate-50/70">
          <div>
            <h3 className="text-base sm:text-lg font-extrabold text-slate-900">Kelola Toko &amp; Anggota</h3>
            <p className="text-xs text-slate-500">
              Ubah nama toko, atur tugas tiap kasir, dan transfer Admin Utama.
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

        <div className="flex-1 overflow-y-auto p-5 space-y-5">
          <form onSubmit=${handleRenameSubmit} className="rounded-xl border border-slate-200 bg-slate-50/60 p-4 space-y-2.5">
            <label className="block text-xs font-bold text-slate-700">Nama Toko Utama</label>
            <div className="flex gap-2">
              <input
                type="text"
                required
                minLength=${2}
                maxLength=${80}
                value=${nameInput}
                onChange=${(e) => setNameInput(e.target.value)}
                className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled=${busyAction === "rename"}
                className="px-4 py-2 rounded-xl bg-slate-800 hover:bg-slate-900 disabled:opacity-60 text-white text-xs font-bold shrink-0"
              >
                ${busyAction === "rename" ? "Menyimpan..." : "Simpan Nama"}
              </button>
            </div>
          </form>

          <form onSubmit=${handleAddSubmit} className="rounded-xl border border-blue-100 bg-blue-50/40 p-4 space-y-3">
            <label className="block text-xs font-bold text-blue-950">Daftarkan Email Kasir / Staf Baru</label>
            <div className="flex flex-col sm:flex-row gap-2">
              <input
                type="email"
                required
                value=${emailInput}
                onChange=${(e) => setEmailInput(e.target.value)}
                placeholder="kasir.toko@gmail.com"
                className="flex-1 min-w-0 rounded-xl border border-slate-300 bg-white px-3 py-2 text-sm focus:outline-none focus:ring-2 focus:ring-blue-500/30 focus:border-blue-600"
              />
              <button
                type="submit"
                disabled=${busyAction === "add"}
                className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 disabled:opacity-60 text-white text-xs font-bold shrink-0"
              >
                ${busyAction === "add" ? "Menambahkan..." : "+ Daftarkan"}
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
              ${[
                ["create", "Catat Retur"],
                ["edit", "Edit Data"],
                ["updateStatus", "Ubah Status"],
                ["export", "Ekspor & Cetak"]
              ].map(([key, label]) => html`
                <label key=${key} className="flex items-center gap-2 rounded-lg border border-blue-200/80 bg-white px-2.5 py-1.5 text-xs font-semibold text-slate-700 cursor-pointer">
                  <input
                    type="checkbox"
                    checked=${newPerms[key]}
                    onChange=${(e) =>
                      setNewPerms((prev) => ({ ...prev, [key]: Boolean(e.target.checked) }))
                    }
                    className="rounded text-blue-600"
                  />
                  <span>${label}</span>
                </label>
              `)}
            </div>
          </form>

          <div className="space-y-2.5">
            <div className="flex items-center justify-between text-xs font-bold text-slate-600">
              <span>Daftar Anggota Toko</span>
              <span>${members.length}/${MAX_ALLOWED_MEMBERS} akun Google terhubung</span>
            </div>

            <div className="space-y-2.5">
              ${members.map((email) => {
                const isOwner = email === ownerEmail;
                const perms = isOwner ? fullPerms() : normalizePerms(memberPermissions?.[email]);

                return html`
                  <div
                    key=${email}
                    className=${`rounded-xl border p-3.5 space-y-2.5 ${
                      isOwner ? "border-blue-200 bg-blue-50/50" : "border-slate-200 bg-white"
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <div>
                        <div className="font-mono text-xs sm:text-sm font-bold text-slate-900">${email}</div>
                        <div className="text-[11px] font-medium text-slate-500 mt-0.5">
                          ${isOwner
                            ? "Admin Utama (Semua Hak + Hapus + Kelola Toko)"
                            : `Tugas aktif: ${formatPermSummary(perms)}`}
                        </div>
                      </div>
                      ${isOwner && html`
                        <span className="px-2.5 py-0.5 rounded-full bg-blue-600 text-white text-[11px] font-bold">
                          Admin Utama
                        </span>
                      `}
                    </div>

                    ${!isOwner && html`
                      <div className="space-y-2.5">
                        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
                          ${[
                            ["create", "Catat Retur"],
                            ["edit", "Edit Data"],
                            ["updateStatus", "Ubah Status"],
                            ["export", "Ekspor & Cetak"]
                          ].map(([key, label]) => html`
                            <label key=${key} className="flex items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-700 cursor-pointer">
                              <input
                                type="checkbox"
                                checked=${perms[key]}
                                disabled=${busyAction === `perm_${email}_${key}`}
                                onChange=${async (e) => {
                                  const checked = Boolean(e.target.checked);
                                  setBusyAction(`perm_${email}_${key}`);
                                  try {
                                    await onToggleMemberPerm(email, key, checked);
                                  } finally {
                                    setBusyAction("");
                                  }
                                }}
                                className="rounded text-blue-600"
                              />
                              <span>${label}</span>
                            </label>
                          `)}
                        </div>

                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            disabled=${busyAction === `transfer_${email}`}
                            onClick=${async () => {
                              const okConfirm = window.confirm(
                                `Transfer kepemilikan Admin Utama ke ${email}?\n\nAkun tersebut akan mendapat kendali penuh (ubah nama toko, atur anggota/tugas, & hapus data), sedangkan akun Anda menjadi anggota staf biasa.`
                              );
                              if (!okConfirm) return;
                              setBusyAction(`transfer_${email}`);
                              try {
                                await onTransferOwnership(email);
                              } finally {
                                setBusyAction("");
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-blue-200 bg-blue-50 hover:bg-blue-100 text-blue-700 text-xs font-bold"
                          >
                            Jadikan Admin Utama
                          </button>
                          <button
                            type="button"
                            disabled=${busyAction === `remove_${email}`}
                            onClick=${async () => {
                              if (!window.confirm(`Cabut akses anggota ${email} dari toko?`)) return;
                              setBusyAction(`remove_${email}`);
                              try {
                                await onRemoveMember(email);
                              } finally {
                                setBusyAction("");
                              }
                            }}
                            className="px-3 py-1.5 rounded-lg border border-rose-200 bg-rose-50 hover:bg-rose-100 text-rose-700 text-xs font-bold"
                          >
                            Cabut
                          </button>
                        </div>
                      </div>
                    `}
                  </div>
                `;
              })}
            </div>
          </div>

          <p className="text-[11px] text-slate-500">
            * Hanya Admin Utama aktif yang dapat menghapus data retur, mengedit nama toko, dan mengatur tugas anggota.
          </p>
        </div>
      </div>
    </div>
  `;
}
