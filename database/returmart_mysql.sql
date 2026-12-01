-- ============================================================================
-- ReturMart Database Schema & Initial Sample Data (MySQL 8+ / MariaDB)
-- Tabel: returns & return_status_history
-- ============================================================================

CREATE DATABASE IF NOT EXISTS returmart_db
  CHARACTER SET utf8mb4
  COLLATE utf8mb4_unicode_ci;

USE returmart_db;

CREATE TABLE IF NOT EXISTS returns (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  return_number VARCHAR(40) NOT NULL,
  request_date DATE NOT NULL,
  staff_name VARCHAR(80) NOT NULL,
  return_type ENUM('SUPPLIER', 'CUSTOMER') NOT NULL,
  partner_name VARCHAR(120) NOT NULL,
  item_name VARCHAR(150) NOT NULL,
  sku VARCHAR(60) NOT NULL,
  quantity INT UNSIGNED NOT NULL,
  unit VARCHAR(30) NOT NULL,
  unit_price BIGINT UNSIGNED NOT NULL DEFAULT 0,
  total_value BIGINT UNSIGNED NOT NULL DEFAULT 0,
  reason VARCHAR(200) NOT NULL,
  status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'WAITING',
  resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE') NOT NULL DEFAULT 'NONE',
  follow_up_note VARCHAR(500) NOT NULL DEFAULT '',
  notes TEXT NOT NULL,
  has_photo TINYINT(1) NOT NULL DEFAULT 0,
  created_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  updated_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  UNIQUE KEY uk_returns_number (return_number),
  KEY idx_returns_date (request_date),
  KEY idx_returns_status (status),
  KEY idx_returns_type (return_type),
  KEY idx_returns_sku (sku)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

CREATE TABLE IF NOT EXISTS return_status_history (
  id BIGINT UNSIGNED NOT NULL AUTO_INCREMENT,
  return_id BIGINT UNSIGNED NOT NULL,
  return_number VARCHAR(40) NOT NULL,
  previous_status ENUM('NONE', 'WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL DEFAULT 'NONE',
  new_status ENUM('WAITING', 'SENT_TO_SUPPLIER', 'PROCESSING', 'COMPLETED', 'REJECTED') NOT NULL,
  resolution_type ENUM('NONE', 'REFUND', 'EXCHANGE', 'CREDIT_NOTE') NOT NULL DEFAULT 'NONE',
  follow_up_note VARCHAR(500) NOT NULL DEFAULT '',
  changed_by VARCHAR(80) NOT NULL,
  changed_at DATETIME NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (id),
  KEY idx_history_return_id (return_id),
  KEY idx_history_changed_at (changed_at),
  CONSTRAINT fk_history_return
    FOREIGN KEY (return_id) REFERENCES returns (id)
    ON DELETE CASCADE
    ON UPDATE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_unicode_ci;

-- ============================================================================
-- 6 Contoh Data Retur Minimarket + Riwayat Perubahan Status
-- ============================================================================

INSERT INTO returns (
  id, return_number, request_date, staff_name, return_type, partner_name,
  item_name, sku, quantity, unit, unit_price, total_value, reason,
  status, resolution_type, follow_up_note, notes, has_photo, created_at, updated_at
) VALUES
(1, 'RTR-20261201-001', '2026-12-01', 'Kasir Toko', 'SUPPLIER', 'PT Indomarco Adi Prima',
 'Indomie Goreng Spesial 85g', '8998866200011', 3, 'dus', 114000, 342000, 'Barang rusak / penyok',
 'WAITING', 'NONE', '', '3 dus kardus bagian bawah penyok dan remuk saat bongkar muat.', 0, '2026-12-01 08:15:00', '2026-12-01 08:15:00'),

(2, 'RTR-20261201-002', '2026-12-01', 'Rina Kasir', 'CUSTOMER', 'Ibu Dewi Lestari',
 'Susu UHT Ultra Milk Cokelat 1L', '8998009010125', 2, 'pcs', 19500, 39000, 'Kemasan bocor / segel terbuka',
 'COMPLETED', 'EXCHANGE', 'Ditukar 2 pcs baru di Kasir 1', 'Pelanggan bawa struk asli, kemasan bocor di bagian tutup.', 0, '2026-12-01 09:20:00', '2026-12-01 09:35:00'),

(3, 'RTR-20261130-001', '2026-11-30', 'Andi Gudang', 'SUPPLIER', 'PT Unilever Indonesia Tbk',
 'Lifebuoy Sabun Cair Total 10 Refill 400ml', '8999999528416', 12, 'pack', 24500, 294000, 'Salah kirim barang / varian',
 'SENT_TO_SUPPLIER', 'CREDIT_NOTE', 'SJ-RET/2026/12/019 - Dibawa sales Pak Hendra', 'Pesan varian Lemon Fresh, terkirim Total 10.', 0, '2026-11-30 10:00:00', '2026-11-30 15:10:00'),

(4, 'RTR-20261129-001', '2026-11-29', 'Andi Gudang', 'SUPPLIER', 'PT Nippon Indosari Corpindo',
 'Sari Roti Tawar Kupas 200g', '8992775210018', 15, 'pcs', 14500, 217500, 'Mendekati / lewat tanggal kedaluwarsa',
 'PROCESSING', 'CREDIT_NOTE', 'Sedang verifikasi nota kredit gudang supplier', 'Tarik stok rak pagi hari H-1 kedaluwarsa.', 0, '2026-11-29 07:30:00', '2026-11-29 14:20:00'),

(5, 'RTR-20261127-001', '2026-11-27', 'Kasir Toko', 'SUPPLIER', 'PT Sinar Sosro',
 'Teh Botol Sosro Kotak 250ml (Isi 24)', '8996001301012', 2, 'karton', 78000, 156000, 'Tidak laku sesuai perjanjian konsinyasi',
 'COMPLETED', 'CREDIT_NOTE', 'NK-SSR-2026-4412 (Potong nota tagihan)', 'Retur stok promo akhir bulan sesuai kesepakatan sales.', 0, '2026-11-27 11:00:00', '2026-11-28 16:45:00'),

(6, 'RTR-20261125-001', '2026-11-25', 'Rina Kasir', 'CUSTOMER', 'Bpk. Agus Pratama',
 'Minyak Goreng Bimoli Pouch 2L', '8992696401129', 1, 'pcs', 38500, 38500, 'Barang rusak / penyok',
 'REJECTED', 'NONE', 'Ditolak: melewati batas waktu retur pelanggan 3 hari & kemasan sudah dibuka', 'Pembelian tercatat lebih dari 14 hari lalu tanpa struk.', 0, '2026-11-25 13:10:00', '2026-11-25 13:25:00');

INSERT INTO return_status_history (
  return_id, return_number, previous_status, new_status, resolution_type, follow_up_note, changed_by, changed_at
) VALUES
(1, 'RTR-20261201-001', 'NONE', 'WAITING', 'NONE', 'Pengajuan retur dicatat saat bongkar muat', 'Kasir Toko', '2026-12-01 08:15:00'),

(2, 'RTR-20261201-002', 'NONE', 'WAITING', 'NONE', 'Keluhan pelanggan diterima di Kasir 1', 'Rina Kasir', '2026-12-01 09:20:00'),
(2, 'RTR-20261201-002', 'WAITING', 'COMPLETED', 'EXCHANGE', 'Ditukar 2 pcs baru di Kasir 1', 'Rina Kasir', '2026-12-01 09:35:00'),

(3, 'RTR-20261130-001', 'NONE', 'WAITING', 'NONE', 'Barang salah varian dipisahkan di gudang', 'Andi Gudang', '2026-11-30 10:00:00'),
(3, 'RTR-20261130-001', 'WAITING', 'SENT_TO_SUPPLIER', 'CREDIT_NOTE', 'SJ-RET/2026/12/019 - Dibawa sales Pak Hendra', 'Andi Gudang', '2026-11-30 15:10:00'),

(4, 'RTR-20261129-001', 'NONE', 'WAITING', 'NONE', 'Penarikan roti mendekati tanggal kedaluwarsa', 'Andi Gudang', '2026-11-29 07:30:00'),
(4, 'RTR-20261129-001', 'WAITING', 'SENT_TO_SUPPLIER', 'NONE', 'Diserahkan ke kurir supplier pagi hari', 'Andi Gudang', '2026-11-29 10:15:00'),
(4, 'RTR-20261129-001', 'SENT_TO_SUPPLIER', 'PROCESSING', 'CREDIT_NOTE', 'Sedang verifikasi nota kredit gudang supplier', 'Andi Gudang', '2026-11-29 14:20:00'),

(5, 'RTR-20261127-001', 'NONE', 'WAITING', 'NONE', 'Pendataan stok konsinyasi akhir bulan', 'Kasir Toko', '2026-11-27 11:00:00'),
(5, 'RTR-20261127-001', 'WAITING', 'COMPLETED', 'CREDIT_NOTE', 'NK-SSR-2026-4412 (Potong nota tagihan)', 'Kasir Toko', '2026-11-28 16:45:00'),

(6, 'RTR-20261125-001', 'NONE', 'WAITING', 'NONE', 'Pelanggan mengajukan penukaran barang', 'Rina Kasir', '2026-11-25 13:10:00'),
(6, 'RTR-20261125-001', 'WAITING', 'REJECTED', 'NONE', 'Ditolak: melewati batas waktu retur pelanggan 3 hari & kemasan sudah dibuka', 'Rina Kasir', '2026-11-25 13:25:00');
