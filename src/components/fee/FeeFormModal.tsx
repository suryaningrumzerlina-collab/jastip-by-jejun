'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { createClient } from '@/lib/supabase/client'
import { DEFAULT_TIPE_BARANG } from '@/lib/feeCalculator'
import type { AturanFee, Batch, KategoriFee, TipeNilaiFee } from '@/types/database'

interface FeeFormModalProps {
  isOpen: boolean
  initialData: AturanFee | null
  defaultBatchId: string
  batchList: Batch[]
  existingSkemaNames: string[]
  onClose: () => void
  onSaved: (saved: AturanFee, isEdit: boolean) => void
}

export function FeeFormModal({
  isOpen,
  initialData,
  defaultBatchId,
  batchList,
  existingSkemaNames,
  onClose,
  onSaved,
}: FeeFormModalProps) {
  const supabase = createClient()
  const dialogRef = useRef<HTMLDialogElement>(null)

  const batchId = useId()
  const kategoriId = useId()
  const skemaId = useId()
  const skemaListId = useId()
  const labelId = useId()
  const minId = useId()
  const maxId = useId()
  const tipeId = useId()
  const tipeListId = useId()
  const tipeNilaiId = useId()
  const nominalId = useId()

  const [idBatch, setIdBatch] = useState('')
  const [kategori, setKategori] = useState<KategoriFee>('harga')
  const [namaSkema, setNamaSkema] = useState('Default')
  const [isDefault, setIsDefault] = useState(false)
  const [tipeNilai, setTipeNilai] = useState<TipeNilaiFee>('fixed')
  const [label, setLabel] = useState('')
  const [minHarga, setMinHarga] = useState('0')
  const [maxHarga, setMaxHarga] = useState('')
  const [tipeBarang, setTipeBarang] = useState('')
  const [nominalFee, setNominalFee] = useState('')

  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setIdBatch(initialData?.id_batch ?? defaultBatchId ?? batchList[0]?.id ?? '')
      setKategori(initialData?.kategori ?? 'harga')
      setNamaSkema(initialData?.nama_skema ?? 'Default')
      setIsDefault(initialData?.is_default ?? false)
      setTipeNilai(initialData?.tipe_nilai ?? 'fixed')
      setLabel(initialData?.label ?? '')
      setMinHarga(initialData ? String(initialData.min_harga) : '0')
      setMaxHarga(
        initialData?.max_harga !== null && initialData?.max_harga !== undefined
          ? String(initialData.max_harga)
          : ''
      )
      setTipeBarang(initialData?.tipe_barang ?? '')
      setNominalFee(initialData ? String(initialData.nominal_fee) : '')
      setErrorMsg(null)
    }
  }, [isOpen, initialData, defaultBatchId, batchList])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    setErrorMsg(null)

    if (!idBatch) {
      setErrorMsg('Pilih Batch / Event terlebih dahulu.')
      return
    }

    const parsedMin = parseInt(minHarga.replace(/\D/g, ''), 10) || 0
    const parsedMax = maxHarga.trim()
      ? parseInt(maxHarga.replace(/\D/g, ''), 10)
      : null
    const parsedNominal = parseInt(nominalFee.replace(/\D/g, ''), 10) || 0

    if (kategori === 'harga' && parsedMax !== null && parsedMax < parsedMin) {
      setErrorMsg('Harga maksimal tidak boleh lebih kecil dari harga minimal.')
      return
    }

    if (tipeNilai === 'percent' && parsedNominal > 100) {
      setErrorMsg('Nilai persentase tidak boleh lebih dari 100%.')
      return
    }

    const cleanSkema = kategori === 'harga' ? namaSkema.trim() || 'Default' : 'Default'

    const payload = {
      id_batch: idBatch,
      kategori,
      nama_skema: cleanSkema,
      is_default: kategori === 'harga' ? isDefault : false,
      tipe_nilai: tipeNilai,
      label: label.trim(),
      min_harga: kategori === 'harga' ? parsedMin : 0,
      max_harga: kategori === 'harga' ? parsedMax : null,
      tipe_barang: kategori === 'extra_tipe' ? tipeBarang.trim() || null : null,
      nominal_fee: parsedNominal,
    }

    setIsSaving(true)
    try {
      // Jika ditandai sebagai default, reset default skema lain pada batch yang sama
      if (kategori === 'harga' && isDefault) {
        await supabase
          .from('aturan_fee')
          .update({ is_default: false })
          .eq('id_batch', idBatch)
          .eq('kategori', 'harga')
          .neq('nama_skema', cleanSkema)
      }

      if (initialData) {
        const { data, error } = await supabase
          .from('aturan_fee')
          .update(payload)
          .eq('id', initialData.id)
          .select()
          .single()

        if (error) throw error
        onSaved(data as AturanFee, true)
      } else {
        const { data, error } = await supabase
          .from('aturan_fee')
          .insert(payload)
          .select()
          .single()

        if (error) throw error
        onSaved(data as AturanFee, false)
      }
      onClose()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal menyimpan aturan.')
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
      className="m-auto w-[calc(100%-2rem)] max-w-md max-h-[90dvh] overflow-y-auto rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center justify-between mb-5">
        <h2 className="font-black text-xl text-[#2D3436]">
          {initialData ? 'Edit Aturan Fee / Diskon' : 'Tambah Aturan Fee / Diskon'}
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

        <div className="space-y-1.5">
          <label
            htmlFor={batchId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Batch / Event *
          </label>
          <select
            id={batchId}
            required
            value={idBatch}
            onChange={(e) => setIdBatch(e.target.value)}
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
          >
            {batchList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama_batch}
              </option>
            ))}
          </select>
        </div>

        <div className="space-y-1.5">
          <label
            htmlFor={kategoriId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Kategori Aturan *
          </label>
          <select
            id={kategoriId}
            value={kategori}
            onChange={(e) => setKategori(e.target.value as KategoriFee)}
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
          >
            <option value="harga">Rentang Harga (Base Fee)</option>
            <option value="extra_tipe">Extra Fee Tipe Barang (Otomatis)</option>
            <option value="extra_manual">Extra Fee Kondisional (Manual)</option>
            <option value="diskon">Aturan Diskon</option>
          </select>
        </div>

        {/* Nama Skema & Default (Khusus Rentang Harga) */}
        {kategori === 'harga' && (
          <div className="bg-[#FAF5EB]/70 rounded-2xl p-3.5 border border-[#EBDCC7] space-y-2.5">
            <div className="space-y-1">
              <label
                htmlFor={skemaId}
                className="block text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
              >
                Nama Skema / Rules *
              </label>
              <input
                id={skemaId}
                list={skemaListId}
                type="text"
                required
                value={namaSkema}
                onChange={(e) => setNamaSkema(e.target.value)}
                placeholder="Cth: Default / Re-Jastip / Brand Khusus"
                className="w-full h-10 px-4 rounded-full bg-white border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
              />
              <datalist id={skemaListId}>
                {existingSkemaNames.map((s) => (
                  <option key={s} value={s} />
                ))}
              </datalist>
            </div>

            <label className="flex items-center gap-2.5 pl-2 cursor-pointer">
              <input
                type="checkbox"
                checked={isDefault}
                onChange={(e) => setIsDefault(e.target.checked)}
                className="w-4 h-4 accent-[#4ECDC4]"
              />
              <span className="text-xs font-bold text-[#2D3436]">
                Jadikan skema default untuk event ini
              </span>
            </label>
          </div>
        )}

        <div className="space-y-1.5">
          <label
            htmlFor={labelId}
            className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
          >
            Label Aturan *
          </label>
          <input
            id={labelId}
            type="text"
            required
            value={label}
            onChange={(e) => setLabel(e.target.value)}
            placeholder={
              kategori === 'harga'
                ? 'Cth: 101.000 - 200.000'
                : kategori === 'extra_tipe'
                  ? 'Cth: Electronic (any electronic)'
                  : kategori === 'extra_manual'
                    ? 'Cth: Flash Sale / Barang Risky / Bundling'
                    : 'Cth: Diskon Voucher 10% / Diskon Hari Pertama'
            }
            className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436] focus:bg-white focus:border-[#4ECDC4]"
          />
        </div>

        {kategori === 'harga' && (
          <div className="grid grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor={minId}
                className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
              >
                Min Harga (Rp) *
              </label>
              <input
                id={minId}
                type="text"
                inputMode="numeric"
                required
                value={minHarga}
                onChange={(e) => setMinHarga(e.target.value.replace(/\D/g, ''))}
                className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor={maxId}
                className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
              >
                Max Harga (Opsional)
              </label>
              <input
                id={maxId}
                type="text"
                inputMode="numeric"
                value={maxHarga}
                onChange={(e) => setMaxHarga(e.target.value.replace(/\D/g, ''))}
                placeholder="Kosong = ke atas"
                className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
              />
            </div>
          </div>
        )}

        {kategori === 'extra_tipe' && (
          <div className="space-y-1.5">
            <label
              htmlFor={tipeId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Tipe Barang *
            </label>
            <input
              id={tipeId}
              list={tipeListId}
              type="text"
              required
              value={tipeBarang}
              onChange={(e) => setTipeBarang(e.target.value)}
              placeholder="Cth: Electronic / Bulky Matras"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
            <datalist id={tipeListId}>
              {DEFAULT_TIPE_BARANG.filter((t) => t !== 'Reguler').map((t) => (
                <option key={t} value={t} />
              ))}
            </datalist>
          </div>
        )}

        {/* Tipe Nilai (Fixed Rp vs Persentase %) & Nominal */}
        <div className="grid grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor={tipeNilaiId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Jenis Nilai
            </label>
            <select
              id={tipeNilaiId}
              value={tipeNilai}
              onChange={(e) => setTipeNilai(e.target.value as TipeNilaiFee)}
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            >
              <option value="fixed">Nominal (Rp)</option>
              <option value="percent">Persentase (%)</option>
            </select>
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={nominalId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              {tipeNilai === 'percent' ? 'Persentase (%) *' : 'Nominal (Rp) *'}
            </label>
            <input
              id={nominalId}
              type="text"
              inputMode="numeric"
              required
              value={nominalFee}
              onChange={(e) => setNominalFee(e.target.value.replace(/\D/g, ''))}
              placeholder={tipeNilai === 'percent' ? '10' : '15000'}
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>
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
              <Icon icon="solar:refresh-bold" width={18} height={18} className="animate-spin" />
            ) : (
              'Simpan Aturan'
            )}
          </button>
        </div>
      </form>
    </dialog>
  )
}
