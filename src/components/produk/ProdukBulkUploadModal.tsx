'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { useBatch } from '@/hooks/useJastipData'
import {
  downloadProdukTemplate,
  parseBooleanCell,
  parseNumericCell,
  parseSpreadsheetFile,
  type BulkRowError,
} from '@/lib/bulkUpload'
import type { Produk, VarianProduk } from '@/types/database'

interface ProdukBulkUploadModalProps {
  isOpen: boolean
  existingProduk: Produk[]
  onClose: () => void
  onCompleted: () => void
}

interface UploadResult {
  totalRows: number
  successCount: number
  errors: BulkRowError[]
}

export function ProdukBulkUploadModal({
  isOpen,
  existingProduk,
  onClose,
  onCompleted,
}: ProdukBulkUploadModalProps) {
  const supabase = createClient()
  const { data: batchList = [] } = useBatch()
  const dialogRef = useRef<HTMLDialogElement>(null)
  const fileInputRef = useRef<HTMLInputElement>(null)

  const [selectedFile, setSelectedFile] = useState<File | null>(null)
  const [isProcessing, setIsProcessing] = useState(false)
  const [result, setResult] = useState<UploadResult | null>(null)
  const [fatalError, setFatalError] = useState<string | null>(null)

  useEffect(() => {
    if (isOpen) {
      setSelectedFile(null)
      setResult(null)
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
    setResult(null)

    try {
      const rows = await parseSpreadsheetFile(selectedFile)
      if (rows.length === 0) {
        setFatalError('File kosong atau header tidak ditemukan. Pastikan memakai template yang benar.')
        return
      }

      const errors: BulkRowError[] = []
      const batchByName = new Map(
        batchList.map((b) => [b.nama_batch.trim().toLowerCase(), b.id])
      )

      interface GroupedProd {
        rowNums: number[]
        brand: string | null
        nama_barang: string
        tipe_barang: string
        harga_dasar: number
        nett: boolean
        nett_fee: number
        deskripsi: string | null
        id_batch: string | null
        varian: VarianProduk[]
      }

      const groupedMap = new Map<string, GroupedProd>()

      for (const row of rows) {
        const namaBarang = row.data.nama_barang?.trim() ?? ''
        const brand = row.data.brand?.trim() || null

        if (!namaBarang) {
          errors.push({
            rowNum: row.rowNum,
            preview: brand ? `Brand: ${brand}` : '(Baris kosong)',
            reason: 'Kolom nama_barang wajib diisi.',
          })
          continue
        }

        const hargaDasarRaw = parseNumericCell(row.data.harga_dasar)
        if (hargaDasarRaw !== null && hargaDasarRaw < 0) {
          errors.push({
            rowNum: row.rowNum,
            preview: namaBarang,
            reason: 'harga_dasar tidak boleh negatif.',
          })
          continue
        }
        const hargaDasar = hargaDasarRaw ?? 0

        const nett = parseBooleanCell(row.data.nett)
        const nettFeeRaw = parseNumericCell(row.data.nett_fee)
        const nettFee = nett ? Math.max(0, nettFeeRaw ?? 0) : 0

        const namaVarian = row.data.nama_varian?.trim() ?? ''
        const hargaVarianRaw = parseNumericCell(row.data.harga_varian)
        if (hargaVarianRaw !== null && hargaVarianRaw < 0) {
          errors.push({
            rowNum: row.rowNum,
            preview: `${namaBarang} (${namaVarian})`,
            reason: 'harga_varian tidak boleh negatif.',
          })
          continue
        }

        const key = `${(brand ?? '').toLowerCase()}__${namaBarang.toLowerCase()}`
        const existingGroup = groupedMap.get(key)
        const batchId = row.data.nama_batch
          ? batchByName.get(row.data.nama_batch.toLowerCase()) ?? null
          : null

        if (existingGroup) {
          existingGroup.rowNums.push(row.rowNum)
          if (namaVarian) {
            const existsV = existingGroup.varian.some(
              (v) => v.nama.toLowerCase() === namaVarian.toLowerCase()
            )
            if (!existsV) {
              existingGroup.varian.push({
                nama: namaVarian,
                harga: hargaVarianRaw ?? hargaDasar,
              })
            }
          }
        } else {
          groupedMap.set(key, {
            rowNums: [row.rowNum],
            brand,
            nama_barang: namaBarang,
            tipe_barang: row.data.tipe_barang?.trim() || 'Reguler',
            harga_dasar: hargaDasar,
            nett,
            nett_fee: nettFee,
            deskripsi: row.data.deskripsi?.trim() || null,
            id_batch: batchId,
            varian: namaVarian
              ? [{ nama: namaVarian, harga: hargaVarianRaw ?? hargaDasar }]
              : [],
          })
        }
      }

      const dbProdMap = new Map(
        existingProduk.map((p) => [
          `${(p.brand ?? '').trim().toLowerCase()}__${p.nama_barang.trim().toLowerCase()}`,
          p,
        ])
      )

      let successCount = 0

      for (const [key, item] of groupedMap.entries()) {
        try {
          const existing = dbProdMap.get(key)
          if (existing) {
            const mergedVarian = [...(Array.isArray(existing.varian) ? existing.varian : [])]
            for (const v of item.varian) {
              if (!mergedVarian.some((ev) => ev.nama.toLowerCase() === v.nama.toLowerCase())) {
                mergedVarian.push(v)
              }
            }
            const { error } = await supabase
              .from('produk')
              .update({
                harga_dasar: item.harga_dasar || existing.harga_dasar,
                tipe_barang: item.tipe_barang || existing.tipe_barang,
                nett: item.nett,
                nett_fee: item.nett_fee,
                deskripsi: item.deskripsi ?? existing.deskripsi,
                id_batch: item.id_batch ?? existing.id_batch,
                varian: mergedVarian,
              })
              .eq('id', existing.id)

            if (error) throw error
          } else {
            const { error } = await supabase.from('produk').insert({
              brand: item.brand,
              nama_barang: item.nama_barang,
              tipe_barang: item.tipe_barang,
              harga_dasar: item.harga_dasar,
              nett: item.nett,
              nett_fee: item.nett_fee,
              deskripsi: item.deskripsi,
              id_batch: item.id_batch,
              varian: item.varian,
            })
            if (error) throw error
          }
          successCount += item.rowNums.length
        } catch (err: unknown) {
          const reason = err instanceof Error ? err.message : 'Gagal menyimpan ke database.'
          errors.push({
            rowNum: item.rowNums[0],
            preview: item.nama_barang,
            reason,
          })
        }
      }

      setResult({ totalRows: rows.length, successCount, errors })
      mutate('produk')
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
          <h2 className="font-black text-xl text-[#2D3436]">Bulk Upload Produk</h2>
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
            Gunakan template v2 (sudah mendukung kolom nett &amp; nett_fee).
          </p>
          <button
            type="button"
            onClick={downloadProdukTemplate}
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
              setResult(null)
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
            Baris dengan brand &amp; nama barang sama otomatis digabung variannya
          </p>
        </label>

        {fatalError && (
          <div role="alert" className="bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] rounded-2xl px-4 py-3 text-xs font-bold">
            {fatalError}
          </div>
        )}

        {result && (
          <div className="space-y-3 bg-[#FAF5EB] rounded-2xl p-4 border border-[#EBDCC7]">
            <div className="flex items-center justify-between text-xs font-black">
              <span className="text-[#4ECDC4]">
                Berhasil: {result.successCount} / {result.totalRows} baris
              </span>
              {result.errors.length > 0 && (
                <span className="text-[#FF6B6B]">Gagal: {result.errors.length} baris</span>
              )}
            </div>

            {result.errors.length > 0 && (
              <div className="max-h-40 overflow-y-auto space-y-1.5 pr-1">
                {result.errors.map((err, idx) => (
                  <div
                    key={idx}
                    className="bg-white rounded-xl p-2.5 border border-[#FF6B6B]/30 text-[11px] font-bold"
                  >
                    <p className="text-[#FF6B6B]">
                      Baris {err.rowNum} ({err.preview})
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
                Memproses...
              </>
            ) : (
              <>
                <Icon icon="solar:upload-minimalistic-bold" width={18} height={18} />
                Upload Data
              </>
            )}
          </button>
        </div>
      </div>
    </dialog>
  )
}