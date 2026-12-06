import type { Metadata } from 'next'
import { notFound } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import { formatRupiah } from '@/lib/utils'
import { hitungHargaTagihanPesanan } from '@/lib/feeCalculator'
import { InvoicePrintActions } from '@/components/invoice/InvoicePrintActions'
import type { InvoiceWithRelations, PesananWithRelations } from '@/types/database'

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>
}): Promise<Metadata> {
  const { id } = await params
  const supabase = await createClient()

  const { data } = await supabase
    .from('invoice_pengiriman')
    .select('nomor_invoice, pemesan:id_pemesan ( nama_jastiper )')
    .eq('id', id)
    .maybeSingle()

  if (!data) return { title: 'Invoice — Jastip by Jejun' }

  const pemesan = Array.isArray(data.pemesan) ? data.pemesan[0] : data.pemesan
  const nama = pemesan?.nama_jastiper ?? 'Customer'
  return {
    title: `${data.nomor_invoice} - ${nama}`,
  }
}

export default async function InvoiceDetailPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const { id } = await params
  const supabase = await createClient()

  const { data: invData, error: invError } = await supabase
    .from('invoice_pengiriman')
    .select(`
      *,
      pemesan:id_pemesan ( id, nama_jastiper, no_wa, alamat )
    `)
    .eq('id', id)
    .maybeSingle()

  if (invError || !invData) {
    notFound()
  }

  const { data: itemsData } = await supabase
    .from('pesanan')
    .select(`
      *,
      pemesan:id_pemesan ( id, nama_jastiper, no_wa ),
      produk:id_produk ( id, nama_barang, brand, tipe_barang, nett, nett_fee, extra_fee_ids ),
      batch:id_batch ( id, nama_batch )
    `)
    .eq('id_pengiriman', id)
    .order('order_time', { ascending: true })

  const invoice = invData as unknown as InvoiceWithRelations
  const items = (itemsData ?? []) as unknown as PesananWithRelations[]

  const sisaBayar =
    invoice.status_pembayaran === 'lunas'
      ? 0
      : Math.max(0, invoice.harga_total - invoice.nominal_dp)

  const statusLabel =
    invoice.status_pembayaran === 'lunas'
      ? 'LUNAS'
      : invoice.status_pembayaran === 'dp'
        ? 'DP MASUK'
        : 'BELUM LUNAS'

  const statusColor =
    invoice.status_pembayaran === 'lunas'
      ? 'bg-[#4ECDC4] text-white'
      : invoice.status_pembayaran === 'dp'
        ? 'bg-[#FFE66D] text-[#2D3436]'
        : 'bg-[#FF6B6B] text-white'

  return (
    <div className="space-y-4">
      <InvoicePrintActions invoice={invoice} items={items} />

            <article className="bg-white rounded-[2rem] p-6 sm:p-8 shadow-[0_8px_30px_rgb(0,0,0,0.06)] border border-[#EBDCC7]/60 space-y-6 print:rounded-none print:shadow-none print:border-none print:p-4 print:bg-white">
        {/* Header Invoice */}
        <div className="flex items-start justify-between gap-4 pb-5 border-b border-[#EBDCC7]">
          <div>
            <p className="font-black text-2xl text-[#FF6B6B]">Jastip by Jejun</p>
            <p className="text-xs font-bold text-[#636E72] mt-1">
              No. Invoice: <span className="text-[#2D3436]">{invoice.nomor_invoice}</span>
            </p>
            {invoice.jatuh_tempo && (
              <p className="text-xs font-bold text-[#636E72] mt-0.5">
                Jatuh Tempo: <span className="text-[#2D3436]">{invoice.jatuh_tempo}</span>
              </p>
            )}
          </div>

          <span
            className={`px-3.5 py-1.5 rounded-full text-xs font-black uppercase tracking-wider shrink-0 ${statusColor}`}
          >
            {statusLabel}
          </span>
        </div>

        {/* Info Customer & Pengiriman */}
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs font-bold">
          <div className="bg-[#FAF5EB]/70 rounded-2xl p-4 space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
              Kepada Customer
            </p>
            <p className="text-sm font-black text-[#2D3436]">
              {invoice.pemesan?.nama_jastiper ?? 'Tanpa Nama'}
            </p>
            {invoice.pemesan?.no_wa && invoice.pemesan.no_wa !== '-' && (
              <p className="text-[#4ECDC4]">+{invoice.pemesan.no_wa}</p>
            )}
            {invoice.pemesan?.alamat && (
              <p className="text-[#636E72] leading-relaxed">{invoice.pemesan.alamat}</p>
            )}
          </div>

          <div className="bg-[#FAF5EB]/70 rounded-2xl p-4 space-y-1">
            <p className="text-[10px] font-black uppercase tracking-[0.12em] text-[#636E72]">
              Pengiriman
            </p>
            <p className="text-sm font-black text-[#2D3436]">
              {invoice.jasa_pengiriman || 'Kurir belum diisi'}
            </p>
            {invoice.resi && (
              <p className="text-[#636E72]">
                Resi: <span className="text-[#2D3436]">{invoice.resi}</span>
              </p>
            )}
          </div>
        </div>

        {/* Tabel Item (Harga sudah include fee per item) */}
               {/* Tabel Item: Barang | Qty | Harga | Fee | Subtotal */}
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b-2 border-[#EBDCC7] text-[10px] font-black uppercase tracking-[0.1em] text-[#636E72]">
                <th className="py-2.5 pr-2">Barang</th>
                <th className="py-2.5 px-2 text-center">Qty</th>
                <th className="py-2.5 px-2 text-right">Harga</th>
                <th className="py-2.5 px-2 text-right">Fee</th>
                <th className="py-2.5 pl-2 text-right">Subtotal</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#FAF5EB] text-xs font-bold text-[#2D3436]">
              {items.map((item) => {
                const hargaNetto = Math.max(0, item.harga_satuan - (item.diskon_satuan ?? 0))
                const feeSatuanTampil = item.nett
                  ? (item.extra_fee_satuan ?? 0)
                  : (item.fee_satuan ?? 0)
                const feeTampil = feeSatuanTampil * item.qty
                const { subtotalTagihan } = hitungHargaTagihanPesanan(item)

                return (
                  <tr key={item.id}>
                    <td className="py-3 pr-2">
                      <p className="font-black text-[#2D3436]">
                        {item.produk?.nama_barang ?? 'Produk'}
                      </p>
                      {item.varian_dipilih && (
                        <p className="text-[11px] text-[#636E72]">{item.varian_dipilih}</p>
                      )}
                    </td>
                    <td className="py-3 px-2 text-center">{item.qty}</td>
                    <td className="py-3 px-2 text-right whitespace-nowrap">
                      {formatRupiah(hargaNetto)}
                    </td>
                    <td className="py-3 px-2 text-right whitespace-nowrap text-[#4ECDC4]">
                      {feeTampil > 0 ? formatRupiah(feeTampil) : '-'}
                    </td>
                    <td className="py-3 pl-2 text-right whitespace-nowrap font-black">
                      {formatRupiah(subtotalTagihan)}
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
        </div>


        {/* Ringkasan Biaya (Tanpa Baris Total Fee Terpisah) */}
        <div className="border-t-2 border-[#EBDCC7] pt-4 space-y-2 text-xs font-bold text-[#636E72]">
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
            <span>Ongkir ({invoice.jasa_pengiriman || 'Kurir'})</span>
            <span className="text-[#2D3436]">{formatRupiah(invoice.ongkir)}</span>
          </div>

          <div className="flex justify-between items-center pt-2 border-t border-[#EBDCC7] text-base font-black text-[#2D3436]">
            <span>Total Tagihan</span>
            <span>{formatRupiah(invoice.harga_total)}</span>
          </div>

          {invoice.nominal_dp > 0 && (
            <div className="flex justify-between text-[#4ECDC4]">
              <span>DP Masuk</span>
              <span>- {formatRupiah(invoice.nominal_dp)}</span>
            </div>
          )}

          <div className="flex justify-between items-center pt-1 text-lg font-black text-[#FF6B6B]">
            <span>Sisa Bayar</span>
            <span>{formatRupiah(sisaBayar)}</span>
          </div>
        </div>
      </article>
    </div>
  )
}
