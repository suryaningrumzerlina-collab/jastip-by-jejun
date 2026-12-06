import jsPDF from 'jspdf'
import autoTable from 'jspdf-autotable'
import { createClient } from '@/lib/supabase/client'
import { formatRupiah } from '@/lib/utils'
import { hitungHargaTagihanPesanan } from '@/lib/feeCalculator'
import type { InvoiceWithRelations, PesananWithRelations } from '@/types/database'

export async function generateAndUploadInvoicePdf(
  invoice: InvoiceWithRelations,
  items: PesananWithRelations[]
): Promise<string> {
  const doc = new jsPDF({ unit: 'mm', format: 'a4' })
  const nama = invoice.pemesan?.nama_jastiper ?? 'Customer'

  // Header Brand
  doc.setFont('helvetica', 'bold')
  doc.setFontSize(20)
  doc.setTextColor(255, 107, 107)
  doc.text('Jastip by Jejun', 14, 20)

  doc.setFontSize(10)
  doc.setTextColor(99, 110, 114)
  doc.text(`No. Invoice: ${invoice.nomor_invoice}`, 14, 27)
  if (invoice.jatuh_tempo) {
    doc.text(`Jatuh Tempo: ${invoice.jatuh_tempo}`, 14, 32)
  }

  // Status Pembayaran
  const statusLabel =
    invoice.status_pembayaran === 'lunas'
      ? 'LUNAS'
      : invoice.status_pembayaran === 'dp'
        ? 'DP MASUK'
        : 'BELUM LUNAS'
  doc.setFontSize(11)
  doc.setTextColor(45, 52, 54)
  doc.text(`Status: ${statusLabel}`, 196, 20, { align: 'right' })

  // Info Customer
  doc.setFontSize(10)
  doc.text(`Kepada: ${nama}`, 14, 42)
  doc.setFont('helvetica', 'normal')
  doc.text(
    `WA: ${invoice.pemesan?.no_wa && invoice.pemesan.no_wa !== '-' ? `+${invoice.pemesan.no_wa}` : '-'}`,
    14,
    47
  )
  if (invoice.pemesan?.alamat) {
    const alamatLines = doc.splitTextToSize(`Alamat: ${invoice.pemesan.alamat}`, 120)
    doc.text(alamatLines, 14, 52)
  }

  // Tabel Item (Harga sudah termasuk fee per item)
    // Tabel Item: Barang | Qty | Harga | Fee | Subtotal
  autoTable(doc, {
    startY: 64,
    head: [['Barang', 'Qty', 'Harga', 'Fee', 'Subtotal']],
    body: items.map((item) => {
      const namaBarang = item.produk?.nama_barang ?? 'Produk'
      const labelBarang = item.varian_dipilih
        ? `${namaBarang} (${item.varian_dipilih})`
        : namaBarang
      const hargaNetto = Math.max(0, item.harga_satuan - (item.diskon_satuan ?? 0))
      const feeTampil = item.nett
        ? (item.extra_fee_satuan ?? 0)
        : (item.fee_satuan ?? 0)
      const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

      return [
        labelBarang,
        String(item.qty),
        formatRupiah(hargaNetto),
        feeTampil > 0 ? formatRupiah(feeTampil) : '-',
        formatRupiah(subtotalTagihan),
      ]
    }),
    headStyles: { fillColor: [255, 107, 107], textColor: 255, fontStyle: 'bold' },
    styles: { fontSize: 9, cellPadding: 3 },
    columnStyles: {
      1: { halign: 'center' },
      2: { halign: 'right' },
      3: { halign: 'right' },
      4: { halign: 'right', fontStyle: 'bold' },
    },
  })

  // Ringkasan Total (Tanpa Baris Total Fee Terpisah)
  let cursorY =
    ((doc as unknown as { lastAutoTable?: { finalY?: number } }).lastAutoTable?.finalY ?? 100) + 10

  const sisa =
    invoice.status_pembayaran === 'lunas'
      ? 0
      : Math.max(0, invoice.harga_total - invoice.nominal_dp)

  doc.setFont('helvetica', 'normal')
  doc.setFontSize(10)
  doc.setTextColor(45, 52, 54)
  doc.text(`Subtotal: ${formatRupiah(invoice.harga_bundle)}`, 196, cursorY, { align: 'right' })
  cursorY += 6

  if (invoice.diskon_invoice > 0) {
    doc.setTextColor(255, 107, 107)
    doc.text(
      `Diskon${invoice.catatan_diskon ? ` (${invoice.catatan_diskon})` : ''}: - ${formatRupiah(invoice.diskon_invoice)}`,
      196,
      cursorY,
      { align: 'right' }
    )
    doc.setTextColor(45, 52, 54)
    cursorY += 6
  }

  doc.text(
    `Ongkir (${invoice.jasa_pengiriman || 'Kurir'}): ${formatRupiah(invoice.ongkir)}`,
    196,
    cursorY,
    { align: 'right' }
  )
  cursorY += 7

  doc.setFont('helvetica', 'bold')
  doc.setFontSize(12)
  doc.text(`Total Tagihan: ${formatRupiah(invoice.harga_total)}`, 196, cursorY, {
    align: 'right',
  })
  cursorY += 6

  if (invoice.nominal_dp > 0) {
    doc.setFontSize(10)
    doc.setTextColor(78, 205, 196)
    doc.text(`DP Masuk: - ${formatRupiah(invoice.nominal_dp)}`, 196, cursorY, {
      align: 'right',
    })
    cursorY += 7
  }

  doc.setFontSize(12)
  doc.setTextColor(255, 107, 107)
  doc.text(`Sisa Bayar: ${formatRupiah(sisa)}`, 196, cursorY, { align: 'right' })

  // Upload ke Supabase Storage
  const pdfBlob = doc.output('blob')
  const safeNama = nama.replace(/[^a-zA-Z0-9\s-_]/g, '').trim()
  const filePath = `${invoice.nomor_invoice} - ${safeNama}.pdf`

  const supabase = createClient()
  const { error } = await supabase.storage
    .from('invoices')
    .upload(filePath, pdfBlob, {
      contentType: 'application/pdf',
      upsert: true,
    })

  if (error) throw error

  const { data: urlData } = supabase.storage.from('invoices').getPublicUrl(filePath)
  return urlData.publicUrl
}