'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'

interface StickyToolbarProps {
  eyebrow: string
  title: string
  searchValue: string
  onSearchChange: (val: string) => void
  searchPlaceholder: string
  /** Tombol aksi utama (misal: Tambah / Catat / Buat) */
  actionLabel?: string
  actionIcon?: string
  onActionClick?: () => void
  /** Badge angka notifikasi di tombol (khusus Invoice) */
  actionBadge?: number
  /** Tombol aksi kedua untuk Split Button (misal: Import / Bulk Upload) */
  secondaryActionLabel?: string
  secondaryActionIcon?: string
  onSecondaryActionClick?: () => void
  /** Slot kanan header jika tidak pakai tombol aksi (misal counter sisa pcs di Belanja) */
  headerRightSlot?: React.ReactNode
  /** Baris filter, sort, atau toggle tampilan yang ikut freeze di bawah search bar */
  children?: React.ReactNode
}

function TriangleArrow({ direction }: { direction: 'left' | 'right' }) {
  return (
    <svg
      viewBox="0 0 10 10"
      width="8"
      height="8"
      aria-hidden="true"
      className={`fill-current transition-transform duration-200 ${
        direction === 'right' ? 'rotate-180' : ''
      }`}
    >
      <polygon points="7.5,1.2 2,5 7.5,8.8" />
    </svg>
  )
}

export function StickyToolbar({
  eyebrow,
  title,
  searchValue,
  onSearchChange,
  searchPlaceholder,
  actionLabel,
  actionIcon = 'solar:add-circle-bold',
  onActionClick,
  actionBadge,
  secondaryActionLabel,
  secondaryActionIcon = 'solar:cloud-upload-bold',
  onSecondaryActionClick,
  headerRightSlot,
  children,
}: StickyToolbarProps) {
  const sentinelRef = useRef<HTMLDivElement>(null)
  const [isSticky, setIsSticky] = useState(false)
  const [isSplit, setIsSplit] = useState(false)

  useEffect(() => {
    const sentinel = sentinelRef.current
    if (!sentinel) return

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsSticky(!entry.isIntersecting)
      },
      {
        rootMargin: '0px',
        threshold: 0,
      }
    )

    observer.observe(sentinel)
    return () => observer.disconnect()
  }, [])

  const hasAction = Boolean(onActionClick && actionLabel)
  const hasSplit = Boolean(hasAction && onSecondaryActionClick)

  return (
    <>
      {/* Header Judul Normal (Ikut tergulung ke atas saat scroll) */}
      <div className="flex items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
            {eyebrow}
          </p>
          <h1 className="font-black text-3xl tracking-[-0.02em] text-[#2D3436]">
            {title}
          </h1>
        </div>

        {hasAction ? (
          <div
            className={`shrink-0 transition-all ${
              isSticky ? 'opacity-0 pointer-events-none scale-90' : 'opacity-100'
            }`}
          >
            {hasSplit ? (
              isSplit ? (
                /* STATE TERBELAH (Header): 2 Tombol Lingkaran (Upload + Tambah) */
                <div className="flex items-center gap-2">
                  {/* Tombol Upload dengan Badge Panah ke Kanan */}
                  <div className="relative">
                    <button
                      type="button"
                      onClick={onSecondaryActionClick}
                      aria-label={secondaryActionLabel || 'Upload Excel/CSV'}
                      title={secondaryActionLabel || 'Upload Excel/CSV'}
                      className="w-12 h-12 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] active:scale-95 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer"
                    >
                      <Icon icon={secondaryActionIcon} width={22} height={22} />
                    </button>

                    {/* Lingkaran kecil panah kanan (sejajar tengah vertikal, agak keluar ke kiri) */}
                    <button
                      type="button"
                      onClick={() => setIsSplit(false)}
                      aria-label="Gabungkan kembali tombol"
                      title="Tutup opsi upload"
                      className="absolute -left-2 top-1/2 -translate-y-1/2 w-5 h-5 rounded-full bg-white text-[#4ECDC4] border border-[#EBDCC7] shadow-sm hover:scale-110 active:scale-95 flex items-center justify-center transition-transform cursor-pointer"
                    >
                      <TriangleArrow direction="right" />
                    </button>
                  </div>

                  {/* Tombol Tambah Lingkaran */}
                  <button
                    type="button"
                    onClick={onActionClick}
                    aria-label={actionLabel}
                    title={actionLabel}
                    className="w-12 h-12 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer"
                  >
                    <Icon icon={actionIcon} width={22} height={22} />
                  </button>
                </div>
              ) : (
                /* STATE NORMAL (Header): Rounded Pill dengan Lingkaran Kecil Panah Kiri di Dalam */
                <div className="inline-flex items-center h-12 rounded-full bg-[#FF6B6B] shadow-sm pl-4 pr-2 gap-2">
                  <button
                    type="button"
                    onClick={onActionClick}
                    className="h-full flex items-center gap-2 text-white font-bold text-[13px] hover:opacity-90 active:scale-95 transition-all cursor-pointer"
                  >
                    <Icon icon={actionIcon} width={20} height={20} />
                    <span>{actionLabel}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => setIsSplit(true)}
                    aria-label="Buka opsi upload"
                    title="Opsi Upload Excel/CSV"
                    className="w-7 h-7 rounded-full bg-white/25 hover:bg-white/35 active:scale-95 text-white flex items-center justify-center transition-all cursor-pointer shrink-0"
                  >
                    <TriangleArrow direction="left" />
                  </button>
                </div>
              )
            ) : (
              /* Tombol Normal Tanpa Split (misal: Invoice & Kontak Jastiper) */
              <button
                type="button"
                onClick={onActionClick}
                className="relative h-12 px-5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white font-bold text-[13px] flex items-center gap-2 shadow-sm transition-all cursor-pointer"
              >
                <Icon icon={actionIcon} width={20} height={20} />
                <span>{actionLabel}</span>
                {Boolean(actionBadge && actionBadge > 0) && (
                  <span className="absolute -top-1.5 -right-1.5 min-w-5 h-5 px-1.5 rounded-full bg-[#FFE66D] text-[#2D3436] font-black text-[10px] flex items-center justify-center border-2 border-white shadow-sm">
                    {actionBadge}
                  </span>
                )}
              </button>
            )}
          </div>
        ) : (
          headerRightSlot ?? null
        )}
      </div>

      {/* Sentinel tak terlihat untuk mendeteksi posisi scroll */}
      <div ref={sentinelRef} aria-hidden="true" className="h-px w-full -mt-3" />

            {/* Sticky Area: Di mobile menempel di top-0, di desktop tepat di bawah header (top-20 / 80px) */}
      <div
        className={`sticky top-0 lg:top-20 z-30 -mx-4 sm:-mx-6 lg:-mx-8 px-4 sm:px-6 lg:px-8 py-3 transition-all space-y-2.5 ${
          isSticky
            ? 'bg-[#FAF5EB]/95 backdrop-blur-md border-b border-[#EBDCC7]/70 shadow-[0_8px_20px_rgb(0,0,0,0.04)]'
            : ''
        }`}
      >
        <div className="flex items-center gap-2.5">
          {/* Search Bar (Lebar otomatis menyesuaikan) */}
          <div className="flex-1 min-w-0 flex items-center gap-2.5 bg-white px-5 h-12 rounded-full shadow-[0_8px_30px_rgb(0,0,0,0.04)] border border-[#EBDCC7]/50 transition-all">
            <Icon
              icon="solar:magnifer-linear"
              className="text-[#4ECDC4] shrink-0"
              width={20}
              height={20}
            />
            <input
              type="search"
              value={searchValue}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={searchPlaceholder}
              aria-label={searchPlaceholder}
              className="w-full bg-transparent text-sm font-bold text-[#2D3436] placeholder:text-[#636E72]/60 focus:outline-none"
            />
          </div>

          {/* Tombol Aksi Versi Sticky (Tetap 1 Tombol Lingkaran) */}
          {hasAction && isSticky && (
            <div className="relative shrink-0">
              {hasSplit && isSplit ? (
                <button
                  type="button"
                  onClick={onSecondaryActionClick}
                  aria-label={secondaryActionLabel || 'Upload Excel/CSV'}
                  title={secondaryActionLabel || 'Upload Excel/CSV'}
                  className="w-12 h-12 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] active:scale-95 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer"
                >
                  <Icon icon={secondaryActionIcon} width={22} height={22} />
                </button>
              ) : (
                <button
                  type="button"
                  onClick={onActionClick}
                  aria-label={actionLabel}
                  title={actionLabel}
                  className="relative w-12 h-12 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white flex items-center justify-center shadow-sm transition-all cursor-pointer"
                >
                  <Icon icon={actionIcon} width={22} height={22} />
                  {Boolean(actionBadge && actionBadge > 0) && (
                    <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-[#FFE66D] text-[#2D3436] font-black text-[10px] flex items-center justify-center border-2 border-white shadow-sm">
                      {actionBadge}
                    </span>
                  )}
                </button>
              )}

              {/* Floating Badge Toggle di Mode Sticky (Mengganti Tambah <-> Upload) */}
              {hasSplit && (
                <button
                  type="button"
                  onClick={() => setIsSplit((prev) => !prev)}
                  aria-label={
                    isSplit ? 'Ganti ke tombol tambah' : 'Ganti ke tombol upload'
                  }
                  title={isSplit ? 'Ganti ke Tambah' : 'Ganti ke Upload'}
                  className={`absolute -top-1 -left-1 w-5 h-5 rounded-full bg-white border border-[#EBDCC7] shadow-sm hover:scale-110 active:scale-95 flex items-center justify-center transition-all cursor-pointer ${
                    isSplit ? 'text-[#4ECDC4]' : 'text-[#FF6B6B]'
                  }`}
                >
                  <TriangleArrow direction={isSplit ? 'right' : 'left'} />
                </button>
              )}
            </div>
          )}
        </div>

        {/* Filter Chips / Sort / Layout Toggle */}
        {children}
      </div>
    </>
  )
}