'use client'

import { useEffect, useMemo, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { createClient } from '@/lib/supabase/client'
import { buildWaLink } from '@/lib/utils'
import { isAnonymousName, isMissingWa } from '@/lib/bulkUpload'
import { useDesktopShortcuts } from '@/hooks/useDesktopShortcuts'
import { StickyToolbar } from '@/components/ui/StickyToolbar'
import { PemesanFormModal } from './PemesanFormModal'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import type { Pemesan } from '@/types/database'

export function PemesanClient({ initialPemesan }: { initialPemesan: Pemesan[] }) {
  const supabase = createClient()
  const detailDialogRef = useRef<HTMLDialogElement>(null)

  const [pemesanList, setPemesanList] = useState<Pemesan[]>(initialPemesan)
  const [search, setSearch] = useState('')
  const [onlyIncomplete, setOnlyIncomplete] = useState(false)

  const [selectedContactId, setSelectedContactId] = useState<string | null>(null)
  const [mobileModalOpen, setMobileModalOpen] = useState(false)
  const [formOpen, setFormOpen] = useState(false)
  const [editingPemesan, setEditingPemesan] = useState<Pemesan | null>(null)

  const [deletingPemesan, setDeletingPemesan] = useState<Pemesan | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)
  const [feedbackError, setFeedbackError] = useState<string | null>(null)

  useEffect(() => {
    setPemesanList(initialPemesan)
  }, [initialPemesan])

  function handleOpenAdd() {
    setEditingPemesan(null)
    setFormOpen(true)
  }

  useDesktopShortcuts({
    onNew: () => handleOpenAdd(),
    onEscape: () => setSelectedContactId(null),
  })

  const incompleteCount = useMemo(
    () =>
      pemesanList.filter(
        (p) => isAnonymousName(p.nama_jastiper) || isMissingWa(p.no_wa)
      ).length,
    [pemesanList]
  )

  const selectedContact = useMemo(
    () => pemesanList.find((p) => p.id === selectedContactId) ?? null,
    [pemesanList, selectedContactId]
  )

  useEffect(() => {
    const dialog = detailDialogRef.current
    if (!dialog) return
    if (mobileModalOpen && selectedContact && !dialog.open) {
      dialog.showModal()
    } else if ((!mobileModalOpen || !selectedContact) && dialog.open) {
      dialog.close()
    }
  }, [mobileModalOpen, selectedContact])

  const contactGroups = useMemo(() => {
    const q = search.trim().toLowerCase()
    const filtered = pemesanList.filter((p) => {
      if (onlyIncomplete && !isAnonymousName(p.nama_jastiper) && !isMissingWa(p.no_wa)) {
        return false
      }
      if (!q) return true
      return (
        p.nama_jastiper.toLowerCase().includes(q) ||
        p.no_wa.includes(q) ||
        (p.alamat && p.alamat.toLowerCase().includes(q))
      )
    })

    const sorted = [...filtered].sort((a, b) =>
      a.nama_jastiper.localeCompare(b.nama_jastiper, 'id')
    )

    const map = new Map<string, Pemesan[]>()
    for (const item of sorted) {
      const letter = item.nama_jastiper.trim().charAt(0).toUpperCase() || '#'
      const list = map.get(letter) ?? []
      list.push(item)
      map.set(letter, list)
    }
    return Array.from(map.entries())
  }, [pemesanList, search, onlyIncomplete])

  function handleSelectContact(item: Pemesan) {
    setSelectedContactId(item.id)
    if (typeof window !== 'undefined' && window.innerWidth < 1024) {
      setMobileModalOpen(true)
    }
  }

  function handleOpenEdit(item: Pemesan) {
    setMobileModalOpen(false)
    setEditingPemesan(item)
    setFormOpen(true)
  }

  function handleSaved(saved: Pemesan, isEdit: boolean) {
    if (isEdit) {
      setPemesanList((prev) => prev.map((p) => (p.id === saved.id ? saved : p)))
    } else {
      setPemesanList((prev) => [saved, ...prev])
      setSelectedContactId(saved.id)
    }
  }

  async function handleConfirmDelete() {
    if (!deletingPemesan) return
    setIsDeleting(true)
    setFeedbackError(null)

    try {
      const { error } = await supabase
        .from('pemesan')
        .delete()
        .eq('id', deletingPemesan.id)

      if (error) {
        if (error.code === '23503') {
          setFeedbackError(
            `Kontak "${deletingPemesan.nama_jastiper}" tidak bisa dihapus karena sudah memiliki riwayat pesanan atau invoice.`
          )
        } else {
          setFeedbackError(error.message)
        }
        return
      }

      setPemesanList((prev) => prev.filter((p) => p.id !== deletingPemesan.id))
      if (selectedContactId === deletingPemesan.id) {
        setSelectedContactId(null)
      }
    } finally {
      setIsDeleting(false)
      setDeletingPemesan(null)
    }
  }

  function renderContactDetailCard(contact: Pemesan, onClosePanel?: () => void) {
    const anonName = isAnonymousName(contact.nama_jastiper)
    const missingWa = isMissingWa(contact.no_wa)

    return (
      <div className="flex flex-col items-center text-center">
        <div className="w-16 h-16 rounded-full bg-[#FFE66D]/50 text-[#2D3436] font-black text-2xl flex items-center justify-center mb-3">
          {contact.nama_jastiper.trim().charAt(0).toUpperCase()}
        </div>
        <h2 className="font-black text-xl text-[#2D3436]">{contact.nama_jastiper}</h2>
        <p className="text-sm font-bold text-[#4ECDC4] mt-0.5">
          {missingWa ? 'Nomor WA belum diisi (-)' : `+${contact.no_wa}`}
        </p>

        {(anonName || missingWa) && (
          <div className="flex items-center justify-center gap-1.5 flex-wrap mt-2">
            {anonName && (
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436]">
                Nama Perlu Diisi
              </span>
            )}
            {missingWa && (
              <span className="text-[10px] font-black uppercase px-2.5 py-0.5 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B]">
                WA Perlu Diisi
              </span>
            )}
          </div>
        )}

        <div className="w-full bg-[#FAF5EB] rounded-2xl p-4 mt-4 text-left">
          <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72] mb-1">
            Alamat Pengiriman
          </p>
          <p className="text-xs font-bold text-[#2D3436] leading-relaxed">
            {contact.alamat || 'Alamat belum diisi.'}
          </p>
        </div>

        <div className="flex gap-2 w-full mt-5">
          {!missingWa ? (
            <a
              href={buildWaLink(
                contact.no_wa,
                `Halo Kak ${contact.nama_jastiper}, ini dari admin Jastip by Jejun!`
              )}
              target="_blank"
              rel="noopener noreferrer"
              className="flex-1 h-11 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] text-white font-bold text-xs flex items-center justify-center gap-1.5"
            >
              <Icon icon="solar:chat-round-line-bold" width={18} height={18} />
              Chat WA
            </a>
          ) : (
            <button
              type="button"
              onClick={() => handleOpenEdit(contact)}
              className="flex-1 h-11 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-xs flex items-center justify-center gap-1.5 cursor-pointer"
            >
              <Icon icon="solar:pen-bold" width={18} height={18} />
              Lengkapi Data
            </button>
          )}

          <button
            type="button"
            onClick={() => handleOpenEdit(contact)}
            className="w-11 h-11 rounded-full bg-[#FAF5EB] text-[#4ECDC4] hover:bg-[#4ECDC4]/15 flex items-center justify-center cursor-pointer"
            aria-label="Edit kontak"
          >
            <Icon icon="solar:pen-bold" width={18} height={18} />
          </button>
          <button
            type="button"
            onClick={() => {
              setMobileModalOpen(false)
              setDeletingPemesan(contact)
            }}
            className="w-11 h-11 rounded-full bg-[#FAF5EB] text-[#FF6B6B] hover:bg-[#FF6B6B]/15 flex items-center justify-center cursor-pointer"
            aria-label="Hapus kontak"
          >
            <Icon icon="solar:trash-bin-trash-bold" width={18} height={18} />
          </button>
        </div>

        {onClosePanel && (
          <button
            type="button"
            onClick={onClosePanel}
            className="mt-3 text-xs font-bold text-[#636E72] hover:text-[#2D3436] cursor-pointer"
          >
            Tutup
          </button>
        )}
      </div>
    )
  }

  return (
    <div className="space-y-4">
      <StickyToolbar
        eyebrow="Buku Kontak"
        title="Kontak Customer"
        searchValue={search}
        onSearchChange={setSearch}
        searchPlaceholder="Cari nama, nomor WA, atau alamat... (Tekan /)"
        actionLabel="Tambah"
        actionIcon="solar:user-plus-bold"
        onActionClick={handleOpenAdd}
      >
        {/* Filter Cepat: Semua vs Belum Lengkap */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setOnlyIncomplete(false)}
            className={`px-3.5 py-1.5 rounded-full border border-[#EBDCC7] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              !onlyIncomplete
                ? 'bg-white text-[#FF6B6B] shadow-sm'
                : 'bg-white/75 text-[#636E72] hover:bg-white'
            }`}
          >
            {!onlyIncomplete && <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B]" />}
            Semua ({pemesanList.length})
          </button>

          <button
            type="button"
            onClick={() => setOnlyIncomplete(true)}
            className={`px-3.5 py-1.5 rounded-full border border-[#EBDCC7] font-bold text-xs flex items-center gap-1.5 transition-all cursor-pointer ${
              onlyIncomplete
                ? 'bg-white text-[#FF6B6B] shadow-sm'
                : 'bg-white/75 text-[#636E72] hover:bg-white'
            }`}
          >
            {onlyIncomplete && <span className="w-1.5 h-1.5 rounded-full bg-[#FF6B6B] animate-pulse" />}
            Belum Lengkap
            {incompleteCount > 0 && (
              <span className="px-1.5 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436] text-[10px] font-black leading-none">
                {incompleteCount}
              </span>
            )}
          </button>
        </div>
      </StickyToolbar>

      {feedbackError && (
        <div
          role="alert"
          aria-live="polite"
          className="flex items-start justify-between gap-3 bg-[#FF6B6B]/10 border border-[#FF6B6B]/30 text-[#FF6B6B] rounded-2xl px-4 py-3 text-xs font-bold"
        >
          <span>{feedbackError}</span>
          <button
            type="button"
            onClick={() => setFeedbackError(null)}
            aria-label="Tutup pesan error"
            className="shrink-0 cursor-pointer"
          >
            <Icon icon="solar:close-circle-bold" width={18} height={18} />
          </button>
        </div>
      )}

      {/* Layout Split Desktop: Buku Kontak A-Z (Kiri) + Side Panel Detail (Kanan) */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        <div className={selectedContact ? 'lg:col-span-8' : 'lg:col-span-12'}>
          {contactGroups.length === 0 ? (
            <div className="bg-white rounded-[2rem] p-8 text-center shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/50">
              <p className="font-bold text-sm text-[#636E72]">
                {onlyIncomplete
                  ? 'Semua data customer sudah lengkap!'
                  : search
                    ? 'Kontak tidak ditemukan.'
                    : 'Belum ada kontak customer tersimpan.'}
              </p>
            </div>
          ) : (
            <div className="space-y-5">
              {contactGroups.map(([letter, contacts]) => (
                <section key={letter} className="space-y-2">
                  <h2 className="px-2 text-xs font-black uppercase tracking-[0.15em] text-[#FF6B6B]">
                    {letter}
                  </h2>
                  <div
                    className={`grid grid-cols-1 gap-2.5 ${
                      selectedContact
                        ? 'md:grid-cols-2'
                        : 'md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4'
                    }`}
                  >
                    {contacts.map((item) => {
                      const anonName = isAnonymousName(item.nama_jastiper)
                      const missingWa = isMissingWa(item.no_wa)
                      const isSelected = selectedContactId === item.id

                      return (
                        <button
                          key={item.id}
                          type="button"
                          onClick={() => handleSelectContact(item)}
                          className={`w-full px-4 py-3.5 rounded-[1.5rem] bg-white border flex items-center justify-between gap-3 text-left transition-all cursor-pointer shadow-[0_6px_20px_rgb(0,0,0,0.04)] ${
                            isSelected
                              ? 'border-[#4ECDC4] ring-2 ring-[#4ECDC4]/20'
                              : 'border-[#EBDCC7]/60 hover:bg-[#FAF5EB]/50'
                          }`}
                        >
                          <div className="flex items-center gap-3 min-w-0">
                            <div className="w-10 h-10 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4] font-black text-sm flex items-center justify-center shrink-0">
                              {item.nama_jastiper.trim().charAt(0).toUpperCase()}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-1 flex-wrap">
                                <p className="font-black text-sm text-[#2D3436] truncate">
                                  {item.nama_jastiper}
                                </p>
                                {anonName && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436]">
                                    Nama?
                                  </span>
                                )}
                                {missingWa && (
                                  <span className="text-[9px] font-black uppercase px-1.5 py-0.5 rounded-full bg-[#FF6B6B]/15 text-[#FF6B6B]">
                                    WA?
                                  </span>
                                )}
                              </div>
                              <p className="text-xs font-bold text-[#636E72] truncate">
                                {missingWa ? 'Nomor WA belum diisi' : `+${item.no_wa}`}
                              </p>
                            </div>
                          </div>
                          <Icon
                            icon="solar:alt-arrow-right-bold"
                            width={17}
                            height={17}
                            className="text-[#636E72]/60 shrink-0"
                          />
                        </button>
                      )
                    })}
                  </div>
                </section>
              ))}
            </div>
          )}
        </div>

        {/* Side Panel Detail Customer (Khusus Desktop) */}
        {selectedContact && (
          <aside className="hidden lg:block lg:col-span-4 lg:sticky lg:top-[220px] bg-white rounded-[2rem] p-6 shadow-[0_12px_40px_rgb(0,0,0,0.08)] border border-[#4ECDC4]/40 max-h-[calc(100dvh-240px)] overflow-y-auto">
            {renderContactDetailCard(selectedContact, () => setSelectedContactId(null))}
          </aside>
        )}
      </div>

      {/* Modal Detail Kartu Customer (Khusus Mobile) */}
      {mobileModalOpen && selectedContact && (
        <dialog
          ref={detailDialogRef}
          onCancel={(e) => {
            e.preventDefault()
            setMobileModalOpen(false)
          }}
          onClick={(e) => {
            if (e.target === detailDialogRef.current) setMobileModalOpen(false)
          }}
          className="m-auto w-[calc(100%-2.5rem)] max-w-sm rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
        >
          {renderContactDetailCard(selectedContact, () => setMobileModalOpen(false))}
        </dialog>
      )}

      <PemesanFormModal
        isOpen={formOpen}
        initialData={editingPemesan}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <ConfirmModal
        isOpen={Boolean(deletingPemesan)}
        title="Hapus Kontak?"
        message={`Kontak "${deletingPemesan?.nama_jastiper ?? ''}" akan dihapus dari daftar.`}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingPemesan(null)}
      />
    </div>
  )
}