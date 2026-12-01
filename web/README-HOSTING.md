# ReturMart Online — Panduan Deploy ke Vercel (`*.vercel.app`)

Folder `web/` berisi aplikasi website responsif ReturMart yang terhubung langsung ke **Firebase project (`gen-lang-client-0581673854`)** dan **Firestore named database (`ai-studio-android-returmar-c41507cf-7085-47c8-8ab7-681e8026386b`)** yang sama dengan aplikasi Android ReturMart.

Setiap kali kasir atau staf gudang login dengan **akun Google toko yang sama**, semua data retur, foto bukti, dan riwayat status langsung tersinkronisasi secara real-time antara website di browser PC/HP dan aplikasi Android.

---

## 1. Deploy ke Vercel Lewat GitHub (Direkomendasikan)

File `vercel.json` dan `.vercelignore` di root proyek sudah disiapkan sehingga Vercel otomatis melayani folder `web/` tanpa langkah build tambahan dan tanpa mengunggah file Android.

1. **Push ke GitHub**:
   Gunakan menu **Push to GitHub** di AI Studio (atau `git push` dari komputer Anda) untuk menyimpan repository ini ke akun GitHub Anda.
2. **Import di Vercel Dashboard**:
   - Buka [vercel.com/new](https://vercel.com/new) dan login menggunakan akun GitHub Anda.
   - Pilih repository proyek ReturMart ini lalu klik **Import**.
   - Biarkan pengaturan **Framework Preset**, **Root Directory**, dan **Build & Output Settings** apa adanya (otomatis terbaca dari `vercel.json`).
   - Klik **Deploy** dan tunggu beberapa detik hingga mendapatkan URL publik (contoh: `https://returmart.vercel.app`).

---

## 2. Pengaturan Wajib Agar Login Google Berjalan di `*.vercel.app`

Setelah mendapatkan domain dari Vercel (misalnya `returmart-toko.vercel.app`), **wajib daftarkan domain tersebut di Firebase Authentication**:

1. Buka [Firebase Console](https://console.firebase.google.com/) dan pilih proyek **`gen-lang-client-0581673854`**.
2. Masuk ke menu **Build → Authentication → Settings → Authorized domains**.
3. Klik **Add domain** lalu masukkan hostname Vercel Anda (contoh: `returmart-toko.vercel.app`, tanpa `https://`).
4. Simpan perubahan. Setelah itu, buka ulang website Vercel Anda dan klik **Masuk dengan Google** dengan akun Google toko yang sama seperti di Android.

> **Catatan**: Jika Anda menggunakan domain preview lain dari Vercel atau custom domain pribadi, tambahkan juga domain tersebut ke daftar *Authorized domains*.

---

## 3. Uji Coba Lokal & Alternatif Hosting

- **Uji Coba Lokal**:
  ```bash
  python3 -m http.server 8080 -d web
  ```
  Lalu buka `http://localhost:8080` di browser.

- **Alternatif Firebase Hosting**:
  ```bash
  firebase login
  firebase use gen-lang-client-0581673854
  firebase deploy --only hosting
  ```
