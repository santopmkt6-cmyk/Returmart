package com.example.util

import android.content.Context
import android.content.Intent
import android.net.Uri
import android.print.PrintAttributes
import android.print.PrintManager
import android.text.TextUtils
import android.webkit.WebResourceRequest
import android.webkit.WebView
import android.webkit.WebViewClient
import androidx.core.content.FileProvider
import com.example.data.ResolutionType
import com.example.data.ReturnItem
import com.example.data.ReturnStatus
import java.io.File
import java.nio.charset.StandardCharsets

object ExportUtils {

    fun buildCsvContent(items: List<ReturnItem>): String {
        val sb = StringBuilder()
        // UTF-8 BOM so Microsoft Excel reads Indonesian characters & columns cleanly
        sb.append('\uFEFF')
        sb.appendLine(
            listOf(
                "Nomor Retur",
                "Tanggal Pengajuan",
                "Petugas / Kasir",
                "Jenis Retur",
                "Nama Supplier / Pelanggan",
                "Nama Barang",
                "SKU / Barcode",
                "Jumlah",
                "Satuan",
                "Harga Satuan (Rp)",
                "Total Nilai (Rp)",
                "Alasan Retur",
                "Status",
                "Metode Penyelesaian",
                "Catatan Tindak Lanjut",
                "Catatan Tambahan"
            ).joinToString(",") { escapeCsv(it) }
        )

        items.forEach { item ->
            sb.appendLine(
                listOf(
                    item.returnNumber,
                    DateUtil.formatShortDate(item.requestDateEpochDay),
                    item.staffName,
                    item.safeReturnType().labelId,
                    item.partnerName,
                    item.itemName,
                    item.sku,
                    item.quantity.toString(),
                    item.unit,
                    item.unitPrice.toString(),
                    item.totalValue.toString(),
                    item.reason,
                    item.safeStatus().labelId,
                    item.safeResolutionType().let { if (it == ResolutionType.NONE) "-" else it.labelId },
                    item.followUpNote,
                    item.notes
                ).joinToString(",") { escapeCsv(it) }
            )
        }
        return sb.toString()
    }

    private fun escapeCsv(value: String): String {
        val noNewlines = value
            .replace("\r\n", " ")
            .replace('\n', ' ')
            .replace('\r', ' ')
        val trimmedStart = noNewlines.trimStart()
        val formulaSafe = if (
            trimmedStart.isNotEmpty() &&
            trimmedStart[0] in charArrayOf('=', '+', '-', '@', '\t', '\r')
        ) {
            "'$noNewlines"
        } else {
            noNewlines
        }
        val needsQuotes = formulaSafe.contains(',') ||
            formulaSafe.contains('"') ||
            formulaSafe.contains(';')
        return if (needsQuotes) {
            "\"${formulaSafe.replace("\"", "\"\"")}\""
        } else {
            formulaSafe
        }
    }

    fun writeCsvToUri(context: Context, uri: Uri, items: List<ReturnItem>): Result<Unit> = runCatching {
        val content = buildCsvContent(items)
        context.contentResolver.openOutputStream(uri)?.use { os ->
            os.write(content.toByteArray(StandardCharsets.UTF_8))
        } ?: error("Gagal membuka berkas tujuan.")
    }

    fun shareCsvFile(context: Context, items: List<ReturnItem>): Result<Unit> = runCatching {
        val exportsDir = File(context.cacheDir, "exports").apply { mkdirs() }
        val fileName = "laporan_retur_${DateUtil.formatCompactDate(DateUtil.todayEpochDay())}.csv"
        val file = File(exportsDir, fileName)
        file.writeText(buildCsvContent(items), StandardCharsets.UTF_8)

        val uri = FileProvider.getUriForFile(
            context,
            "${context.packageName}.fileprovider",
            file
        )
        val shareIntent = Intent(Intent.ACTION_SEND).apply {
            type = "text/csv"
            putExtra(Intent.EXTRA_STREAM, uri)
            putExtra(Intent.EXTRA_SUBJECT, "Laporan Retur Barang ReturMart")
            addFlags(Intent.FLAG_GRANT_READ_URI_PERMISSION)
        }
        context.startActivity(Intent.createChooser(shareIntent, "Bagikan Laporan CSV"))
    }

    fun printReturnsPdf(context: Context, items: List<ReturnItem>, filterSummary: String) {
        val totalNilai = items.sumOf { it.totalValue }
        val waitingCount = items.count { it.safeStatus() == ReturnStatus.WAITING }
        val processCount = items.count {
            it.safeStatus() == ReturnStatus.SENT_TO_SUPPLIER || it.safeStatus() == ReturnStatus.PROCESSING
        }
        val completedCount = items.count { it.safeStatus() == ReturnStatus.COMPLETED }
        val rejectedCount = items.count { it.safeStatus() == ReturnStatus.REJECTED }

        val rowsHtml = items.joinToString("\n") { item ->
            """
            <tr>
              <td class="mono">${esc(item.returnNumber)}</td>
              <td>${esc(DateUtil.formatShortDate(item.requestDateEpochDay))}</td>
              <td>${esc(item.safeReturnType().shortLabelId)}<br><small>${esc(item.partnerName)}</small></td>
              <td><strong>${esc(item.itemName)}</strong><br><small class="mono">SKU: ${esc(item.sku)}</small></td>
              <td class="right">${item.quantity} ${esc(item.unit)}</td>
              <td class="right mono">${esc(CurrencyUtil.formatRupiah(item.totalValue))}</td>
              <td>${esc(item.safeStatus().labelId)}</td>
              <td>${esc(item.followUpNote.ifBlank { "-" })}</td>
            </tr>
            """.trimIndent()
        }

        val html = """
            <!DOCTYPE html>
            <html lang="id">
            <head>
              <meta charset="utf-8" />
              <style>
                body { font-family: sans-serif; color: #0F172A; margin: 24px; font-size: 11px; }
                h1 { color: #1565C0; font-size: 18px; margin: 0 0 4px 0; }
                .meta { color: #475569; margin-bottom: 14px; font-size: 11px; }
                .kpi-row { display: flex; gap: 10px; margin-bottom: 14px; }
                .kpi { border: 1px solid #CBD5E1; border-radius: 6px; padding: 8px 10px; flex: 1; background: #F8FAFC; }
                .kpi .lbl { color: #64748B; font-size: 10px; }
                .kpi .val { font-size: 13px; font-weight: bold; margin-top: 2px; }
                table { width: 100%; border-collapse: collapse; margin-top: 8px; }
                th { background: #1565C0; color: #FFFFFF; text-align: left; padding: 7px 6px; font-size: 10px; }
                td { border-bottom: 1px solid #E2E8F0; padding: 6px; vertical-align: top; }
                tr:nth-child(even) td { background: #F8FAFC; }
                .right { text-align: right; }
                .mono { font-family: monospace; }
                small { color: #475569; }
              </style>
            </head>
            <body>
              <h1>ReturMart — Laporan Retur Barang</h1>
              <div class="meta">Dicetak: ${esc(DateUtil.formatDisplayDate(DateUtil.todayEpochDay()))} &bull; Filter: ${esc(filterSummary)}</div>
              <div class="kpi-row">
                <div class="kpi"><div class="lbl">Total Pengajuan</div><div class="val">${items.size} item (${esc(CurrencyUtil.formatRupiah(totalNilai))})</div></div>
                <div class="kpi"><div class="lbl">Menunggu</div><div class="val">$waitingCount</div></div>
                <div class="kpi"><div class="lbl">Dikirim / Diproses</div><div class="val">$processCount</div></div>
                <div class="kpi"><div class="lbl">Selesai</div><div class="val">$completedCount</div></div>
                <div class="kpi"><div class="lbl">Ditolak</div><div class="val">$rejectedCount</div></div>
              </div>
              <table>
                <thead>
                  <tr>
                    <th>No. Retur</th>
                    <th>Tanggal</th>
                    <th>Jenis &amp; Mitra</th>
                    <th>Barang &amp; SKU</th>
                    <th class="right">Qty</th>
                    <th class="right">Total Nilai</th>
                    <th>Status</th>
                    <th>Tindak Lanjut</th>
                  </tr>
                </thead>
                <tbody>
                  $rowsHtml
                </tbody>
              </table>
            </body>
            </html>
        """.trimIndent()

        launchWebViewPrint(context, "Laporan_ReturMart_${DateUtil.formatCompactDate(DateUtil.todayEpochDay())}", html)
    }

    fun printSingleReturnPdf(context: Context, item: ReturnItem) {
        val resLabel = item.safeResolutionType().let { if (it == ResolutionType.NONE) "-" else it.labelId }
        val cleanPhoto = item.photoBase64.trim()
        val isSafeBase64 = cleanPhoto.isNotEmpty() && BASE64_REGEX.matches(cleanPhoto)
        val photoHtml = if (isSafeBase64) {
            """<div style="margin-top:14px;"><strong>Bukti Foto:</strong><br><img src="data:image/jpeg;base64,${esc(cleanPhoto)}" style="max-width:240px;border-radius:8px;margin-top:6px;border:1px solid #CBD5E1;" /></div>"""
        } else {
            ""
        }
        val html = """
            <!DOCTYPE html>
            <html lang="id">
            <head>
              <meta charset="utf-8" />
              <style>
                body { font-family: sans-serif; color: #0F172A; margin: 28px; font-size: 12px; }
                .header { border-bottom: 2px solid #1565C0; padding-bottom: 10px; margin-bottom: 16px; }
                h1 { color: #1565C0; font-size: 18px; margin: 0 0 4px 0; }
                .badge { display: inline-block; padding: 4px 10px; border-radius: 999px; background: #DBEAFE; color: #1D4ED8; font-weight: bold; font-size: 11px; }
                table { width: 100%; border-collapse: collapse; margin-top: 10px; }
                td { padding: 7px 6px; border-bottom: 1px solid #E2E8F0; }
                td.key { width: 36%; color: #475569; font-weight: 600; }
                .mono { font-family: monospace; }
              </style>
            </head>
            <body>
              <div class="header">
                <h1>Bukti Pengajuan Retur Barang — ReturMart</h1>
                <div>Nomor Retur: <strong class="mono">${esc(item.returnNumber)}</strong> &nbsp; <span class="badge">${esc(item.safeStatus().labelId)}</span></div>
              </div>
              <table>
                <tr><td class="key">Tanggal Pengajuan</td><td>${esc(DateUtil.formatDisplayDate(item.requestDateEpochDay))}</td></tr>
                <tr><td class="key">Petugas / Kasir</td><td>${esc(item.staffName)}</td></tr>
                <tr><td class="key">Jenis Retur</td><td>${esc(item.safeReturnType().labelId)}</td></tr>
                <tr><td class="key">Supplier / Pelanggan</td><td>${esc(item.partnerName)}</td></tr>
                <tr><td class="key">Nama Barang</td><td><strong>${esc(item.itemName)}</strong></td></tr>
                <tr><td class="key">SKU / Barcode</td><td class="mono">${esc(item.sku)}</td></tr>
                <tr><td class="key">Jumlah &amp; Harga Satuan</td><td>${item.quantity} ${esc(item.unit)} &times; ${esc(CurrencyUtil.formatRupiah(item.unitPrice))}</td></tr>
                <tr><td class="key">Total Nilai Retur</td><td><strong class="mono">${esc(CurrencyUtil.formatRupiah(item.totalValue))}</strong></td></tr>
                <tr><td class="key">Alasan Retur</td><td>${esc(item.reason)}</td></tr>
                <tr><td class="key">Metode Penyelesaian</td><td>${esc(resLabel)}</td></tr>
                <tr><td class="key">Catatan Tindak Lanjut</td><td>${esc(item.followUpNote.ifBlank { "-" })}</td></tr>
                <tr><td class="key">Catatan Tambahan</td><td>${esc(item.notes.ifBlank { "-" })}</td></tr>
              </table>
              $photoHtml
            </body>
            </html>
        """.trimIndent()

        launchWebViewPrint(context, "Nota_Retur_${item.returnNumber}", html)
    }

    private fun launchWebViewPrint(context: Context, jobName: String, html: String) {
        val webView = WebView(context)
        webView.webViewClient = object : WebViewClient() {
            override fun shouldOverrideUrlLoading(view: WebView?, request: WebResourceRequest?): Boolean = false

            override fun onPageFinished(view: WebView?, url: String?) {
                val printManager = context.getSystemService(Context.PRINT_SERVICE) as? PrintManager ?: return
                val adapter = webView.createPrintDocumentAdapter(jobName)
                printManager.print(
                    jobName,
                    adapter,
                    PrintAttributes.Builder().build()
                )
            }
        }
        webView.loadDataWithBaseURL(null, html, "text/HTML", "UTF-8", null)
    }

    private fun esc(input: String): String = TextUtils.htmlEncode(input)

    private val BASE64_REGEX = Regex("^[A-Za-z0-9+/=]+$")
}
