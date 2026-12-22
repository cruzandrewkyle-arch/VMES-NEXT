import Link from 'next/link'
import { redirect } from 'next/navigation'
import { createClient } from '@/lib/supabase/server'
import ConfirmDeleteButton from '../_components/ConfirmDeleteButton'
import ReservationQrCode from '../_components/ReservationQrCode'
import { hideOrderFromHistory } from './actions'
import '@/styles/dashboard.css'

const ACTIVE_STATUSES = ['pending', 'preparing', 'ready']
const STATUS_LABELS = {
  pending: 'Awaiting confirmation',
  preparing: 'Preparing',
  ready: 'Ready',
  collected: 'Received',
  cancelled: 'Cancelled',
}
const PAYMENT_LABELS = {
  cash_on_delivery: 'Cash on delivery',
  cash_on_pickup: 'Cash on pickup',
  gcash: 'GCash / Maya',
}
const ORDER_PROGRESS_STEPS = [
  { status: 'pending', label: 'Placed' },
  { status: 'preparing', label: 'Preparing' },
  { status: 'ready', label: 'Ready' },
  { status: 'collected', label: 'Received' },
]

function formatOrderDate(value) {
  const date = new Date(value)
  return Number.isNaN(date.getTime())
    ? 'Date unavailable'
    : date.toLocaleString('en-PH', {
        timeZone: 'Asia/Manila',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
}

function formatSchedule(date, time) {
  const value = new Date(`${date}T${time}+08:00`)
  return Number.isNaN(value.getTime())
    ? 'Schedule unavailable'
    : value.toLocaleString('en-PH', {
        timeZone: 'Asia/Manila',
        dateStyle: 'medium',
        timeStyle: 'short',
      })
}

function OrderProgress({ status }) {
  if (status === 'cancelled') {
    return <p className="order-progress-cancelled">Tracking stopped because this reservation was cancelled.</p>
  }

  const currentStep = ORDER_PROGRESS_STEPS.findIndex((step) => step.status === status)
  if (currentStep < 0) return null

  return (
    <ol className="order-progress" aria-label={`Order progress: ${STATUS_LABELS[status] ?? status}`}>
      {ORDER_PROGRESS_STEPS.map((step, index) => {
        const complete = index < currentStep
        const current = index === currentStep
        const className = complete ? 'active' : current ? 'current' : ''
        return (
          <li className={className} aria-current={current ? 'step' : undefined} key={step.status}>
            <span aria-hidden="true">{complete ? '✓' : index + 1}</span>
            <small>{step.label}</small>
          </li>
        )
      })}
    </ol>
  )
}

export default async function OrdersPage({ searchParams }) {
  const params = await searchParams
  const supabase = await createClient()
  const { data: { user }, error: authError } = await supabase.auth.getUser()
  if (authError && authError.name !== 'AuthSessionMissingError') throw authError
  if (!user) redirect('/login')

  const [historyResult, activeResult] = await Promise.all([
    supabase
      .from('reservations')
      .select('id, order_group_id, reference_code, store, pickup_date, pickup_time, status, total_amount, customer_name, customer_email, fulfillment_type, delivery_location, delivery_floor, delivery_room, delivery_instructions, payment_method, created_at')
      .eq('user_id', user.id)
      .is('customer_hidden_at', null)
      .order('created_at', { ascending: false })
      .limit(100),
    supabase
      .from('reservations')
      .select('id')
      .eq('user_id', user.id)
      .in('status', ACTIVE_STATUSES)
      .limit(1)
      .maybeSingle(),
  ])
  if (historyResult.error) throw historyResult.error
  if (activeResult.error) throw activeResult.error

  const reservations = historyResult.data ?? []
  const reservationIds = reservations.map((reservation) => reservation.id)
  const itemsResult = reservationIds.length
    ? await supabase
        .from('reservation_items')
        .select('id, reservation_id, item_name, quantity')
        .in('reservation_id', reservationIds)
        .order('id')
    : { data: [], error: null }
  if (itemsResult.error) throw itemsResult.error

  const itemsByReservation = new Map()
  for (const item of itemsResult.data ?? []) {
    const items = itemsByReservation.get(item.reservation_id) ?? []
    items.push(item)
    itemsByReservation.set(item.reservation_id, items)
  }

  const groupedOrders = new Map()
  for (const reservation of reservations) {
    const groupId = reservation.order_group_id ?? `reservation-${reservation.id}`
    const group = groupedOrders.get(groupId) ?? { id: groupId, reservations: [] }
    group.reservations.push(reservation)
    groupedOrders.set(groupId, group)
  }
  const orders = [...groupedOrders.values()]

  return (
    <main className="customer-orders-page">
      <header className="checkout-header">
        <Link href="/" className="checkout-back">&larr; Back to menu</Link>
        <span>VMES <small>Canteen Reservation System</small></span>
      </header>
      <div className="customer-orders-wrap">
        <p className="checkout-kicker">ORDER HISTORY</p>
        <h1>My orders</h1>
        <p className="checkout-intro">Track your current order and review previous reservations.</p>
        {params?.notice === 'order-hidden' && <p className="customer-order-notice" role="status">Order removed from your history.</p>}
        {params?.notice === 'order-not-removable' && <p className="customer-order-notice error" role="alert">Only completed or cancelled orders can be removed.</p>}
        {params?.notice === 'order-hide-failed' && <p className="customer-order-notice error" role="alert">The order could not be removed. Refresh and try again.</p>}

        {activeResult.data && (
          <div className="customer-order-alert" role="status">
            <strong>You already have an active order.</strong>
            <span>You can place another order after the canteen marks this one Received, or if it is cancelled.</span>
          </div>
        )}

        {orders.length ? (
          <div className="customer-order-list">
            {orders.map((order) => {
              const rows = order.reservations
              const isActive = rows.some((reservation) => ACTIVE_STATUSES.includes(reservation.status))
              const canHide = rows.every((reservation) => ['collected', 'cancelled'].includes(reservation.status))
              const orderTotal = rows.reduce((total, reservation) => total + Number(reservation.total_amount), 0)
              return (
                <article className="customer-order-card" key={order.id}>
                  <header className="customer-order-heading">
                    <div>
                      <p>Placed {formatOrderDate(rows[0].created_at)}</p>
                      <strong>₱{orderTotal.toFixed(2)}</strong>
                    </div>
                    <span className={`customer-order-badge${isActive ? ' active' : ''}`}>
                      {isActive ? 'In progress' : rows.every((reservation) => reservation.status === 'cancelled') ? 'Cancelled' : 'Complete'}
                    </span>
                  </header>
                  <div className="customer-order-references">
                    {rows.map((reservation) => (
                      <span key={reservation.id}>{reservation.reference_code} · {reservation.store}</span>
                    ))}
                  </div>
                  {rows[0].order_group_id && (
                    <ReservationQrCode orderGroupId={rows[0].order_group_id} />
                  )}

                  {rows.map((reservation) => (
                    <section className="customer-order-reservation" key={reservation.id}>
                      <div className="customer-order-store">
                        <strong>{reservation.store}</strong>
                        <span className={`customer-order-status status-${reservation.status}`}>
                          {STATUS_LABELS[reservation.status] ?? reservation.status}
                        </span>
                      </div>
                      <OrderProgress status={reservation.status} />
                      <p className="customer-order-schedule">
                        {reservation.fulfillment_type === 'delivery' ? 'Delivery' : 'Pickup'} · {formatSchedule(reservation.pickup_date, reservation.pickup_time)}
                      </p>
                      {reservation.fulfillment_type === 'delivery' && (
                        <p className="customer-order-location">
                          {[reservation.delivery_location, reservation.delivery_floor, reservation.delivery_room, reservation.delivery_instructions]
                            .filter(Boolean)
                            .join(' · ')}
                        </p>
                      )}
                      <ul className="customer-order-items">
                        {(itemsByReservation.get(reservation.id) ?? []).map((item) => (
                          <li key={item.id}><span>{item.item_name} × {item.quantity}</span></li>
                        ))}
                      </ul>
                      <p className="customer-order-payment">
                        {PAYMENT_LABELS[reservation.payment_method] ?? 'Payment method unavailable'}
                        <strong>₱{Number(reservation.total_amount).toFixed(2)}</strong>
                      </p>
                    </section>
                  ))}
                  {canHide && (
                    <form action={hideOrderFromHistory} className="customer-order-delete-form">
                      <input type="hidden" name="order_group_id" value={order.id} />
                      <ConfirmDeleteButton
                        className="customer-order-delete"
                        confirmation="Remove this completed order from your history? It will remain available to canteen staff."
                      >
                        Remove from history
                      </ConfirmDeleteButton>
                    </form>
                  )}
                </article>
              )
            })}
          </div>
        ) : (
          <section className="checkout-empty customer-orders-empty">
            <h2>No orders yet</h2>
            <p>Your current and past orders will appear here.</p>
          </section>
        )}
        {!activeResult.data && (
          <Link className="checkout-primary customer-orders-cta" href="/">Order a meal</Link>
        )}
      </div>
    </main>
  )
}
