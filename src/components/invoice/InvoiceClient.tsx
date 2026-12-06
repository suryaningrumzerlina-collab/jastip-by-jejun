'use client'

import { useEffect, useMemo, useState } from 'react'
import Link from 'next/link'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { buildWaLink, formatRupiah } from '@/lib/utils'
import { isMissingWa } from '@/lib/bulkUpload'
import { hitungHargaTagihanPesanan } from '@/lib/feeCalculator'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import { useDesktopShortcuts } from '@/hooks/useDesktopShortcuts'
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

function generateBatchNomorInvoice(offset: number): string {
  const now = new Date()
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const rand = Math.floor(1000 + Math.random() * 8000) + offset
  return `INV-${ym}-${rand}`
}

export function InvoiceClient({
  initialInvoices,
  initialUnbilled,
  pemesanList,
}: InvoiceClientProps) {
  const supabase = createClient()
  const { activeBatchId, activeBatch } = useActiveBatch()

  const [invoices, setInvoices] = useState<InvoiceWithRelations[]>(initialInvoices)
  const [unbilled, setUnbilled] = useState<PesananWithRelations[]>(initialUnbilled)
  const [statusFilter, setStatusFilter] = useState<StatusPembayaran | 'semua'>('semua')
  const [search, setSearch] = useState('')

  // Side panel preview state (Desktop)
  const [selectedInvoiceId, setSelectedInvoiceId] = useState<string | null>(null)
  const [previewItems, setPreviewItems] = useState<PesananWithRelations[]>([])
  const [loadingPreview, setLoadingPreview] = useState(false)
  const [copiedId, setCopiedId] = useState<string | null>(null)

  // Generate Massal & Clear Data
  const [bulkGenOpen, setBulkGenOpen] = useState(false)
  const [isBulkGenerating, setIsBulkGenerating] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [isClearing, setIsClearing] = useState(false)

  const [createOpen, setCreateOpen] = useState(false)
  const [editingInvoice, setEditingInvoice] = useState<InvoiceWithRelations | null>(null)
  const [deletingInvoice, setDeletingInvoice] = useState<InvoiceWithRelations | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  useEffect(() => {
    setInvoices(initialInvoices)
  }, [initialInvoices])

  useEffect(() => {
    setUnbilled(initialUnbilled)
  }, [initialUnbilled])

  useDesktopShortcuts({
    onNew: () => setCreateOpen(true),
    onEscape: () => setSelectedInvoiceId(null),
  })

  const batchScopedInvoices = useMemo(
    () =>
      activeBatchId === 'semua'
        ? invoices
        : invoices.filter((inv) => inv.id_batch === activeBatchId),
    [invoices, activeBatchId]
  )

  const unbilledByCustomer = useMemo(() => {
    const map = new Map<string, PesananWithRelations[]>()
    for (const item of unbilled) {
      const list = map.get(item.id_pemesan) ?? []
      list.push(item)
      map.set(item.id_pemesan, list)
    }
    return Array.from(map.entries())
  }, [unbilled])

  const filteredInvoices = useMemo(() => {
    const q = search.trim().toLowerCase()
    return batchScopedInvoices.filter((inv) => {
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
  }, [batchScopedInvoices, statusFilter, search])

  const selectedInvoice = useMemo(
    () => invoices.find((inv) => inv.id === selectedInvoiceId) ?? null,
    [invoices, selectedInvoiceId]
  )

  useEffect(() => {
    if (!selectedInvoiceId) {
      setPreviewItems([])
      return
    }

    let cancelled = false
    async function loadItems() {
      setLoadingPreview(true)
      try {
        const { data } = await supabase
          .from('pesanan')
          .select(`
            *,
            pemesan:id_pemesan ( id, nama_jastiper, no_wa ),
            produk:id_produk ( id, nama_barang, brand, tipe_barang, nett, nett_fee, extra_fee_ids ),
            batch:id_batch ( id, nama_batch )
          `)
          .eq('id_pengiriman', selectedInvoiceId)
          .order('order_time', { ascending: true })

        if (!cancelled) {
          setPreviewItems((data ?? []) as unknown as PesananWithRelations[])
        }
      } finally {
        if (!cancelled) setLoadingPreview(false)
      }
    }

    loadItems()
    return () => {
      cancelled = true
    }
  }, [selectedInvoiceId, supabase])

  function buildPublicInvoiceUrl(nomorInvoice: string): string {
    return `${window.location.origin}/cek-invoice?inv=${encodeURIComponent(nomorInvoice)}`
  }

  async function handleCopyPublicLink(inv: InvoiceWithRelations) {
    try {
      await navigator.clipboard.writeText(buildPublicInvoiceUrl(inv.nomor_invoice))
      setCopiedId(inv.id)
      setTimeout(() => {
        setCopiedId((prev) => (prev === inv.id ? null : prev))
      }, 2000)
    } catch {
      // Abaikan jika clipboard tidak diizinkan
    }
  }

  function handleSendInvoiceWa(inv: InvoiceWithRelations) {
    if (!inv.pemesan?.no_wa || isMissingWa(inv.pemesan.no_wa)) return

    const sisa =
      inv.status_pembayaran === 'lunas'
        ? 0
        : Math.max(0, inv.harga_total - inv.nominal_dp)
    const cekUrl = buildPublicInvoiceUrl(inv.nomor_invoice)

    const pesan = [
      `Halo, Kak ${inv.pemesan.nama_jastiper}👋🏻`,
      ``,
      `Terima kasih sudah berbelanja bersama Jastip by Jejun dan berkenan menunggu🤗`,
      ``,
      `Berikut kami kirimkan invoice atas pesanan Kakak ya:`,
      `No. Invoice: ${inv.nomor_invoice}`,
      `Total Tagihan: ${formatRupiah(inv.harga_total)}`,
      inv.status_pembayaran === 'lunas'
        ? `Status: LUNAS`
        : `Sisa Bayar: ${formatRupiah(sisa)}`,
      ...(inv.resi ? [`No. Resi (${inv.jasa_pengiriman || 'Kurir'}): ${inv.resi}`] : []),
      `Lihat rincian invoice, info pembayaran & status resi di sini:`,
      cekUrl,
      ``,
      `❗️Mohon untuk diperiksa terlebih dahulu sebelum melakukan pembayaran ya Kak☺️ Pembayaran maksimal 1x24 jam sejak invoice ini dikirim.`,
      ``,
      `🛵 Untuk mempercepat proses pengiriman—pengecekan ongkir atau pick up instant—mohon konfirmasi alamat ya Kak.`,
      ``,
      `Terima kasih🤗✨`,
    ].join('\n')

    window.open(buildWaLink(inv.pemesan.no_wa, pesan), '_blank', 'noopener,noreferrer')
  }

  function handleCreated(created: InvoiceWithRelations, bundledIds: string[]) {
    setInvoices((prev) => [created, ...prev])
    setUnbilled((prev) => prev.filter((p) => !bundledIds.includes(p.id)))
    setSelectedInvoiceId(created.id)
    mutate('invoices')
    mutate('pesanan')
  }

  function handleUpdated(updated: InvoiceWithRelations) {
    setInvoices((prev) => prev.map((inv) => (inv.id === updated.id ? updated : inv)))
  }

  async function handleBulkGenerateInvoices() {
    if (unbilledByCustomer.length === 0) return
    setIsBulkGenerating(true)

    try {
      const createdInvoices: InvoiceWithRelations[] = []
      const processedPesananIds: string[] = []

      for (let i = 0; i < unbilledByCustomer.length; i++) {
        const [customerId, items] = unbilledByCustomer[i]
        const hargaBundle = items.reduce(
          (sum, it) => sum + hitungHargaTagihanPesanan(it).subtotalTagihan,
          0
        )
        const totalFeeInternal = items.reduce((sum, it) => sum + (it.fee_total ?? 0), 0)

        const { data: createdInv, error: invError } = await supabase
          .from('invoice_pengiriman')
          .insert({
            nomor_invoice: generateBatchNomorInvoice(i),
            id_batch: items[0]?.id_batch ?? null,
            id_pemesan: customerId,
            harga_bundle: hargaBundle,
            total_fee: totalFeeInternal,
            diskon_invoice: 0,
            catatan_diskon: null,
            jasa_pengiriman: null,
            ongkir: 0,
            nominal_dp: 0,
            status_pembayaran: 'belum_lunas',
            jatuh_tempo: null,
            status_pengiriman: 'pengemasan',
          })
          .select(`
            *,
            pemesan:id_pemesan ( id, nama_jastiper, no_wa, alamat )
          `)
          .single()

        if (invError || !createdInv) continue

        const itemIds = items.map((it) => it.id)
        const { error: linkError } = await supabase
          .from('pesanan')
          .update({ id_pengiriman: createdInv.id })
          .in('id', itemIds)

        if (!linkError) {
          createdInvoices.push(createdInv as unknown as InvoiceWithRelations)
          processedPesananIds.push(...itemIds)
        }
      }

      if (createdInvoices.length > 0) {
        setInvoices((prev) => [...createdInvoices, ...prev])
        setUnbilled((prev) => prev.filter((p) => !processedPesananIds.includes(p.id)))
        mutate('invoices')
        mutate('pesanan')
      }
    } finally {
      setIsBulkGenerating(false)
      setBulkGenOpen(false)
    }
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
        if (selectedInvoiceId === deletingInvoice.id) {
          setSelectedInvoiceId(null)
        }
        mutate('invoices')
        mutate('pesanan')
      }
    } finally {
      setIsDeleting(false)
      setDeletingInvoice(null)
    }
  }

  async function handleClearData() {
    if (batchScopedInvoices.length === 0) {
      setClearModalOpen(false)
      return
    }
    setIsClearing(true)
    try {
      const targetIds = batchScopedInvoices.map((inv) => inv.id)

      // 1. Lepas relasi pesanan agar kembali siap ditagihkan & tidak error FK
      await supabase
        .from('pesanan')
        .update({ id_pengiriman: null })
        .in('id_pengiriman', targetIds)

      // 2. Hapus invoice pada batch yang sedang dipilih
      let query = supabase.from('invoice_pengiriman').delete()
      if (activeBatchId !== 'semua') {
        query = query.eq('id_batch', activeBatchId)
      } else {
        query = query.neq('id', '00000000-0000-0000-0000-000000000000')
      }

      const { error } = await query
      if (!error) {
        setInvoices((prev) =>
          activeBatchId === 'semua'
            ? []
            : prev.filter((inv) => inv.id_batch !== activeBatchId)
        )
        setSelectedInvoiceId(null)
        mutate('invoices')
        mutate('pesanan')
      }
    } finally {
      setIsClearing(false)
      setClearModalOpen(false)
    }
  }

  return (
    <div className="space-y-4">
      <StickyToolbar
        eyebrow="Tagihan & Pengiriman"
        title="Daftar Invoice"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nomor invoice, customer, atau resi... (Tekan /)"
        actionLabel="Buat"
        actionIcon="solar:bill-check-bold"
        actionBadge={unbilled.length}
        onActionClick={() => setCreateOpen(true)}
      >
        <div className="flex items-center justify-between gap-2 flex-wrap">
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

          <div className="flex items-center gap-1.5 flex-wrap">
            {unbilledByCustomer.length > 0 && (
              <button
                type="button"
                onClick={() => setBulkGenOpen(true)}
                className="shrink-0 h-8 px-3.5 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs flex items-center gap-1.5 shadow-xs cursor-pointer"
              >
                <Icon icon="solar:bolt-circle-bold" width={16} height={16} />
                <span>Generate Semua ({unbilledByCustomer.length})</span>
              </button>
            )}

            <button
              type="button"
              disabled={batchScopedInvoices.length === 0}
              onClick={() => setClearModalOpen(true)}
              className="shrink-0 h-8 px-3 rounded-full bg-white border border-[#FF6B6B]/30 shadow-xs text-xs font-bold text-[#FF6B6B] hover:bg-[#FF6B6B]/10 flex items-center gap-1 cursor-pointer disabled:opacity-40"
            >
              <Icon icon="solar:trash-bin-trash-bold" width={15} height={15} />
              <span>Clear</span>
            </button>
          </div>
        </div>
      </StickyToolbar>

      {/* Layout Split Desktop: Grid Invoice (Kiri) + Side Panel Preview (Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={selectedInvoice ? 'lg:col-span-7' : 'lg:col-span-12'}>
          {filteredInvoices.length === 0 ? (
            <div className="bg-white rounded-[2rem] p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50">
              <p className="font-bold text-sm text-[#636E72]">
                {search
                  ? 'Invoice tidak ditemukan.'
                  : 'Belum ada invoice pada filter ini.'}
              </p>
            </div>
          ) : (
            <div
              className={`grid grid-cols-1 gap-3.5 ${
                selectedInvoice
                  ? 'md:grid-cols-2'
                  : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
              }`}
            >
              {filteredInvoices.map((inv) => {
                const st = BAYAR_STYLE[inv.status_pembayaran] ?? BAYAR_STYLE.belum_lunas
                const sisa =
                  inv.status_pembayaran === 'lunas'
                    ? 0
                    : Math.max(0, inv.harga_total - inv.nominal_dp)
                const isSelected = selectedInvoiceId === inv.id
                const isCopied = copiedId === inv.id
                const hasWa = Boolean(inv.pemesan?.no_wa && !isMissingWa(inv.pemesan.no_wa))

                return (
                  <article
                    key={inv.id}
                    className={`bg-white rounded-[1.75rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border transition-all space-y-3 ${
                      isSelected
                        ? 'border-[#4ECDC4] ring-2 ring-[#4ECDC4]/20'
                        : 'border-[#EBDCC7]/50'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="min-w-0">
                        <p className="text-[11px] font-black uppercase tracking-[0.1em] text-[#4ECDC4]">
                          {inv.nomor_invoice}
                        </p>
                        <h2 className="font-black text-base text-[#2D3436] truncate">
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

                    <div className="bg-[#FAF5EB]/70 rounded-2xl p-3 space-y-1 text-xs font-bold">
                      <div className="flex justify-between text-[#636E72]">
                        <span>Total Tagihan</span>
                        <span className="font-black text-[#2D3436]">
                          {formatRupiah(inv.harga_total)}
                        </span>
                      </div>

                      {inv.diskon_invoice > 0 && (
                        <div className="flex justify-between items-center text-[#FF6B6B]">
                          <span className="truncate">
                            Diskon{inv.catatan_diskon ? ` (${inv.catatan_diskon})` : ''}
                          </span>
                          <span className="font-black shrink-0 ml-2">
                            - {formatRupiah(inv.diskon_invoice)}
                          </span>
                        </div>
                      )}

                      {inv.status_pembayaran !== 'lunas' && (
                        <div className="flex justify-between pt-1 border-t border-[#EBDCC7]/70 text-[#FF6B6B]">
                          <span>Sisa Bayar</span>
                          <span className="font-black">{formatRupiah(sisa)}</span>
                        </div>
                      )}
                    </div>

                    {/* Tombol Aksi Kartu */}
                    <div className="flex items-center justify-between gap-2 pt-1">
                      <div className="flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() =>
                            setSelectedInvoiceId(isSelected ? null : inv.id)
                          }
                          className={`hidden lg:flex h-9 px-3 rounded-full font-bold text-xs items-center gap-1.5 transition-colors cursor-pointer ${
                            isSelected
                              ? 'bg-[#4ECDC4] text-white'
                              : 'bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#2D3436]'
                          }`}
                        >
                          <Icon icon="solar:document-text-bold" width={15} height={15} />
                          {isSelected ? 'Tutup' : 'Preview'}
                        </button>

                        <Link
                          href={`/invoice/${inv.id}`}
                          className="lg:hidden h-9 px-3 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#2D3436] font-bold text-xs flex items-center gap-1.5"
                        >
                          <Icon icon="solar:document-text-bold" width={15} height={15} className="text-[#FF6B6B]" />
                          Detail
                        </Link>

                        {hasWa && (
                          <button
                            type="button"
                            onClick={() => handleSendInvoiceWa(inv)}
                            title="Kirim Invoice ke WA"
                            aria-label={`Kirim invoice ${inv.nomor_invoice} ke WA`}
                            className="w-9 h-9 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white flex items-center justify-center cursor-pointer shrink-0"
                          >
                            <Icon icon="solar:chat-round-line-bold" width={16} height={16} />
                          </button>
                        )}
                      </div>

                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleCopyPublicLink(inv)}
                          title={isCopied ? 'Link Tersalin!' : 'Salin Link Invoice'}
                          aria-label={`Salin link ${inv.nomor_invoice}`}
                          className={`w-9 h-9 rounded-full flex items-center justify-center cursor-pointer transition-colors ${
                            isCopied
                              ? 'bg-[#4ECDC4] text-white'
                              : 'bg-[#FAF5EB] text-[#2D3436] hover:bg-[#F0E6D6]'
                          }`}
                        >
                          <Icon
                            icon={isCopied ? 'solar:check-circle-bold' : 'solar:link-round-bold'}
                            width={16}
                            height={16}
                          />
                        </button>
                        <button
                          type="button"
                          onClick={() => setEditingInvoice(inv)}
                          aria-label={`Edit ${inv.nomor_invoice}`}
                          title="Edit ongkir, diskon, resi"
                          className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#4ECDC4] hover:bg-[#4ECDC4]/15 flex items-center justify-center cursor-pointer"
                        >
                          <Icon icon="solar:pen-bold" width={16} height={16} />
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingInvoice(inv)}
                          aria-label={`Hapus ${inv.nomor_invoice}`}
                          className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#FF6B6B] hover:bg-[#FF6B6B]/15 flex items-center justify-center cursor-pointer"
                        >
                          <Icon icon="solar:trash-bin-trash-bold" width={16} height={16} />
                        </button>
                      </div>
                    </div>
                  </article>
                )
              })}
            </div>
          )}
        </div>

        {/* KOLOM KANAN: Side Panel Preview Invoice (Desktop) */}
        {selectedInvoice && (
          <aside className="hidden lg:block lg:col-span-5 lg:sticky lg:top-[225px] bg-white rounded-[2rem] p-6 shadow-[0_12px_40px_rgb(0,0,0,0.08)] border border-[#4ECDC4]/40 space-y-5 max-h-[calc(100dvh-245px)] overflow-y-auto">
            <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EBDCC7]">
              <div>
                <p className="font-black text-xl text-[#FF6B6B]">Jastip by Jejun</p>
                <p className="text-xs font-bold text-[#636E72] mt-0.5">
                  {selectedInvoice.nomor_invoice}
                  {selectedInvoice.jatuh_tempo ? ` • Tempo ${selectedInvoice.jatuh_tempo}` : ''}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setSelectedInvoiceId(null)}
                aria-label="Tutup panel preview"
                className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#636E72] hover:text-[#FF6B6B] flex items-center justify-center cursor-pointer shrink-0"
              >
                <Icon icon="solar:close-circle-bold" width={20} height={20} />
              </button>
            </div>

            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={() => setEditingInvoice(selectedInvoice)}
                className="h-9 px-3 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#2D3436] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
              >
                <Icon icon="solar:pen-bold" width={15} height={15} className="text-[#4ECDC4]" />
                Edit
              </button>

              <button
                type="button"
                onClick={() => handleCopyPublicLink(selectedInvoice)}
                className={`h-9 px-3 rounded-full font-bold text-xs flex items-center gap-1.5 cursor-pointer transition-colors ${
                  copiedId === selectedInvoice.id
                    ? 'bg-[#4ECDC4] text-white'
                    : 'bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#2D3436]'
                }`}
              >
                <Icon
                  icon={
                    copiedId === selectedInvoice.id
                      ? 'solar:check-circle-bold'
                      : 'solar:link-round-bold'
                  }
                  width={15}
                  height={15}
                />
                {copiedId === selectedInvoice.id ? 'Link Tersalin!' : 'Copy Link'}
              </button>

              {selectedInvoice.pemesan?.no_wa && !isMissingWa(selectedInvoice.pemesan.no_wa) && (
                <button
                  type="button"
                  onClick={() => handleSendInvoiceWa(selectedInvoice)}
                  className="h-9 px-3.5 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer"
                >
                  <Icon icon="solar:chat-round-line-bold" width={15} height={15} />
                  Kirim Invoice WA
                </button>
              )}

              <Link
                href={`/invoice/${selectedInvoice.id}`}
                className="h-9 px-3.5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-xs flex items-center gap-1.5"
              >
                <Icon icon="solar:printer-bold" width={15} height={15} />
                Cetak
              </Link>
            </div>

            <div className="grid grid-cols-2 gap-3 text-xs font-bold">
              <div className="bg-[#FAF5EB]/70 rounded-2xl p-3 space-y-0.5">
                <p className="text-[10px] font-black uppercase text-[#636E72]">Customer</p>
                <p className="font-black text-[#2D3436]">
                  {selectedInvoice.pemesan?.nama_jastiper ?? '-'}
                </p>
                {selectedInvoice.pemesan?.alamat && (
                  <p className="text-[11px] text-[#636E72] line-clamp-2">
                    {selectedInvoice.pemesan.alamat}
                  </p>
                )}
              </div>

              <div className="bg-[#FAF5EB]/70 rounded-2xl p-3 space-y-0.5">
                <p className="text-[10px] font-black uppercase text-[#636E72]">Pengiriman</p>
                <p className="font-black text-[#2D3436]">
                  {selectedInvoice.jasa_pengiriman || 'Belum diisi'}
                </p>
                {selectedInvoice.resi && (
                  <p className="text-[11px] text-[#4ECDC4] truncate">
                    Resi: {selectedInvoice.resi}
                  </p>
                )}
              </div>
            </div>

            {loadingPreview ? (
              <div className="py-8 text-center text-xs font-bold text-[#636E72]">
                Memuat rincian item...
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#EBDCC7] text-[10px] font-black uppercase tracking-[0.08em] text-[#636E72]">
                      <th className="py-2 pr-2">Barang</th>
                      <th className="py-2 px-1.5 text-center">Qty</th>
                      <th className="py-2 px-1.5 text-right">Harga</th>
                      <th className="py-2 px-1.5 text-right">Fee</th>
                      <th className="py-2 pl-1.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FAF5EB] text-[11px] font-bold text-[#2D3436]">
                    {previewItems.map((item) => {
                      const hargaNetto = Math.max(0, item.harga_satuan - (item.diskon_satuan ?? 0))
                      const feeSatuanTampil = item.nett
                        ? (item.extra_fee_satuan ?? 0)
                        : (item.fee_satuan ?? 0)
                      const feeTampil = feeSatuanTampil * item.qty
                      const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

                      return (
                        <tr key={item.id}>
                          <td className="py-2.5 pr-2">
                            <p className="font-black leading-snug">
                              {item.produk?.nama_barang ?? 'Produk'}
                            </p>
                            {item.varian_dipilih && (
                              <p className="text-[10px] text-[#636E72]">{item.varian_dipilih}</p>
                            )}
                          </td>
                          <td className="py-2.5 px-1.5 text-center">{item.qty}</td>
                          <td className="py-2.5 px-1.5 text-right whitespace-nowrap">
                            {formatRupiah(hargaNetto)}
                          </td>
                          <td className="py-2.5 px-1.5 text-right whitespace-nowrap text-[#4ECDC4]">
                            {feeTampil > 0 ? formatRupiah(feeTampil) : '-'}
                          </td>
                          <td className="py-2.5 pl-1.5 text-right whitespace-nowrap font-black">
                            {formatRupiah(subtotalTagihan)}
                          </td>
                        </tr>
                      )
                    })}
                  </tbody>
                </table>
              </div>
            )}

            <div className="border-t-2 border-[#EBDCC7] pt-3.5 space-y-1.5 text-xs font-bold text-[#636E72]">
              <div className="flex justify-between">
                <span>Subtotal</span>
                <span className="text-[#2D3436]">{formatRupiah(selectedInvoice.harga_bundle)}</span>
              </div>

              {selectedInvoice.diskon_invoice > 0 && (
                <div className="flex justify-between text-[#FF6B6B]">
                  <span>
                    Diskon
                    {selectedInvoice.catatan_diskon ? ` (${selectedInvoice.catatan_diskon})` : ''}
                  </span>
                  <span>- {formatRupiah(selectedInvoice.diskon_invoice)}</span>
                </div>
              )}

              <div className="flex justify-between">
                <span>Ongkir ({selectedInvoice.jasa_pengiriman || 'Kurir'})</span>
                <span className="text-[#2D3436]">{formatRupiah(selectedInvoice.ongkir)}</span>
              </div>

              <div className="flex justify-between items-center pt-2 border-t border-[#EBDCC7] text-sm font-black text-[#2D3436]">
                <span>Total Tagihan</span>
                <span>{formatRupiah(selectedInvoice.harga_total)}</span>
              </div>

              {selectedInvoice.nominal_dp > 0 && (
                <div className="flex justify-between text-[#4ECDC4]">
                  <span>DP Masuk</span>
                  <span>- {formatRupiah(selectedInvoice.nominal_dp)}</span>
                </div>
              )}

              <div className="flex justify-between items-center pt-1 text-base font-black text-[#FF6B6B]">
                <span>Sisa Bayar</span>
                <span>
                  {formatRupiah(
                    selectedInvoice.status_pembayaran === 'lunas'
                      ? 0
                      : Math.max(0, selectedInvoice.harga_total - selectedInvoice.nominal_dp)
                  )}
                </span>
              </div>
            </div>
          </aside>
        )}
      </div>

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
        isOpen={bulkGenOpen}
        title="Generate Semua Invoice?"
        message={`Akan dibuatkan ${unbilledByCustomer.length} draf invoice secara otomatis untuk ${unbilled.length} pesanan berstatus "Dapat Barang". Ongkir & diskon bisa diedit setelahnya melalui side panel.`}
        confirmLabel="Ya, Generate"
        isLoading={isBulkGenerating}
        onConfirm={handleBulkGenerateInvoices}
        onCancel={() => setBulkGenOpen(false)}
      />

      <ConfirmModal
        isOpen={Boolean(deletingInvoice)}
        title="Hapus Invoice?"
        message={`Invoice "${deletingInvoice?.nomor_invoice ?? ''}" akan dihapus dan pesanan di dalamnya kembali siap ditagihkan.`}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingInvoice(null)}
      />

      <ConfirmModal
        isOpen={clearModalOpen}
        title="Hapus Semua Invoice?"
        message={`Seluruh ${batchScopedInvoices.length} invoice pada "${activeBatch?.nama_batch ?? 'Semua Batch'}" akan dihapus permanen, dan pesanan di dalamnya akan kembali siap ditagihkan.`}
        requireConfirmText={activeBatch?.nama_batch ?? 'HAPUS SEMUA'}
        isLoading={isClearing}
        onConfirm={handleClearData}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  )
}