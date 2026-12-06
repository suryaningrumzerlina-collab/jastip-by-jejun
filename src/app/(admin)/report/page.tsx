'use client'

import { useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { useBatch, usePesanan } from '@/hooks/useJastipData'
import { formatRupiah } from '@/lib/utils'
import { exportReportToPdf, type ReportBrandDetail } from '@/lib/exportData'
import AdminLoading from '../loading'

export default function ReportPage() {
  const { data: batchList, isLoading: l1 } = useBatch()
  const { data: allPesanan, isLoading: l2 } = usePesanan()

  const [selectedBatchId, setSelectedBatchId] = useState<string>('')

  const batches = batchList ?? []
  const effectiveBatchId =
    selectedBatchId ||
    batches.find((b) => b.status === 'aktif')?.id ||
    batches[0]?.id ||
    ''

  const selectedBatch = useMemo(
    () => batches.find((b) => b.id === effectiveBatchId) ?? null,
    [batches, effectiveBatchId]
  )

  const batchAllPesanan = useMemo(
    () => (allPesanan ?? []).filter((p) => p.id_batch === effectiveBatchId),
    [allPesanan, effectiveBatchId]
  )

  const summary = useMemo(() => {
    const aktif = batchAllPesanan.filter((p) => p.status_jastip !== 'kosong_batal')
    const kosong = batchAllPesanan.filter((p) => p.status_jastip === 'kosong_batal')

    return {
      totalQtyAktif: aktif.reduce((sum, p) => sum + p.qty, 0),
      totalBarang: aktif.reduce((sum, p) => sum + p.harga_total, 0),
      totalFee: aktif.reduce((sum, p) => sum + (p.fee_total ?? 0), 0),
      uniqueCustomer: new Set(aktif.map((p) => p.id_pemesan)).size,
      totalQtyKosong: kosong.reduce((sum, p) => sum + p.qty, 0),
      potensiNilaiHilang: kosong.reduce((sum, p) => sum + p.harga_total, 0),
      potensiFeeHilang: kosong.reduce((sum, p) => sum + (p.fee_total ?? 0), 0),
    }
  }, [batchAllPesanan])

  const brandSummaries = useMemo<ReportBrandDetail[]>(() => {
    const brandMap = new Map<
      string,
      {
        brand: string
        totalQty: number
        totalBarang: number
        totalFee: number
        kosongQty: number
        itemMap: Map<
          string,
          {
            namaBarang: string
            varian: string
            qtyAktif: number
            qtyKosong: number
            nilaiAktif: number
            feeAktif: number
          }
        >
      }
    >()

    for (const p of batchAllPesanan) {
      const brand = p.produk?.brand?.trim() || 'Tanpa Brand'
      const isKosong = p.status_jastip === 'kosong_batal'

      let bEntry = brandMap.get(brand)
      if (!bEntry) {
        bEntry = {
          brand,
          totalQty: 0,
          totalBarang: 0,
          totalFee: 0,
          kosongQty: 0,
          itemMap: new Map(),
        }
        brandMap.set(brand, bEntry)
      }

      if (isKosong) {
        bEntry.kosongQty += p.qty
      } else {
        bEntry.totalQty += p.qty
        bEntry.totalBarang += p.harga_total
        bEntry.totalFee += p.fee_total ?? 0
      }

      const namaBarang = p.produk?.nama_barang ?? 'Produk'
      const varian = p.varian_dipilih ?? ''
      const itemKey = `${namaBarang}__${varian}`
      let it = bEntry.itemMap.get(itemKey)
      if (!it) {
        it = { namaBarang, varian, qtyAktif: 0, qtyKosong: 0, nilaiAktif: 0, feeAktif: 0 }
        bEntry.itemMap.set(itemKey, it)
      }

      if (isKosong) {
        it.qtyKosong += p.qty
      } else {
        it.qtyAktif += p.qty
        it.nilaiAktif += p.harga_total
        it.feeAktif += p.fee_total ?? 0
      }
    }

    return Array.from(brandMap.values())
      .map((b) => ({
        brand: b.brand,
        totalQty: b.totalQty,
        totalBarang: b.totalBarang,
        totalFee: b.totalFee,
        kosongQty: b.kosongQty,
        items: Array.from(b.itemMap.values()).sort((a, b) => b.qtyAktif - a.qtyAktif),
      }))
      .sort((a, b) => b.totalQty - a.totalQty || b.totalFee - a.totalFee)
  }, [batchAllPesanan])

  if ((l1 && !batchList) || (l2 && !allPesanan)) {
    return <AdminLoading />
  }

  return (
    <div className="space-y-6">
      {/* Header + Tombol Export PDF */}
      <div className="flex items-center justify-between gap-3">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
            Laporan &amp; Analisis
          </p>
          <h1 className="font-black text-3xl tracking-[-0.02em] text-[#2D3436]">
            Report Jastip
          </h1>
        </div>

        <button
          type="button"
          disabled={batchAllPesanan.length === 0}
          onClick={() =>
            exportReportToPdf({
              batch: selectedBatch,
              summary,
              brandSummaries,
            })
          }
          className="h-11 px-5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer disabled:opacity-40 shrink-0"
        >
          <Icon icon="solar:file-download-bold" width={18} height={18} />
          <span>Export PDF</span>
        </button>
      </div>

      {/* Layout 2 Kolom di Desktop */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* KOLOM KIRI: Pilih Event & Ringkasan */}
        <div className="lg:col-span-5 space-y-4">
          <div className="bg-white rounded-[2rem] p-4 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 space-y-3">
            <div className="flex items-center justify-between gap-3 min-w-0">
              <span className="text-xs font-black uppercase tracking-[0.1em] text-[#636E72] pl-2 shrink-0">
                Pilih Event
              </span>
              <select
                value={effectiveBatchId}
                onChange={(e) => setSelectedBatchId(e.target.value)}
                aria-label="Pilih batch untuk report"
                className="w-48 sm:w-64 min-w-0 h-10 px-4 rounded-full bg-[#FAF5EB] border border-[#EBDCC7] text-sm font-bold text-[#2D3436] truncate focus:border-[#4ECDC4]"
              >
                {batches.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.nama_batch} ({b.status === 'aktif' ? 'Aktif' : 'Selesai'})
                  </option>
                ))}
              </select>
            </div>

            {selectedBatch && (
              <div className="flex items-center justify-between px-3 pt-2 border-t border-[#FAF5EB] text-xs font-bold text-[#636E72]">
                <span className="flex items-center gap-1.5">
                  <Icon icon="solar:calendar-bold" width={16} height={16} className="text-[#4ECDC4]" />
                  Tanggal Tutup: {selectedBatch.tanggal_tutup || '-'}
                </span>
                <span
                  className={`px-2.5 py-0.5 rounded-full text-[10px] font-black uppercase ${
                    selectedBatch.status === 'aktif'
                      ? 'bg-[#4ECDC4] text-white'
                      : 'bg-[#F0E6D6] text-[#636E72]'
                  }`}
                >
                  {selectedBatch.status}
                </span>
              </div>
            )}
          </div>

          <section className="grid grid-cols-2 gap-3">
            <div className="col-span-2 bg-white rounded-[2rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#4ECDC4]/40 flex items-center justify-between">
              <div>
                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
                  Total Fee Didapat
                </p>
                <p className="font-black text-3xl text-[#2D3436] mt-1">
                  {formatRupiah(summary.totalFee)}
                </p>
              </div>
              <div className="w-14 h-14 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4] flex items-center justify-center shrink-0">
                <Icon icon="solar:wallet-money-bold" width={30} height={30} />
              </div>
            </div>

            <div className="bg-white rounded-[2rem] p-4 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                Nilai Barang Aktif
              </p>
              <p className="font-black text-lg text-[#2D3436] mt-1">
                {formatRupiah(summary.totalBarang)}
              </p>
            </div>

            <div className="bg-white rounded-[2rem] p-4 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50">
              <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                Barang &amp; Customer
              </p>
              <p className="font-black text-lg text-[#2D3436] mt-1">
                {summary.totalQtyAktif} pcs{' '}
                <span className="text-xs font-bold text-[#636E72]">
                  ({summary.uniqueCustomer} org)
                </span>
              </p>
            </div>

            <div className="col-span-2 bg-[#FF6B6B]/5 rounded-[2rem] p-4 border border-[#FF6B6B]/25 grid grid-cols-2 gap-3">
              <div>
                <p className="text-[10px] font-black uppercase tracking-[0.1em] text-[#FF6B6B]">
                  Kosong / Batal
                </p>
                <p className="font-black text-lg text-[#2D3436] mt-0.5">
                  {summary.totalQtyKosong} pcs
                </p>
                <p className="text-[11px] font-bold text-[#636E72]">
                  Nilai: {formatRupiah(summary.potensiNilaiHilang)}
                </p>
              </div>
              <div className="text-right">
                <p className="text-[10px] font-black uppercase tracking-[0.1em] text-[#FF6B6B]">
                  Potensi Fee Hilang
                </p>
                <p className="font-black text-lg text-[#FF6B6B] mt-0.5">
                  {formatRupiah(summary.potensiFeeHilang)}
                </p>
              </div>
            </div>
          </section>
        </div>

        {/* KOLOM KANAN: Top Brand (Scroll internal di dalam container) */}
        <section className="lg:col-span-7 bg-white/70 rounded-[2rem] p-4 sm:p-5 border border-[#EBDCC7]/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col lg:max-h-[calc(100dvh-190px)]">
          <h2 className="font-black text-xl text-[#2D3436] px-1 mb-3 shrink-0">
            Top Brand &amp; Detail Barang ({brandSummaries.length})
          </h2>

          {brandSummaries.length === 0 ? (
            <div className="bg-white rounded-[1.5rem] p-8 text-center border border-[#EBDCC7]/50">
              <p className="font-bold text-sm text-[#636E72]">
                Belum ada data pesanan untuk event ini.
              </p>
            </div>
          ) : (
            <div className="space-y-3 lg:overflow-y-auto lg:pr-1.5 flex-1">
              {brandSummaries.map((b, idx) => (
                <details
                  key={b.brand}
                  className="group bg-white rounded-[1.75rem] shadow-xs border border-[#EBDCC7]/50 overflow-hidden"
                >
                  <summary className="list-none cursor-pointer p-4 flex items-center justify-between gap-3 select-none">
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[#FFE66D]/60 text-[#2D3436] font-black text-xs flex items-center justify-center shrink-0">
                        #{idx + 1}
                      </span>
                      <div className="min-w-0">
                        <h3 className="font-black text-base text-[#2D3436] truncate">
                          {b.brand}
                        </h3>
                        <p className="text-xs font-bold text-[#636E72]">
                          {b.totalQty} pcs aktif
                          {b.kosongQty > 0 ? ` • ${b.kosongQty} batal` : ''} &bull;{' '}
                          {formatRupiah(b.totalBarang)}
                        </p>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <div className="text-right">
                        <p className="text-[10px] font-black uppercase text-[#636E72]">Fee</p>
                        <p className="font-black text-sm text-[#4ECDC4]">
                          {formatRupiah(b.totalFee)}
                        </p>
                      </div>
                      <Icon
                        icon="solar:alt-arrow-down-bold"
                        width={18}
                        height={18}
                        className="text-[#636E72] transition-transform group-open:rotate-180"
                      />
                    </div>
                  </summary>

                  <div className="px-4 pb-4 pt-2 border-t border-[#FAF5EB] bg-[#FAF5EB]/40 space-y-2">
                    {b.items.map((it, i) => (
                      <div
                        key={i}
                        className="flex items-center justify-between gap-2 bg-white rounded-xl px-3 py-2 text-xs font-bold border border-[#EBDCC7]/40"
                      >
                        <div className="min-w-0">
                          <p className="font-black text-[#2D3436] truncate">{it.namaBarang}</p>
                          {it.varian && (
                            <p className="text-[10px] text-[#636E72] truncate">{it.varian}</p>
                          )}
                        </div>
                        <div className="text-right shrink-0">
                          <p className="text-[#2D3436]">
                            {it.qtyAktif} pcs{' '}
                            {it.qtyKosong > 0 && (
                              <span className="text-[#FF6B6B]">({it.qtyKosong} batal)</span>
                            )}
                          </p>
                          <p className="text-[10px] text-[#4ECDC4]">
                            Fee {formatRupiah(it.feeAktif)}
                          </p>
                        </div>
                      </div>
                    ))}
                  </div>
                </details>
              ))}
            </div>
          )}
        </section>
      </div>
    </div>
  )
}