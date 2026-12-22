import CheckoutComplete from './CheckoutComplete'
import '@/styles/dashboard.css'
import { createClient } from '@/lib/supabase/server'

export default async function CheckoutCompletePage({ searchParams }) {
  const params = await searchParams
  const references = (typeof params.references === 'string' ? params.references : '')
    .split(',')
    .filter((reference) => /^VMES-[A-Z0-9]{6}$/.test(reference))
  const isGcash = params.payment === 'gcash'

  let orders = []
  if (references.length) {
    const supabase = await createClient()
    const { data, error } = await supabase
      .from('reservations')
      .select('reference_code, order_group_id, store, total_amount, reservation_items(item_name, quantity, unit_price, line_total)')
      .in('reference_code', references)
      .order('store')

    if (error) throw error
    orders = (data ?? []).map((order) => ({
      referenceCode: order.reference_code,
      orderGroupId: order.order_group_id,
      store: order.store,
      total: Number(order.total_amount),
      items: (order.reservation_items ?? []).map((item) => ({
        name: item.item_name,
        quantity: item.quantity,
        lineTotal: Number(item.line_total),
      })),
    }))
  }

  return <CheckoutComplete references={references} orders={orders} isGcash={isGcash} />
}
