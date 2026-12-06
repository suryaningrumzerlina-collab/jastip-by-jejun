'use client'

import { useEffect, useRef, useState } from 'react'
import { Icon } from '@iconify/react'

interface ConfirmModalProps {
  isOpen: boolean
  title: string
  message: string
  confirmLabel?: string
  isLoading?: boolean
  /** Jika diisi, user wajib mengetik teks ini sebelum tombol konfirmasi aktif */
  requireConfirmText?: string
  /** Jika diisi, tampilkan tombol Backup Excel sebelum menghapus */
  onBackupFirst?: () => void
  onConfirm: () => void
  onCancel: () => void
}

export function ConfirmModal({
  isOpen,
  title,
  message,
  confirmLabel = 'Ya, Hapus',
  isLoading = false,
  requireConfirmText,
  onBackupFirst,
  onConfirm,
  onCancel,
}: ConfirmModalProps) {
  const dialogRef = useRef<HTMLDialogElement>(null)
  const [typedText, setTypedText] = useState('')
  const [backedUp, setBackedUp] = useState(false)

  useEffect(() => {
    if (isOpen) {
      setTypedText('')
      setBackedUp(false)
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

  if (!isOpen) return null

  const isConfirmLocked =
    Boolean(requireConfirmText) &&
    typedText.trim().toLowerCase() !== requireConfirmText!.trim().toLowerCase()

  return (
    <dialog
      ref={dialogRef}
      onCancel={(e) => {
        e.preventDefault()
        if (!isLoading) onCancel()
      }}
      onClick={(e) => {
        if (e.target === dialogRef.current && !isLoading) onCancel()
      }}
      className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex flex-col items-center text-center">
        <div className="w-14 h-14 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B] flex items-center justify-center mb-3">
          <Icon icon="solar:danger-triangle-bold" width={30} height={30} />
        </div>

        <h2 className="font-black text-xl text-[#2D3436]">{title}</h2>
        <p className="text-xs font-bold text-[#636E72] mt-2 leading-relaxed">
          {message}
        </p>

        {/* Tombol Backup Excel Opsional */}
        {onBackupFirst && (
          <button
            type="button"
            disabled={isLoading}
            onClick={() => {
              onBackupFirst()
              setBackedUp(true)
            }}
            className={`w-full mt-4 h-10 rounded-full border font-bold text-xs flex items-center justify-center gap-1.5 transition-colors cursor-pointer ${
              backedUp
                ? 'bg-[#4ECDC4]/15 border-[#4ECDC4] text-[#4ECDC4]'
                : 'bg-[#FAF5EB] border-[#EBDCC7] text-[#2D3436] hover:bg-[#F0E6D6]'
            }`}
          >
            <Icon
              icon={backedUp ? 'solar:check-circle-bold' : 'solar:download-minimalistic-bold'}
              width={16}
              height={16}
            />
            {backedUp ? 'Backup Excel Terunduh' : 'Download Backup Excel Dulu'}
          </button>
        )}

        {/* Input Konfirmasi Ketik Opsional */}
        {requireConfirmText && (
          <div className="w-full mt-4 text-left space-y-1.5">
            <label className="block text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72] pl-2">
              Ketik <span className="text-[#FF6B6B]">{requireConfirmText}</span> untuk konfirmasi
            </label>
            <input
              type="text"
              value={typedText}
              onChange={(e) => setTypedText(e.target.value)}
              placeholder={requireConfirmText}
              className="w-full h-10 px-4 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436] focus:bg-white focus:border-[#FF6B6B]"
            />
          </div>
        )}

        <div className="flex gap-2.5 w-full mt-5">
          <button
            type="button"
            disabled={isLoading}
            onClick={onCancel}
            className="flex-1 h-11 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436] font-bold text-xs hover:bg-[#FAF5EB] cursor-pointer"
          >
            Batal
          </button>
          <button
            type="button"
            disabled={isLoading || isConfirmLocked}
            onClick={onConfirm}
            className="flex-1 h-11 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-xs flex items-center justify-center gap-1.5 shadow-sm cursor-pointer disabled:opacity-40 disabled:cursor-not-allowed"
          >
            {isLoading ? (
              <Icon icon="solar:refresh-bold" width={16} height={16} className="animate-spin" />
            ) : (
              confirmLabel
            )}
          </button>
        </div>
      </div>
    </dialog>
  )
}