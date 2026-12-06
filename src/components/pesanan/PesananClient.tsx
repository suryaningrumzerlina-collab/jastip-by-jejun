'use client'

import { useEffect, useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { buildWaLink, formatRupiah, formatTanggalSingkat } from '@/lib/utils'
import { hitungHargaTagihanPesanan } from '@/lib/feeCalculator'
import { syncInvoiceTotals } from '@/lib/invoiceSync'
import { isAnonymousName, isMissingWa } from '@/lib/bulkUpload'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import { useDesktopShortcuts } from '@/hooks/useDesktopShortcuts'
import { exportPesananToExcel } from '@/lib/exportData'
import { StickyToolbar } from '@/components/ui/StickyToolbar'
import { PesananFormModal } from './PesananFormModal'
import { PesananBulkUploadModal } from './PesananBulkUploadModal'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import type {
  Batch,
  Pemesan,
  PesananWithRelations,
  Produk,
  StatusJastip,
} from '@/types/database'

interface PesananClientProps {
  initialPesanan: PesananWithRelations[]
  batchList: Batch[]
  pemesanList: Pemesan[]
  produkList: Produk[]
}

type FilterOption = StatusJastip | 'semua' | 'belum_lengkap'
type SortOption = 'waktu_desc' | 'waktu_asc' | 'nama_asc'
type ViewMode = 'card' | 'table'

const FILTER_CHIPS: { value: FilterOption; label: string }[] = [
  { value: 'semua', label: 'Semua' },
  { value: 'tercatat', label: 'Tercatat' },
  { value: 'order_konfirmasi', label: 'Order / Konfirmasi' },
  { value: 'dapat_barang', label: 'Dapat Barang' },
  { value: 'kosong_batal', label: 'Kosong/Batal' },
  { value: 'belum_lengkap', label: 'Belum Lengkap' },
]

const STATUS_STYLE: Record<StatusJastip, { label: string; badge: string }> = {
  tercatat: { label: 'Tercatat', badge: 'text-[#636E72] bg-[#F0E6D6]' },
  order_konfirmasi: { label: 'Order / Konfirmasi', badge: 'text-[#2D3436] bg-[#C3AED6]/45' },
  dapat_barang: { label: 'Dapat Barang', badge: 'text-white bg-[#4ECDC4]' },
  kosong_batal: { label: 'Kosong/Batal', badge: 'text-white bg-[#FF6B6B]' },
}

export function PesananClient({
  initialPesanan,
  batchList,
  pemesanList,
  produkList,
}: PesananClientProps) {
  const supabase = createClient()
  const { activeBatchId, activeBatch } = useActiveBatch()

  const [pesananList, setPesananList] = useState<PesananWithRelations[]>(initialPesanan)
  const [statusFilter, setStatusFilter] = useState<FilterOption>('semua')
  const [search, setSearch] = useState('')
  const [sortBy, setSortBy] = useState<SortOption>('waktu_desc')
  const [viewMode, setViewMode] = useState<ViewMode>('card')
  const [visibleCount, setVisibleCount] = useState(48)

  // Bulk Action Selection
  const [selectedIds, setSelectedIds] = useState<string[]>([])
  const [isBulkWorking, setIsBulkWorking] = useState(false)
  const [bulkDeleteOpen, setBulkDeleteOpen] = useState(false)

  const [formOpen, setFormOpen] = useState(false)
  const [bulkOpen, setBulkOpen] = useState(false)
  const [editingPesanan, setEditingPesanan] = useState<PesananWithRelations | null>(null)

  const [deletingPesanan, setDeletingPesanan] = useState<PesananWithRelations | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [clearModalOpen, setClearModalOpen] = useState(false)
  const [isClearing, setIsClearing] = useState(false)
  const [updatingId, setUpdatingId] = useState<string | null>(null)

  useEffect(() => {
    setPesananList(initialPesanan)
  }, [initialPesanan])

  useEffect(() => {
    setVisibleCount(48)
    setSelectedIds([])
  }, [statusFilter, search, sortBy])

  function handleOpenAdd() {
    setEditingPesanan(null)
    setFormOpen(true)
  }

  useDesktopShortcuts({
    onNew: () => handleOpenAdd(),
    onEscape: () => setSelectedIds([]),
  })

  const incompleteCount = useMemo(
    () =>
      pesananList.filter(
        (item) =>
          isAnonymousName(item.pemesan?.nama_jastiper) ||
          isMissingWa(item.pemesan?.no_wa)
      ).length,
    [pesananList]
  )

  const filteredPesanan = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = pesananList.filter((item) => {
      if (statusFilter === 'belum_lengkap') {
        const incomplete =
          isAnonymousName(item.pemesan?.nama_jastiper) ||
          isMissingWa(item.pemesan?.no_wa)
        if (!incomplete) return false
      } else if (statusFilter !== 'semua' && item.status_jastip !== statusFilter) {
        return false
      }

      if (!q) return true
      return (
        (item.pemesan?.nama_jastiper ?? '').toLowerCase().includes(q) ||
        (item.produk?.nama_barang ?? '').toLowerCase().includes(q) ||
        (item.varian_dipilih ?? '').toLowerCase().includes(q)
      )
    })

    return [...filtered].sort((a, b) => {
      if (sortBy === 'nama_asc') {
        return (a.pemesan?.nama_jastiper ?? '').localeCompare(
          b.pemesan?.nama_jastiper ?? '',
          'id'
        )
      }
      const timeA = new Date(a.order_time).getTime()
      const timeB = new Date(b.order_time).getTime()
      return sortBy === 'waktu_asc' ? timeA - timeB : timeB - timeA
    })
  }, [pesananList, statusFilter, search, sortBy])

  const displayedPesanan = useMemo(
    () => filteredPesanan.slice(0, visibleCount),
    [filteredPesanan, visibleCount]
  )

  const allDisplayedSelected =
    displayedPesanan.length > 0 &&
    displayedPesanan.every((item) => selectedIds.includes(item.id))

  function toggleSelect(id: string) {
    setSelectedIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  function toggleSelectAllDisplayed() {
    if (allDisplayedSelected) {
      setSelectedIds([])
    } else {
      setSelectedIds(displayedPesanan.map((item) => item.id))
    }
  }

  async function handleBulkStatus(nextStatus: StatusJastip) {
    if (selectedIds.length === 0) return
    setIsBulkWorking(true)
    try {
      const { error } = await supabase
        .from('pesanan')
        .update({ status_jastip: nextStatus })
        .in('id', selectedIds)

      if (!error) {
        setPesananList((prev) =>
          prev.map((p) =>
            selectedIds.includes(p.id) ? { ...p, status_jastip: nextStatus } : p
          )
        )
        setSelectedIds([])
        mutate('pesanan')
      }
    } finally {
      setIsBulkWorking(false)
    }
  }

  async function handleBulkDelete() {
    if (selectedIds.length === 0) return
    setIsBulkWorking(true)
    try {
      const affectedInvoiceIds = Array.from(
        new Set(
          pesananList
            .filter((p) => selectedIds.includes(p.id) && p.id_pengiriman)
            .map((p) => p.id_pengiriman as string)
        )
      )

      const { error } = await supabase.from('pesanan').delete().in('id', selectedIds)

      if (!error) {
        for (const invId of affectedInvoiceIds) {
          await syncInvoiceTotals(invId)
        }
        if (affectedInvoiceIds.length > 0) mutate('invoices')

        setPesananList((prev) => prev.filter((p) => !selectedIds.includes(p.id)))
        setSelectedIds([])
        mutate('pesanan')
      }
    } finally {
      setIsBulkWorking(false)
      setBulkDeleteOpen(false)
    }
  }

  function handleOpenEdit(item: PesananWithRelations) {
    setEditingPesanan(item)
    setFormOpen(true)
  }

  function handleSaved(savedList: PesananWithRelations[], isEdit: boolean) {
    if (isEdit && savedList[0]) {
      const updated = savedList[0]
      setPesananList((prev) => prev.map((p) => (p.id === updated.id ? updated : p)))
    } else {
      setPesananList((prev) => [...savedList, ...prev])
    }
  }

  function handleExportExcel() {
    exportPesananToExcel(pesananList, activeBatch?.nama_batch ?? 'Semua_Batch')
  }

  async function handleQuickStatus(item: PesananWithRelations, nextStatus: StatusJastip) {
    setUpdatingId(item.id)
    try {
      const { error } = await supabase
        .from('pesanan')
        .update({ status_jastip: nextStatus })
        .eq('id', item.id)

      if (!error) {
        setPesananList((prev) =>
          prev.map((p) => (p.id === item.id ? { ...p, status_jastip: nextStatus } : p))
        )
      }
    } finally {
      setUpdatingId(null)
    }
  }

  function handleContactWa(item: PesananWithRelations) {
    const noWa = item.pemesan?.no_wa
    if (!noWa || isMissingWa(noWa)) return

    const nama = item.pemesan?.nama_jastiper ?? 'Kak'
    const barang = item.produk?.nama_barang ?? 'barang pesanan'
    const varianText = item.varian_dipilih ? ` (${item.varian_dipilih})` : ''
    const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

    let infoStatus = 'sedang kami proses ya.'
    if (item.status_jastip === 'dapat_barang') {
      infoStatus = 'sudah berhasil kami dapatkan ya! Mohon ditunggu rekap invoice & ongkirnya.'
    } else if (item.status_jastip === 'order_konfirmasi') {
      infoStatus = 'sedang dalam proses pemesanan/konfirmasi ketersediaan ke pihak brand ya.'
    } else if (item.status_jastip === 'kosong_batal') {
      infoStatus = 'mohon maaf stoknya sedang kosong/batal.'
    }

    const pesan = `Halo Kak ${nama}, info dari Jastip by Jejun untuk pesanan:\n\n• ${barang}${varianText} x${item.qty}\n• Subtotal: ${formatRupiah(subtotalTagihan)}\n\nStatus saat ini: ${infoStatus}`
    window.open(buildWaLink(noWa, pesan), '_blank', 'noopener,noreferrer')
  }

  async function handleConfirmDelete() {
    if (!deletingPesanan) return
    setIsDeleting(true)
    try {
      const { error } = await supabase
        .from('pesanan')
        .delete()
        .eq('id', deletingPesanan.id)

      if (!error) {
        if (deletingPesanan.id_pengiriman) {
          await syncInvoiceTotals(deletingPesanan.id_pengiriman)
          mutate('invoices')
        }
        setPesananList((prev) => prev.filter((p) => p.id !== deletingPesanan.id))
        mutate('pesanan')
      }
    } finally {
      setIsDeleting(false)
      setDeletingPesanan(null)
    }
  }

  async function handleClearData() {
    setIsClearing(true)
    try {
      let query = supabase.from('pesanan').delete()
      if (activeBatchId !== 'semua') {
        query = query.eq('id_batch', activeBatchId)
      } else {
        query = query.neq('id', '00000000-0000-0000-0000-000000000000')
      }

      const { error } = await query
      if (!error) {
        setPesananList([])
        setSelectedIds([])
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
        eyebrow="Operasional Jastip"
        title="Daftar Pesanan"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama customer atau barang... (Tekan /)"
        actionLabel="Catat"
        actionIcon="solar:add-circle-bold"
        onActionClick={handleOpenAdd}
        secondaryActionLabel="Import Pesanan"
        secondaryActionIcon="solar:cloud-upload-bold"
        onSecondaryActionClick={() => setBulkOpen(true)}
      >
        <div className="flex flex-col lg:flex-row lg:items-center lg:justify-between gap-2.5">
          {/* Filter Chips */}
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
                  {active && <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] animate-pulse" />}
                  {chip.label}
                  {chip.value === 'belum_lengkap' && incompleteCount > 0 && (
                    <span className="px-1.5 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436] text-[10px] font-black leading-none">
                      {incompleteCount}
                    </span>
                  )}
                </button>
              )
            })}
          </div>

          {/* Sort, Export, Clear & Switch Layout */}
          <div className="flex items-center justify-between lg:justify-end gap-2 flex-wrap">
            <div className="flex items-center gap-1.5 flex-wrap">
              <div className="flex items-center gap-1.5 bg-white px-3 py-1.5 rounded-full border border-[#EBDCC7]/70 shadow-xs">
                <Icon icon="solar:sort-vertical-bold" width={15} height={15} className="text-[#4ECDC4]" />
                <select
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as SortOption)}
                  aria-label="Urutkan pesanan"
                  className="bg-transparent text-xs font-bold text-[#2D3436] focus:outline-none cursor-pointer"
                >
                  <option value="waktu_desc">Terbaru</option>
                  <option value="waktu_asc">Terlama</option>
                  <option value="nama_asc">Nama (A–Z)</option>
                </select>
              </div>

              <button
                type="button"
                disabled={pesananList.length === 0}
                onClick={handleExportExcel}
                className="px-3 py-1.5 rounded-full bg-white border border-[#EBDCC7]/70 shadow-xs text-xs font-bold text-[#4ECDC4] flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Icon icon="solar:download-minimalistic-bold" width={15} height={15} />
                <span>Export</span>
              </button>

              <button
                type="button"
                disabled={pesananList.length === 0}
                onClick={() => setClearModalOpen(true)}
                className="px-3 py-1.5 rounded-full bg-white border border-[#FF6B6B]/30 shadow-xs text-xs font-bold text-[#FF6B6B] flex items-center gap-1 cursor-pointer disabled:opacity-40"
              >
                <Icon icon="solar:trash-bin-trash-bold" width={15} height={15} />
                <span>Clear</span>
              </button>
            </div>

            <div
              role="group"
              aria-label="Tampilan layout"
              className="flex items-center bg-white p-1 rounded-full border border-[#EBDCC7]/70 shadow-xs"
            >
              <button
                type="button"
                onClick={() => setViewMode('card')}
                aria-pressed={viewMode === 'card'}
                className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'card'
                    ? 'bg-[#4ECDC4]/15 text-[#4ECDC4]'
                    : 'text-[#636E72] hover:text-[#2D3436]'
                }`}
              >
                <Icon icon="solar:widget-2-bold" width={15} height={15} />
                <span>Card</span>
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                aria-pressed={viewMode === 'table'}
                className={`px-3 py-1 rounded-full text-xs font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  viewMode === 'table'
                    ? 'bg-[#4ECDC4]/15 text-[#4ECDC4]'
                    : 'text-[#636E72] hover:text-[#2D3436]'
                }`}
              >
                <Icon icon="solar:list-bold" width={15} height={15} />
                <span>Tabel</span>
              </button>
            </div>
          </div>
        </div>

        {/* Bulk Action Bar (Muncul saat >= 1 pesanan dipilih) */}
        {selectedIds.length > 0 && (
          <div className="bg-[#2D3436] text-white rounded-2xl px-4 py-2.5 flex items-center justify-between gap-2 flex-wrap shadow-md">
            <div className="flex items-center gap-2.5">
              <span className="px-2.5 py-0.5 rounded-full bg-[#4ECDC4] text-white text-xs font-black">
                {selectedIds.length} dipilih
              </span>
              <button
                type="button"
                onClick={toggleSelectAllDisplayed}
                className="text-xs font-bold text-[#FFE66D] hover:underline cursor-pointer"
              >
                {allDisplayedSelected ? 'Batal Semua' : 'Pilih Semua'}
              </button>
            </div>

            <div className="flex items-center gap-1.5 flex-wrap">
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => handleBulkStatus('order_konfirmasi')}
                className="h-8 px-3 rounded-full bg-[#C3AED6] text-[#2D3436] font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Order/Konf.
              </button>
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => handleBulkStatus('dapat_barang')}
                className="h-8 px-3 rounded-full bg-[#4ECDC4] text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Dapat Barang
              </button>
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => handleBulkStatus('kosong_batal')}
                className="h-8 px-3 rounded-full bg-white/15 hover:bg-white/25 text-white font-bold text-xs cursor-pointer disabled:opacity-50"
              >
                Kosong
              </button>
              <button
                type="button"
                disabled={isBulkWorking}
                onClick={() => setBulkDeleteOpen(true)}
                className="h-8 px-3 rounded-full bg-[#FF6B6B] text-white font-bold text-xs flex items-center gap-1 cursor-pointer disabled:opacity-50"
              >
                <Icon icon="solar:trash-bin-trash-bold" width={14} height={14} />
                Hapus
              </button>
              <button
                type="button"
                onClick={() => setSelectedIds([])}
                aria-label="Tutup pilihan"
                className="w-8 h-8 rounded-full bg-white/10 hover:bg-white/20 flex items-center justify-center cursor-pointer"
              >
                <Icon icon="solar:close-circle-bold" width={16} height={16} />
              </button>
            </div>
          </div>
        )}
      </StickyToolbar>

      {/* Konten Pesanan */}
      {filteredPesanan.length === 0 ? (
        <div className="bg-white rounded-[2rem] p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50">
          <p className="font-bold text-sm text-[#636E72]">
            Tidak ada pesanan pada filter ini.
          </p>
        </div>
      ) : viewMode === 'card' ? (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5 items-start">
          {displayedPesanan.map((item) => {
            const st = STATUS_STYLE[item.status_jastip] ?? STATUS_STYLE.tercatat
            const isBusy = updatingId === item.id
            const isChecked = selectedIds.includes(item.id)
            const anonName = isAnonymousName(item.pemesan?.nama_jastiper)
            const missingWa = isMissingWa(item.pemesan?.no_wa)
            const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

            return (
              <details
                key={item.id}
                className={`group bg-white rounded-[1.75rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border overflow-hidden transition-all ${
                  isChecked ? 'border-[#4ECDC4] ring-2 ring-[#4ECDC4]/20' : 'border-[#EBDCC7]/50'
                }`}
              >
                <summary className="list-none cursor-pointer p-4 flex flex-col gap-2 select-none">
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <input
                        type="checkbox"
                        checked={isChecked}
                        onClick={(e) => e.stopPropagation()}
                        onChange={() => toggleSelect(item.id)}
                        aria-label={`Pilih pesanan ${item.pemesan?.nama_jastiper ?? ''}`}
                        className="w-4 h-4 mt-1 accent-[#4ECDC4] shrink-0 cursor-pointer"
                      />
                      <div className="min-w-0">
                        <span className="font-black text-base text-[#2D3436] block truncate">
                          {item.pemesan?.nama_jastiper ?? 'Tanpa Nama'}
                        </span>
                        <p className="text-xs font-bold text-[#636E72] truncate mt-0.5">
                          {item.produk?.nama_barang ?? 'Produk'}
                          {item.varian_dipilih ? ` (${item.varian_dipilih})` : ''} &times; {item.qty}
                        </p>
                      </div>
                    </div>
                    <Icon
                      icon="solar:alt-arrow-down-bold"
                      width={18}
                      height={18}
                      className="text-[#636E72] transition-transform group-open:rotate-180 shrink-0 mt-0.5"
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1">
                    <div className="flex items-center gap-1 flex-wrap">
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full ${st.badge}`}
                      >
                        {st.label}
                      </span>
                      {item.id_pengiriman && (
                        <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#C3AED6]/30 text-[#2D3436]">
                          Invoice
                        </span>
                      )}
                      {item.nett && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#FAF5EB] border border-[#EBDCC7] text-[#636E72]">
                          Nett
                        </span>
                      )}
                      {anonName && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436]">
                          Nama?
                        </span>
                      )}
                      {missingWa && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B]">
                          WA?
                        </span>
                      )}
                    </div>

                    <span className="font-black text-sm text-[#2D3436] shrink-0">
                      {formatRupiah(subtotalTagihan)}
                    </span>
                  </div>
                </summary>

                <div className="px-4 pb-4 pt-2.5 space-y-3 border-t border-[#EBDCC7]/40 bg-[#FAF5EB]/30">
                  <div className="text-[11px] font-bold text-[#636E72] space-y-0.5">
                    <p>
                      {formatTanggalSingkat(item.order_time)}
                      {item.batch ? ` • ${item.batch.nama_batch}` : ''}
                    </p>
                    <p>
                      Barang @{formatRupiah(item.harga_satuan)}
                      {item.diskon_satuan > 0 ? ` (-${formatRupiah(item.diskon_satuan)})` : ''}
                      {item.fee_total > 0 ? ` • Fee ${formatRupiah(item.fee_total)}` : ''}
                    </p>
                  </div>

                  {item.catatan && (
                    <p className="text-xs font-bold text-[#636E72] bg-white rounded-xl px-3 py-2 border border-[#EBDCC7]/50">
                      Catatan: {item.catatan}
                    </p>
                  )}

                  <div className="flex items-center justify-between gap-2 pt-1 flex-wrap">
                    <div className="flex items-center gap-1.5 flex-wrap">
                      {(item.status_jastip === 'tercatat' ||
                        item.status_jastip === 'order_konfirmasi') && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickStatus(item, 'dapat_barang')}
                          className="h-8 px-2.5 rounded-full bg-[#FFE66D] hover:bg-[#ffd93d] text-[#2D3436] font-bold text-[11px] flex items-center gap-1 cursor-pointer disabled:opacity-50"
                        >
                          <Icon icon="solar:check-circle-bold" width={14} height={14} />
                          Dapat
                        </button>
                      )}

                      {item.status_jastip === 'tercatat' && (
                        <button
                          type="button"
                          disabled={isBusy}
                          onClick={() => handleQuickStatus(item, 'order_konfirmasi')}
                          className="h-8 px-2.5 rounded-full bg-[#C3AED6]/40 hover:bg-[#C3AED6]/60 text-[#2D3436] font-bold text-[11px] cursor-pointer disabled:opacity-50"
                        >
                          Order/Konf.
                        </button>
                      )}

                      {!missingWa && (
                        <button
                          type="button"
                          onClick={() => handleContactWa(item)}
                          className="h-8 px-2.5 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-[11px] flex items-center gap-1 cursor-pointer"
                        >
                          <Icon icon="solar:chat-round-line-bold" width={14} height={14} />
                          WA
                        </button>
                      )}
                    </div>

                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleOpenEdit(item)}
                        aria-label="Edit pesanan"
                        className="w-8 h-8 rounded-full bg-white border border-[#EBDCC7]/70 text-[#4ECDC4] hover:bg-[#4ECDC4]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Icon icon="solar:pen-bold" width={15} height={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => setDeletingPesanan(item)}
                        aria-label="Hapus pesanan"
                        className="w-8 h-8 rounded-full bg-white border border-[#EBDCC7]/70 text-[#FF6B6B] hover:bg-[#FF6B6B]/10 flex items-center justify-center cursor-pointer"
                      >
                        <Icon icon="solar:trash-bin-trash-bold" width={15} height={15} />
                      </button>
                    </div>
                  </div>
                </div>
              </details>
            )
          })}
        </div>
      ) : (
        <div className="bg-white rounded-[2rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 overflow-hidden">
          <div className="overflow-auto max-h-[calc(100dvh-270px)]">
            <table className="w-full text-left border-collapse">
              <thead className="sticky top-0 z-10 bg-[#FAF5EB] shadow-[0_1px_0_#EBDCC7]">
                <tr className="text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72]">
                  <th className="py-3.5 pl-4 pr-2 w-10">
                    <input
                      type="checkbox"
                      checked={allDisplayedSelected}
                      onChange={toggleSelectAllDisplayed}
                      aria-label="Pilih semua pesanan"
                      className="w-4 h-4 accent-[#4ECDC4] cursor-pointer"
                    />
                  </th>
                  <th className="py-3.5 px-2">Customer</th>
                  <th className="py-3.5 px-2">Brand</th>
                  <th className="py-3.5 px-2">Barang &amp; Varian</th>
                  <th className="py-3.5 px-2 text-center">Qty</th>
                  <th className="py-3.5 px-2 text-right">Harga</th>
                  <th className="py-3.5 px-2 text-right">Fee</th>
                  <th className="py-3.5 px-2 text-right">Subtotal</th>
                  <th className="py-3.5 px-2">Status</th>
                  <th className="py-3.5 pl-2 pr-5 text-right">Aksi</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#FAF5EB] text-xs font-bold text-[#2D3436]">
                {displayedPesanan.map((item) => {
                  const st = STATUS_STYLE[item.status_jastip] ?? STATUS_STYLE.tercatat
                  const isChecked = selectedIds.includes(item.id)
                  const anonName = isAnonymousName(item.pemesan?.nama_jastiper)
                  const missingWa = isMissingWa(item.pemesan?.no_wa)
                  const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

                  return (
                    <tr
                      key={item.id}
                      className={isChecked ? 'bg-[#4ECDC4]/10' : 'hover:bg-[#FAF5EB]/40'}
                    >
                      <td className="py-3 pl-4 pr-2">
                        <input
                          type="checkbox"
                          checked={isChecked}
                          onChange={() => toggleSelect(item.id)}
                          aria-label={`Pilih ${item.pemesan?.nama_jastiper ?? ''}`}
                          className="w-4 h-4 accent-[#4ECDC4] cursor-pointer"
                        />
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <div className="flex items-center gap-1.5 flex-wrap">
                          <span className="font-black">
                            {item.pemesan?.nama_jastiper ?? '-'}
                          </span>
                          {anonName && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436]">
                              Nama?
                            </span>
                          )}
                          {missingWa && (
                            <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B]">
                              WA?
                            </span>
                          )}
                        </div>
                        <p className="text-[10px] text-[#636E72]">
                          {formatTanggalSingkat(item.order_time)}
                        </p>
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap text-[#4ECDC4]">
                        {item.produk?.brand || '-'}
                      </td>
                      <td className="py-3 px-2 min-w-[180px]">
                        <p className="font-black leading-snug">
                          {item.produk?.nama_barang ?? '-'}
                        </p>
                        {item.varian_dipilih && (
                          <p className="text-[10px] text-[#636E72]">{item.varian_dipilih}</p>
                        )}
                      </td>
                      <td className="py-3 px-2 text-center">{item.qty}</td>
                      <td className="py-3 px-2 text-right whitespace-nowrap">
                        {formatRupiah(item.harga_satuan)}
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap text-[#4ECDC4]">
                        {formatRupiah(item.fee_total)}
                      </td>
                      <td className="py-3 px-2 text-right whitespace-nowrap font-black">
                        {formatRupiah(subtotalTagihan)}
                      </td>
                      <td className="py-3 px-2 whitespace-nowrap">
                        <span
                          className={`text-[10px] font-black uppercase px-2 py-0.5 rounded-full ${st.badge}`}
                        >
                          {st.label}
                        </span>
                      </td>
                      <td className="py-3 pl-2 pr-5 whitespace-nowrap text-right">
                        <div className="inline-flex items-center gap-1">
                          {!missingWa && (
                            <button
                              type="button"
                              onClick={() => handleContactWa(item)}
                              aria-label="Hubungi WA"
                              className="w-8 h-8 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4] hover:bg-[#4ECDC4] hover:text-white flex items-center justify-center cursor-pointer"
                            >
                              <Icon icon="solar:chat-round-line-bold" width={15} height={15} />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(item)}
                            aria-label="Edit pesanan"
                            className="w-8 h-8 rounded-full bg-[#FAF5EB] text-[#4ECDC4] flex items-center justify-center cursor-pointer"
                          >
                            <Icon icon="solar:pen-bold" width={15} height={15} />
                          </button>
                          <button
                            type="button"
                            onClick={() => setDeletingPesanan(item)}
                            aria-label="Hapus pesanan"
                            className="w-8 h-8 rounded-full bg-[#FAF5EB] text-[#FF6B6B] flex items-center justify-center cursor-pointer"
                          >
                            <Icon icon="solar:trash-bin-trash-bold" width={15} height={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Tombol Muat Lebih Banyak */}
      {filteredPesanan.length > visibleCount && (
        <div className="flex justify-center pt-2">
          <button
            type="button"
            onClick={() => setVisibleCount((prev) => prev + 48)}
            className="h-11 px-6 rounded-full bg-white hover:bg-[#FAF5EB] border border-[#EBDCC7] text-xs font-black text-[#2D3436] shadow-xs cursor-pointer"
          >
            Muat Lebih Banyak ({filteredPesanan.length - visibleCount} tersisa)
          </button>
        </div>
      )}

      {/* Modals */}
      <PesananFormModal
        isOpen={formOpen}
        initialData={editingPesanan}
        batchList={batchList}
        pemesanList={pemesanList}
        produkList={produkList}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <PesananBulkUploadModal
        isOpen={bulkOpen}
        batchList={batchList}
        pemesanList={pemesanList}
        produkList={produkList}
        onClose={() => setBulkOpen(false)}
        onCompleted={() => {
          mutate('pesanan')
          mutate('produk')
          mutate('pemesan')
        }}
      />

      <ConfirmModal
        isOpen={Boolean(deletingPesanan)}
        title="Hapus Pesanan?"
        message={`Pesanan "${deletingPesanan?.produk?.nama_barang ?? ''}" milik ${deletingPesanan?.pemesan?.nama_jastiper ?? ''} akan dihapus.`}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingPesanan(null)}
      />

      <ConfirmModal
        isOpen={bulkDeleteOpen}
        title={`Hapus ${selectedIds.length} Pesanan?`}
        message={`${selectedIds.length} pesanan terpilih akan dihapus permanen. Total invoice terkait akan otomatis dihitung ulang.`}
        isLoading={isBulkWorking}
        onConfirm={handleBulkDelete}
        onCancel={() => setBulkDeleteOpen(false)}
      />

      <ConfirmModal
        isOpen={clearModalOpen}
        title="Hapus Semua Pesanan?"
        message={`Seluruh ${pesananList.length} pesanan pada "${activeBatch?.nama_batch ?? 'Semua Batch'}" akan dihapus permanen.`}
        requireConfirmText={activeBatch?.nama_batch ?? 'HAPUS SEMUA'}
        onBackupFirst={handleExportExcel}
        isLoading={isClearing}
        onConfirm={handleClearData}
        onCancel={() => setClearModalOpen(false)}
      />
    </div>
  )
}