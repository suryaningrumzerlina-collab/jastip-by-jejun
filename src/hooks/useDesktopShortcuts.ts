'use client'

import { useEffect } from 'react'

interface ShortcutOptions {
  onNew?: () => void
  onEscape?: () => void
}

export function useDesktopShortcuts({ onNew, onEscape }: ShortcutOptions) {
  useEffect(() => {
    function handleKeyDown(e: KeyboardEvent) {
      if (e.metaKey || e.ctrlKey || e.altKey) return

      const target = e.target as HTMLElement | null
      const isTyping =
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)

      // Tombol ESC untuk menutup side panel (jika tidak ada modal dialog terbuka)
      if (e.key === 'Escape') {
        const hasOpenDialog = Boolean(document.querySelector('dialog[open]'))
        if (!hasOpenDialog && onEscape) {
          onEscape()
        }
        return
      }

      if (isTyping) return

      // Tombol "/" untuk langsung fokus ke kolom pencarian
      if (e.key === '/') {
        const searchInput = document.querySelector<HTMLInputElement>('input[type="search"]')
        if (searchInput) {
          e.preventDefault()
          searchInput.focus()
          searchInput.select()
        }
        return
      }

      // Tombol "N" untuk membuka modal Tambah / Catat Baru
      if ((e.key === 'n' || e.key === 'N') && onNew) {
        const hasOpenDialog = Boolean(document.querySelector('dialog[open]'))
        if (!hasOpenDialog) {
          e.preventDefault()
          onNew()
        }
      }
    }

    window.addEventListener('keydown', handleKeyDown)
    return () => window.removeEventListener('keydown', handleKeyDown)
  }, [onNew, onEscape])
}