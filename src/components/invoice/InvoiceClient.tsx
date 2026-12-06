'use client'

import { useMemo, useState } from 'react'
import Link from 'next/link'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { buildWaLink, formatRupiah } from '@/lib/utils'
import { isMissingWa } from '@/lib/bulkUpload'
import { StickyToolbar } from '@/components/ui/StickyToolbar'
import { CreateInvoiceModal } from './CreateInvoiceModal'
import { EditInvoiceModal } from './EditInvoiceModal'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import type {
  InvoiceWithRelations,
  Pemesan,
  PesananWithRelations,
  StatusPembayaran,
  StatusPengiriman,
} from '@/types/database'

interface InvoiceClientProps {
  initialInvoices: InvoiceWithRelations[]
  initialUnbilled: PesananWithRelations[]
  pemesanList: Pemesan[]
}

const FILTER_CHIPS: { value: StatusPembayaran | 'semua'; label: string }[] = [
  { value: 'semua', label: 'Semua' },
  { value: 'belum_lunas', label: 'Belum Lunas' },
  { value: 'dp', label: 'DP' },
  { value: 'lunas', label: 'Lunas' },
]

const BAYAR_STYLE: Record<StatusPembayaran, { label: string; badge: string }> = {
  belum_lunas: { label: 'Belum Lunas', badge: 'bg-[#FF6B6B] text-white' },
  dp: { label: 'DP Masuk', badge: 'bg-[#FFE66D] text-[#2D3436]' },
  lunas: { label: 'Lunas', badge: 'bg-[#4ECDC4] text-white' },
}

const KIRIM_LABEL: Record<StatusPengiriman, string> = {
  pengemasan: 'Pengemasan',
  dalam_pengiriman: 'Dikirim',
  selesai: 'Selesai',
}

export function InvoiceClient({
  initialInvoices,
  initialUnbilled,
  pemesanList,
}: InvoiceClientProps) {
  const supabase = createClient()

  const [invoices, setInvoices] = useState<InvoiceWithRelations[]>(initialInvoices)
  const [unbilled, setUnbilled] = useState<PesananWithRelations[]>(initialUnbilled)
  const [statusFilter, setStatusFilter] = useState<StatusPembayaran | 'semua'>('semua')
  const [search, setSearch] = useState('')

  const [createOpen, setCreateOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<InvoiceWithRelations | null>(null)
  const [deletingInvoice, setDeletingInvoice] = useState<InvoiceWithRelations | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase()
    return invoices.filter((inv) => {
      const matchStatus =
        statusFilter === 'semua' || inv.status_pembayaran === statusFilter
      if (!matchStatus) return false
      if (!q) return true
      return (
        inv.nomor_invoice.toLowerCase().includes(q) ||
        (inv.pemesan?.nama_jastiper ?? '').toLowerCase().includes(q) ||
        (inv.resi ?? '').toLowerCase().includes(q)
      )
    })
  }, [invoices, statusFilter, search])

  function handleCreated(created: InvoiceWithRelations, bundledIds: string[]) {
    setInvoices((prev) => [created, ...prev])
    setUnbilled((prev) => prev.filter((p) => !bundledIds.includes(p.id)))
    mutate('invoices')
    mutate('pesanan')
  }

  function handleUpdated(updated: InvoiceWithRelations) {
    setInvoices((prev) => prev.map((inv) => (inv.id === updated.id ? updated : inv)))
  }

  async function handleConfirmDelete() {
    if (!deletingInvoice) return
    setIsDeleting(true)
    try {
      await supabase
        .from('pesanan')
        .update({ id_pengiriman: null })
        .eq('id_pengiriman', deletingInvoice.id)

      const { error } = await supabase
        .from('invoice_pengiriman')
        .delete()
        .eq('id', deletingInvoice.id)

      if (!error) {
        setInvoices((prev) => prev.filter((inv) => inv.id !== deletingInvoice.id))
        mutate('invoices')
        mutate('pesanan')
      }
    } finally {
      setIsDeleting(false)
      setDeletingInvoice(null)
    }
  }

  return (
    <div className="space-y-4">
      <StickyToolbar
        eyebrow="Tagihan & Pengiriman"
        title="Daftar Invoice"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nomor invoice, customer, atau resi..."
        actionLabel="Buat"
        actionIcon="solar:bill-check-bold"
        actionBadge={unbilled.length}
        onActionClick={() => setCreateOpen(true)}
      >
        <div className="flex items-center gap-2 overflow-x-auto pb-0.5">
          {FILTER_CHIPS.map((chip) => {
            const active = statusFilter === chip.value
            return (
              <button
                key={chip.value}
                type="button"
                onClick={() => setStatusFilter(chip.value)}
                className={`shrink-0 px-3.5 py-1.5 rounded-full border border-[#EBDCC7] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
                  active
                    ? 'bg-white text-[#FF6B6B] shadow-sm'
                    : 'bg-white/75 text-[#636E72] hover:bg-white'
                }`}
              >
                {active && (
                  <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] animate-pulse" />
                )}
                {chip.label}
              </button>
            )
          })}
        </div>
      </StickyToolbar>

      {/* Daftar Kartu Invoice */}
      {filteredInvoices.length === 0 ? (
        <div className="bg-white rounded-[2rem] p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50">
          <p className="font-bold text-sm text-[#636E72]">
            {search
              ? 'Invoice tidak ditemukan.'
              : 'Belum ada invoice pada filter ini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-3">
          {filteredInvoices.map((inv) => {
            const st = BAYAR_STYLE[inv.status_pembayaran] ?? BAYAR_STYLE.belum_lunas
            const sisa =
              inv.status_pembayaran === 'lunas'
                ? 0
                : Math.max(0, inv.harga_total - inv.nominal_dp)
            const hasWa = Boolean(inv.pemesan?.no_wa && !isMissingWa(inv.pemesan.no_wa))

            const waMessage = [
              `Halo Kak ${inv.pemesan?.nama_jastiper ?? 'Customer'}, berikut info tagihan Jastip by Jejun:`,
              ``,
              `No. Invoice: ${inv.nomor_invoice}`,
              inv.diskon_invoice > 0
                ? `Diskon${inv.catatan_diskon ? ` (${inv.catatan_diskon})` : ''}: -${formatRupiah(inv.diskon_invoice)}`
                : '',
              `Total: ${formatRupiah(inv.harga_total)}`,
              inv.status_pembayaran === 'lunas'
                ? `Status: LUNAS`
                : `Sisa Tagihan: ${formatRupiah(sisa)}`,
              inv.resi ? `Resi (${inv.jasa_pengiriman || 'Kurir'}): ${inv.resi}` : '',
            ]
              .filter(Boolean)
              .join('\n')

            return (
              <article
                key={inv.id}
                className="bg-white rounded-[2rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 space-y-3"
              >
                {/* Header Kartu */}
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <p className="text-[11px] font-black uppercase tracking-[0.1em] text-[#4ECDC4]">
                      {inv.nomor_invoice}
                    </p>
                    <h2 className="font-black text-lg text-[#2D3436] truncate">
                      {inv.pemesan?.nama_jastiper ?? 'Tanpa Nama'}
                    </h2>
                  </div>

                  <div className="flex flex-col items-end gap-1 shrink-0">
                    <span
                      className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${st.badge}`}
                    >
                      {st.label}
                    </span>
                    <span className="text-[10px] font-bold text-[#636E72]">
                      {KIRIM_LABEL[inv.status_pengiriman] ?? inv.status_pengiriman}
                    </span>
                  </div>
                </div>

                {/* Ringkasan Nominal & Info Diskon */}
                <div className="bg-[#FAF5EB]/70 rounded-2xl p-3.5 space-y-1.5 text-xs font-bold">
                  <div className="flex justify-between text-[#636E72]">
                    <span>Total Tagihan</span>
                    <span className="font-black text-[#2D3436]">
                      {formatRupiah(inv.harga_total)}
                    </span>
                  </div>

                  {inv.diskon_invoice > 0 && (
                    <div className="flex justify-between items-center text-[#FF6B6B]">
                      <span className="inline-flex items-center gap-1 min-w-0 truncate">
                        <Icon
                          icon="solar:tag-price-bold"
                          width={14}
                          height={14}
                          className="shrink-0"
                        />
                        <span className="truncate">
                          Diskon{inv.catatan_diskon ? ` (${inv.catatan_diskon})` : ''}
                        </span>
                      </span>
                      <span className="font-black shrink-0 ml-2">
                        - {formatRupiah(inv.diskon_invoice)}
                      </span>
                    </div>
                  )}

                  {inv.status_pembayaran !== 'lunas' && (
                    <div className="flex justify-between pt-1 border-t border-[#EBDCC7]/70 text-[#FF6B6B]">
                      <span>Sisa Bayar</span>
                      <span className="font-black text-sm">{formatRupiah(sisa)}</span>
                    </div>
                  )}
                </div>

                {/* Info Kurir / Resi / Jatuh Tempo */}
                {(inv.jasa_pengiriman || inv.resi || inv.jatuh_tempo) && (
                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] font-bold text-[#636E72] px-1">
                    {inv.jasa_pengiriman && (
                      <span>
                        Kurir: <strong className="text-[#2D3436]">{inv.jasa_pengiriman}</strong>
                      </span>
                    )}
                    {inv.resi && (
                      <span>
                        Resi: <strong className="text-[#2D3436]">{inv.resi}</strong>
                      </span>
                    )}
                    {inv.jatuh_tempo && (
                      <span>
                        Jatuh Tempo: <strong className="text-[#2D3436]">{inv.jatuh_tempo}</strong>
                      </span>
                    )}
                  </div>
                )}

                {/* Tombol Aksi */}
                <div className="flex items-center justify-between gap-2 pt-1">
                  <div className="flex items-center gap-2">
                    <Link
                      href={`/invoice/${inv.id}`}
                      className="h-9 px-3.5 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#2D3436] font-bold text-xs flex items-center gap-1.5 transition-colors"
                    >
                      <Icon icon="solar:document-text-bold" width={16} height={16} className="text-[#FF6B6B]" />
                      Detail / PDF
                    </Link>

                    {hasWa && (
                      <a
                        href={buildWaLink(inv.pemesan!.no_wa, waMessage)}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="h-9 px-3.5 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs flex items-center gap-1.5 transition-colors"
                      >
                        <Icon icon="solar:chat-round-line-bold" width={16} height={16} />
                        WA
                      </a>
                    )}
                  </div>

                  <div className="flex items-center gap-1.5 shrink-0">
                    <button
                      type="button"
                      onClick={() => setEditingInvoice(inv)}
                      aria-label={`Edit ${inv.nomor_invoice}`}
                      className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#4ECDC4] hover:bg-[#4ECDC4]/15 flex items-center justify-center cursor-pointer"
                    >
                      <Icon icon="solar:pen-bold" width={17} height={17} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeletingInvoice(inv)}
                      aria-label={`Hapus ${inv.nomor_invoice}`}
                      className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#FF6B6B] hover:bg-[#FF6B6B]/15 flex items-center justify-center cursor-pointer"
                    >
                      <Icon icon="solar:trash-bin-trash-bold" width={17} height={17} />
                    </button>
                  </div>
                </div>
              </article>
            )
          })}
        </div>
      )}

      {/* Modals */}
      <CreateInvoiceModal
        isOpen={createOpen}
        pemesanList={pemesanList}
        unbilledPesanan={unbilled}
        onClose={() => setCreateOpen(false)}
        onCreated={handleCreated}
      />

      <EditInvoiceModal
        invoice={editingInvoice}
        onClose={() => setEditingInvoice(null)}
        onUpdated={handleUpdated}
      />

      <ConfirmModal
        isOpen={Boolean(deletingInvoice)}
        title="Hapus Invoice?"
        message={`Invoice "${deletingInvoice?.nomor_invoice ?? ''}" akan dihapus dan pesanan di dalamnya kembali siap ditagihkan.`}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingInvoice(null)}
      />
    </div>
  )
}