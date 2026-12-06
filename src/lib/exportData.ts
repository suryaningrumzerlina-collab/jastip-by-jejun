import * as XLSX from 'xlsx'
import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { formatRupiah } from '@/lib/utils'
import type { Batch, PesananWithRelations, Produk } from '@/types/database'

function sanitizeFilename(name: string): string {
  return name.replace(/[^a-zA-Z0-9\s-_]/g, '').trim().replace(/\s+/g, '_') || 'Semua_Batch'
}

// ==========================================
// 1. EXPORT DATA PRODUK KE EXCEL (FORMAT V2)
// ==========================================
export function exportProdukToExcel(
  produkList: Produk[],
  batchName: string,
  batchMap: Map<string, string>
) {
  const rows: (string | number)[][] = [
    [
      'brand',
      'nama_barang',
      'tipe_barang',
      'harga_dasar',
      'nett',
      'nett_fee',
      'nama_varian',
      'harga_varian',
      'deskripsi',
      'nama_batch',
    ],
  ]

  for (const p of produkList) {
    const bName = p.id_batch ? batchMap.get(p.id_batch) ?? '' : ''
    const varianList = Array.isArray(p.varian) ? p.varian : []

    if (varianList.length === 0) {
      rows.push([
        p.brand ?? '',
        p.nama_barang,
        p.tipe_barang || 'Reguler',
        p.harga_dasar,
        p.nett ? 'TRUE' : 'FALSE',
        p.nett_fee ?? 0,
        '',
        '',
        p.deskripsi ?? '',
        bName,
      ])
    } else {
      for (const v of varianList) {
        rows.push([
          p.brand ?? '',
          p.nama_barang,
          p.tipe_barang || 'Reguler',
          p.harga_dasar,
          p.nett ? 'TRUE' : 'FALSE',
          p.nett_fee ?? 0,
          v.nama,
          v.harga,
          p.deskripsi ?? '',
          bName,
        ])
      }
    }
  }

  const ws = XLSX.utils.aoa_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Produk')
  const dateTag = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `Backup_Produk_${sanitizeFilename(batchName)}_${dateTag}.xlsx`)
}

// ==========================================
// 2. EXPORT DATA PESANAN KE EXCEL (FORMAT V2)
// ==========================================
export function exportPesananToExcel(
  pesananList: PesananWithRelations[],
  batchName: string
) {
  const rows: (string | number)[][] = [
    [
      'nama_customer',
      'no_wa',
      'alamat',
      'brand',
      'nama_barang',
      'tipe_barang',
      'varian',
      'qty',
      'harga_satuan',
      'diskon',
      'nett',
      'nett_fee',
      'status_jastip',
      'catatan',
      'order_time',
      'nama_batch',
    ],
  ]

  for (const item of pesananList) {
    rows.push([
      item.pemesan?.nama_jastiper ?? '',
      item.pemesan?.no_wa ?? '-',
      '',
      item.produk?.brand ?? '',
      item.produk?.nama_barang ?? '',
      item.produk?.tipe_barang ?? 'Reguler',
      item.varian_dipilih ?? '',
      item.qty,
      item.harga_satuan,
      item.diskon_satuan ?? 0,
      item.nett ? 'TRUE' : 'FALSE',
      item.nett_fee ?? 0,
      item.status_jastip,
      item.catatan ?? '',
      item.order_time ? item.order_time.slice(0, 16).replace('T', ' ') : '',
      item.batch?.nama_batch ?? '',
    ])
  }

  const ws = XLSX.utils.aoa_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Pesanan')
  const dateTag = new Date().toISOString().slice(0, 10)
  XLSX.writeFile(wb, `Backup_Pesanan_${sanitizeFilename(batchName)}_${dateTag}.xlsx`)
}

// ==========================================
// 3. EXPORT REPORT LENGKAP KE PDF
// ==========================================
export interface ReportBrandDetail {
  brand: string
  totalQty: number
  totalBarang: number
  totalFee: number
  kosongQty: number
  items: {
    namaBarang: string
    varian: string
    qtyAktif: number
    qtyKosong: number
    nilaiAktif: number
    feeAktif: number
  }[]
}

export interface ReportPdfPayload {
  batch: Batch | null
  summary: {
    totalQtyAktif: number
    totalBarang: number
    totalFee: number
    uniqueCustomer: number
    totalQtyKosong: number
    potensiNilaiHilang: number
    potensiFeeHilang: number
  }
  brandSummaries: ReportBrandDetail[]
}

export function exportReportToPdf(payload: ReportPdfPayload) {
  const { batch, summary, brandSummaries } = payload
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const batchTitle = batch?.nama_batch ?? 'Semua Batch'
  const printDate = new Date().toLocaleDateString('id-ID', {
    day: '2-digit',
    month: 'long',
    year: 'numeric',
  })

  // Header
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(18)
  doc.setTextColor(255, 107, 107)
  doc.text('Jastip by Jejun — Laporan Event', 14, 18)

  doc.setFontSize(10)
  doc.setTextColor(45, 52, 54)
  doc.text(`Event / Batch: ${batchTitle}`, 14, 25)
  doc.setFont('helvetica', 'normal')
  doc.setTextColor(99, 110, 114)
  doc.text(
    `Tanggal Tutup: ${batch?.tanggal_tutup || '-'}   |   Status: ${(batch?.status ?? '-').toUpperCase()}   |   Dicetak: ${printDate}`,
    14,
    30
  )

  // 1. Tabel Ringkasan Utama
  autoTable(doc, {
    startY: 36,
    head: [['Ringkasan Performa Event', 'Nilai']],
    body: [
      ['Total Barang Dipesan (Aktif)', `${summary.totalQtyAktif} pcs (${summary.uniqueCustomer} customer)`],
      ['Total Nilai Barang (Aktif)', formatRupiah(summary.totalBarang)],
      ['Total Fee Didapat', formatRupiah(summary.totalFee)],
      ['Total Barang Kosong / Batal', `${summary.totalQtyKosong} pcs`],
      ['Potensi Nilai Barang Hilang', formatRupiah(summary.potensiNilaiHilang)],
      ['Potensi Fee Hilang', formatRupiah(summary.potensiFeeHilang)],
    ],
    headStyles: { fillColor: [45, 52, 54], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      0: { fontStyle: 'bold' },
      1: { halign: 'right', fontStyle: 'bold' },
    },
  })

  // 2. Peringkat Brand Paling Banyak Dipesan
  let nextY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 90) + 8

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(45, 52, 54)
  doc.text('Peringkat Brand Paling Banyak Dipesan', 14, nextY)

  autoTable(doc, {
    startY: nextY + 3,
    head: [['#', 'Brand', 'Qty Aktif', 'Kosong', 'Nilai Barang', 'Total Fee']],
    body: brandSummaries.map((b, idx) => [
      String(idx + 1),
      b.brand,
      `${b.totalQty} pcs`,
      `${b.kosongQty} pcs`,
      formatRupiah(b.totalBarang),
      formatRupiah(b.totalFee),
    ]),
    headStyles: { fillColor: [78, 205, 196], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 8.5, cellPadding: 2.5 },
    columnStyles: {
      0: { halign: 'center', cellWidth: 10 },
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  })

  // 3. Detail Barang per Brand
  nextY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 140) + 8

  if (nextY > 250) {
    doc.addPage()
    nextY = 18
  }

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.setTextColor(45, 52, 54)
  doc.text('Detail Barang Dipesan per Brand', 14, nextY)

  const detailRows: string[][] = []
  for (const b of brandSummaries) {
    for (const it of b.items) {
      detailRows.push([
        b.brand,
        it.varian ? `${it.namaBarang} (${it.varian})` : it.namaBarang,
        String(it.qtyAktif),
        String(it.qtyKosong),
        formatRupiah(it.nilaiAktif),
        formatRupiah(it.feeAktif),
      ])
    }
  }

  autoTable(doc, {
    startY: nextY + 3,
    head: [['Brand', 'Barang & Varian', 'Aktif', 'Batal', 'Nilai Aktif', 'Fee Aktif']],
    body: detailRows,
    headStyles: { fillColor: [255, 107, 107], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 8, cellPadding: 2.2 },
    columnStyles: {
      2: { halign: 'center' },
      3: { halign: 'center' },
      4: { halign: 'right' },
      5: { halign: 'right', fontStyle: 'bold' },
    },
  })

  const dateTag = new Date().toISOString().slice(0, 10)
  doc.save(`Report_${sanitizeFilename(batchTitle)}_${dateTag}.pdf`)
}
