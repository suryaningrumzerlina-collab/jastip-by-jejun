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

export function normalizeStatusJastip(raw?: string): StatusJastip {
  const val = (raw ?? '').trim().toLowerCase().replace(/\s+/g, '_')
  if (val === 'dapat_barang' || val === 'dapat') return 'dapat_barang'
  if (val === 'terkonfirmasi' || val === 'konfirmasi') return 'terkonfirmasi'
  if (val === 'kosong_batal' || val === 'kosong' || val === 'batal') return 'kosong_batal'
  return 'tercatat'
}

export function parseOrderTimeCell(raw?: string): string {
  const trimmed = (raw ?? '').trim()
  if (!trimmed) return new Date().toISOString()

  // Handle Excel serial date number (misal: 46356.39583)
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
    ['brand', 'nama_barang', 'tipe_barang', 'harga_dasar', 'nama_varian', 'harga_varian', 'deskripsi', 'nama_batch'],
    ['Uniqlo', 'AIRism Oversized T-Shirt', 'Reguler', 249000, 'Size M - Hitam', 249000, 'Kaos katun adem', 'IMBEX 2026'],
    ['Uniqlo', 'AIRism Oversized T-Shirt', 'Reguler', 249000, 'Size L - Putih', 249000, 'Kaos katun adem', 'IMBEX 2026'],
    ['Philips Avent', 'Electric Breast Pump', 'Electronic', 1850000, '', '', 'Pompa ASI elektrik', 'IMBEX 2026'],
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Produk')
  XLSX.writeFile(wb, 'Template_Bulk_Upload_Produk_Jastip_by_Jejun.xlsx')
}

export function downloadPesananTemplate() {
  const ws = XLSX.utils.aoa_to_sheet([
    ['nama_jastiper', 'no_wa', 'alamat', 'brand', 'nama_barang', 'tipe_barang', 'varian', 'qty', 'harga_satuan', 'status_jastip', 'catatan', 'order_time', 'nama_batch'],
    ['Mama Kinara', '081234567890', 'Jl. Kemang Raya No. 10', 'Uniqlo', 'AIRism Oversized T-Shirt', 'Reguler', 'Size M - Hitam', 2, 249000, 'tercatat', 'Kalau habis ganti navy', '2026-11-30 09:30', 'IMBEX 2026'],
    ['', '', 'Depok', 'Philips Avent', 'Electric Breast Pump', 'Electronic', '', 1, 1850000, 'dapat_barang', 'Contoh tanpa nama & WA', '2026-11-30 10:15', 'IMBEX 2026'],
  ])
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Data_Pesanan')
  XLSX.writeFile(wb, 'Template_Bulk_Upload_Pesanan_Jastip_by_Jejun.xlsx')
}