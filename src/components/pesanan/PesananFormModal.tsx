'use client'

import { useEffect, useId, useMemo, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { formatRupiah } from '@/lib/utils'
import { normalizeBulkWa } from '@/lib/bulkUpload'
import {
  DEFAULT_TIPE_BARANG,
  getDefaultSkemaName,
  getSkemaListForBatch,
  hitungFeeLengkap,
  hitungNominalRule,
} from '@/lib/feeCalculator'
import { syncInvoiceTotals } from '@/lib/invoiceSync'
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
  { value: 'order_konfirmasi', label: 'Order / Dalam Konfirmasi' },
  { value: 'dapat_barang', label: 'Dapat Barang' },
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
  const diskonPresetId = useId()
  const diskonManualId = useId()
  const skemaId = useId()
  const nettFeeId = useId()
  const feeId = useId()
  const statusId = useId()
  const catatanId = useId()

  const isEditMode = Boolean(initialData)

  const defaultBatch = useMemo(() => {
    if (activeBatchId !== 'semua') return activeBatchId
    return batchList.find((b) => b.status === 'aktif')?.id ?? batchList[0]?.id ?? ''
  }, [activeBatchId, batchList])

  const [idBatch, setIdBatch] = useState('')
  const [localPemesanList, setLocalPemesanList] = useState<Pemesan[]>(pemesanList)
  const [selectedPemesanIds, setSelectedPemesanIds] = useState<string[]>([])
  const [pemesanSearch, setPemesanSearch] = useState('')

  // Inline Customer Baru
  const [isNewCustomerMode, setIsNewCustomerMode] = useState(false)
  const [newCustNama, setNewCustNama] = useState('')
  const [newCustWa, setNewCustWa] = useState('')
  const [newCustAlamat, setNewCustAlamat] = useState('')
  const [savingCustomer, setSavingCustomer] = useState(false)

  const [selectedBrand, setSelectedBrand] = useState('semua')
  const [idProduk, setIdProduk] = useState('')
  const [isNewProdukMode, setIsNewProdukMode] = useState(false)
  const [newProdukBrand, setNewProdukBrand] = useState('')
  const [newProdukNama, setNewProdukNama] = useState('')
  const [newProdukTipe, setNewProdukTipe] = useState('Reguler')

  const [varianDipilih, setVarianDipilih] = useState('')
  const [isNewVarianMode, setIsNewVarianMode] = useState(false)
  const [newVarianNama, setNewVarianNama] = useState('')

  const [qty, setQty] = useState('1')
  const [hargaSatuan, setHargaSatuan] = useState('')
  const [diskonSatuan, setDiskonSatuan] = useState('0')
  const [nett, setNett] = useState(false)
  const [nettFee, setNettFee] = useState('0')
  const [namaSkemaFee, setNamaSkemaFee] = useState('Default')
  const [selectedManualExtraIds, setSelectedManualExtraIds] = useState<string[]>([])
  const [feeSatuan, setFeeSatuan] = useState('0')
  const [extraFeeSatuan, setExtraFeeSatuan] = useState(0)
  const [statusJastip, setStatusJastip] = useState<StatusJastip>('tercatat')
  const [catatan, setCatatan] = useState('')

  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    setLocalPemesanList(pemesanList)
  }, [pemesanList])

  const skemaOptions = useMemo(
    () => getSkemaListForBatch(idBatch, aturanFeeList),
    [idBatch, aturanFeeList]
  )

  const manualExtraOptions = useMemo(
    () => aturanFeeList.filter((r) => r.id_batch === idBatch && r.kategori === 'extra_manual'),
    [aturanFeeList, idBatch]
  )

  const diskonOptions = useMemo(
    () => aturanFeeList.filter((r) => r.id_batch === idBatch && r.kategori === 'diskon'),
    [aturanFeeList, idBatch]
  )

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

  const filteredPemesanList = useMemo(() => {
    const q = pemesanSearch.trim().toLowerCase()
    if (!q) return localPemesanList
    return localPemesanList.filter(
      (p) =>
        p.nama_jastiper.toLowerCase().includes(q) ||
        p.no_wa.toLowerCase().includes(q)
    )
  }, [localPemesanList, pemesanSearch])

  const selectedPemesanObjects = useMemo(
    () => localPemesanList.filter((p) => selectedPemesanIds.includes(p.id)),
    [localPemesanList, selectedPemesanIds]
  )

  useEffect(() => {
    if (isOpen) {
      const targetBatch = initialData?.id_batch ?? defaultBatch
      setIdBatch(targetBatch)
      setSelectedPemesanIds(initialData?.id_pemesan ? [initialData.id_pemesan] : [])
      setPemesanSearch('')
      setIsNewCustomerMode(false)
      setNewCustNama('')
      setNewCustWa('')
      setNewCustAlamat('')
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
      setDiskonSatuan(initialData ? String(initialData.diskon_satuan ?? 0) : '0')
      setNett(Boolean(initialData?.nett))
      setNettFee(initialData ? String(initialData.nett_fee ?? 0) : '0')
      setNamaSkemaFee(
        initialData?.nama_skema_fee || getDefaultSkemaName(targetBatch, aturanFeeList)
      )
      setSelectedManualExtraIds([])
      setFeeSatuan(initialData ? String(initialData.fee_satuan ?? 0) : '0')
      setExtraFeeSatuan(initialData?.extra_fee_satuan ?? 0)
      setStatusJastip(initialData?.status_jastip ?? 'tercatat')
      setCatatan(initialData?.catatan ?? '')
      setErrorMsg(null)
    }
  }, [isOpen, initialData, defaultBatch, aturanFeeList])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  async function handleSaveInlineCustomer() {
    if (!newCustNama.trim()) {
      setErrorMsg('Nama customer baru wajib diisi.')
      return
    }
    setErrorMsg(null)
    setSavingCustomer(true)
    try {
      const { data, error } = await supabase
        .from('pemesan')
        .insert({
          nama_jastiper: newCustNama.trim(),
          no_wa: normalizeBulkWa(newCustWa),
          alamat: newCustAlamat.trim() || null,
        })
        .select()
        .single()

      if (error) throw error
      const created = data as Pemesan
      setLocalPemesanList((prev) => [created, ...prev])
      setSelectedPemesanIds((prev) =>
        isEditMode ? [created.id] : [...prev, created.id]
      )
      setNewCustNama('')
      setNewCustWa('')
      setNewCustAlamat('')
      setIsNewCustomerMode(false)
      mutate('pemesan')
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menambah customer.')
    } finally {
      setSavingCustomer(false)
    }
  }

  function recalculateFee(overrides?: {
    harga?: number
    diskon?: number
    tipe?: string | null
    batch?: string
    skema?: string
    isNett?: boolean
    nFee?: number
    extras?: string[]
  }) {
    const h = overrides?.harga ?? (parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0)
    const d = overrides?.diskon ?? (parseInt(diskonSatuan.replace(/\D/g, ''), 10) || 0)
    const t = overrides?.tipe ?? (isNewProdukMode ? newProdukTipe : selectedProduk?.tipe_barang)
    const b = overrides?.batch ?? idBatch
    const s = overrides?.skema ?? namaSkemaFee
    const isN = overrides?.isNett ?? nett
    const nF = overrides?.nFee ?? (parseInt(nettFee.replace(/\D/g, ''), 10) || 0)
    const ex = overrides?.extras ?? selectedManualExtraIds

    const calc = hitungFeeLengkap({
      hargaSatuan: h,
      diskonSatuan: d,
      tipeBarang: t,
      idBatch: b,
      namaSkema: s,
      nett: isN,
      nettFee: nF,
      selectedManualExtraIds: ex,
      aturanList: aturanFeeList,
    })

    setFeeSatuan(String(calc.totalFeeAdminSatuan))
    setExtraFeeSatuan(calc.totalExtraFee)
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
    const nextSkema = getDefaultSkemaName(nextBatch, aturanFeeList)
    setIdBatch(nextBatch)
    setNamaSkemaFee(nextSkema)
    setSelectedManualExtraIds([])
    recalculateFee({ batch: nextBatch, skema: nextSkema, extras: [] })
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
      setExtraFeeSatuan(0)
      return
    }

    const listVarian = Array.isArray(prod.varian) ? prod.varian : []
    const hargaAwal = listVarian.length > 0 ? listVarian[0].harga : prod.harga_dasar
    const prodNett = Boolean(prod.nett)
    const prodNettFee = prod.nett_fee ?? 0
    const prodExtras = Array.isArray(prod.extra_fee_ids) ? prod.extra_fee_ids : []

    setVarianDipilih(listVarian.length > 0 ? listVarian[0].nama : '')
    setHargaSatuan(String(hargaAwal))
    setNett(prodNett)
    setNettFee(String(prodNettFee))
    setSelectedManualExtraIds(prodExtras)

    recalculateFee({
      harga: hargaAwal,
      tipe: prod.tipe_barang,
      isNett: prodNett,
      nFee: prodNettFee,
      extras: prodExtras,
    })
  }

  function handleVarianChange(nextVarianNama: string) {
    setVarianDipilih(nextVarianNama)
    const found = varianOptions.find((v) => v.nama === nextVarianNama)
    if (found) {
      setHargaSatuan(String(found.harga))
      recalculateFee({ harga: found.harga })
    }
  }

  function handleDiskonPresetChange(ruleId: string) {
    if (!ruleId) {
      setDiskonSatuan('0')
      recalculateFee({ diskon: 0 })
      return
    }
    const rule = diskonOptions.find((r) => r.id === ruleId)
    if (!rule) return
    const h = parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0
    const nominalDiskon = hitungNominalRule(rule, h)
    setDiskonSatuan(String(nominalDiskon))
    recalculateFee({ diskon: nominalDiskon })
  }

  function toggleManualExtra(id: string) {
    const next = selectedManualExtraIds.includes(id)
      ? selectedManualExtraIds.filter((item) => item !== id)
      : [...selectedManualExtraIds, id]
    setSelectedManualExtraIds(next)
    recalculateFee({ extras: next })
  }

  const parsedQty = parseInt(qty, 10) || 0
  const parsedHarga = parseInt(hargaSatuan.replace(/\D/g, ''), 10) || 0
  const parsedDiskon = parseInt(diskonSatuan.replace(/\D/g, ''), 10) || 0
  const parsedFee = parseInt(feeSatuan.replace(/\D/g, ''), 10) || 0
  const parsedNettFee = nett ? parseInt(nettFee.replace(/\D/g, ''), 10) || 0 : 0

  const hargaNetto = Math.max(0, parsedHarga - parsedDiskon)
  const satuanTagihan = nett ? hargaNetto + extraFeeSatuan : hargaNetto + parsedFee
  const totalTagihanPerCustomer = satuanTagihan * parsedQty

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMsg(null)

    if (selectedPemesanIds.length === 0) {
      setErrorMsg('Pilih minimal 1 customer.')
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
      produk:id_produk ( id, nama_barang, brand, tipe_barang, nett, nett_fee, extra_fee_ids ),
      batch:id_batch ( id, nama_batch )
    `

    setIsSaving(true)
    try {
      let resolvedProdukId = idProduk
      let resolvedVarian: string | null = varianDipilih.trim() || null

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
            nett,
            nett_fee: parsedNettFee,
            extra_fee_ids: selectedManualExtraIds,
            varian: varianBaru ? [{ nama: varianBaru, harga: parsedHarga }] : [],
          })
          .select()
          .single()

        if (prodErr) throw prodErr
        resolvedProdukId = createdProd.id
        mutate('produk')
      } else if (isNewVarianMode && selectedProduk) {
        const varianBaru = newVarianNama.trim()
        resolvedVarian = varianBaru

        const currentVarian = Array.isArray(selectedProduk.varian)
          ? selectedProduk.varian
          : []
        if (!currentVarian.some((v) => v.nama.toLowerCase() === varianBaru.toLowerCase())) {
          const { error: varErr } = await supabase
            .from('produk')
            .update({ varian: [...currentVarian, { nama: varianBaru, harga: parsedHarga }] })
            .eq('id', selectedProduk.id)

          if (varErr) throw varErr
          mutate('produk')
        }
      }

      const commonFields = {
        id_batch: idBatch || null,
        id_produk: resolvedProdukId,
        varian_dipilih: resolvedVarian,
        qty: parsedQty || 1,
        harga_satuan: parsedHarga,
        fee_satuan: parsedFee,
        nett,
        nett_fee: parsedNettFee,
        nama_skema_fee: namaSkemaFee || 'Default',
        extra_fee_satuan: extraFeeSatuan,
        diskon_satuan: parsedDiskon,
        status_jastip: statusJastip,
        catatan: catatan.trim() || null,
      }

      if (initialData) {
        const { data, error } = await supabase
          .from('pesanan')
          .update({ ...commonFields, id_pemesan: selectedPemesanIds[0] })
          .eq('id', initialData.id)
          .select(selectQuery)
          .single()

        if (error) throw error

        if (initialData.id_pengiriman) {
          await syncInvoiceTotals(initialData.id_pengiriman)
          mutate('invoices')
        }

        mutate('pesanan')
        onSaved([data as unknown as PesananWithRelations], true)
      } else {
        const payloads = selectedPemesanIds.map((pemesanId) => ({
          ...commonFields,
          id_pemesan: pemesanId,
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

        {initialData?.id_pengiriman && (
          <div className="bg-[#4ECDC4]/10 border border-[#4ECDC4]/30 text-[#2D3436] rounded-2xl px-4 py-2.5 text-xs font-bold flex items-center gap-2">
            <Icon icon="solar:info-circle-bold" width={18} height={18} className="text-[#4ECDC4] shrink-0" />
            <span>
              Pesanan ini sudah masuk Invoice. Perubahan qty, harga, diskon, atau fee akan otomatis memperbarui total Invoice.
            </span>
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
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
          >
            <option value="">Tanpa Batch</option>
            {batchList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama_batch}
              </option>
            ))}
          </select>
        </div>

        {/* Multi-Customer + Search + Inline Customer Baru */}
        <div className="space-y-2">
          <div className="flex items-center justify-between pl-2 pr-1 gap-2">
            <label
              htmlFor={pemesanSearchId}
              className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]"
            >
              {isEditMode ? 'Customer *' : 'Pilih Customer (Bisa > 1) *'}
            </label>
            <div className="flex items-center gap-1.5">
              {selectedPemesanIds.length > 0 && (
                <span className="text-[10px] font-black uppercase px-2 py-0.5 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4]">
                  {selectedPemesanIds.length} dipilih
                </span>
              )}
              <button
                type="button"
                onClick={() => setIsNewCustomerMode((prev) => !prev)}
                className={`h-7 px-2.5 rounded-full text-[11px] font-bold flex items-center gap-1 transition-colors cursor-pointer ${
                  isNewCustomerMode
                    ? 'bg-[#FF6B6B]/10 text-[#FF6B6B]'
                    : 'bg-[#4ECDC4]/15 text-[#4ECDC4] hover:bg-[#4ECDC4]/25'
                }`}
              >
                <Icon
                  icon={isNewCustomerMode ? 'solar:close-circle-bold' : 'solar:user-plus-bold'}
                  width={13}
                  height={13}
                />
                {isNewCustomerMode ? 'Tutup' : 'Customer Baru'}
              </button>
            </div>
          </div>

          {/* Form Inline Customer Baru */}
          {isNewCustomerMode && (
            <div className="bg-[#FAF5EB]/80 rounded-2xl p-3.5 border border-[#4ECDC4]/40 space-y-2">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                <input
                  type="text"
                  value={newCustNama}
                  onChange={(e) => setNewCustNama(e.target.value)}
                  placeholder="Nama Customer *"
                  className="h-9 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                />
                <input
                  type="tel"
                  value={newCustWa}
                  onChange={(e) => setNewCustWa(e.target.value)}
                  placeholder="No. WA (Opsional, 08...)"
                  className="h-9 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                />
              </div>
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newCustAlamat}
                  onChange={(e) => setNewCustAlamat(e.target.value)}
                  placeholder="Alamat (Opsional)"
                  className="flex-1 h-9 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                />
                <button
                  type="button"
                  disabled={savingCustomer || !newCustNama.trim()}
                  onClick={handleSaveInlineCustomer}
                  className="h-9 px-4 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs shrink-0 cursor-pointer disabled:opacity-50"
                >
                  {savingCustomer ? '...' : 'Simpan & Pilih'}
                </button>
              </div>
            </div>
          )}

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

          <div className="flex items-center gap-2 bg-[#FAF5EB]/60 border border-[#EBDCC7] rounded-full px-4 h-10 focus-within:bg-white focus-within:border-[#4ECDC4]">
            <Icon icon="solar:magnifer-linear" width={16} height={16} className="text-[#4ECDC4] shrink-0" />
            <input
              id={pemesanSearchId}
              type="search"
              value={pemesanSearch}
              onChange={(e) => setPemesanSearch(e.target.value)}
              placeholder="Cari nama atau nomor WA customer..."
              className="w-full bg-transparent text-xs font-bold text-[#2D3436] placeholder:text-[#636E72]/60 focus:outline-none"
            />
          </div>

          <div className="max-h-32 overflow-y-auto rounded-2xl border border-[#EBDCC7] bg-[#FAF5EB]/40 divide-y divide-[#EBDCC7]/40">
            {filteredPemesanList.length === 0 ? (
              <p className="p-3 text-center text-xs font-bold text-[#636E72]">
                Customer tidak ditemukan. Klik &ldquo;Customer Baru&rdquo; di atas.
              </p>
            ) : (
              filteredPemesanList.map((p) => {
                const checked = selectedPemesanIds.includes(p.id)
                return (
                  <label
                    key={p.id}
                    className={`flex items-center justify-between gap-2 px-3.5 py-2 cursor-pointer transition-colors ${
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

        {/* Bagian Produk */}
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
            <div className="bg-[#FAF5EB]/70 rounded-2xl p-3.5 border border-[#4ECDC4]/40 space-y-2.5">
              <div className="grid grid-cols-2 gap-2.5">
                <div className="space-y-1">
                  <label htmlFor={newBrandId} className="block text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Brand
                  </label>
                  <input
                    id={newBrandId}
                    list={newBrandListId}
                    type="text"
                    value={newProdukBrand}
                    onChange={(e) => setNewProdukBrand(e.target.value)}
                    placeholder="Brand"
                    className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                  <datalist id={newBrandListId}>
                    {brandOptions.map((b) => (
                      <option key={b} value={b} />
                    ))}
                  </datalist>
                </div>

                <div className="space-y-1">
                  <label htmlFor={newTipeId} className="block text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Tipe Barang
                  </label>
                  <input
                    id={newTipeId}
                    list={newTipeListId}
                    type="text"
                    value={newProdukTipe}
                    onChange={(e) => {
                      setNewProdukTipe(e.target.value)
                      recalculateFee({ tipe: e.target.value })
                    }}
                    className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                  <datalist id={newTipeListId}>
                    {DEFAULT_TIPE_BARANG.map((t) => (
                      <option key={t} value={t} />
                    ))}
                  </datalist>
                </div>
              </div>

              <input
                id={newProdukNamaId}
                type="text"
                required
                value={newProdukNama}
                onChange={(e) => setNewProdukNama(e.target.value)}
                placeholder="Nama Barang Baru *"
                className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
              />

              <input
                id={newVarianId}
                type="text"
                value={newVarianNama}
                onChange={(e) => setNewVarianNama(e.target.value)}
                placeholder="Varian (Opsional)"
                className="w-full h-10 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
              />
            </div>
          ) : (
            <div className="space-y-2.5">
              <select
                id={brandFilterId}
                value={selectedBrand}
                onChange={(e) => {
                  setSelectedBrand(e.target.value)
                  setIdProduk('')
                  setVarianDipilih('')
                }}
                aria-label="Filter Brand"
                className="w-full h-10 px-4 rounded-full bg-[#4ECDC4]/10 border border-[#4ECDC4]/40 text-xs font-bold text-[#2D3436]"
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
                className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
              >
                <option value="" disabled>
                  Pilih barang ({filteredProdukList.length} tersedia)...
                </option>
                {filteredProdukList.map((prod) => (
                  <option key={prod.id} value={prod.id}>
                    {selectedBrand === 'semua' && prod.brand ? `[${prod.brand}] ` : ''}
                    {prod.nama_barang}
                    {prod.nett ? ' [NETT]' : ''}
                  </option>
                ))}
              </select>

              {selectedProduk && (
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between pl-2 pr-1">
                    <label
                      htmlFor={isNewVarianMode ? newVarianId : varianId}
                      className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]"
                    >
                      Varian
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setIsNewVarianMode((prev) => !prev)
                        setNewVarianNama('')
                      }}
                      className="h-7 px-3 rounded-full text-[11px] font-bold bg-[#FFE66D]/50 text-[#2D3436] hover:bg-[#FFE66D] flex items-center gap-1 cursor-pointer"
                    >
                      <Icon
                        icon={isNewVarianMode ? 'solar:arrow-left-bold' : 'solar:add-circle-bold'}
                        width={14}
                        height={14}
                      />
                      {isNewVarianMode ? 'Varian Ada' : 'Varian Baru'}
                    </button>
                  </div>

                  {isNewVarianMode ? (
                    <input
                      id={newVarianId}
                      type="text"
                      required
                      value={newVarianNama}
                      onChange={(e) => setNewVarianNama(e.target.value)}
                      placeholder="Ketik nama varian baru..."
                      className="w-full h-11 px-4 rounded-full bg-[#FFE66D]/20 border border-[#FFE66D] text-sm font-bold text-[#2D3436]"
                    />
                  ) : varianOptions.length > 0 ? (
                    <select
                      id={varianId}
                      required
                      value={varianDipilih}
                      onChange={(e) => handleVarianChange(e.target.value)}
                      className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
                    >
                      {varianOptions.map((v, idx) => (
                        <option key={idx} value={v.nama}>
                          {v.nama} — {formatRupiah(v.harga)}
                        </option>
                      ))}
                    </select>
                  ) : null}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Qty & Harga Satuan */}
        <div className="grid grid-cols-3 gap-2.5">
          <div className="space-y-1">
            <label htmlFor={qtyId} className="block text-[11px] font-black uppercase text-[#636E72] pl-2">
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

          <div className="col-span-2 space-y-1">
            <label htmlFor={hargaId} className="block text-[11px] font-black uppercase text-[#636E72] pl-2">
              Harga Satuan (Rp) *
            </label>
            <input
              id={hargaId}
              type="text"
              inputMode="numeric"
              required
              value={hargaSatuan}
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, '')
                setHargaSatuan(clean)
                recalculateFee({ harga: parseInt(clean, 10) || 0 })
              }}
              placeholder="0"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>
        </div>

        {/* Diskon (Sebelum Fee) */}
        <div className="grid grid-cols-2 gap-2.5">
          <div className="space-y-1">
            <label htmlFor={diskonPresetId} className="block text-[10px] font-black uppercase text-[#636E72] pl-2">
              Pilih Diskon
            </label>
            <select
              id={diskonPresetId}
              defaultValue=""
              onChange={(e) => handleDiskonPresetChange(e.target.value)}
              className="w-full h-10 px-3 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
            >
              <option value="">Tanpa Preset</option>
              {diskonOptions.map((d) => (
                <option key={d.id} value={d.id}>
                  {d.label} ({d.tipe_nilai === 'percent' ? `${d.nominal_fee}%` : formatRupiah(d.nominal_fee)})
                </option>
              ))}
            </select>
          </div>

          <div className="space-y-1">
            <label htmlFor={diskonManualId} className="block text-[10px] font-black uppercase text-[#FF6B6B] pl-2">
              Diskon / Item (Rp)
            </label>
            <input
              id={diskonManualId}
              type="text"
              inputMode="numeric"
              value={diskonSatuan}
              onChange={(e) => {
                const clean = e.target.value.replace(/\D/g, '')
                setDiskonSatuan(clean)
                recalculateFee({ diskon: parseInt(clean, 10) || 0 })
              }}
              className="w-full h-10 px-3.5 rounded-full bg-[#FF6B6B]/5 border border-[#FF6B6B]/30 text-xs font-bold text-[#2D3436]"
            />
          </div>
        </div>

        {/* Skema Fee / Harga Nett + Extra Fee Manual */}
        <div className="bg-[#FAF5EB]/70 rounded-2xl p-3.5 border border-[#EBDCC7] space-y-3">
          <label className="flex items-center gap-2.5 cursor-pointer">
            <input
              type="checkbox"
              checked={nett}
              onChange={(e) => {
                setNett(e.target.checked)
                recalculateFee({ isNett: e.target.checked })
              }}
              className="w-4 h-4 accent-[#FF6B6B]"
            />
            <span className="text-xs font-black text-[#2D3436]">
              Harga Nett (Include fee dasar, tetap kena extra fee)
            </span>
          </label>

          {nett ? (
            <div className="space-y-1">
              <label htmlFor={nettFeeId} className="block text-[10px] font-black uppercase text-[#4ECDC4] pl-2">
                Nett Fee Admin / Item (Rp)
              </label>
              <input
                id={nettFeeId}
                type="text"
                inputMode="numeric"
                value={nettFee}
                onChange={(e) => {
                  const clean = e.target.value.replace(/\D/g, '')
                  setNettFee(clean)
                  recalculateFee({ nFee: parseInt(clean, 10) || 0 })
                }}
                className="w-full h-10 px-4 rounded-full bg-white border border-[#4ECDC4]/50 text-sm font-bold text-[#2D3436]"
              />
            </div>
          ) : (
            <div className="grid grid-cols-2 gap-2.5">
              <div className="space-y-1">
                <label htmlFor={skemaId} className="block text-[10px] font-black uppercase text-[#636E72] pl-2">
                  Skema Fee
                </label>
                <select
                  id={skemaId}
                  value={namaSkemaFee}
                  onChange={(e) => {
                    setNamaSkemaFee(e.target.value)
                    recalculateFee({ skema: e.target.value })
                  }}
                  className="w-full h-10 px-3 rounded-full bg-white border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                >
                  {skemaOptions.map((s) => (
                    <option key={s.nama} value={s.nama}>
                      {s.nama} {s.isDefault ? '(Default)' : ''}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1">
                <label htmlFor={feeId} className="block text-[10px] font-black uppercase text-[#4ECDC4] pl-2">
                  Total Fee / Item
                </label>
                <input
                  id={feeId}
                  type="text"
                  inputMode="numeric"
                  value={feeSatuan}
                  onChange={(e) => setFeeSatuan(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-10 px-3.5 rounded-full bg-white border border-[#4ECDC4]/50 text-xs font-bold text-[#2D3436]"
                />
              </div>
            </div>
          )}

          {manualExtraOptions.length > 0 && (
            <div className="space-y-1.5">
              <span className="block text-[10px] font-black uppercase text-[#636E72] pl-1">
                Extra Fee Kondisional:
              </span>
              <div className="flex flex-wrap gap-1.5">
                {manualExtraOptions.map((opt) => {
                  const active = selectedManualExtraIds.includes(opt.id)
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => toggleManualExtra(opt.id)}
                      className={`px-2.5 py-1 rounded-full text-[11px] font-bold border cursor-pointer ${
                        active
                          ? 'bg-[#4ECDC4] text-white border-[#4ECDC4]'
                          : 'bg-white text-[#2D3436] border-[#EBDCC7]'
                      }`}
                    >
                      {opt.label} ({opt.tipe_nilai === 'percent' ? `+${opt.nominal_fee}%` : `+${formatRupiah(opt.nominal_fee)}`})
                    </button>
                  )
                })}
              </div>
            </div>
          )}
        </div>

        {/* Preview Total */}
        <div className="bg-[#FAF5EB] rounded-2xl px-4 py-3 border border-[#EBDCC7]/70 space-y-1">
          <div className="flex justify-between text-xs font-bold text-[#636E72]">
            <span>Harga Tagihan / Item (Incl. Fee)</span>
            <span>{formatRupiah(satuanTagihan)}</span>
          </div>
          <div className="flex justify-between text-xs font-bold text-[#4ECDC4]">
            <span>Fee Admin ({parsedQty} &times; {formatRupiah(parsedFee)})</span>
            <span>{formatRupiah(parsedFee * parsedQty)}</span>
          </div>
          <div className="flex justify-between items-center pt-1 border-t border-[#EBDCC7]">
            <span className="text-xs font-black uppercase tracking-[0.1em] text-[#2D3436]">
              Subtotal / Customer
            </span>
            <span className="font-black text-base text-[#FF6B6B]">
              {formatRupiah(totalTagihanPerCustomer)}
            </span>
          </div>
        </div>

        {/* Status & Catatan */}
        <div className="space-y-1.5">
          <label htmlFor={statusId} className="block text-[11px] font-black uppercase text-[#636E72] pl-2">
            Status Pesanan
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
          <label htmlFor={catatanId} className="block text-[11px] font-black uppercase text-[#636E72] pl-2">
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