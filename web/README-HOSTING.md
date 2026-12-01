# ReturMart Online — Panduan Deploy ke Firebase Hosting & Vercel

Website ReturMart di folder `web/` terhubung ke **Firebase project (`gen-lang-client-0581673854`)** dan **Firestore named database (`ai-studio-android-returmar-c41507cf-7085-47c8-8ab7-681e8026386b`)** yang sama persis dengan aplikasi Android ReturMart.

---

## Cara 1 (Direkomendasikan): Deploy ke Firebase Hosting (`*.web.app`)

Dengan Firebase Hosting, domain **`https://gen-lang-client-0581673854.web.app`** **otomatis diizinkan** oleh Firebase Authentication sehingga tombol **Masuk dengan Google** langsung bekerja tanpa perlu mengatur *Authorized domains*.

### Opsi A — Dari Browser HP/PC (Google Cloud Shell, Tanpa Install Apapun)
1. Push proyek ini ke GitHub terlebih dahulu.
2. Buka **[shell.cloud.google.com](https://shell.cloud.google.com/)** dengan akun Google Anda (`santopmkt6@gmail.com`).
3. Jalankan perintah berikut (ganti URL dengan link repo GitHub Anda):
   ```bash
   git clone <URL_REPO_GITHUB_ANDA> returmart
   cd returmart
   npx firebase-tools login --no-localhost
   npx firebase-tools deploy --only hosting
   ```
4. Setelah selesai, buka **`https://gen-lang-client-0581673854.web.app`** di browser HP atau PC — Login Google akan langsung berhasil dan data sinkron real-time dengan aplikasi Android!

### Opsi B — Dari Terminal Laptop / PC
```bash
npx firebase-tools login
npx firebase-tools deploy --only hosting
```
*(Konfigurasi `.firebaserc` dan `firebase.json` sudah langsung mengarah ke proyek `gen-lang-client-0581673854` dan folder `web/`.)*

---

## Cara 2: Jika Tetap Ingin Memakai Domain Vercel (`returmart.vercel.app`)

Domain luar seperti `returmart.vercel.app` wajib ditambahkan satu kali ke Firebase Authentication:
1. Buka **[Firebase Console Authentication Settings](https://console.firebase.google.com/project/gen-lang-client-0581673854/authentication/settings)**.
2. Jika membuka dari **HP**, ubah browser ke **Mode Desktop / Situs Desktop** (ikon titik tiga Chrome → *Situs desktop*) agar tab **Authorized domains** terlihat jelas di sebelah tab *User actions / Templates*.
3. Masuk ke **Authorized domains** → klik **Add domain** → ketik `returmart.vercel.app` → klik **Add**.
4. Buka ulang `https://returmart.vercel.app` dan tekan **Masuk dengan Google**.
