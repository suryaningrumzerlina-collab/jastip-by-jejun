'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { getDefaultSkemaName, hitungFeeLengkap } from '@/lib/feeCalculator'
import { useAturanFee } from '@/hooks/useJastipData'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import {
  downloadPesananTemplate,
  normalizeBulkWa,
  normalizeStatusJastip,
  parseBooleanCell,
  parseNumericCell,
  parseOrderTimeCell,
  parseSpreadsheetFile,
  type BulkRowError,
} from '@/lib/bulkUpload'
import type { Batch, Pemesan, Produk } from '@/types/database'

interface PesananBulkUploadModalProps {
  isOpen: boolean
  batchList: Batch[]
  pemesanList: Pemesan[]
  produkList: Produk[]
  onClose: () => void
  onCompleted: () => void
}

interface UploadSummary {
  totalRows: number
  successCount: number
  newPemesanCount: number
  newProdukCount: number
  errors: BulkRowError[]
}

export function PesananBulkUploadModal({
  isOpen,
  batchList,
  pemesanList,
  produkList,
  onClose,
  onCompleted,
}: PesananBulkUploadModalProps) {
  const supabase = createClient()
  const { data: aturanFeeList = [] } = useAturanFee()
  const { activeBatchId } = useActiveBatch()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [summary, setSummary] = useState<UploadSummary | null>(null)
  const [fatalError, setFatalError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setSelectedFile(null)
      setSummary(null)
      setFatalError(null)
      if (fileInputRef.current) fileInputRef.current.value = ''
    }
  }, [isOpen])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (isOpen && !dialog.open) {
      dialog.showModal()
    } else if (!isOpen && dialog.open) {
      dialog.close()
    }
  }, [isOpen])

  async function handleUpload() {
    if (!selectedFile) return
    setIsProcessing(true)
    setFatalError(null)
    setSummary(null)

    try {
      const rows = await parseSpreadsheetFile(selectedFile)
      if (rows.length === 0) {
        setFatalError('File kosong atau header tidak ditemukan. Gunakan template Pesanan v2.')
        return
      }

      const errors: BulkRowError[] = []
      let successCount = 0
      let newPemesanCount = 0
      let newProdukCount = 0

      const batchByName = new Map(
        batchList.map((b) => [b.nama_batch.trim().toLowerCase(), b.id])
      )
      const defaultBatchId =
        activeBatchId !== 'semua'
          ? activeBatchId
          : batchList.find((b) => b.status === 'aktif')?.id ?? null

      const pemesanByWa = new Map<string, Pemesan>()
      const pemesanByName = new Map<string, Pemesan>()
      let maxAnonNumber = 0

      for (const p of pemesanList) {
        if (p.no_wa && p.no_wa !== '-') {
          pemesanByWa.set(p.no_wa.trim(), p)
        }
        pemesanByName.set(p.nama_jastiper.trim().toLowerCase(), p)

        const anonMatch = p.nama_jastiper.trim().match(/^anonymous\s+(\d+)$/i)
        if (anonMatch) {
          maxAnonNumber = Math.max(maxAnonNumber, parseInt(anonMatch[1], 10))
        }
      }

      const produkByKey = new Map<string, Produk>()
      for (const prod of produkList) {
        const key = `${(prod.brand ?? '').trim().toLowerCase()}__${prod.nama_barang.trim().toLowerCase()}`
        produkByKey.set(key, prod)
      }

      for (const row of rows) {
        const d = row.data
        const rawCustomerName = (d.nama_customer || d.nama_jastiper || '').trim()
        const previewLabel = `${rawCustomerName || 'Anonymous'} — ${d.nama_barang || '(Tanpa Barang)'}`

        try {
          const namaBarang = d.nama_barang?.trim() ?? ''
          if (!namaBarang) {
            throw new Error('Kolom nama_barang wajib diisi.')
          }

          const parsedQty = parseNumericCell(d.qty)
          if (parsedQty !== null && parsedQty < 1) {
            throw new Error(`Nilai qty tidak valid (${d.qty}). Harus >= 1.`)
          }
          const qty = parsedQty ?? 1

          const parsedHarga = parseNumericCell(d.harga_satuan)
          if (parsedHarga !== null && parsedHarga < 0) {
            throw new Error(`Harga satuan tidak boleh negatif (${d.harga_satuan}).`)
          }
          const hargaSatuan = parsedHarga ?? 0

          const parsedDiskon = Math.max(0, parseNumericCell(d.diskon) ?? 0)
          const nett = parseBooleanCell(d.nett)
          const nettFee = nett ? Math.max(0, parseNumericCell(d.nett_fee) ?? 0) : 0

          // 1. Tentukan Batch
          const resolvedBatchId = d.nama_batch
            ? batchByName.get(d.nama_batch.trim().toLowerCase()) ?? defaultBatchId
            : defaultBatchId

          // 2. Resolve atau Insert Customer
          const normalizedWa = normalizeBulkWa(d.no_wa)
          const alamat = d.alamat?.trim() || null

          let pemesanObj: Pemesan | undefined
          if (normalizedWa !== '-') {
            pemesanObj = pemesanByWa.get(normalizedWa)
          }
          if (!pemesanObj && rawCustomerName) {
            pemesanObj = pemesanByName.get(rawCustomerName.toLowerCase())
          }

          if (!pemesanObj) {
            let finalName = rawCustomerName
            if (!finalName) {
              maxAnonNumber += 1
              finalName = `Anonymous ${maxAnonNumber}`
            }

            const { data: createdPemesan, error: pemesanErr } = await supabase
              .from('pemesan')
              .insert({
                nama_jastiper: finalName,
                no_wa: normalizedWa,
                alamat,
              })
              .select()
              .single()

            if (pemesanErr) throw new Error(`Gagal buat customer: ${pemesanErr.message}`)
            pemesanObj = createdPemesan as Pemesan
            newPemesanCount += 1

            if (pemesanObj.no_wa !== '-') {
              pemesanByWa.set(pemesanObj.no_wa, pemesanObj)
            }
            pemesanByName.set(pemesanObj.nama_jastiper.toLowerCase(), pemesanObj)
          }

          // 3. Resolve atau Insert Produk
          const brand = d.brand?.trim() || null
          const tipeBarang = d.tipe_barang?.trim() || 'Reguler'
          const varianNama = d.varian?.trim() || ''
          const prodKey = `${(brand ?? '').toLowerCase()}__${namaBarang.toLowerCase()}`

          let produkObj = produkByKey.get(prodKey)

          if (!produkObj) {
            const { data: createdProd, error: prodErr } = await supabase
              .from('produk')
              .insert({
                brand,
                nama_barang: namaBarang,
                tipe_barang: tipeBarang,
                harga_dasar: hargaSatuan,
                nett,
                nett_fee: nettFee,
                id_batch: resolvedBatchId,
                varian: varianNama ? [{ nama: varianNama, harga: hargaSatuan }] : [],
              })
              .select()
              .single()

            if (prodErr) throw new Error(`Gagal buat produk: ${prodErr.message}`)
            produkObj = createdProd as Produk
            produkByKey.set(prodKey, produkObj)
            newProdukCount += 1
          } else if (varianNama) {
            const currentVarian = Array.isArray(produkObj.varian) ? produkObj.varian : []
            const existsV = currentVarian.some(
              (v) => v.nama.toLowerCase() === varianNama.toLowerCase()
            )
            if (!existsV) {
              const nextVarian = [...currentVarian, { nama: varianNama, harga: hargaSatuan }]
              const { data: updatedProd } = await supabase
                .from('produk')
                .update({ varian: nextVarian })
                .eq('id', produkObj.id)
                .select()
                .single()
              if (updatedProd) {
                produkObj = updatedProd as Produk
                produkByKey.set(prodKey, produkObj)
              }
            }
          }

          // 4. Hitung Fee Lengkap (Diskon -> Nett / Range Harga -> Extra Tipe)
          const skemaDefault = getDefaultSkemaName(resolvedBatchId, aturanFeeList)
          const calc = hitungFeeLengkap({
            hargaSatuan,
            diskonSatuan: parsedDiskon,
            tipeBarang: produkObj.tipe_barang || tipeBarang,
            idBatch: resolvedBatchId,
            namaSkema: skemaDefault,
            nett,
            nettFee,
            aturanList: aturanFeeList,
          })

          const { error: pesananErr } = await supabase.from('pesanan').insert({
            id_batch: resolvedBatchId,
            id_pemesan: pemesanObj.id,
            id_produk: produkObj.id,
            varian_dipilih: varianNama || null,
            qty,
            harga_satuan: hargaSatuan,
            fee_satuan: calc.totalFeeAdminSatuan,
            nett,
            nett_fee: nettFee,
            nama_skema_fee: skemaDefault,
            extra_fee_satuan: calc.totalExtraFee,
            diskon_satuan: parsedDiskon,
            status_jastip: normalizeStatusJastip(d.status_jastip),
            catatan: d.catatan?.trim() || null,
            order_time: parseOrderTimeCell(d.order_time),
          })

          if (pesananErr) throw new Error(`Gagal simpan pesanan: ${pesananErr.message}`)
          successCount += 1
        } catch (err: unknown) {
          errors.push({
            rowNum: row.rowNum,
            preview: previewLabel,
            reason: err instanceof Error ? err.message : 'Terjadi kesalahan pada baris ini.',
          })
        }
      }

      setSummary({
        totalRows: rows.length,
        successCount,
        newPemesanCount,
        newProdukCount,
        errors,
      })

      mutate('pesanan')
      mutate('produk')
      mutate('pemesan')
      onCompleted()
    } catch (err: unknown) {
      setFatalError(err instanceof Error ? err.message : 'Gagal membaca file Excel/CSV.')
    } finally {
      setIsProcessing(false)
    }
  }

  if (!isOpen) return null

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault()
        if (!isProcessing) onClose()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isProcessing) onClose()
      }}
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center justify-between mb-4">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
            Import Excel / CSV
          </p>
          <h2 className="font-black text-xl text-[#2D3436]">Bulk Upload Pesanan</h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isProcessing}
          aria-label="Tutup modal"
          className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#636E72] hover:text-[#FF6B6B] flex items-center justify-center cursor-pointer"
        >
          <Icon icon="solar:close-circle-bold" width={22} height={22} />
        </button>
      </div>

      <div className="space-y-4">
        <div className="bg-[#FAF5EB] rounded-2xl p-4 border border-[#EBDCC7]/70 flex items-center justify-between gap-3">
          <p className="text-xs font-bold text-[#636E72]">
            Gunakan template v2 (mendukung diskon, nett, nett_fee, &amp; order_konfirmasi).
          </p>
          <button
            type="button"
            onClick={downloadPesananTemplate}
            className="shrink-0 h-9 px-3.5 rounded-full bg-white border border-[#EBDCC7] text-[#4ECDC4] hover:bg-[#4ECDC4]/10 font-bold text-xs flex items-center gap-1.5 cursor-pointer"
          >
            <Icon icon="solar:download-minimalistic-bold" width={16} height={16} />
            Template
          </button>
        </div>

        <label className="block border-2 border-dashed border-[#EBDCC7] hover:border-[#4ECDC4] rounded-2xl p-6 text-center cursor-pointer transition-colors bg-[#FAF5EB]/40">
          <input
            ref={fileInputRef}
            type="file"
            accept=".xlsx,.xls,.csv"
            disabled={isProcessing}
            onChange={(e) => {
              setSelectedFile(e.target.files?.[0] ?? null)
              setSummary(null)
              setFatalError(null)
            }}
            className="sr-only"
          />
          <Icon
            icon="solar:cloud-upload-bold"
            width={34}
            height={34}
            className="mx-auto text-[#4ECDC4] mb-2"
          />
          <p className="font-black text-sm text-[#2D3436]">
            {selectedFile ? selectedFile.name : 'Pilih file Excel (.xlsx) atau CSV'}
          </p>
          <p className="text-[11px] font-bold text-[#636E72] mt-1">
            Kosong: Harga &rarr; Rp0 &bull; Nama &rarr; Anonymous &bull; WA &rarr; &ldquo;-&rdquo;
          </p>
        </label>

        {fatalError && (
          <div role="alert" className="bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] rounded-2xl px-4 py-3 text-xs font-bold">
            {fatalError}
          </div>
        )}

        {summary && (
          <div className="space-y-3 bg-[#FAF5EB] rounded-2xl p-4 border border-[#EBDCC7]">
            <div className="grid grid-cols-2 gap-2 text-xs font-black">
              <div className="bg-white rounded-xl p-2.5 text-[#4ECDC4]">
                Berhasil: {summary.successCount} / {summary.totalRows}
              </div>
              <div className="bg-white rounded-xl p-2.5 text-[#FF6B6B]">
                Gagal: {summary.errors.length} baris
              </div>
              <div className="bg-white rounded-xl p-2.5 text-[#2D3436]">
                +{summary.newPemesanCount} Customer baru
              </div>
              <div className="bg-white rounded-xl p-2.5 text-[#2D3436]">
                +{summary.newProdukCount} Produk baru
              </div>
            </div>

            {summary.errors.length > 0 && (
              <div className="max-h-44 overflow-y-auto space-y-1.5 pr-1">
                <p className="text-[10px] font-black uppercase tracking-wider text-[#FF6B6B]">
                  Detail Baris Error (Baris Lain Tetap Diproses):
                </p>
                {summary.errors.map((err, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl p-2.5 border border-[#FF6B6B]/30 text-[11px] font-bold"
                  >
                    <p className="text-[#FF6B6B]">
                      Baris {err.rowNum} &bull; {err.preview}
                    </p>
                    <p className="text-[#636E72]">{err.reason}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        <div className="flex gap-3 pt-1">
          <button
            type="button"
            disabled={isProcessing}
            onClick={onClose}
            className="flex-1 h-12 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436] font-bold text-sm hover:bg-[#FAF5EB] cursor-pointer"
          >
            Tutup
          </button>
          <button
            type="button"
            disabled={!selectedFile || isProcessing}
            onClick={handleUpload}
            className="flex-1 h-12 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isProcessing ? (
              <>
                <Icon icon="solar:refresh-bold" width={18} height={18} className="animate-spin" />
                Mengupload...
              </>
            ) : (
              <>
                <Icon icon="solar:upload-minimalistic-bold" width={18} height={18} />
                Upload Pesanan
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  )
}