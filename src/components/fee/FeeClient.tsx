'use client'

import { useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { formatRupiah } from '@/lib/utils'
import { useActiveBatch } from '@/components/providers/ActiveBatchProvider'
import { FeeFormModal } from './FeeFormModal'
import { ConfirmModal } from '@/components/ui/ConfirmModal'
import type { AturanFee, Batch } from '@/types/database'

interface FeeClientProps {
  initialRules: AturanFee[]
  batchList: Batch[]
}

export function FeeClient({ initialRules, batchList }: FeeClientProps) {
  const supabase = createClient()
  const { activeBatchId } = useActiveBatch()

  const defaultBatch =
    activeBatchId !== 'semua'
      ? activeBatchId
      : batchList.find((b) => b.status === 'aktif')?.id ?? batchList[0]?.id ?? ''

  const [rules, setRules] = useState<AturanFee[]>(initialRules)
  const [selectedBatch, setSelectedBatch] = useState<string>(defaultBatch)

  const [formOpen, setFormOpen] = useState(false)
  const [editingRule, setEditingRule] = useState<AturanFee | null>(null)
  const [deletingRule, setDeletingRule] = useState<AturanFee | null>(null)
  const [isDeleting, setIsDeleting] = useState(false)

  const filteredRules = useMemo(
    () => rules.filter((r) => r.id_batch === selectedBatch),
    [rules, selectedBatch]
  )

  const skemaGroups = useMemo(() => {
    const map = new Map<string, { isDefault: boolean; items: AturanFee[] }>()
    const hargaRules = filteredRules
      .filter((r) => r.kategori === 'harga')
      .sort((a, b) => a.min_harga - b.min_harga)

    for (const r of hargaRules) {
      const skema = r.nama_skema?.trim() || 'Default'
      const entry = map.get(skema)
      if (entry) {
        entry.isDefault = entry.isDefault || r.is_default
        entry.items.push(r)
      } else {
        map.set(skema, { isDefault: r.is_default, items: [r] })
      }
    }

    return Array.from(map.entries()).sort(
      (a, b) => Number(b[1].isDefault) - Number(a[1].isDefault) || a[0].localeCompare(b[0], 'id')
    )
  }, [filteredRules])

  const existingSkemaNames = useMemo(() => {
    const names = skemaGroups.map(([name]) => name)
    return names.length > 0 ? names : ['Default']
  }, [skemaGroups])

  const extraTipeRules = useMemo(
    () => filteredRules.filter((r) => r.kategori === 'extra_tipe'),
    [filteredRules]
  )

  const extraManualRules = useMemo(
    () => filteredRules.filter((r) => r.kategori === 'extra_manual'),
    [filteredRules]
  )

  const diskonRules = useMemo(
    () => filteredRules.filter((r) => r.kategori === 'diskon'),
    [filteredRules]
  )

  function formatNilaiRule(rule: AturanFee, prefix = '') {
    if (rule.tipe_nilai === 'percent') {
      return `${prefix}${rule.nominal_fee}%`
    }
    return `${prefix}${formatRupiah(rule.nominal_fee)}`
  }

  function handleSaved(saved: AturanFee, isEdit: boolean) {
    setRules((prev) => {
      let next = isEdit ? prev.map((r) => (r.id === saved.id ? saved : r)) : [...prev, saved]
      if (saved.kategori === 'harga' && saved.is_default) {
        next = next.map((r) =>
          r.id_batch === saved.id_batch &&
          r.kategori === 'harga' &&
          r.nama_skema !== saved.nama_skema
            ? { ...r, is_default: false }
            : r
        )
      }
      return next
    })
    mutate('aturan_fee')
  }

  async function handleSetDefaultSkema(skemaName: string) {
    await supabase
      .from('aturan_fee')
      .update({ is_default: false })
      .eq('id_batch', selectedBatch)
      .eq('kategori', 'harga')

    await supabase
      .from('aturan_fee')
      .update({ is_default: true })
      .eq('id_batch', selectedBatch)
      .eq('kategori', 'harga')
      .eq('nama_skema', skemaName)

    setRules((prev) =>
      prev.map((r) =>
        r.id_batch === selectedBatch && r.kategori === 'harga'
          ? { ...r, is_default: (r.nama_skema?.trim() || 'Default') === skemaName }
          : r
      )
    )
    mutate('aturan_fee')
  }

  async function handleConfirmDelete() {
    if (!deletingRule) return
    setIsDeleting(true)
    try {
      const { error } = await supabase
        .from('aturan_fee')
        .delete()
        .eq('id', deletingRule.id)

      if (!error) {
        setRules((prev) => prev.filter((r) => r.id !== deletingRule.id))
        mutate('aturan_fee')
      }
    } finally {
      setIsDeleting(false)
      setDeletingRule(null)
    }
  }

  function renderActionButtons(rule: AturanFee) {
    return (
      <div className="flex items-center gap-1 shrink-0">
        <button
          type="button"
          onClick={() => {
            setEditingRule(rule)
            setFormOpen(true)
          }}
          aria-label={`Edit ${rule.label}`}
          className="w-7 h-7 rounded-full bg-[#FAF5EB] text-[#4ECDC4] flex items-center justify-center cursor-pointer"
        >
          <Icon icon="solar:pen-bold" width={14} height={14} />
        </button>
        <button
          type="button"
          onClick={() => setDeletingRule(rule)}
          aria-label={`Hapus ${rule.label}`}
          className="w-7 h-7 rounded-full bg-[#FAF5EB] text-[#FF6B6B] flex items-center justify-center cursor-pointer"
        >
          <Icon icon="solar:trash-bin-trash-bold" width={14} height={14} />
        </button>
      </div>
    )
  }

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
            Master Biaya &amp; Promo
          </p>
          <h1 className="font-black text-3xl tracking-[-0.02em] text-[#2D3436]">
            Fee &amp; Diskon
          </h1>
        </div>

        <div className="flex items-center gap-3 flex-wrap">
          <select
            value={selectedBatch}
            onChange={(e) => setSelectedBatch(e.target.value)}
            aria-label="Pilih batch untuk aturan fee"
            className="w-48 sm:w-60 min-w-0 h-11 px-4 rounded-full bg-white border border-[#EBDCC7] text-sm font-bold text-[#2D3436] truncate shadow-xs"
          >
            {batchList.map((b) => (
              <option key={b.id} value={b.id}>
                {b.nama_batch}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={() => {
              setEditingRule(null)
              setFormOpen(true)
            }}
            className="h-11 px-5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white font-bold text-[13px] flex items-center gap-2 shadow-sm transition-all cursor-pointer shrink-0"
          >
            <Icon icon="solar:add-circle-bold" width={20} height={20} />
            <span>Tambah</span>
          </button>
        </div>
      </div>

      {/* GRID HORIZONTAL 4 KOLOM DI DESKTOP */}
      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-5 items-start">
        {/* Kolom 1: Skema Fee Rentang Harga */}
        <section className="space-y-3">
          <h2 className="font-black text-base text-[#2D3436] px-1">
            1. Skema Rentang Harga
          </h2>
          {skemaGroups.length === 0 ? (
            <div className="bg-white rounded-[1.75rem] p-5 text-center border border-[#EBDCC7]/50">
              <p className="text-xs font-bold text-[#636E72]">Belum ada aturan harga.</p>
            </div>
          ) : (
            <div className="space-y-3">
              {skemaGroups.map(([skemaName, group]) => (
                <div
                  key={skemaName}
                  className="bg-white rounded-[1.75rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 overflow-hidden"
                >
                  <div className="px-4 py-3 bg-[#FAF5EB]/70 border-b border-[#EBDCC7]/50 flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 min-w-0">
                      <h3 className="font-black text-xs text-[#2D3436] truncate">
                        {skemaName}
                      </h3>
                      {group.isDefault && (
                        <span className="text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#4ECDC4] text-white shrink-0">
                          Default
                        </span>
                      )}
                    </div>
                    {!group.isDefault && (
                      <button
                        type="button"
                        onClick={() => handleSetDefaultSkema(skemaName)}
                        className="text-[10px] font-bold text-[#4ECDC4] hover:underline shrink-0 cursor-pointer"
                      >
                        Set Default
                      </button>
                    )}
                  </div>

                  <div className="divide-y divide-[#FAF5EB]">
                    {group.items.map((rule) => (
                      <div
                        key={rule.id}
                        className="px-4 py-2.5 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <p className="font-black text-xs text-[#2D3436] truncate">{rule.label}</p>
                          <p className="text-[10px] font-bold text-[#636E72]">
                            {formatRupiah(rule.min_harga)} &ndash;{' '}
                            {rule.max_harga !== null ? formatRupiah(rule.max_harga) : 'up'}
                          </p>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <span className="font-black text-xs text-[#FF6B6B]">
                            {formatNilaiRule(rule)}
                          </span>
                          {renderActionButtons(rule)}
                        </div>
                      </div>
                    ))}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Kolom 2: Extra Fee per Tipe Barang (Otomatis) */}
        <section className="space-y-3">
          <h2 className="font-black text-base text-[#2D3436] px-1">
            2. Extra Fee Tipe (Auto)
          </h2>
          {extraTipeRules.length === 0 ? (
            <div className="bg-white rounded-[1.75rem] p-5 text-center border border-[#EBDCC7]/50">
              <p className="text-xs font-bold text-[#636E72]">Belum ada extra fee tipe.</p>
            </div>
          ) : (
            <div className="bg-white rounded-[1.75rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 divide-y divide-[#FAF5EB] overflow-hidden">
              {extraTipeRules.map((rule) => (
                <div
                  key={rule.id}
                  className="px-4 py-3 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <span className="inline-block text-[9px] font-black uppercase px-2 py-0.5 rounded-full bg-[#FFE66D] text-[#2D3436] mb-1">
                      {rule.tipe_barang}
                    </span>
                    <p className="font-black text-xs text-[#2D3436] truncate">{rule.label}</p>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-black text-xs text-[#4ECDC4]">
                      {formatNilaiRule(rule, '+')}
                    </span>
                    {renderActionButtons(rule)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Kolom 3: Extra Fee Kondisional (Manual) */}
        <section className="space-y-3">
          <h2 className="font-black text-base text-[#2D3436] px-1">
            3. Extra Fee Manual
          </h2>
          {extraManualRules.length === 0 ? (
            <div className="bg-white rounded-[1.75rem] p-5 text-center border border-[#EBDCC7]/50">
              <p className="text-xs font-bold text-[#636E72]">
                Belum ada extra fee manual (Flash Sale, Risky, dll).
              </p>
            </div>
          ) : (
            <div className="bg-white rounded-[1.75rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 divide-y divide-[#FAF5EB] overflow-hidden">
              {extraManualRules.map((rule) => (
                <div
                  key={rule.id}
                  className="px-4 py-3 flex items-center justify-between gap-2"
                >
                  <p className="font-black text-xs text-[#2D3436] min-w-0 truncate">
                    {rule.label}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-black text-xs text-[#4ECDC4]">
                      {formatNilaiRule(rule, '+')}
                    </span>
                    {renderActionButtons(rule)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        {/* Kolom 4: Aturan Diskon */}
        <section className="space-y-3">
          <h2 className="font-black text-base text-[#2D3436] px-1">
            4. Aturan Diskon
          </h2>
          {diskonRules.length === 0 ? (
            <div className="bg-white rounded-[1.75rem] p-5 text-center border border-[#EBDCC7]/50">
              <p className="text-xs font-bold text-[#636E72]">Belum ada aturan diskon.</p>
            </div>
          ) : (
            <div className="bg-white rounded-[1.75rem] shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/50 divide-y divide-[#FAF5EB] overflow-hidden">
              {diskonRules.map((rule) => (
                <div
                  key={rule.id}
                  className="px-4 py-3 flex items-center justify-between gap-2"
                >
                  <p className="font-black text-xs text-[#2D3436] min-w-0 truncate">
                    {rule.label}
                  </p>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <span className="font-black text-xs text-[#FF6B6B]">
                      {formatNilaiRule(rule, '-')}
                    </span>
                    {renderActionButtons(rule)}
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      <FeeFormModal
        isOpen={formOpen}
        initialData={editingRule}
        defaultBatchId={selectedBatch}
        batchList={batchList}
        existingSkemaNames={existingSkemaNames}
        onClose={() => setFormOpen(false)}
        onSaved={handleSaved}
      />

      <ConfirmModal
        isOpen={Boolean(deletingRule)}
        title="Hapus Aturan?"
        message={`Aturan "${deletingRule?.label ?? ''}" akan dihapus.`}
        isLoading={isDeleting}
        onConfirm={handleConfirmDelete}
        onCancel={() => setDeletingRule(null)}
      />
    </div>
  )
}