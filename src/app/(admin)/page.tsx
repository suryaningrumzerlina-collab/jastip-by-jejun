'use client'

import Link from 'next/link'
import { Icon } from '@iconify/react'
import { useInvoices, usePesanan } from '@/hooks/useJastipData'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import { formatRupiah, formatTanggalSingkat } from '@/lib/utils'
import AdminLoading from './loading'
import type { StatusJastip } from '@/types/database'

const STATUS_BADGE: Record<StatusJastip, { label: string; color: string }> = {
  tercatat: { label: 'Tercatat', color: 'text-[#636E72] bg-[#F0E6D6]' },
  order_konfirmasi: { label: 'Order / Konf.', color: 'text-[#2D3436] bg-[#C3AED6]/45' },
  dapat_barang: { label: 'Dapat Barang', color: 'text-white bg-[#4ECDC4]' },
  kosong_batal: { label: 'Kosong/Batal', color: 'text-white bg-[#FF6B6B]' },
}

export default function DashboardPage() {
  const { activeBatchId } = useActiveBatch()
  const { data: allPesanan, isLoading: loadingPesanan } = usePesanan()
  const { data: allInvoices, isLoading: loadingInvoices } = useInvoices()

  if ((loadingPesanan && !allPesanan) || (loadingInvoices && !allInvoices)) {
    return <AdminLoading />
  }

  const pesananList = (allPesanan ?? []).filter(
    (p) => activeBatchId === 'semua' || p.id_batch === activeBatchId
  )
  const unpaidInvoices = (allInvoices ?? []).filter(
    (inv) =>
      inv.status_pembayaran !== 'lunas' &&
      (activeBatchId === 'semua' || inv.id_batch === activeBatchId)
  )

  const pesananAktif = pesananList.filter((p) => p.status_jastip !== 'kosong_batal')
  const totalOmzet = pesananAktif.reduce((sum, p) => sum + p.harga_total, 0)
  const totalFee = pesananAktif.reduce((sum, p) => sum + (p.fee_total ?? 0), 0)
  const belumBeli = pesananList.filter((p) => p.status_jastip === 'tercatat').length
  const orderKonfirmasi = pesananList.filter((p) => p.status_jastip === 'order_konfirmasi').length
  const belumLunasCount = unpaidInvoices.length

  const recentPesanan = pesananList.slice(0, 15)

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 lg:gap-8 items-start pt-2">
      {/* KOLOM KIRI: Ringkasan & Metric Tiles */}
      <div className="lg:col-span-5 space-y-6">
        <section className="bg-white rounded-[2.25rem] p-6 sm:p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50">
          <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
            Total Nilai Pesanan Aktif
          </p>
          <h1 className="font-black text-4xl xl:text-5xl tracking-[-0.03em] text-[#2D3436] mt-2">
            {formatRupiah(totalOmzet)}
          </h1>

          <div className="mt-4 flex flex-col items-center gap-2">
            <div className="inline-flex items-center gap-2 bg-[#FAF5EB] px-4 py-2 rounded-full border border-[#4ECDC4]/50">
              <Icon icon="solar:tag-price-bold" width={16} height={16} className="text-[#4ECDC4]" />
              <span className="text-xs font-bold text-[#636E72]">Total Fee:</span>
              <span className="text-sm font-black text-[#4ECDC4]">
                {formatRupiah(totalFee)}
              </span>
            </div>

            <div className="inline-flex items-center gap-2 bg-white px-3.5 py-1.5 rounded-full border border-[#EBDCC7]">
              <span className="w-2 h-2 rounded-full bg-[#FF6B6B] animate-pulse" />
              <span className="text-[11px] font-bold text-[#FF6B6B]">
                {pesananAktif.length} Item Aktif Tercatat
              </span>
            </div>
          </div>
        </section>

        <section aria-label="Ringkasan tugas" className="grid grid-cols-3 gap-3 sm:gap-4">
          <Link
            href="/belanja"
            className="bg-white rounded-[2rem] p-4 flex flex-col items-center text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50 hover:scale-[1.02] transition-transform"
          >
            <div className="w-12 h-12 rounded-full bg-[#4ECDC4]/20 flex items-center justify-center text-[#4ECDC4] mb-3">
              <Icon icon="solar:cart-large-2-bold" width={26} height={26} />
            </div>
            <span className="font-black text-2xl text-[#2D3436] leading-none">
              {belumBeli}
            </span>
            <span className="text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] mt-2">
              Belum Beli
            </span>
          </Link>

          <Link
            href="/pesanan"
            className="bg-white rounded-[2rem] p-4 flex flex-col items-center text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50 hover:scale-[1.02] transition-transform"
          >
            <div className="w-12 h-12 rounded-full bg-[#C3AED6]/35 flex items-center justify-center text-[#2D3436] mb-3">
              <Icon icon="solar:clock-circle-bold" width={26} height={26} />
            </div>
            <span className="font-black text-2xl text-[#2D3436] leading-none">
              {orderKonfirmasi}
            </span>
            <span className="text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] mt-2">
              Order/Konf.
            </span>
          </Link>

          <Link
            href="/invoice"
            className="bg-white rounded-[2rem] p-4 flex flex-col items-center text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50 hover:scale-[1.02] transition-transform"
          >
            <div className="w-12 h-12 rounded-full bg-[#FFE66D]/45 flex items-center justify-center text-[#2D3436] mb-3">
              <Icon icon="solar:wallet-money-bold" width={26} height={26} />
            </div>
            <span className="font-black text-2xl text-[#2D3436] leading-none">
              {belumLunasCount}
            </span>
            <span className="text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] mt-2">
              Blm Lunas
            </span>
          </Link>
        </section>
      </div>

      {/* KOLOM KANAN: Pesanan Terbaru dalam Container Scroll Internal (Desktop) */}
      <section className="lg:col-span-7 bg-white/70 rounded-[2rem] p-4 sm:p-5 border border-[#EBDCC7]/60 shadow-[0_8px_30px_rgb(0,0,0,0.04)] flex flex-col lg:h-[calc(100dvh-136px)]">
        <div className="flex items-center justify-between px-1 mb-3 shrink-0">
          <h2 className="font-black text-xl text-[#2D3436]">Pesanan Terbaru</h2>
          <Link
            href="/pesanan"
            className="text-xs font-bold text-[#FF6B6B] hover:underline flex items-center gap-1"
          >
            Lihat Semua
            <Icon icon="solar:alt-arrow-right-bold" width={16} height={16} />
          </Link>
        </div>

        {recentPesanan.length === 0 ? (
          <div className="bg-white rounded-[1.5rem] p-8 text-center border border-[#EBDCC7]/50">
            <p className="font-bold text-sm text-[#636E72]">
              Belum ada pesanan tercatat untuk batch ini.
            </p>
          </div>
        ) : (
          <div className="space-y-3 lg:overflow-y-auto lg:pr-1.5 flex-1">
            {recentPesanan.map((item) => {
              const badge = STATUS_BADGE[item.status_jastip] ?? STATUS_BADGE.tercatat
              return (
                <div
                  key={item.id}
                  className="bg-white rounded-3xl p-4 sm:p-5 flex items-center justify-between gap-4 shadow-xs border border-[#EBDCC7]/50"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-black text-base text-[#2D3436] truncate">
                        {item.pemesan?.nama_jastiper ?? 'Tanpa Nama'}
                      </span>
                      <span
                        className={`text-[10px] font-black uppercase tracking-wider px-2.5 py-0.5 rounded-full ${badge.color}`}
                      >
                        {badge.label}
                      </span>
                    </div>
                    <p className="text-sm font-bold text-[#636E72] truncate mt-1">
                      {item.produk?.nama_barang ?? 'Produk'}
                      {item.varian_dipilih ? ` (${item.varian_dipilih})` : ''} &times; {item.qty}
                    </p>
                    <p className="text-xs font-bold text-[#636E72]/70 mt-0.5">
                      {formatTanggalSingkat(item.order_time)}
                    </p>
                  </div>

                  <div className="text-right shrink-0">
                    <span className="font-black text-base text-[#2D3436] block">
                      {formatRupiah(item.harga_total)}
                    </span>
                    {item.fee_total > 0 && (
                      <span className="text-[11px] font-bold text-[#4ECDC4]">
                        +Fee {formatRupiah(item.fee_total)}
                      </span>
                    )}
                  </div>
                </div>
              )
            })}
          </div>
        )}
      </section>
    </div>
  )
}