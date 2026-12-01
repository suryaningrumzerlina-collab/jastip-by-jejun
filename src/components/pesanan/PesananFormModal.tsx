'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { formatRupiah } from '@/lib/utils'
import { DEFAULT_TIPE_BARANG, hitungFeeSatuan } from '@/lib/feeCalculator'
import { useAturanFee } from '@/hooks/useJastipData'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import type {
  Batch,
  Pemesan,
  PesananWithRelations,
  Produk,
  StatusJastip,
} from '@/types/database'

interface PesananFormModalProps {
  isOpen: boolean
  initialData: PesananWithRelations | null
  batchList: Batch[]
  pemesanList: Pemesan[]
  produkList: Produk[]
  onClose: () => void
  onSaved: (saved: PesananWithRelations[], isEdit: boolean) => void
}

const STATUS_OPTIONS: { value: StatusJastip; label: string }[] = [
  { value: 'tercatat', label: 'Tercatat' },
  { value: 'dapat_barang', label: 'Dapat Barang' },
  { value: 'terkonfirmasi', label: 'Terkonfirmasi ke Pembeli' },
  { value: 'kosong_batal', label: 'Kosong / Batal' },
]

export function PesananFormModal({
  isOpen,
  initialData,
  batchList,
  pemesanList,
  produkList,
  onClose,
  onSaved,
}: PesananFormModalProps) {
  const supabase = createClient()
  const { data: aturanFeeList = [] } = useAturanFee()
  const { activeBatchId } = useActiveBatch()
  const dialogRef = useRef<HTMLDialogElement>(null)

  const batchId = useId()
  const pemesanSearchId = useId()
  const brandFilterId = useId()
  const produkId = useId()
  const newBrandId = useId()
  const newBrandListId = useId()
  const newProdukNamaId = useId()
  const newTipeId = useId()
  const newTipeListId = useId()
  const varianId = useId()
  const newVarianId = useId()
  const qtyId = useId()
  const hargaId = useId()
  const feeId = useId()
  const statusId = useId()
  const catatanId = useId()

  const isEditMode = Boolean(initialData)

  const defaultBatch = useMemo(() => {
    if (activeBatchId !== 'semua') return activeBatchId
    return batchList.find((b) => b.status === 'aktif')?.id ?? batchList[0]?.id ?? ''
  }, [activeBatchId, batchList])

  const [idBatch, setIdBatch] = useState('')

  // Multi-pemesan (untuk mode tambah) + pencarian
  const [selectedPemesanIds, setSelectedPemesanIds] = useState<string[]>([])
  const [pemesanSearch, setPemesanSearch] = useState('')

  // Produk existing vs Produk baru (Live Shopping)
  const [selectedBrand, setSelectedBrand] = useState('semua')
  const [idProduk, setIdProduk] = useState('')
  const [isNewProdukMode, setIsNewProdukMode] = useState(false)
  const [newProdukBrand, setNewProdukBrand] = useState('')
  const [newProdukNama, setNewProdukNama] = useState('')
  const [newProdukTipe, setNewProdukTipe] = useState('Reguler')

  // Varian existing vs Varian baru
  const [varianDipilih, setVarianDipilih] = useState('')
  const [isNewVarianMode, setIsNewVarianMode] = useState(false)
  const [newVarianNama, setNewVarianNama] = useState('')

  // Detail transaksi
  const [qty, setQty] = useState('1')
  const [hargaSatuan, setHargaSatuan] = useState('')
  const [feeSatuan, setFeeSatuan] = useState('0')
  const [statusJastip, setStatusJastip] = useState<StatusJastip>('tercatat')
  const [catatan, setCatatan] = useState('')

  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  // Daftar unik Brand
  const brandOptions = useMemo(() => {
    const set = new Set<string>()
    for (const p of produkList) {
      if (p.brand?.trim()) set.add(p.brand.trim())
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b, 'id'))
  }, [produkList])

  const filteredProdukList = useMemo(() => {
    if (selectedBrand === 'semua') return produkList
    return produkList.filter(
      (p) => (p.brand?.trim() || 'Tanpa Brand') === selectedBrand
    )
  }, [produkList, selectedBrand])

  const selectedProduk = useMemo(
    () => produkList.find((p) => p.id === idProduk) ?? null,
    [produkList, idProduk]
  )

  const varianOptions = useMemo(
    () => (Array.isArray(selectedProduk?.varian) ? selectedProduk.varian : []),
    [selectedProduk]
  )

  // Filter daftar pemesan berdasarkan pencarian
  const filteredPemesanList = useMemo(() => {
    const q = pemesanSearch.trim().toLowerCase()
    if (!q) return pemesanList
    return pemesanList.filter(
      (p) =>
        p.nama_jastiper.toLowerCase().includes(q) ||
        p.no_wa.toLowerCase().includes(q)
    )
  }, [pemesanList, pemesanSearch])

  const selectedPemesanObjects = useMemo(
    () => pemesanList.filter((p) => selectedPemesanIds.includes(p.id)),
    [pemesanList, selectedPemesanIds]
  )

  useEffect(() => {
    if (isOpen) {
      setIdBatch(initialData?.id_batch ?? defaultBatch)
      setSelectedPemesanIds(initialData?.id_pemesan ? [initialData.id_pemesan] : [])
      setPemesanSearch('')
      setSelectedBrand(
        initialData?.produk?.brand?.trim()
          ? initialData.produk.brand.trim()
          : 'semua'
      )
      setIdProduk(initialData?.id_produk ?? '')
      setIsNewProdukMode(false)
      setNewProdukBrand('')
      setNewProdukNama('')
      setNewProdukTipe('Reguler')
      setVarianDipilih(initialData?.varian_dipilih ?? '')
      setIsNewVarianMode(false)
      setNewVarianNama('')
      setQty(initialData ? String(initialData.qty) : '1')
      setHargaSatuan(initialData ? String(initialData.harga_satuan) : '')
      setFeeSatuan(initialData ? String(initialData.fee_satuan ?? 0) : '0')
      setStatusJastip(initialData?.status_jastip ?? 'tercatat')
      setCatatan(initialData?.catatan ?? '')
      setErrorMsg(null)
    }
  }, [isOpen, initialData, defaultBatch])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  function getActiveTipeBarang() {
    return isNewProdukMode ? newProdukTipe : selectedProduk?.tipe_barang
  }

  function applyAutoFee(
    nextHarga: number,
    nextTipe: string | null | undefined,
    nextBatch: string
  ) {
    const { totalFeeSatuan } = hitungFeeSatuan(
      nextHarga,
      nextTipe,
      nextBatch,
      aturanFeeList
    )
    setFeeSatuan(String(totalFeeSatuan))
  }

  function handleTogglePemesan(id: string) {
    if (isEditMode) {
      setSelectedPemesanIds([id])
      return
    }
    setSelectedPemesanIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    )
  }

  function handleBatchChange(nextBatch: string) {
    setIdBatch(nextBatch)
    const numericHarga = parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0
    applyAutoFee(numericHarga, getActiveTipeBarang(), nextBatch)
  }

  function handleBrandChange(nextBrand: string) {
    setSelectedBrand(nextBrand)
    setIdProduk('')
    setVarianDipilih('')
    setIsNewVarianMode(false)
    setNewVarianNama('')
    setHargaSatuan('')
    setFeeSatuan('0')
  }

  function handleProdukChange(nextProdukId: string) {
    setIdProduk(nextProdukId)
    setIsNewVarianMode(false)
    setNewVarianNama('')
    const prod = produkList.find((p) => p.id === nextProdukId)
    if (!prod) {
      setVarianDipilih('')
      setHargaSatuan('')
      setFeeSatuan('0')
      return
    }

    const listVarian = Array.isArray(prod.varian) ? prod.varian : []
    const hargaAwal = listVarian.length > 0 ? listVarian[0].harga : prod.harga_dasar
    setVarianDipilih(listVarian.length > 0 ? listVarian[0].nama : '')
    setHargaSatuan(String(hargaAwal))
    applyAutoFee(hargaAwal, prod.tipe_barang, idBatch)
  }

  function handleVarianChange(nextVarianNama: string) {
    setVarianDipilih(nextVarianNama)
    const found = varianOptions.find((v) => v.nama === nextVarianNama)
    if (found) {
      setHargaSatuan(String(found.harga))
      applyAutoFee(found.harga, selectedProduk?.tipe_barang, idBatch)
    }
  }

  function handleHargaManualChange(raw: string) {
    const clean = raw.replace(/\D/g, '')
    setHargaSatuan(clean)
    const numeric = parseInt(clean, 10) || 0
    applyAutoFee(numeric, getActiveTipeBarang(), idBatch)
  }

  function handleNewTipeChange(nextTipe: string) {
    setNewProdukTipe(nextTipe)
    const numeric = parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0
    applyAutoFee(numeric, nextTipe, idBatch)
  }

  const parsedQty = parseInt(qty, 10) || 0
  const parsedHarga = parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0
  const parsedFee = parseInt(feeSatuan.replace(/\D/g, ''), 10) || 0
  const previewBarang = parsedQty * parsedHarga
  const previewFee = parsedQty * parsedFee

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMsg(null)

    if (selectedPemesanIds.length === 0) {
      setErrorMsg('Pilih minimal 1 pemesan.')
      return
    }

    if (isNewProdukMode && !newProdukNama.trim()) {
      setErrorMsg('Nama barang baru wajib diisi.')
      return
    }

    if (!isNewProdukMode && !idProduk) {
      setErrorMsg('Pilih produk terlebih dahulu atau klik "+ Produk Baru".')
      return
    }

    if (isNewVarianMode && !newVarianNama.trim()) {
      setErrorMsg('Nama varian baru wajib diisi.')
      return
    }

    const selectQuery = `
      *,
      pemesan:id_pemesan ( id, nama_jastiper, no_wa ),
      produk:id_produk ( id, nama_barang, brand, tipe_barang ),
      batch:id_batch ( id, nama_batch )
    `

    setIsSaving(true)
    try {
      let resolvedProdukId = idProduk
      let resolvedVarian: string | null = varianDipilih.trim() || null

      // 1. Jika mode Produk Baru -> simpan ke master produk dulu
      if (isNewProdukMode) {
        const varianBaru = newVarianNama.trim()
        resolvedVarian = varianBaru || null

        const { data: createdProd, error: prodErr } = await supabase
          .from('produk')
          .insert({
            brand: newProdukBrand.trim() || null,
            nama_barang: newProdukNama.trim(),
            tipe_barang: newProdukTipe.trim() || 'Reguler',
            harga_dasar: parsedHarga,
            id_batch: idBatch || null,
            varian: varianBaru ? [{ nama: varianBaru, harga: parsedHarga }] : [],
          })
          .select()
          .single()

        if (prodErr) throw prodErr
        resolvedProdukId = createdProd.id
        mutate('produk')
      } else if (isNewVarianMode && selectedProduk) {
        // 2. Jika mode Varian Baru pada produk existing -> tambahkan ke JSONB varian
        const varianBaru = newVarianNama.trim()
        resolvedVarian = varianBaru

        const currentVarian = Array.isArray(selectedProduk.varian)
          ? selectedProduk.varian
          : []
        const exists = currentVarian.some(
          (v) => v.nama.toLowerCase() === varianBaru.toLowerCase()
        )

        if (!exists) {
          const nextVarian = [
            ...currentVarian,
            { nama: varianBaru, harga: parsedHarga },
          ]
          const { error: varErr } = await supabase
            .from('produk')
            .update({ varian: nextVarian })
            .eq('id', selectedProduk.id)

          if (varErr) throw varErr
          mutate('produk')
        }
      }

      // 3. Simpan Pesanan (Edit 1 baris vs Insert 1 atau banyak pemesan)
      if (initialData) {
        const { data, error } = await supabase
          .from('pesanan')
          .update({
            id_batch: idBatch || null,
            id_pemesan: selectedPemesanIds[0],
            id_produk: resolvedProdukId,
            varian_dipilih: resolvedVarian,
            qty: parsedQty || 1,
            harga_satuan: parsedHarga,
            fee_satuan: parsedFee,
            status_jastip: statusJastip,
            catatan: catatan.trim() || null,
          })
          .eq('id', initialData.id)
          .select(selectQuery)
          .single()

        if (error) throw error
        mutate('pesanan')
        onSaved([data as unknown as PesananWithRelations], true)
      } else {
        const payloads = selectedPemesanIds.map((pemesanId) => ({
          id_batch: idBatch || null,
          id_pemesan: pemesanId,
          id_produk: resolvedProdukId,
          varian_dipilih: resolvedVarian,
          qty: parsedQty || 1,
          harga_satuan: parsedHarga,
          fee_satuan: parsedFee,
          status_jastip: statusJastip,
          catatan: catatan.trim() || null,
        }))

        const { data, error } = await supabase
          .from('pesanan')
          .insert(payloads)
          .select(selectQuery)

        if (error) throw error
        mutate('pesanan')
        onSaved((data ?? []) as unknown as PesananWithRelations[], false)
      }

      onClose()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan pesanan.')
    } finally {
      setIsSaving(false)
    }
  }

  if (!isOpen) return null

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault()
        if (!isSaving) onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isSaving) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-black text-xl text-[#2D3436]">
          {isEditMode ? 'Edit Pesanan' : 'Catat Pesanan Baru'}
        </h2>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label="Tutup modal"
          className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#636E72] hover:text-[#FF6B6B] flex items-center justify-center cursor-pointer"
        >
          <Icon icon="solar:close-circle-bold" width={22} height={22} />
        </button>
      </div>

      <form onSubmit={handleSubmit} className="space-y-4">
        {errorMsg && (
          <div
            role="alert"
            aria-live="polite"
            className="bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] rounded-2xl px-4 py-3 text-xs font-bold"
          >
            {errorMsg}
          </div>
        )}

        {/* Batch / Event */}
        <div className="space-y-1.5">
          <label
            htmlFor={batchId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Batch / Event
          </label>
          <select
            id={batchId}
            value={idBatch}
            onChange={(e) => handleBatchChange(e.target.value)}
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
          >
            <option value="">Tanpa Batch</option>
            {batchList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama_batch}
              </option>
            ))}
          </select>
        </div>

        {/* Multi-Pemesan + Search */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pl-2 pr-1">
            <label
              htmlFor={pemesanSearchId}
              className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]"
            >
              {isEditMode ? 'Pemesan *' : 'Pilih Pemesan (Bisa > 1) *'}
            </label>
            {selectedPemesanIds.length > 0 && (
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4]">
                {selectedPemesanIds.length} dipilih
              </span>
            )}
          </div>

          {/* Chips Pemesan Terpilih */}
          {selectedPemesanObjects.length > 0 && (
            <div className="flex flex-wrap gap-1.5">
              {selectedPemesanObjects.map((p) => (
                <span
                  key={p.id}
                  className="inline-flex items-center gap-1.5 bg-[#4ECDC4]/15 text-[#2D3436] border border-[#4ECDC4]/40 pl-3 pr-1.5 py-1 rounded-full text-xs font-bold"
                >
                  <span>{p.nama_jastiper}</span>
                  {!isEditMode && (
                    <button
                      type="button"
                      onClick={() => handleTogglePemesan(p.id)}
                      aria-label={`Hapus ${p.nama_jastiper}`}
                      className="w-4 h-4 rounded-full bg-white text-[#FF6B6B] flex items-center justify-center cursor-pointer"
                    >
                      <Icon icon="solar:close-circle-bold" width={14} height={14} />
                    </button>
                  )}
                </span>
              ))}
            </div>
          )}

          {/* Input Pencarian Pemesan */}
          <div className="flex items-center gap-2 bg-[#FAF5EB]/60 border border-[#EBDCC7] rounded-full px-4 h-10 focus-within:bg-white focus-within:border-[#4ECDC4]">
            <Icon icon="solar:magnifer-linear" width={16} height={16} className="text-[#4ECDC4] shrink-0" />
            <input
              id={pemesanSearchId}
              type="search"
              value={pemesanSearch}
              onChange={(e) => setPemesanSearch(e.target.value)}
              placeholder="Cari nama atau nomor WA pemesan..."
              className="w-full bg-transparent text-xs font-bold text-[#2D3436] placeholder:text-[#636E72]/60 focus:outline-none"
            />
          </div>

          {/* Daftar Pemesan Scrollable */}
          <div className="max-h-36 overflow-y-auto rounded-2xl border border-[#EBDCC7] bg-[#FAF5EB]/40 divide-y divide-[#EBDCC7]/40">
            {filteredPemesanList.length === 0 ? (
              <p className="p-3 text-center text-xs font-bold text-[#636E72]">
                Kontak tidak ditemukan.
              </p>
            ) : (
              filteredPemesanList.map((p) => {
                const checked = selectedPemesanIds.includes(p.id)
                return (
                  <label
                    key={p.id}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2.5 cursor-pointer transition-colors ${
                      checked ? 'bg-[#4ECDC4]/10' : 'hover:bg-white/70'
                    }`}
                  >
                    <div className="flex items-center gap-2.5 min-w-0">
                      <input
                        type={isEditMode ? 'radio' : 'checkbox'}
                        name="pemesan_selection"
                        checked={checked}
                        onChange={() => handleTogglePemesan(p.id)}
                        className="w-4 h-4 accent-[#4ECDC4] shrink-0"
                      />
                      <span className="font-bold text-xs text-[#2D3436] truncate">
                        {p.nama_jastiper}
                      </span>
                    </div>
                    <span className="text-[11px] font-bold text-[#636E72] shrink-0">
                      {p.no_wa === '-' ? 'Tanpa WA' : `+${p.no_wa}`}
                    </span>
                  </label>
                )
              })
            )}
          </div>
        </div>

        {/* Bagian Produk (Pilih Katalog vs + Produk Baru) */}
        <div className="space-y-2.5 pt-1 border-t border-[#FAF5EB]">
          <div className="flex items-center justify-between pl-2 pr-1">
            <span className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
              Produk *
            </span>
            <button
              type="button"
              onClick={() => {
                setIsNewProdukMode((prev) => !prev)
                setIsNewVarianMode(false)
                setNewVarianNama('')
              }}
              className={`h-7 px-3 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                isNewProdukMode
                  ? 'bg-[#FF6B6B]/10 text-[#FF6B6B]'
                  : 'bg-[#4ECDC4]/15 text-[#4ECDC4] hover:bg-[#4ECDC4]/25'
              }`}
            >
              <Icon
                icon={isNewProdukMode ? 'solar:arrow-left-bold' : 'solar:add-circle-bold'}
                width={14}
                height={14}
              />
              {isNewProdukMode ? 'Pilih dari Katalog' : 'Produk Baru'}
            </button>
          </div>

          {isNewProdukMode ? (
            /* FORM INLINE PRODUK BARU (LIVE SHOPPING) */
            <div className="bg-[#FAF5EB]/70 rounded-2xl p-3.5 border border-[#4ECDC4]/40 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label
                    htmlFor={newBrandId}
                    className="block text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] pl-2"
                  >
                    Brand
                  </label>
                  <input
                    id={newBrandId}
                    list={newBrandListId}
                    type="text"
                    value={newProdukBrand}
                    onChange={(e) => setNewProdukBrand(e.target.value)}
                    placeholder="Cth: Uniqlo / Smiggle"
                    className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                  <datalist id={newBrandListId}>
                    {brandOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label
                    htmlFor={newTipeId}
                    className="block text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] pl-2"
                  >
                    Tipe Barang (Fee)
                  </label>
                  <input
                    id={newTipeId}
                    list={newTipeListId}
                    type="text"
                    value={newProdukTipe}
                    onChange={(e) => handleNewTipeChange(e.target.value)}
                    placeholder="Reguler"
                    className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                  <datalist id={newTipeListId}>
                    {DEFAULT_TIPE_BARANG.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={newProdukNamaId}
                  className="block text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] pl-2"
                >
                  Nama Barang Baru *
                </label>
                <input
                  id={newProdukNamaId}
                  type="text"
                  required
                  value={newProdukNama}
                  onChange={(e) => setNewProdukNama(e.target.value)}
                  placeholder="Cth: Botol Minum Anak 500ml"
                  className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                />
              </div>

              <div className="space-y-1">
                <label
                  htmlFor={newVarianId}
                  className="block text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] pl-2"
                >
                  Varian (Opsional)
                </label>
                <input
                  id={newVarianId}
                  type="text"
                  value={newVarianNama}
                  onChange={(e) => setNewVarianNama(e.target.value)}
                  placeholder="Cth: Warna Pink / Size M"
                  className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                />
              </div>
            </div>
          ) : (
            /* PILIH PRODUK DARI KATALOG */
            <div className="space-y-2.5">
              <select
                id={brandFilterId}
                value={selectedBrand}
                onChange={(e) => handleBrandChange(e.target.value)}
                aria-label="Filter Brand"
                className="w-full h-10 px-4 rounded-full bg-[#4ECDC4]/10 border border-[#4ECDC4]/40 text-xs font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
              >
                <option value="semua">Semua Brand ({produkList.length} produk)</option>
                {brandOptions.map((brand) => (
                  <option key={brand} value={brand}>
                    {brand}
                  </option>
                ))}
              </select>

              <select
                id={produkId}
                required
                value={idProduk}
                onChange={(e) => handleProdukChange(e.target.value)}
                aria-label="Pilih Produk"
                className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
              >
                <option value="" disabled>
                  Pilih barang ({filteredProdukList.length} tersedia)...
                </option>
                {filteredProdukList.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {selectedBrand === 'semua' && prod.brand ? `[${prod.brand}] ` : ''}
                    {prod.nama_barang}
                    {prod.tipe_barang && prod.tipe_barang !== 'Reguler'
                      ? ` (${prod.tipe_barang})`
                      : ''}
                  </option>
                ))}
              </select>

              {/* Bagian Varian + Tombol Tambah Varian Baru (Muncul jika produk sudah dipilih) */}
              {selectedProduk && (
                <div className="space-y-1.5 pt-1">
                  <div className="flex items-center justify-between pl-2 pr-1">
                    <label
                      htmlFor={isNewVarianMode ? newVarianId : varianId}
                      className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]"
                    >
                      Varian {varianOptions.length > 0 && !isNewVarianMode ? '*' : '(Opsional)'}
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewVarianMode((prev) => !prev)
                        setNewVarianNama('')
                      }}
                      className={`h-7 px-3 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                        isNewVarianMode
                          ? 'bg-[#FF6B6B]/10 text-[#FF6B6B]'
                          : 'bg-[#FFE66D]/50 text-[#2D3436] hover:bg-[#FFE66D]'
                      }`}
                    >
                      <Icon
                        icon={isNewVarianMode ? 'solar:arrow-left-bold' : 'solar:add-circle-bold'}
                        width={14}
                        height={14}
                      />
                      {isNewVarianMode ? 'Pilih Varian Ada' : 'Varian Baru'}
                    </button>
                  </div>

                  {isNewVarianMode ? (
                    <input
                      id={newVarianId}
                      type="text"
                      required
                      value={newVarianNama}
                      onChange={(e) => setNewVarianNama(e.target.value)}
                      placeholder="Ketik nama varian baru (otomatis tersimpan ke produk)..."
                      className="w-full h-11 px-4 rounded-full bg-[#FFE66D]/20 border border-[#FFE66D] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
                    />
                  ) : varianOptions.length > 0 ? (
                    <select
                      id={varianId}
                      required
                      value={varianDipilih}
                      onChange={(e) => handleVarianChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
                    >
                      {varianOptions.map((v, idx) => (
                        <option key={idx} value={v.nama}>
                          {v.nama} — {formatRupiah(v.harga)}
                        </option>
                      ))}
                    </select>
                  ) : (
                    <p className="text-[11px] font-bold text-[#636E72] pl-2">
                      Produk ini belum memiliki varian. Klik &ldquo;+ Varian Baru&rdquo; jika ditemukan varian di lokasi.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Qty, Harga Satuan, & Fee Satuan */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1.5">
            <label
              htmlFor={qtyId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Qty *
            </label>
            <input
              id={qtyId}
              type="number"
              inputMode="numeric"
              min={1}
              required
              value={qty}
              onChange={(e) => setQty(e.target.value)}
              className="w-full h-11 px-3 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] text-center"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={hargaId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Harga *
            </label>
            <input
              id={hargaId}
              type="text"
              inputMode="numeric"
              required
              value={hargaSatuan}
              onChange={(e) => handleHargaManualChange(e.target.value)}
              placeholder="0"
              className="w-full h-11 px-3 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={feeId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#4ECDC4] pl-2"
            >
              Fee/Item
            </label>
            <input
              id={feeId}
              type="text"
              inputMode="numeric"
              value={feeSatuan}
              onChange={(e) => setFeeSatuan(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              className="w-full h-11 px-3 rounded-full bg-[#4ECDC4]/10 border border-[#4ECDC4]/40 text-sm font-bold text-[#2D3436]"
            />
          </div>
        </div>

        {/* Preview Total */}
        <div className="bg-[#FAF5EB] rounded-2xl px-4 py-3 border border-[#EBDCC7]/70 space-y-1">
          <div className="flex justify-between text-xs font-bold text-[#636E72]">
            <span>Subtotal Barang (per pemesan)</span>
            <span>{formatRupiah(previewBarang)}</span>
          </div>
          <div className="flex justify-between text-xs font-bold text-[#4ECDC4]">
            <span>Total Fee ({parsedQty} &times; {formatRupiah(parsedFee)})</span>
            <span>+{formatRupiah(previewFee)}</span>
          </div>
          <div className="flex justify-between items-center pt-1 border-t border-[#EBDCC7]">
            <span className="text-xs font-black uppercase tracking-[0.1em] text-[#2D3436]">
              Total Tagihan / Pemesan
            </span>
            <span className="font-black text-base text-[#FF6B6B]">
              {formatRupiah(previewBarang + previewFee)}
            </span>
          </div>
          {!isEditMode && selectedPemesanIds.length > 1 && (
            <p className="text-[11px] font-bold text-[#4ECDC4] pt-1">
              Otomatis membuat {selectedPemesanIds.length} pesanan terpisah (masing-masing 1 kode unik).
            </p>
          )}
        </div>

        {/* Status & Catatan */}
        <div className="space-y-1.5">
          <label
            htmlFor={statusId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Status Jastip
          </label>
          <select
            id={statusId}
            value={statusJastip}
            onChange={(e) => setStatusJastip(e.target.value as StatusJastip)}
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
          >
            {STATUS_OPTIONS.map((opt) => (
              <option key={opt.value} value={opt.value}>
                {opt.label}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={catatanId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Catatan (Opsional)
          </label>
          <textarea
            id={catatanId}
            rows={2}
            value={catatan}
            onChange={(e) => setCatatan(e.target.value)}
            placeholder="Cth: Jika warna pink habis, boleh ganti lilac..."
            className="w-full p-4 rounded-2xl bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] resize-none"
          />
        </div>

        <div className="flex gap-3 pt-2">
          <button
            type="button"
            disabled={isSaving}
            onClick={onClose}
            className="flex-1 h-12 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436] font-bold text-sm hover:bg-[#FAF5EB] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="submit"
            disabled={isSaving}
            className="flex-1 h-12 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-60"
          >
            {isSaving ? (
              <>
                <Icon icon="solar:refresh-bold" width={18} height={18} className="animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Icon icon="solar:diskette-bold" width={18} height={18} />
                {!isEditMode && selectedPemesanIds.length > 1
                  ? `Simpan (${selectedPemesanIds.length} Pesanan)`
                  : 'Simpan Pesanan'}
              </>
            )}
          </button>
        </div>
      </form>
    </dialog>
  )
}
