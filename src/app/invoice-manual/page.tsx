'use client'

import { useMemo, useState } from 'react'
import { Icon } from '@iconify/react'
import { formatRupiah } from '@/lib/utils'

interface ManualRow {
  id: string
  barang: string
  varian: string
  qty: number
  harga: number
  fee: number
}

type StatusBayar = 'belum_lunas' | 'dp' | 'lunas'

const QRIS_IMAGE_PATH = '/images/payment/qris.png'
const ADMIN_WA_DISPLAY = '0858-7770-7080'

const BANK_ACCOUNTS = [
  { bank: 'BCA', norek: '3010294907', atasNama: 'Khoirunnisa Aulia' },
  { bank: 'BRI', norek: '020601023299537', atasNama: 'Khoirunnisa Aulia' },
] as const

function generateDefaultInvoiceNo(): string {
  const now = new Date()
  const ym = `${now.getFullYear()}${String(now.getMonth() + 1).padStart(2, '0')}`
  const rand = Math.floor(1000 + Math.random() * 9000)
  return `INV-${ym}-${rand}`
}

function parseNumber(raw: string): number {
  const cleaned = raw.replace(/[^\d-]/g, '')
  const parsed = parseInt(cleaned, 10)
  return Number.isNaN(parsed) ? 0 : Math.max(0, parsed)
}

function createEmptyRow(): ManualRow {
  return {
    id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    barang: '',
    varian: '',
    qty: 1,
    harga: 0,
    fee: 0,
  }
}

export default function InvoiceManualPage() {
  // Info Invoice & Customer (terpisah dari tabel)
  const [nomorInvoice, setNomorInvoice] = useState(generateDefaultInvoiceNo)
  const [batch, setBatch] = useState('')
  const [jatuhTempo, setJatuhTempo] = useState('')
  const [namaCustomer, setNamaCustomer] = useState('')
  const [noWa, setNoWa] = useState('')
  const [alamat, setAlamat] = useState('')

  // Pengiriman, Diskon & Pembayaran
  const [kurir, setKurir] = useState('')
  const [ongkir, setOngkir] = useState('0')
  const [resi, setResi] = useState('')
  const [diskon, setDiskon] = useState('0')
  const [catatanDiskon, setCatatanDiskon] = useState('')
  const [statusBayar, setStatusBayar] = useState<StatusBayar>('belum_lunas')
  const [nominalDp, setNominalDp] = useState('0')

  // Mode Fee & QRIS fallback
  const [feePerItem, setFeePerItem] = useState(true)
  const [qrisError, setQrisError] = useState(false)

  // Data Tabel Spreadsheet
  const [rows, setRows] = useState<ManualRow[]>([createEmptyRow()])
  const [pasteNotice, setPasteNotice] = useState<string | null>(null)

  function updateRow(id: string, field: keyof ManualRow, value: string | number) {
    setRows((prev) =>
      prev.map((row) => (row.id === id ? { ...row, [field]: value } : row))
    )
  }

  function addRow() {
    setRows((prev) => [...prev, createEmptyRow()])
  }

  function removeRow(id: string) {
    setRows((prev) => (prev.length > 1 ? prev.filter((r) => r.id !== id) : [createEmptyRow()]))
  }

  function clearRows() {
    setRows([createEmptyRow()])
    setPasteNotice(null)
  }

  // Handler Paste langsung dari Google Sheets / Excel (Tab-separated)
  function handleSpreadsheetPaste(e: React.ClipboardEvent<HTMLTableElement>) {
    const text = e.clipboardData.getData('text/plain')
    if (!text) return

    if (!text.includes('\t') && !text.includes('\n')) return

    e.preventDefault()

    const lines = text
      .split(/\r?\n/)
      .map((line) => line.trimEnd())
      .filter((line) => line.trim().length > 0)

    if (lines.length === 0) return

    const parsedRows: ManualRow[] = []

    for (const line of lines) {
      const cols = line.split('\t').map((c) => c.trim())
      const firstLower = (cols[0] ?? '').toLowerCase()
      if (
        (firstLower === 'barang' || firstLower === 'nama barang' || firstLower === 'produk') &&
        parsedRows.length === 0
      ) {
        continue
      }

      parsedRows.push({
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
        barang: cols[0] ?? '',
        varian: cols[1] ?? '',
        qty: parseNumber(cols[2] ?? '1') || 1,
        harga: parseNumber(cols[3] ?? '0'),
        fee: parseNumber(cols[4] ?? '0'),
      })
    }

    if (parsedRows.length > 0) {
      setRows((prev) => {
        const hasExistingData = prev.some((r) => r.barang.trim() !== '' || r.harga > 0)
        return hasExistingData ? [...prev, ...parsedRows] : parsedRows
      })
      setPasteNotice(`${parsedRows.length} baris berhasil ditempel dari spreadsheet.`)
      setTimeout(() => setPasteNotice(null), 3500)
    }
  }

  const validItems = useMemo(
    () => rows.filter((r) => r.barang.trim() !== '' || r.harga > 0 || r.fee > 0),
    [rows]
  )

  const summary = useMemo(() => {
    const subtotal = validItems.reduce((sum, item) => {
      const totalFeeItem = feePerItem ? item.fee * item.qty : item.fee
      return sum + item.harga * item.qty + totalFeeItem
    }, 0)

    const diskonNum = parseNumber(diskon)
    const ongkirNum = parseNumber(ongkir)
    const dpNum = parseNumber(nominalDp)
    const totalTagihan = Math.max(0, subtotal - diskonNum + ongkirNum)
    const sisaBayar = statusBayar === 'lunas' ? 0 : Math.max(0, totalTagihan - dpNum)

    return { subtotal, diskonNum, ongkirNum, dpNum, totalTagihan, sisaBayar }
  }, [validItems, feePerItem, diskon, ongkir, nominalDp, statusBayar])

  function handleResetAll() {
    setNomorInvoice(generateDefaultInvoiceNo())
    setBatch('')
    setJatuhTempo('')
    setNamaCustomer('')
    setNoWa('')
    setAlamat('')
    setKurir('')
    setOngkir('0')
    setResi('')
    setDiskon('0')
    setCatatanDiskon('')
    setStatusBayar('belum_lunas')
    setNominalDp('0')
    setRows([createEmptyRow()])
    setPasteNotice(null)
  }

    function handleExportPdf() {
    const prevTitle = document.title
    const cleanName = (namaCustomer.trim() || 'Customer').replace(/[\\/:*?"<>|]/g, '')
    const cleanInv = (nomorInvoice.trim() || 'INVOICE').replace(/[\\/:*?"<>|]/g, '')

    document.title = `${cleanName} - ${cleanInv}`

    const restoreTitle = () => {
      document.title = prevTitle
      window.removeEventListener('afterprint', restoreTitle)
    }
    window.addEventListener('afterprint', restoreTitle)

    window.print()
  }

  return (
    <div className="min-h-dvh bg-[#FAF5EB] print:bg-white px-4 sm:px-6 lg:px-8 py-6 print:p-0">
      <div className="max-w-[1550px] mx-auto space-y-5 print:max-w-none print:space-y-0">
        {/* Top Bar (Disembunyikan saat Print/PDF) */}
        <header className="print:hidden flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-white rounded-[2rem] px-6 py-4 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/60">
          <div>
            <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#4ECDC4]">
              Standalone Tool • Tanpa Database
            </p>
            <h1 className="font-black text-2xl text-[#2D3436]">
              Pembuat Invoice Manual
            </h1>
          </div>

          <div className="flex items-center gap-2 flex-wrap">
            <button
              type="button"
              onClick={handleResetAll}
              className="h-10 px-4 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] text-[#636E72] font-bold text-xs flex items-center gap-1.5 cursor-pointer"
            >
              <Icon icon="solar:refresh-bold" width={16} height={16} />
              Reset Form
            </button>
            <button
              type="button"
              onClick={handleExportPdf}
              className="h-10 px-5 rounded-full bg-[#FF6B6B] hover:bg-[#ff5252] active:scale-95 text-white font-bold text-xs flex items-center gap-1.5 shadow-sm transition-all cursor-pointer"
            >
              <Icon icon="solar:printer-bold" width={17} height={17} />
              Export PDF / Cetak
            </button>
          </div>
        </header>

        {/* Layout 2 Kolom di Desktop: Kiri = Editor & Spreadsheet, Kanan = Live Preview Invoice */}
        <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start print:block">
          {/* KOLOM KIRI: Form & Tabel Spreadsheet (Disembunyikan saat Print) */}
          <div className="print:hidden xl:col-span-6 space-y-5">
            {/* 1. Info Customer & Batch */}
            <section className="bg-white rounded-[2rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/60 space-y-3.5">
              <h2 className="font-black text-base text-[#2D3436] flex items-center gap-2">
                <Icon icon="solar:user-id-bold" width={20} height={20} className="text-[#4ECDC4]" />
                1. Info Customer &amp; Invoice
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    No. Invoice
                  </label>
                  <input
                    type="text"
                    value={nomorInvoice}
                    onChange={(e) => setNomorInvoice(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Batch / Event
                  </label>
                  <input
                    type="text"
                    value={batch}
                    onChange={(e) => setBatch(e.target.value)}
                    placeholder="Cth: IMBEX Des 2026"
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Jatuh Tempo
                  </label>
                  <input
                    type="date"
                    value={jatuhTempo}
                    onChange={(e) => setJatuhTempo(e.target.value)}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Nama Customer
                  </label>
                  <input
                    type="text"
                    value={namaCustomer}
                    onChange={(e) => setNamaCustomer(e.target.value)}
                    placeholder="Nama pemesan..."
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    No. WhatsApp
                  </label>
                  <input
                    type="text"
                    value={noWa}
                    onChange={(e) => setNoWa(e.target.value)}
                    placeholder="08..."
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
              </div>

              <div className="space-y-1">
                <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                  Alamat Pengiriman (Opsional)
                </label>
                <textarea
                  rows={2}
                  value={alamat}
                  onChange={(e) => setAlamat(e.target.value)}
                  placeholder="Alamat lengkap customer..."
                  className="w-full p-3 rounded-2xl bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436] resize-none"
                />
              </div>
            </section>

            {/* 2. Kotak Tabel Spreadsheet Pesanan */}
            <section className="bg-white rounded-[2rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/60 space-y-3">
              <div className="flex items-center justify-between gap-2 flex-wrap">
                <div>
                  <h2 className="font-black text-base text-[#2D3436] flex items-center gap-2">
                    <Icon icon="solar:table-bold" width={20} height={20} className="text-[#FF6B6B]" />
                    2. Tabel Pesanan (Paste dari Spreadsheet)
                  </h2>
                  <p className="text-[11px] font-bold text-[#636E72] mt-0.5">
                    Urutan kolom paste: <span className="text-[#2D3436]">Barang | Varian | Qty | Harga | Fee</span>. Klik sel mana saja lalu tekan <kbd className="px-1.5 py-0.5 rounded bg-[#FAF5EB] border border-[#EBDCC7]">Ctrl+V</kbd>.
                  </p>
                </div>

                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setFeePerItem((prev) => !prev)}
                    className="h-8 px-3 rounded-full bg-[#FAF5EB] border border-[#EBDCC7] text-[11px] font-bold text-[#2D3436] cursor-pointer"
                    title="Ubah cara hitung kolom Fee"
                  >
                    Fee: {feePerItem ? 'Per Item (× Qty)' : 'Sudah Total'}
                  </button>
                  <button
                    type="button"
                    onClick={clearRows}
                    className="h-8 px-3 rounded-full bg-[#FF6B6B]/10 text-[#FF6B6B] text-[11px] font-bold cursor-pointer"
                  >
                    Kosongkan
                  </button>
                </div>
              </div>

              {pasteNotice && (
                <div className="bg-[#4ECDC4]/15 border border-[#4ECDC4]/40 text-[#2D3436] rounded-xl px-3.5 py-2 text-xs font-bold flex items-center gap-2">
                  <Icon icon="solar:check-circle-bold" width={16} height={16} className="text-[#4ECDC4]" />
                  {pasteNotice}
                </div>
              )}

              <div className="overflow-x-auto rounded-2xl border border-[#EBDCC7]">
                <table
                  onPaste={handleSpreadsheetPaste}
                  className="w-full text-left border-collapse"
                >
                  <thead>
                    <tr className="bg-[#FAF5EB] border-b border-[#EBDCC7] text-[10px] font-black uppercase tracking-[0.08em] text-[#636E72]">
                      <th className="py-2.5 px-2.5 min-w-[150px]">Barang</th>
                      <th className="py-2.5 px-2 min-w-[90px]">Varian</th>
                      <th className="py-2.5 px-2 w-16 text-center">Qty</th>
                      <th className="py-2.5 px-2 min-w-[95px] text-right">Harga</th>
                      <th className="py-2.5 px-2 min-w-[85px] text-right">
                        {feePerItem ? 'Fee/Item' : 'Fee Total'}
                      </th>
                      <th className="py-2.5 px-1.5 w-9" />
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FAF5EB] text-xs font-bold">
                    {rows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#FAF5EB]/40">
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.barang}
                            onChange={(e) => updateRow(row.id, 'barang', e.target.value)}
                            placeholder="Nama barang..."
                            className="w-full h-8 px-2 rounded-lg bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#4ECDC4] text-[#2D3436]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            value={row.varian}
                            onChange={(e) => updateRow(row.id, 'varian', e.target.value)}
                            placeholder="-"
                            className="w-full h-8 px-2 rounded-lg bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#4ECDC4] text-[#636E72]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="number"
                            min={1}
                            value={row.qty}
                            onChange={(e) =>
                              updateRow(row.id, 'qty', Math.max(1, parseInt(e.target.value, 10) || 1))
                            }
                            className="w-full h-8 px-1.5 rounded-lg bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#4ECDC4] text-center text-[#2D3436]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.harga || ''}
                            onChange={(e) => updateRow(row.id, 'harga', parseNumber(e.target.value))}
                            placeholder="0"
                            className="w-full h-8 px-2 rounded-lg bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#4ECDC4] text-right text-[#2D3436]"
                          />
                        </td>
                        <td className="p-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            value={row.fee || ''}
                            onChange={(e) => updateRow(row.id, 'fee', parseNumber(e.target.value))}
                            placeholder="0"
                            className="w-full h-8 px-2 rounded-lg bg-transparent focus:bg-white focus:outline-none focus:ring-1 focus:ring-[#4ECDC4] text-right text-[#4ECDC4]"
                          />
                        </td>
                        <td className="p-1 text-center">
                          <button
                            type="button"
                            onClick={() => removeRow(row.id)}
                            aria-label="Hapus baris"
                            className="w-7 h-7 rounded-full text-[#636E72] hover:text-[#FF6B6B] hover:bg-[#FF6B6B]/10 flex items-center justify-center cursor-pointer"
                          >
                            <Icon icon="solar:trash-bin-trash-bold" width={14} height={14} />
                          </button>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <button
                type="button"
                onClick={addRow}
                className="w-full h-9 rounded-full bg-[#FAF5EB] hover:bg-[#F0E6D6] border border-[#EBDCC7] text-xs font-bold text-[#2D3436] flex items-center justify-center gap-1.5 cursor-pointer"
              >
                <Icon icon="solar:add-circle-bold" width={16} height={16} className="text-[#4ECDC4]" />
                Tambah Baris Barang
              </button>
            </section>

            {/* 3. Diskon, Ongkir & Pembayaran */}
            <section className="bg-white rounded-[2rem] p-5 shadow-[0_8px_30px_rgb(0,0,0,0.05)] border border-[#EBDCC7]/60 space-y-3.5">
              <h2 className="font-black text-base text-[#2D3436] flex items-center gap-2">
                <Icon icon="solar:delivery-bold" width={20} height={20} className="text-[#4ECDC4]" />
                3. Diskon, Pengiriman &amp; Pembayaran
              </h2>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#FF6B6B] pl-2">
                    Diskon Invoice (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={diskon}
                    onChange={(e) => setDiskon(e.target.value.replace(/\D/g, ''))}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FF6B6B]/5 border border-[#FF6B6B]/30 text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Catatan Diskon (Opsional)
                  </label>
                  <input
                    type="text"
                    value={catatanDiskon}
                    onChange={(e) => setCatatanDiskon(e.target.value)}
                    placeholder="Cth: Diskon pembulatan"
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Kurir / Pengiriman
                  </label>
                  <input
                    type="text"
                    value={kurir}
                    onChange={(e) => setKurir(e.target.value)}
                    placeholder="J&T, JNE, Paxel..."
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Ongkir (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={ongkir}
                    onChange={(e) => setOngkir(e.target.value.replace(/\D/g, ''))}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    No. Resi (Opsional)
                  </label>
                  <input
                    type="text"
                    value={resi}
                    onChange={(e) => setResi(e.target.value)}
                    placeholder="No. resi..."
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#636E72] pl-2">
                    Status Pembayaran
                  </label>
                  <select
                    value={statusBayar}
                    onChange={(e) => setStatusBayar(e.target.value as StatusBayar)}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  >
                    <option value="belum_lunas">Belum Lunas</option>
                    <option value="dp">DP Masuk</option>
                    <option value="lunas">Lunas</option>
                  </select>
                </div>
                <div className="space-y-1">
                  <label className="text-[10px] font-black uppercase text-[#4ECDC4] pl-2">
                    Nominal DP Masuk (Rp)
                  </label>
                  <input
                    type="text"
                    inputMode="numeric"
                    value={nominalDp}
                    onChange={(e) => setNominalDp(e.target.value.replace(/\D/g, ''))}
                    className="w-full h-10 px-3.5 rounded-full bg-[#FAF5EB]/70 border border-[#EBDCC7] text-xs font-bold text-[#2D3436]"
                  />
                </div>
              </div>
            </section>
          </div>

          {/* KOLOM KANAN: Live Preview Invoice (Area yang dicetak ke PDF) */}
          <div className="xl:col-span-6 xl:sticky xl:top-6 print:static">
            <article className="bg-white rounded-[2rem] p-6 sm:p-8 shadow-[0_12px_40px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/60 space-y-6 print:rounded-none print:shadow-none print:border-none print:p-4 print:bg-white">
              {/* Header Invoice */}
              <div className="flex items-start justify-between gap-4 pb-4 border-b border-[#EBDCC7]">
                <div>
                  <h2 className="font-black text-2xl text-[#FF6B6B]">Jastip by Jejun</h2>
                  <p className="text-xs font-bold text-[#636E72] mt-1">
                    No. Invoice:{' '}
                    <span className="text-[#2D3436]">{nomorInvoice || '-'}</span>
                  </p>
                  {batch && (
                    <p className="text-xs font-bold text-[#636E72]">
                      Event / Batch: <span className="text-[#2D3436]">{batch}</span>
                    </p>
                  )}
                  {jatuhTempo && (
                    <p className="text-xs font-bold text-[#636E72]">
                      Jatuh Tempo: <span className="text-[#2D3436]">{jatuhTempo}</span>
                    </p>
                  )}
                </div>

                <span
                  className={`px-3.5 py-1.5 rounded-full text-[11px] font-black uppercase tracking-wider shrink-0 ${
                    statusBayar === 'lunas'
                      ? 'bg-[#4ECDC4] text-white'
                      : statusBayar === 'dp'
                        ? 'bg-[#FFE66D] text-[#2D3436]'
                        : 'bg-[#FF6B6B] text-white'
                  }`}
                >
                  {statusBayar === 'lunas'
                    ? 'LUNAS'
                    : statusBayar === 'dp'
                      ? 'DP MASUK'
                      : 'BELUM LUNAS'}
                </span>
              </div>

              {/* Info Customer & Pengiriman */}
              <div className="grid grid-cols-1 sm:grid-cols-2 print:grid-cols-2 gap-3 text-xs font-bold">
                <div className="bg-[#FAF5EB]/80 rounded-2xl p-4 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                    Kepada Customer
                  </p>
                  <p className="font-black text-sm text-[#2D3436]">
                    {namaCustomer || 'Nama Customer'}
                  </p>
                  {noWa && <p className="text-[#4ECDC4]">{noWa}</p>}
                  {alamat && <p className="text-[#636E72] leading-relaxed">{alamat}</p>}
                </div>

                <div className="bg-[#FAF5EB]/80 rounded-2xl p-4 space-y-1">
                  <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
                    Pengiriman
                  </p>
                  <p className="font-black text-sm text-[#2D3436]">
                    {kurir || 'Kurir belum diisi'}
                  </p>
                  {resi && <p className="text-[#4ECDC4]">Resi: {resi}</p>}
                </div>
              </div>

              {/* Tabel Item */}
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="border-b-2 border-[#EBDCC7] text-[10px] font-black uppercase tracking-[0.08em] text-[#636E72]">
                      <th className="py-2.5 pr-2">Barang</th>
                      <th className="py-2.5 px-2 text-center">Qty</th>
                      <th className="py-2.5 px-2 text-right">Harga</th>
                      <th className="py-2.5 px-2 text-right">Fee</th>
                      <th className="py-2.5 pl-2 text-right">Subtotal</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#FAF5EB] text-xs font-bold text-[#2D3436]">
                    {validItems.length === 0 ? (
                      <tr>
                        <td colSpan={5} className="py-6 text-center text-[#636E72]">
                          Belum ada item. Paste data pesanan di tabel sebelah kiri.
                        </td>
                      </tr>
                    ) : (
                      validItems.map((item) => {
                        const feeTampil = feePerItem ? item.fee * item.qty : item.fee
                        const subtotal = item.harga * item.qty + feeTampil
                        return (
                          <tr key={item.id}>
                            <td className="py-3 pr-2">
                              <p className="font-black leading-snug">{item.barang || '-'}</p>
                              {item.varian && (
                                <p className="text-[11px] text-[#636E72]">{item.varian}</p>
                              )}
                            </td>
                            <td className="py-3 px-2 text-center">{item.qty}</td>
                            <td className="py-3 px-2 text-right whitespace-nowrap">
                              {formatRupiah(item.harga)}
                            </td>
                            <td className="py-3 px-2 text-right whitespace-nowrap text-[#4ECDC4]">
                              {feeTampil > 0 ? formatRupiah(feeTampil) : '-'}
                            </td>
                            <td className="py-3 pl-2 text-right whitespace-nowrap font-black">
                              {formatRupiah(subtotal)}
                            </td>
                          </tr>
                        )
                      })
                    )}
                  </tbody>
                </table>
              </div>

              {/* Ringkasan Total */}
              <div className="border-t-2 border-[#EBDCC7] pt-4 space-y-2 text-xs font-bold text-[#636E72]">
                <div className="flex justify-between">
                  <span>Subtotal</span>
                  <span className="text-[#2D3436]">{formatRupiah(summary.subtotal)}</span>
                </div>

                {summary.diskonNum > 0 && (
                  <div className="flex justify-between text-[#FF6B6B]">
                    <span>
                      Diskon{catatanDiskon ? ` (${catatanDiskon})` : ''}
                    </span>
                    <span>- {formatRupiah(summary.diskonNum)}</span>
                  </div>
                )}

                <div className="flex justify-between">
                  <span>Ongkir ({kurir || 'Kurir'})</span>
                  <span className="text-[#2D3436]">{formatRupiah(summary.ongkirNum)}</span>
                </div>

                <div className="flex justify-between items-center pt-2.5 border-t border-[#EBDCC7] text-base font-black text-[#2D3436]">
                  <span>Total Tagihan</span>
                  <span>{formatRupiah(summary.totalTagihan)}</span>
                </div>

                {summary.dpNum > 0 && (
                  <div className="flex justify-between text-[#4ECDC4]">
                    <span>DP Masuk</span>
                    <span>- {formatRupiah(summary.dpNum)}</span>
                  </div>
                )}

                <div className="flex justify-between items-center pt-1 text-lg font-black text-[#FF6B6B]">
                  <span>Sisa Bayar</span>
                  <span>{formatRupiah(summary.sisaBayar)}</span>
                </div>
              </div>

              {/* Informasi Pembayaran: Rekening & QRIS (Ikut tercetak di PDF) */}
              <div className="border-t-2 border-dashed border-[#EBDCC7] pt-5 break-inside-avoid">
                <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#4ECDC4] mb-3">
                  Informasi Pembayaran
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-12 print:grid-cols-12 gap-4 items-center">
                  {/* Kiri: Daftar Rekening & WA Konfirmasi */}
                  <div className="sm:col-span-7 print:col-span-7 space-y-2.5">
                    {BANK_ACCOUNTS.map((acc) => (
                      <div
                        key={acc.bank}
                        className="bg-[#FAF5EB]/80 rounded-2xl px-4 py-2.5 border border-[#EBDCC7]/70"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-black uppercase tracking-wider px-2 py-0.5 rounded-full bg-white border border-[#EBDCC7] text-[#2D3436]">
                            Bank {acc.bank}
                          </span>
                          <span className="text-[11px] font-bold text-[#636E72]">
                            a.n. {acc.atasNama}
                          </span>
                        </div>
                        <p className="font-black text-base text-[#2D3436] tracking-wide mt-1">
                          {acc.norek}
                        </p>
                      </div>
                    ))}

                    <p className="text-[11px] font-bold text-[#636E72] px-1 pt-0.5">
                      Konfirmasi bukti transfer ke WA Admin:{' '}
                      <span className="font-black text-[#2D3436]">{ADMIN_WA_DISPLAY}</span>
                    </p>
                  </div>

                  {/* Kanan: QRIS */}
                  <div className="sm:col-span-5 print:col-span-5 bg-[#FAF5EB]/80 rounded-2xl p-3 border border-[#EBDCC7]/70 flex flex-col items-center text-center">
                    <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72] mb-2">
                      Scan QRIS
                    </p>
                    {!qrisError ? (
                      <div className="bg-white p-2 rounded-xl border border-[#EBDCC7] w-36">
                        <img
                          src={QRIS_IMAGE_PATH}
                          alt="QRIS Pembayaran Jastip by Jejun"
                          onError={() => setQrisError(true)}
                          className="w-full h-auto rounded-lg object-contain"
                        />
                      </div>
                    ) : (
                      <div className="w-full py-4 px-2 rounded-xl bg-white border border-dashed border-[#EBDCC7] text-[10px] font-bold text-[#636E72]">
                        QRIS belum tersedia
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </article>
          </div>
        </div>
      </div>
    </div>
  )
}