import * as XLSX from 'xlsx'
import type { StatusJastip } from '@/types/database'

export interface ParsedRow {
  rowNum: number
  data: Record<string, string>
}

export interface BulkRowError {
  rowNum: number
  preview: string
  reason: string
}

export function isAnonymousName(name?: string | null): boolean {
  return Boolean(name && /^anonymous\b/i.test(name.trim()))
}

export function isMissingWa(noWa?: string | null): boolean {
  const cleaned = (noWa ?? '').trim()
  return !cleaned || cleaned === '-'
}

export function normalizeBulkWa(raw?: string | null): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed || trimmed === '-') return '-'
  const digits = trimmed.replace(/\D/g, '')
  if (!digits) return '-'
  if (digits.startsWith('0')) return `62${digits.slice(1)}`
  return digits
}

export function parseNumericCell(raw?: string): number | null {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return null
  const digits = trimmed.replace(/[^\d.-]/g, '')
  if (!digits) return null
  const num = Number(digits)
  return Number.isFinite(num) ? Math.round(num) : null
}

export function parseBooleanCell(raw?: string): boolean {
  const val = (raw ?? '').trim().toLowerCase()
  return val === 'true' || val === '1' || val === 'ya' || val === 'yes'
}

export function normalizeStatusJastip(raw?: string): StatusJastip {
  const val = (raw ?? '').trim().toLowerCase().replace(/\s+/g, '_')
  if (val === 'order_konfirmasi' || val === 'order' || val === 'dalam_konfirmasi') {
    return 'order_konfirmasi'
  }
  if (val === 'dapat_barang' || val === 'dapat' || val === 'terkonfirmasi') {
    return 'dapat_barang'
  }
  if (val === 'kosong_batal' || val === 'kosong' || val === 'batal') {
    return 'kosong_batal'
  }
  return 'tercatat'
}

export function parseOrderTimeCell(raw?: string): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return new Date().toISOString()

  if (/^\d+(\.\d+)?$/.test(trimmed)) {
    const serial = Number(trimmed)
    if (serial > 20000) {
      const utcDays = Math.floor(serial - 25569)
      const frac = serial - Math.floor(serial)
      const ms = utcDays * 86400 * 1000 + Math.round(frac * 86400 * 1000)
      return new Date(ms).toISOString()
    }
  }

  const parsed = new Date(trimmed)
  if (!Number.isNaN(parsed.getTime())) {
    return parsed.toISOString()
  }
  return new Date().toISOString()
}

export async function parseSpreadsheetFile(file: File): Promise<ParsedRow[]> {
  const buffer = await file.arrayBuffer()
  const workbook = XLSX.read(buffer, { type: 'array' })
  const firstSheetName = workbook.SheetNames[0]
  if (!firstSheetName) return []

  const sheet = workbook.Sheets[firstSheetName]
  const rawMatrix = XLSX.utils.sheet_to_json<unknown[]>(sheet, {
    header: 1,
    defval: '',
    raw: false,
  })

  if (rawMatrix.length < 2) return []

  const headers = (rawMatrix[0] as unknown[]).map((h) =>
    String(h ?? '')
      .trim()
      .toLowerCase()
      .replace(/\s+/g, '_')
  )

  const rows: ParsedRow[] = []
  for (let i = 1; i < rawMatrix.length; i++) {
    const line = rawMatrix[i] as unknown[]
    const hasContent = line.some((cell) => String(cell ?? '').trim() !== '')
    if (!hasContent) continue

    const record: Record<string, string> = {}
    headers.forEach((key, colIdx) => {
      if (key) {
        record[key] = String(line[colIdx] ?? '').trim()
      }
    })
    rows.push({ rowNum: i + 1, data: record })
  }

  return rows
}

export function downloadProdukTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['brand', 'nama_barang', 'tipe_barang', 'harga_dasar', 'nett', 'nett_fee', 'nama_varian', 'harga_varian', 'deskripsi', 'nama_batch'],
    ['Uniqlo', 'AIRism Oversized T-Shirt', 'Reguler', 249000, 'FALSE', 0, 'Size M - Hitam', 249000, 'Kaos katun adem', 'IMBEX 2026'],
    ['Bugaboo', 'Butterfly Stroller Cabin', 'Bulky Besar', 7500000, 'TRUE', 150000, 'Forest Green', 7500000, 'Harga nett include fee dasar', 'IMBEX 2026'],
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Produk')
  XLSX.writeFile(wb, 'Template_Bulk_Upload_Produk_v2.xlsx')
}

export function downloadPesananTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['nama_customer', 'no_wa', 'alamat', 'brand', 'nama_barang', 'tipe_barang', 'varian', 'qty', 'harga_satuan', 'diskon', 'nett', 'nett_fee', 'status_jastip', 'catatan', 'order_time', 'nama_batch'],
    ['Mama Kinara', '081234567890', 'Jl. Kemang Raya No. 10', 'Uniqlo', 'AIRism Oversized T-Shirt', 'Reguler', 'Size M - Hitam', 2, 249000, 20000, 'FALSE', 0, 'tercatat', 'Diskon 20rb/item', '2026-11-30 09:30', 'IMBEX 2026'],
    ['Bunda Rafi', '6285611223344', 'Jatiasih, Bekasi', 'Bugaboo', 'Butterfly Stroller Cabin', 'Bulky Besar', 'Forest Green', 1, 7500000, 0, 'TRUE', 150000, 'order_konfirmasi', 'Menunggu konfirmasi brand', '2026-11-30 10:15', 'IMBEX 2026'],
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Pesanan')
  XLSX.writeFile(wb, 'Template_Bulk_Upload_Pesanan_v2.xlsx')
}