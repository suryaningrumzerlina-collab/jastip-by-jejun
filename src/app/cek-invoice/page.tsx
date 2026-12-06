'use client'

import { useEffect, useState } from 'react'
import { Icon } from '@iconify/react'
import { createClient } from '@/lib/supabase/client'
import { buildWaLink, formatRupiah } from '@/lib/utils'

interface PublicInvoiceItem {
  nama_barang: string
  brand: string | null
  varian: string | null
  qty: number
  harga_netto: number
  fee_tampil: number
  subtotal: number
}

interface PublicInvoiceData {
  nomor_invoice: string
  nama_customer: string
  alamat: string | null
  harga_bundle: number
  diskon_invoice: number
  catatan_diskon: string | null
  jasa_pengiriman: string | null
  ongkir: number
  harga_total: number
  nominal_dp: number
  status_pembayaran: 'belum_lunas' | 'dp' | 'lunas'
  jatuh_tempo: string | null
  resi: string | null
  status_pengiriman: 'pengemasan' | 'dalam_pengiriman' | 'selesai'
  items: PublicInvoiceItem[]
}

const ADMIN_WA = '6285877707080'
const QRIS_IMAGE_PATH = '/images/payment/qris.png'

const BANK_ACCOUNTS = [
  { bank: 'BCA', norek: '3010294907', atasNama: 'Khoirunnisa Aulia' },
  { bank: 'BRI', norek: '020601023299537', atasNama: 'Khoirunnisa Aulia' },
] as const

const KIRIM_STATUS: Record<string, { label: string; color: string }> = {
  pengemasan: { label: 'Sedang Dikemas', color: 'bg-[#FFE66D] text-[#2D3436]' },
  dalam_pengiriman: { label: 'Dalam Pengiriman', color: 'bg-[#4ECDC4] text-white' },
  selesai: { label: 'Selesai / Diterima', color: 'bg-[#2D3436] text-white' },
}

export default function CekInvoicePage() {
  const supabase = createClient()

  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [invoice, setInvoice] = useState<PublicInvoiceData | null>(null)
  const [notFoundMsg, setNotFoundMsg] = useState<string | null>(null)
  const [copiedBank, setCopiedBank] = useState<string | null>(null)
  const [qrisError, setQrisError] = useState(false)

  async function searchInvoice(nomor: string) {
    const clean = nomor.trim()
    if (!clean) return
    setLoading(true)
    setNotFoundMsg(null)
    setInvoice(null)

    try {
      const { data, error } = await supabase.rpc('get_public_invoice', {
        p_nomor_invoice: clean,
      })

      if (error) throw error
      if (!data) {
        setNotFoundMsg(`Invoice "${clean}" tidak ditemukan. Periksa kembali nomor invoice Anda.`)
        return
      }

      setInvoice(data as PublicInvoiceData)
    } catch {
      setNotFoundMsg('Terjadi kendala saat mencari invoice. Silakan coba beberapa saat lagi.')
    } finally {
      setLoading(false)
    }
  }

  useEffect(() => {
    const params = new URLSearchParams(window.location.search)
    const invParam = params.get('inv')
    if (invParam) {
      setQuery(invParam)
      searchInvoice(invParam)
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [])

  function handleSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault()
    searchInvoice(query)
  }

  async function handleCopyNorek(bank: string, norek: string) {
    try {
      await navigator.clipboard.writeText(norek)
      setCopiedBank(bank)
      setTimeout(() => setCopiedBank(null), 2000)
    } catch {
      // Abaikan jika browser memblokir clipboard
    }
  }

  const sisaBayar = invoice
    ? invoice.status_pembayaran === 'lunas'
      ? 0
      : Math.max(0, invoice.harga_total - invoice.nominal_dp)
    : 0

  const waConfirmMessage = invoice
    ? [
        `Halo Admin Jastip by Jejun, saya ingin konfirmasi pembayaran:`,
        ``,
        `No. Invoice: ${invoice.nomor_invoice}`,
        `Nama: ${invoice.nama_customer}`,
        `Nominal Tagihan: ${formatRupiah(sisaBayar > 0 ? sisaBayar : invoice.harga_total)}`,
        ``,
        `Berikut saya lampirkan bukti transfernya ya. Terima kasih!`,
      ].join('\n')
    : ''

  return (
    <div className="min-h-dvh bg-[#FAF5EB] px-4 py-10 sm:py-14">
      <div className="max-w-xl mx-auto space-y-6">
        {/* Header Brand */}
        <header className="text-center space-y-1.5">
          <div className="inline-flex items-center gap-2 bg-white px-4 py-1.5 rounded-full border border-[#EBDCC7] shadow-xs mb-2">
            <Icon icon="solar:star-bold" width={16} height={16} className="text-[#FF6B6B]" />
            <span className="text-xs font-black text-[#2D3436]">Jastip by Jejun</span>
          </div>
          <h1 className="font-black text-3xl text-[#2D3436] tracking-[-0.02em]">
            Cek Tagihan &amp; Resi
          </h1>
          <p className="text-xs font-bold text-[#636E72]">
            Masukkan nomor invoice Anda (contoh: INV-202612-1489)
          </p>
        </header>

        {/* Form Pencarian */}
        <form
          onSubmit={handleSubmit}
          className="bg-white rounded-full p-2 shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7] flex items-center gap-2"
        >
          <Icon
            icon="solar:document-text-bold"
            width={20}
            height={20}
            className="text-[#4ECDC4] ml-3 shrink-0"
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Ketik nomor invoice..."
            className="flex-1 bg-transparent text-sm font-bold text-[#2D3436] placeholder:text-[#636E72]/60 focus:outline-none min-w-0"
          />
          <button
            type="submit"
            disabled={loading || !query.trim()}
            className="h-10 px-5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] text-white font-bold text-xs flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
          >
            {loading ? (
              <Icon icon="solar:refresh-bold" width={16} height={16} className="animate-spin" />
            ) : (
              'Cek'
            )}
          </button>
        </form>

        {/* Pesan Tidak Ditemukan */}
        {notFoundMsg && (
          <div
            role="alert"
            className="bg-white rounded-[2rem] p-6 text-center border border-[#FF6B6B]/30 shadow-xs space-y-2"
          >
            <Icon
              icon="solar:magnifer-bug-bold"
              width={32}
              height={32}
              className="mx-auto text-[#FF6B6B]"
            />
            <p className="text-xs font-bold text-[#636E72]">{notFoundMsg}</p>
          </div>
        )}

        {/* Hasil Invoice */}
        {invoice && (
          <>
            <article className="bg-white rounded-[2rem] p-6 shadow-[0_12px_40px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/60 space-y-5">
              <div className="flex items-start justify-between gap-3 pb-4 border-b border-[#EBDCC7]">
                <div>
                  <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
                    {invoice.nomor_invoice}
                  </p>
                  <h2 className="font-black text-xl text-[#2D3436] mt-0.5">
                    {invoice.nama_customer}
                  </h2>
                  {invoice.jatuh_tempo && (
                    <p className="text-xs font-bold text-[#636E72] mt-0.5">
                      Jatuh Tempo: {invoice.jatuh_tempo}
                    </p>
                  )}
                </div>

                <div className="flex flex-col items-end gap-1.5 shrink-0">
                  <span
                    className={`px-3 py-1 rounded-full text-[10px] font-black uppercase tracking-wider ${
                      invoice.status_pembayaran === 'lunas'
                        ? 'bg-[#4ECDC4] text-white'
                        : invoice.status_pembayaran === 'dp'
                          ? 'bg-[#FFE66D] text-[#2D3436]'
                          : 'bg-[#FF6B6B] text-white'
                    }`}
                  >
                    {invoice.status_pembayaran === 'lunas'
                      ? 'LUNAS'
                      : invoice.status_pembayaran === 'dp'
                        ? 'DP MASUK'
                        : 'BELUM LUNAS'}
                  </span>
                  <span
                    className={`px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      (KIRIM_STATUS[invoice.status_pengiriman] ?? KIRIM_STATUS.pengemasan).color
                    }`}
                  >
                    {(KIRIM_STATUS[invoice.status_pengiriman] ?? KIRIM_STATUS.pengemasan).label}
                  </span>
                </div>
              </div>

              {/* Info Pengiriman & Resi */}
              <div className="bg-[#FAF5EB]/80 rounded-2xl p-4 text-xs font-bold space-y-1">
                <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                  Pengiriman
                </p>
                <p className="text-[#2D3436]">
                  Kurir: {invoice.jasa_pengiriman || 'Belum ditentukan'}
                </p>
                {invoice.resi && (
                  <p className="text-[#4ECDC4]">
                    No. Resi: <span className="select-all">{invoice.resi}</span>
                  </p>
                )}
                {invoice.alamat && (
                  <p className="text-[#636E72] pt-1">{invoice.alamat}</p>
                )}
              </div>

              {/* Tabel Barang */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#EBDCC7] text-[10px] font-black uppercase tracking-[0.08em] text-[#636E72]">
                      <th className="py-2 pr-2">Barang</th>
                      <th className="py-2 px-1.5 text-center">Qty</th>
                      <th className="py-2 px-1.5 text-right">Harga</th>
                      <th className="py-2 px-1.5 text-right">Fee</th>
                      <th className="py-2 pl-1.5 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FAF5EB] text-xs font-bold text-[#2D3436]">
                    {invoice.items.map((item, idx) => (
                      <tr key={idx}>
                        <td className="py-2.5 pr-2">
                          <p className="font-black leading-snug">{item.nama_barang}</p>
                          {item.varian && (
                            <p className="text-[10px] text-[#636E72]">{item.varian}</p>
                          )}
                        </td>
                        <td className="py-2.5 px-1.5 text-center">{item.qty}</td>
                        <td className="py-2.5 px-1.5 text-right whitespace-nowrap">
                          {formatRupiah(item.harga_netto)}
                        </td>
                        <td className="py-2.5 px-1.5 text-right whitespace-nowrap text-[#4ECDC4]">
                          {item.fee_tampil > 0 ? formatRupiah(item.fee_tampil * item.qty) : '-'}
                        </td>
                        <td className="py-2.5 pl-1.5 text-right whitespace-nowrap font-black">
                          {formatRupiah(item.subtotal)}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {/* Ringkasan Total */}
              <div className="border-t-2 border-[#EBDCC7] pt-4 space-y-1.5 text-xs font-bold text-[#636E72]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="text-[#2D3436]">{formatRupiah(invoice.harga_bundle)}</span>
                </div>
                {invoice.diskon_invoice > 0 && (
                  <div className="flex justify-between text-[#FF6B6B]">
                    <span>
                      Diskon{invoice.catatan_diskon ? ` (${invoice.catatan_diskon})` : ''}
                    </span>
                    <span>- {formatRupiah(invoice.diskon_invoice)}</span>
                  </div>
                )}
                <div className="flex justify-between">
                  <span>Ongkir</span>
                  <span className="text-[#2D3436]">{formatRupiah(invoice.ongkir)}</span>
                </div>
                <div className="flex justify-between items-center pt-2 border-t border-[#EBDCC7] text-sm font-black text-[#2D3436]">
                  <span>Total Tagihan</span>
                  <span>{formatRupiah(invoice.harga_total)}</span>
                </div>
                {invoice.nominal_dp > 0 && (
                  <div className="flex justify-between text-[#4ECDC4]">
                    <span>DP Masuk</span>
                    <span>- {formatRupiah(invoice.nominal_dp)}</span>
                  </div>
                )}
                <div className="flex justify-between items-center pt-1 text-base font-black text-[#FF6B6B]">
                  <span>Sisa Bayar</span>
                  <span>{formatRupiah(sisaBayar)}</span>
                </div>
              </div>
            </article>

            {/* Card Pembayaran & Konfirmasi WA */}
            <section className="bg-white rounded-[2rem] p-6 shadow-[0_12px_40px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/60 space-y-5">
              <div className="flex items-center justify-between gap-3 pb-3 border-b border-[#EBDCC7]">
                <div>
                  <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
                    Informasi Pembayaran
                  </p>
                  <h2 className="font-black text-lg text-[#2D3436]">
                    Transfer Bank &amp; QRIS
                  </h2>
                </div>
                <div className="w-10 h-10 rounded-full bg-[#4ECDC4]/15 text-[#4ECDC4] flex items-center justify-center shrink-0">
                  <Icon icon="solar:card-transfer-bold" width={22} height={22} />
                </div>
              </div>

              {/* Daftar Rekening Bank */}
              <div className="space-y-2.5">
                {BANK_ACCOUNTS.map((acc) => {
                  const isCopied = copiedBank === acc.bank
                  return (
                    <div
                      key={acc.bank}
                      className="bg-[#FAF5EB]/80 rounded-2xl p-4 border border-[#EBDCC7]/70 flex items-center justify-between gap-3"
                    >
                      <div className="min-w-0">
                        <span className="inline-block text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436] mb-1">
                          Bank {acc.bank}
                        </span>
                        <p className="font-black text-base text-[#2D3436] tracking-wide select-all">
                          {acc.norek}
                        </p>
                        <p className="text-[11px] font-bold text-[#636E72]">
                          a.n. {acc.atasNama}
                        </p>
                      </div>

                      <button
                        type="button"
                        onClick={() => handleCopyNorek(acc.bank, acc.norek)}
                        className={`h-9 px-3.5 rounded-full font-bold text-xs flex items-center gap-1.5 transition-colors cursor-pointer shrink-0 ${
                          isCopied
                            ? 'bg-[#4ECDC4] text-white'
                            : 'bg-white border border-[#EBDCC7] text-[#2D3436] hover:bg-[#F0E6D6]'
                        }`}
                      >
                        <Icon
                          icon={isCopied ? 'solar:check-circle-bold' : 'solar:copy-bold'}
                          width={15}
                          height={15}
                        />
                        <span>{isCopied ? 'Tersalin' : 'Salin'}</span>
                      </button>
                    </div>
                  )
                })}
              </div>

              {/* Kode QRIS */}
              <div className="bg-[#FAF5EB]/80 rounded-2xl p-4 border border-[#EBDCC7]/70 flex flex-col items-center text-center space-y-3">
                <p className="text-[11px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                  Scan QRIS
                </p>

                {!qrisError ? (
                  <>
                    <div className="bg-white p-3 rounded-2xl border border-[#EBDCC7] shadow-xs max-w-[240px] w-full">
                      <img
                        src={QRIS_IMAGE_PATH}
                        alt="QRIS Pembayaran Jastip by Jejun"
                        onError={() => setQrisError(true)}
                        className="w-full h-auto rounded-xl object-contain"
                      />
                    </div>
                    <a
                      href={QRIS_IMAGE_PATH}
                      download="QRIS-Jastip-by-Jejun.png"
                      className="inline-flex items-center gap-1.5 text-xs font-bold text-[#4ECDC4] hover:underline"
                    >
                      <Icon icon="solar:download-minimalistic-bold" width={16} height={16} />
                      Simpan Gambar QRIS
                    </a>
                  </>
                ) : (
                  <div className="w-full py-6 px-4 rounded-xl bg-white border border-dashed border-[#EBDCC7] text-xs font-bold text-[#636E72]">
                    Gambar QRIS belum tersedia. Silakan transfer melalui rekening BCA / BRI di atas.
                  </div>
                )}
              </div>

              {/* Tombol Konfirmasi Bukti Pembayaran ke WA Admin */}
              <a
                href={buildWaLink(ADMIN_WA, waConfirmMessage)}
                target="_blank"
                rel="noopener noreferrer"
                className="w-full h-12 rounded-full bg-[#4ECDC4] hover:bg-[#3dbdb4] active:scale-[0.99] text-white font-bold text-sm flex items-center justify-center gap-2 shadow-sm transition-all"
              >
                <Icon icon="solar:chat-round-line-bold" width={20} height={20} />
                <span>Konfirmasi Bukti Pembayaran via WA</span>
              </a>
            </section>
          </>
        )}
      </div>
    </div>
  )
}