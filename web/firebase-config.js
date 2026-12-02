// Konfigurasi Firebase Web SDK untuk ReturMart Online
// Menggunakan proyek Firebase dan named database Firestore yang sama dengan aplikasi Android ReturMart,
// sehingga data retur dan riwayat status tersinkronisasi real-time antar perangkat.
// Catatan Keamanan: apiKey pada Firebase Web SDK adalah pengenal proyek publik (bukan rahasia admin DB).
// Akses database tetap dikunci di server oleh Firestore Security Rules, Login Google terverifikasi,
// Firebase App Check, serta pembatasan domain (HTTP Referrer) di Google Cloud Console.

export const FIREBASE_CONFIG = {
  apiKey: "AIzaSyAQpX2k5RK1FSDU481GbQ9Dgx1F54bvNlM",
  authDomain: "gen-lang-client-0581673854.firebaseapp.com",
  projectId: "gen-lang-client-0581673854",
  storageBucket: "gen-lang-client-0581673854.firebasestorage.app",
  messagingSenderId: "215927140700"
  // Opsional: jika Anda mendaftarkan Web App di Firebase Console, Anda dapat menambahkan appId di sini.
};

// Isi dengan reCAPTCHA v3 Site Key dari Firebase Console -> Build -> App Check untuk mengaktifkan App Check Web.
export const APP_CHECK_RECAPTCHA_SITE_KEY = "";

export const FIRESTORE_DATABASE_ID = "ai-studio-android-returmar-c41507cf-7085-47c8-8ab7-681e8026386b";
