import { createClient } from '@/lib/supabase/client'
import { hitungHargaTagihanPesanan } from '@/lib/feeCalculator'
import type { Pesanan } from '@/types/database'

export async function syncInvoiceTotals(invoiceId: string | null | undefined) {
  if (!invoiceId) return
  const supabase = createClient()

  const { data: items, error } = await supabase
    .from('pesanan')
    .select('qty, harga_satuan, fee_satuan, fee_total, nett, extra_fee_satuan, diskon_satuan')
    .eq('id_pengiriman', invoiceId)

  if (error || !items) return

  const typedItems = items as Pick<
    Pesanan,
    'qty' | 'harga_satuan' | 'fee_satuan' | 'fee_total' | 'nett' | 'extra_fee_satuan' | 'diskon_satuan'
  >[]

  const hargaBundle = typedItems.reduce(
    (sum, item) => sum + hitungHargaTagihanPesanan(item).subtotalTagihan,
    0
  )
  const totalFee = typedItems.reduce((sum, item) => sum + (item.fee_total ?? 0), 0)

  await supabase
    .from('invoice_pengiriman')
    .update({
      harga_bundle: hargaBundle,
      total_fee: totalFee,
    })
    .eq('id', invoiceId)
}
