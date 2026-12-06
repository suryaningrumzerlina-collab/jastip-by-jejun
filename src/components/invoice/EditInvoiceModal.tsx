'use client'

import { useEffect, useId, useRef, useState } from 'react'
import { Icon } from '@iconify/react'
import { mutate } from 'swr'
import { createClient } from '@/lib/supabase/client'
import { formatRupiah } from '@/lib/utils'
import type {
  InvoiceWithRelations,
  StatusPembayaran,
  StatusPengiriman,
} from '@/types/database'

interface EditInvoiceModalProps {
  invoice: InvoiceWithRelations | null
  onClose: () => void
  onUpdated: (updated: InvoiceWithRelations) => void
}

export function EditInvoiceModal({
  invoice,
  onClose,
  onUpdated,
}: EditInvoiceModalProps) {
  const supabase = createClient()
  const dialogRef = useRef<HTMLDialogElement>(null)

  const diskonId = useId()
  const catatanDiskonId = useId()
  const jasaId = useId()
  const ongkirId = useId()
  const resiId = useId()
  const statusKirimId = useId()
  const jatuhTempoId = useId()
  const statusBayarId = useId()
  const dpId = useId()

  const [diskonInvoice, setDiskonInvoice] = useState('0')
  const [catatanDiskon, setCatatanDiskon] = useState('')
  const [jasaPengiriman, setJasaPengiriman] = useState('')
  const [ongkir, setOngkir] = useState('0')
  const [resi, setResi] = useState('')
  const [statusPengiriman, setStatusPengiriman] = useState<StatusPengiriman>('pengemasan')
  const [jatuhTempo, setJatuhTempo] = useState('')
  const [statusPembayaran, setStatusPembayaran] = useState<StatusPembayaran>('belum_lunas')
  const [nominalDp, setNominalDp] = useState('0')

  const [isSaving, setIsSaving] = useState(false)
  const [errorMsg, setErrorMsg] = useState<string | null>(null)

  useEffect(() => {
    if (invoice) {
      setDiskonInvoice(String(invoice.diskon_invoice ?? 0))
      setCatatanDiskon(invoice.catatan_diskon ?? '')
      setJasaPengiriman(invoice.jasa_pengiriman ?? '')
      setOngkir(String(invoice.ongkir ?? 0))
      setResi(invoice.resi ?? '')
      setStatusPengiriman(invoice.status_pengiriman ?? 'pengemasan')
      setJatuhTempo(invoice.jatuh_tempo ?? '')
      setStatusPembayaran(invoice.status_pembayaran ?? 'belum_lunas')
      setNominalDp(String(invoice.nominal_dp ?? 0))
      setErrorMsg(null)
    }
  }, [invoice])

  useEffect(() => {
    const dialog = dialogRef.current
    if (!dialog) return
    if (invoice && !dialog.open) {
      dialog.showModal()
    } else if (!invoice && dialog.open) {
      dialog.close()
    }
  }, [invoice])

  if (!invoice) return null

  const parsedDiskon = parseInt(diskonInvoice.replace(/\D/g, ''), 10) || 0
  const parsedOngkir = parseInt(ongkir.replace(/\D/g, ''), 10) || 0
  const parsedDp =
    statusPembayaran === 'dp' ? parseInt(nominalDp.replace(/\D/g, ''), 10) || 0 : 0

  const grandTotal = Math.max(0, invoice.harga_bundle - parsedDiskon) + parsedOngkir
  const sisaBayar =
    statusPembayaran === 'lunas' ? 0 : Math.max(0, grandTotal - parsedDp)

  async function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    if (!invoice) return
    setErrorMsg(null)
    setIsSaving(true)

    try {
      const { data, error } = await supabase
        .from('invoice_pengiriman')
        .update({
          diskon_invoice: parsedDiskon,
          catatan_diskon: catatanDiskon.trim() || null,
          jasa_pengiriman: jasaPengiriman.trim() || null,
          ongkir: parsedOngkir,
          resi: resi.trim() || null,
          status_pengiriman: statusPengiriman,
          jatuh_tempo: jatuhTempo || null,
          status_pembayaran: statusPembayaran,
          nominal_dp: parsedDp,
        })
        .eq('id', invoice.id)
        .select(`
          *,
          pemesan:id_pemesan ( id, nama_jastiper, no_wa, alamat )
        `)
        .single()

      if (error) throw error

      mutate('invoices')
      onUpdated(data as unknown as InvoiceWithRelations)
      onClose()
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Gagal memperbarui invoice.')
    } finally {
      setIsSaving(false)
    }
  }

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
      className="m-auto w-[calc(100%-2rem)] max-w-lg max-h-[90dvh] overflow-y-auto rounded-[2rem] bg-white p-6 shadow-[0_20px_40px_rgb(0,0,0,0.15)] border border-[#EBDCC7] backdrop:bg-[#2D3436]/40 backdrop:backdrop-blur-xs"
    >
      <div className="flex items-center justify-between mb-5">
        <div>
          <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
            {invoice.nomor_invoice}
          </p>
          <h2 className="font-black text-xl text-[#2D3436]">
            Edit Invoice &mdash; {invoice.pemesan?.nama_jastiper ?? 'Customer'}
          </h2>
        </div>
        <button
          type="button"
          onClick={onClose}
          disabled={isSaving}
          aria-label="Tutup modal"
          className="w-9 h-9 rounded-full bg-[#FAF5EB] text-[#636E72] hover:text-[#FF6B6B] flex items-center justify-center cursor-pointer shrink-0"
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

        {/* Diskon Tambahan Manual Invoice */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor={diskonId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#FF6B6B] pl-2"
            >
              Diskon Manual (Rp)
            </label>
            <input
              id={diskonId}
              type="text"
              inputMode="numeric"
              value={diskonInvoice}
              onChange={(e) => setDiskonInvoice(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              className="w-full h-11 px-4 rounded-full bg-[#FF6B6B]/5 border border-[#FF6B6B]/30 text-sm font-bold text-[#2D3436]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={catatanDiskonId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Ket. Diskon (Opsional)
            </label>
            <input
              id={catatanDiskonId}
              type="text"
              value={catatanDiskon}
              onChange={(e) => setCatatanDiskon(e.target.value)}
              placeholder="Cth: Diskon pembulatan"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>
        </div>

        {/* Jasa Pengiriman & Ongkir */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor={jasaId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Jasa Pengiriman
            </label>
            <input
              id={jasaId}
              type="text"
              value={jasaPengiriman}
              onChange={(e) => setJasaPengiriman(e.target.value)}
              placeholder="Cth: JNE Reg / Paxel"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={ongkirId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Ongkir (Rp)
            </label>
            <input
              id={ongkirId}
              type="text"
              inputMode="numeric"
              value={ongkir}
              onChange={(e) => setOngkir(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>
        </div>

        {/* Resi & Status Pengiriman */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor={resiId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              No. Resi
            </label>
            <input
              id={resiId}
              type="text"
              value={resi}
              onChange={(e) => setResi(e.target.value)}
              placeholder="Masukkan resi..."
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={statusKirimId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Status Pengiriman
            </label>
            <select
              id={statusKirimId}
              value={statusPengiriman}
              onChange={(e) => setStatusPengiriman(e.target.value as StatusPengiriman)}
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            >
              <option value="pengemasan">Pengemasan</option>
              <option value="dalam_pengiriman">Dalam Pengiriman</option>
              <option value="selesai">Selesai</option>
            </select>
          </div>
        </div>

        {/* Jatuh Tempo & Status Pembayaran */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="space-y-1.5">
            <label
              htmlFor={jatuhTempoId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Jatuh Tempo
            </label>
            <input
              id={jatuhTempoId}
              type="date"
              value={jatuhTempo}
              onChange={(e) => setJatuhTempo(e.target.value)}
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>

          <div className="space-y-1.5">
            <label
              htmlFor={statusBayarId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Status Pembayaran
            </label>
            <select
              id={statusBayarId}
              value={statusPembayaran}
              onChange={(e) => setStatusPembayaran(e.target.value as StatusPembayaran)}
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            >
              <option value="belum_lunas">Belum Lunas</option>
              <option value="dp">DP (Uang Muka)</option>
              <option value="lunas">Lunas</option>
            </select>
          </div>
        </div>

        {statusPembayaran === 'dp' && (
          <div className="space-y-1.5">
            <label
              htmlFor={dpId}
              className="block text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72] pl-2"
            >
              Nominal DP (Rp)
            </label>
            <input
              id={dpId}
              type="text"
              inputMode="numeric"
              value={nominalDp}
              onChange={(e) => setNominalDp(e.target.value.replace(/\D/g, ''))}
              placeholder="0"
              className="w-full h-11 px-4 rounded-full bg-[#FAF5EB]/60 border border-[#EBDCC7] text-sm font-bold text-[#2D3436]"
            />
          </div>
        )}

        {/* Ringkasan Total Live */}
        <div className="bg-[#FAF5EB] rounded-2xl p-4 border border-[#EBDCC7]/70 space-y-1.5">
          <div className="flex justify-between text-xs font-bold text-[#636E72]">
            <span>Subtotal</span>
            <span>{formatRupiah(invoice.harga_bundle)}</span>
          </div>
          {parsedDiskon > 0 && (
            <div className="flex justify-between text-xs font-bold text-[#FF6B6B]">
              <span>Diskon{catatanDiskon ? ` (${catatanDiskon})` : ''}</span>
              <span>- {formatRupiah(parsedDiskon)}</span>
            </div>
          )}
          <div className="flex justify-between text-xs font-bold text-[#636E72]">
            <span>Ongkir</span>
            <span>{formatRupiah(parsedOngkir)}</span>
          </div>
          <div className="flex justify-between items-center pt-1.5 border-t border-[#EBDCC7]">
            <span className="text-xs font-black uppercase tracking-[0.1em] text-[#2D3436]">
              Total Tagihan
            </span>
            <span className="font-black text-base text-[#2D3436]">
              {formatRupiah(grandTotal)}
            </span>
          </div>
          <div className="flex justify-between items-center">
            <span className="text-xs font-black uppercase tracking-[0.1em] text-[#FF6B6B]">
              Sisa Bayar
            </span>
            <span className="font-black text-lg text-[#FF6B6B]">
              {formatRupiah(sisaBayar)}
            </span>
          </div>
        </div>

        <div className="flex gap-3 pt-1">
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
            className="flex-1 h-12 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm cursor-pointer disabled:opacity-50"
          >
            {isSaving ? (
              <>
                <Icon icon="solar:refresh-bold" width={18} height={18} className="animate-spin" />
                Menyimpan...
              </>
            ) : (
              <>
                <Icon icon="solar:diskette-bold" width={18} height={18} />
                Simpan Perubahan
              </>
            )}
          </button>
        </div>
      </form>
    </dialog>
  )
}