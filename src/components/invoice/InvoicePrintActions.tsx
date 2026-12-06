'use client'

import { useState } from 'react'
import Link from 'next/link'
import { Icon } from '@iconify/react'
import { buildWaLink, formatRupiah } from '@/lib/utils'
import { isMissingWa } from '@/lib/bulkUpload'
import type { InvoiceWithRelations, PesananWithRelations } from '@/types/database'

interface InvoicePrintActionsProps {
  invoice: InvoiceWithRelations
  items?: PesananWithRelations[]
}

export function InvoicePrintActions({ invoice }: InvoicePrintActionsProps) {
  const [copied, setCopied] = useState(false)

  const hasWa = Boolean(invoice.pemesan?.no_wa && !isMissingWa(invoice.pemesan.no_wa))

  function getPublicUrl() {
    return `${window.location.origin}/cek-invoice?inv=${encodeURIComponent(invoice.nomor_invoice)}`
  }

  async function handleCopyLink() {
    try {
      await navigator.clipboard.writeText(getPublicUrl())
      setCopied(true)
      setTimeout(() => setCopied(false), 2000)
    } catch {
      // Abaikan jika clipboard tidak diizinkan
    }
  }

  function handleSendInvoiceWa() {
    if (!hasWa || !invoice.pemesan?.no_wa) return

    const sisa =
      invoice.status_pembayaran === 'lunas'
        ? 0
        : Math.max(0, invoice.harga_total - invoice.nominal_dp)

    const pesan = [
      `Halo, Kak ${invoice.pemesan.nama_jastiper}👋🏻`,
      ``,
      `Terima kasih sudah berbelanja bersama Jastip by Jejun dan berkenan menunggu🤗`,
      ``,
      `Berikut kami kirimkan invoice atas pesanan Kakak ya:`,
      `No. Invoice: ${invoice.nomor_invoice}`,
      `Total Tagihan: ${formatRupiah(invoice.harga_total)}`,
      invoice.status_pembayaran === 'lunas'
        ? `Status: LUNAS`
        : `Sisa Bayar: ${formatRupiah(sisa)}`,
      ...(invoice.resi ? [`No. Resi (${invoice.jasa_pengiriman || 'Kurir'}): ${invoice.resi}`] : []),
      `Lihat rincian invoice, info pembayaran & status resi di sini:`,
      getPublicUrl(),
      ``,
      `❗️Mohon untuk diperiksa terlebih dahulu sebelum melakukan pembayaran ya Kak☺️ Pembayaran maksimal 1x24 jam sejak invoice ini dikirim.`,
      ``,
      `🛵 Untuk mempercepat proses pengiriman—pengecekan ongkir atau pick up instant—mohon konfirmasi alamat ya Kak.`,
      ``,
      `Terima kasih🤗✨`,
    ].join('\n')

    window.open(buildWaLink(invoice.pemesan.no_wa, pesan), '_blank', 'noopener,noreferrer')
  }

  return (
    <div className="print:hidden flex items-center justify-between gap-2 flex-wrap">
      <Link
        href="/invoice"
        className="h-10 px-4 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436] font-bold text-xs flex items-center gap-1.5 hover:bg-[#FAF5EB] shadow-xs"
      >
        <Icon icon="solar:arrow-left-bold" width={16} height={16} />
        Kembali
      </Link>

      <div className="flex items-center gap-2 flex-wrap">
        <button
          type="button"
          onClick={handleCopyLink}
          className={`h-10 px-4 rounded-full font-bold text-xs flex items-center gap-1.5 shadow-xs transition-colors cursor-pointer ${
            copied
              ? 'bg-[#4ECDC4] text-white'
              : 'bg-white border border-[#EBDCC7] text-[#2D3436] hover:bg-[#FAF5EB]'
          }`}
        >
          <Icon
            icon={copied ? 'solar:check-circle-bold' : 'solar:link-round-bold'}
            width={16}
            height={16}
          />
          <span>{copied ? 'Link Tersalin!' : 'Copy Link Invoice'}</span>
        </button>

        {hasWa && (
          <button
            type="button"
            onClick={handleSendInvoiceWa}
            className="h-10 px-4 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
          >
            <Icon icon="solar:chat-round-line-bold" width={16} height={16} />
            <span>Kirim Invoice ke WA</span>
          </button>
        )}

        <button
          type="button"
          onClick={() => window.print()}
          className="h-10 px-4 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-xs flex items-center gap-1.5 shadow-sm cursor-pointer"
        >
          <Icon icon="solar:printer-bold" width={16} height={16} />
          <span>Cetak</span>
        </button>
      </div>
    </div>
  )
}