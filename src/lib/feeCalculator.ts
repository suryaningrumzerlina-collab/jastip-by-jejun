import type { AturanFee, Pesanan } from '@/types/database'

export const DEFAULT_TIPE_BARANG = [
  'Reguler',
  'Electronic',
  'Bulky Matras',
  'Bulky Besar',
] as const

export interface FeeCalculationInput {
  hargaSatuan: number
  diskonSatuan?: number
  tipeBarang?: string | null
  idBatch?: string | null
  namaSkema?: string | null
  nett?: boolean
  nettFee?: number
  selectedManualExtraIds?: string[]
  aturanList: AturanFee[]
}

export interface FeeBreakdown {
  hargaSetelahDiskon: number
  baseFee: number
  extraTipeFee: number
  extraManualFee: number
  totalExtraFee: number
  /** Total keuntungan fee admin per item (termasuk nett_fee jika nett=true) */
  totalFeeAdminSatuan: number
  /** Harga per item yang ditagihkan ke customer di invoice */
  hargaTagihanSatuan: number
}

export function getSkemaListForBatch(
  idBatch: string | null | undefined,
  aturanList: AturanFee[]
): { nama: string; isDefault: boolean }[] {
  if (!idBatch) return [{ nama: 'Default', isDefault: true }]

  const map = new Map<string, boolean>()
  for (const r of aturanList) {
    if (r.id_batch === idBatch && r.kategori === 'harga') {
      const nama = r.nama_skema?.trim() || 'Default'
      const prev = map.get(nama) ?? false
      map.set(nama, prev || r.is_default)
    }
  }

  if (map.size === 0) return [{ nama: 'Default', isDefault: true }]

  return Array.from(map.entries())
    .map(([nama, isDefault]) => ({ nama, isDefault }))
    .sort((a, b) => Number(b.isDefault) - Number(a.isDefault) || a.nama.localeCompare(b.nama, 'id'))
}

export function getDefaultSkemaName(
  idBatch: string | null | undefined,
  aturanList: AturanFee[]
): string {
  const list = getSkemaListForBatch(idBatch, aturanList)
  return list.find((s) => s.isDefault)?.nama ?? list[0]?.nama ?? 'Default'
}

export function hitungNominalRule(rule: AturanFee, baseAmount: number): number {
  if (rule.tipe_nilai === 'percent') {
    return Math.round((baseAmount * rule.nominal_fee) / 100)
  }
  return rule.nominal_fee
}

export function hitungFeeLengkap(input: FeeCalculationInput): FeeBreakdown {
  const {
    hargaSatuan,
    diskonSatuan = 0,
    tipeBarang,
    idBatch,
    namaSkema,
    nett = false,
    nettFee = 0,
    selectedManualExtraIds = [],
    aturanList,
  } = input

  const hargaSetelahDiskon = Math.max(0, hargaSatuan - Math.max(0, diskonSatuan))

  if (!idBatch) {
    const baseFee = nett ? nettFee : 0
    return {
      hargaSetelahDiskon,
      baseFee,
      extraTipeFee: 0,
      extraManualFee: 0,
      totalExtraFee: 0,
      totalFeeAdminSatuan: baseFee,
      hargaTagihanSatuan: nett ? hargaSetelahDiskon : hargaSetelahDiskon + baseFee,
    }
  }

  const batchRules = aturanList.filter((r) => r.id_batch === idBatch)

  // 1. Base Fee (jika nett=true gunakan nettFee; jika false gunakan skema rentang harga)
  let baseFee = 0
  if (nett) {
    baseFee = Math.max(0, nettFee)
  } else {
    const targetSkema = (namaSkema?.trim() || getDefaultSkemaName(idBatch, aturanList)).toLowerCase()
    const priceRules = batchRules
      .filter(
        (r) =>
          r.kategori === 'harga' &&
          (r.nama_skema?.trim() || 'Default').toLowerCase() === targetSkema
      )
      .sort((a, b) => a.min_harga - b.min_harga)

    for (const rule of priceRules) {
      if (rule.max_harga === null || hargaSetelahDiskon <= rule.max_harga) {
        baseFee = hitungNominalRule(rule, hargaSetelahDiskon)
        break
      }
    }
  }

  // 2. Extra Fee Otomatis per Tipe Barang (tetap berlaku walau nett=true)
  let extraTipeFee = 0
  const normalizedTipe = (tipeBarang ?? '').trim().toLowerCase()
  if (normalizedTipe && normalizedTipe !== 'reguler') {
    const matchedExtra = batchRules.find(
      (r) =>
        r.kategori === 'extra_tipe' &&
        (r.tipe_barang ?? '').trim().toLowerCase() === normalizedTipe
    )
    if (matchedExtra) {
      extraTipeFee = hitungNominalRule(matchedExtra, hargaSetelahDiskon)
    }
  }

  // 3. Extra Fee Manual (Flash Sale, Risky, Bundling, dll.)
  let extraManualFee = 0
  if (selectedManualExtraIds.length > 0) {
    for (const rule of batchRules) {
      if (rule.kategori === 'extra_manual' && selectedManualExtraIds.includes(rule.id)) {
        extraManualFee += hitungNominalRule(rule, hargaSetelahDiskon)
      }
    }
  }

  const totalExtraFee = extraTipeFee + extraManualFee
  const totalFeeAdminSatuan = baseFee + totalExtraFee

  // Jika nett=true, baseFee (nett_fee) sudah include di harga barang -> yang ditambah ke tagihan hanya totalExtraFee
  const hargaTagihanSatuan = nett
    ? hargaSetelahDiskon + totalExtraFee
    : hargaSetelahDiskon + totalFeeAdminSatuan

  return {
    hargaSetelahDiskon,
    baseFee,
    extraTipeFee,
    extraManualFee,
    totalExtraFee,
    totalFeeAdminSatuan,
    hargaTagihanSatuan,
  }
}

/** Hitung harga satuan & subtotal yang ditagihkan di Invoice untuk 1 baris pesanan */
export function hitungHargaTagihanPesanan(
  p: Pick<Pesanan, 'qty' | 'harga_satuan' | 'fee_satuan' | 'nett' | 'extra_fee_satuan' | 'diskon_satuan'>
): { satuanTagihan: number; subtotalTagihan: number } {
  const hargaNetto = Math.max(0, p.harga_satuan - (p.diskon_satuan ?? 0))
  const satuanTagihan = p.nett
    ? hargaNetto + (p.extra_fee_satuan ?? 0)
    : hargaNetto + (p.fee_satuan ?? 0)
  return {
    satuanTagihan,
    subtotalTagihan: satuanTagihan * p.qty,
  }
}
