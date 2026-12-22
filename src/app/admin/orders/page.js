import { requireAdmin } from '@/lib/admin'
import AdminNotice from '../_components/AdminNotice'
import ReservationStatusButton from '../_components/ReservationStatusButton'
import ConfirmDeleteButton from '../../_components/ConfirmDeleteButton'
import OrderQrScanner from './OrderQrScanner'
import { hideReservationFromAdmin, updateReservationStatus } from '../actions'

const STORES = ['VMES', 'Siomai House', 'Potato Corner', 'Tender Juicy', 'VMES Fried Noodles']
const STATUSES = ['pending', 'preparing', 'ready', 'collected', 'cancelled']
const TRANSITIONS = {
  pending: ['preparing', 'cancelled'],
  preparing: ['ready', 'cancelled'],
  ready: ['collected', 'cancelled'],
  collected: [],
  cancelled: [],
}
const PAGE_SIZE = 20
const ORDER_GROUP_ID_PATTERN = /^[0-9a-f]{8}-(?:[0-9a-f]{4}-){3}[0-9a-f]{12}$/i

function filterText(value) {
  return value.replace(/[,%_()"\\]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 100)
}

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const parsed = new Date(`${value}T00:00:00Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? '' : value
}

function pageHref(filters, page) {
  const params = new URLSearchParams()
  Object.entries({ ...filters, page: String(page) }).forEach(([key, value]) => {
    if (value) params.set(key, value)
  })
  return `/admin/orders?${params.toString()}#orders`
}

function formatPickup(date, time, options) {
  const value = new Date(`${date}T${time}+08:00`)
  return Number.isNaN(value.getTime())
    ? '—'
    : value.toLocaleString('en-US', { ...options, timeZone: 'Asia/Manila' })
}

export default async function AdminOrdersPage({ searchParams }) {
  const { supabase } = await requireAdmin()
  const params = await searchParams
  const store = STORES.includes(params.store) ? params.store : ''
  const status = STATUSES.includes(params.status) ? params.status : ''
  const date = validDate(params.date)
  const search = typeof params.search === 'string' ? params.search.trim().slice(0, 100) : ''
  const filters = { search, store, status, date }
  const pageInput = Number.parseInt(params.page, 10)
  const requestedPage = Number.isSafeInteger(pageInput) && pageInput > 0 ? pageInput : 1

  const countQuery = () => supabase.from('reservations').select('id', { count: 'exact', head: true }).is('admin_hidden_at', null)
  const [totalResult, pendingResult, readyResult, collectedResult] = await Promise.all([
    countQuery(),
    countQuery().eq('status', 'pending'),
    countQuery().eq('status', 'ready'),
    countQuery().eq('status', 'collected'),
  ])
  for (const result of [totalResult, pendingResult, readyResult, collectedResult]) {
    if (result.error) throw result.error
  }

  let reservationQuery = supabase
    .from('reservations')
    .select('id, reference_code, user_id, store, pickup_date, pickup_time, status, total_amount, customer_name, customer_email, fulfillment_type, delivery_location, delivery_floor, delivery_room, delivery_instructions, payment_method, created_at', { count: 'exact' })
    .is('admin_hidden_at', null)
    .order('pickup_date', { ascending: false })
    .order('pickup_time', { ascending: false })
    .order('created_at', { ascending: false })

  if (store) reservationQuery = reservationQuery.eq('store', store)
  if (status) reservationQuery = reservationQuery.eq('status', status)
  if (date) reservationQuery = reservationQuery.eq('pickup_date', date)

  if (search) {
    const term = filterText(search)
    if (term) {
      const { data: matchingProfiles, error: profileError } = await supabase
        .from('profiles')
        .select('id')
        .or(`full_name.ilike.%${term}%,email.ilike.%${term}%`)
      if (profileError) throw profileError

      const profileIds = (matchingProfiles ?? []).map((item) => item.id)
      const searchParts = [
        `reference_code.ilike.%${term}%`,
        `customer_name.ilike.%${term}%`,
        `customer_email.ilike.%${term}%`,
      ]
      if (ORDER_GROUP_ID_PATTERN.test(term)) searchParts.push(`order_group_id.eq.${term}`)
      if (profileIds.length) searchParts.push(`user_id.in.(${profileIds.join(',')})`)
      reservationQuery = reservationQuery.or(searchParts.join(','))
    }
  }

  const { data: reservations, count, error: reservationError } = await reservationQuery
    .range((requestedPage - 1) * PAGE_SIZE, requestedPage * PAGE_SIZE - 1)
  if (reservationError) throw reservationError

  const reservationRows = reservations ?? []
  const pageCount = Math.max(1, Math.ceil((count ?? 0) / PAGE_SIZE))
  const page = Math.min(requestedPage, pageCount)
  let visibleRows = reservationRows
  if (page !== requestedPage) {
    let correctedQuery = supabase
      .from('reservations')
      .select('id, reference_code, user_id, store, pickup_date, pickup_time, status, total_amount, customer_name, customer_email, fulfillment_type, delivery_location, delivery_floor, delivery_room, delivery_instructions, payment_method, created_at')
      .is('admin_hidden_at', null)
      .order('pickup_date', { ascending: false })
      .order('pickup_time', { ascending: false })
      .order('created_at', { ascending: false })
    if (store) correctedQuery = correctedQuery.eq('store', store)
    if (status) correctedQuery = correctedQuery.eq('status', status)
    if (date) correctedQuery = correctedQuery.eq('pickup_date', date)
    if (search) {
      const term = filterText(search)
      if (term) {
        const { data: matchingProfiles, error: profileError } = await supabase
          .from('profiles')
          .select('id')
          .or(`full_name.ilike.%${term}%,email.ilike.%${term}%`)
        if (profileError) throw profileError
        const parts = [
          `reference_code.ilike.%${term}%`,
          `customer_name.ilike.%${term}%`,
          `customer_email.ilike.%${term}%`,
        ]
        if (ORDER_GROUP_ID_PATTERN.test(term)) parts.push(`order_group_id.eq.${term}`)
        if (matchingProfiles?.length) parts.push(`user_id.in.(${matchingProfiles.map((item) => item.id).join(',')})`)
        correctedQuery = correctedQuery.or(parts.join(','))
      }
    }
    const { data, error } = await correctedQuery.range((page - 1) * PAGE_SIZE, page * PAGE_SIZE - 1)
    if (error) throw error
    visibleRows = data ?? []
  }

  const userIds = [...new Set(visibleRows.map((item) => item.user_id).filter(Boolean))]
  const reservationIds = visibleRows.map((item) => item.id)
  const [profilesResult, itemsResult] = await Promise.all([
    userIds.length
      ? supabase.from('profiles').select('id, full_name, email').in('id', userIds)
      : Promise.resolve({ data: [], error: null }),
    reservationIds.length
      ? supabase.from('reservation_items').select('id, reservation_id, item_name, quantity').in('reservation_id', reservationIds).order('id')
      : Promise.resolve({ data: [], error: null }),
  ])
  if (profilesResult.error) throw profilesResult.error
  if (itemsResult.error) throw itemsResult.error

  const profilesById = new Map((profilesResult.data ?? []).map((item) => [item.id, item]))
  const itemsByReservation = new Map()
  for (const item of itemsResult.data ?? []) {
    const list = itemsByReservation.get(item.reservation_id) ?? []
    list.push(item)
    itemsByReservation.set(item.reservation_id, list)
  }

  return (
    <>
      <section className="hero admin-hero" id="overview">
        <div className="container">
          <div className="hero-top">
            <div className="hero-text">
              <p className="greeting">VMES administrator</p>
              <h1>Order management</h1>
              <p className="admin-hero-copy">Update each reservation to Received after handing the order to the customer. Customers can order again once all reservations in their order are received.</p>
            </div>
            <form className="admin-search" action="/admin/orders#orders">
              <label className="sr-only" htmlFor="reservation-search">Search by order QR, reservation reference, customer or email</label>
              <input type="search" id="reservation-search" name="search" defaultValue={search} placeholder="Reference / QR lookup" />
              {store && <input type="hidden" name="store" value={store} />}
              {status && <input type="hidden" name="status" value={status} />}
              {date && <input type="hidden" name="date" value={date} />}
            </form>
          </div>
          <section className="admin-stats" aria-label="Reservation summary">
            <article className="admin-stat"><span className="admin-stat-icon">▤</span><span className="admin-stat-value">{totalResult.count ?? 0}</span><span className="admin-stat-label">Total reservations</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">◷</span><span className="admin-stat-value">{pendingResult.count ?? 0}</span><span className="admin-stat-label">Awaiting preparation</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">✓</span><span className="admin-stat-value">{readyResult.count ?? 0}</span><span className="admin-stat-label">Ready for pickup</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">♧</span><span className="admin-stat-value">{collectedResult.count ?? 0}</span><span className="admin-stat-label">Received</span></article>
          </section>
        </div>
      </section>

      <main className="container admin-content">
        <AdminNotice notice={params.notice} />
        <section className="admin-user-panel orders-panel" id="orders">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-kicker">RESERVATION QUEUE</p>
              <h2>Customer orders</h2>
              <p>Scan a customer QR code or enter its reference in the search box.</p>
              <OrderQrScanner />
            </div>
            <span className="admin-result-count">{count ?? 0} reservations</span>
          </div>

          <form className="admin-filters" action="/admin/orders#orders">
            {search && <input type="hidden" name="search" value={search} />}
            <label>
              <span className="sr-only">Store</span>
              <select name="store" defaultValue={store}>
                <option value="">All stores</option>
                {STORES.map((name) => <option key={name} value={name}>{name}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Status</span>
              <select name="status" defaultValue={status}>
                <option value="">All statuses</option>
                {STATUSES.map((value) => <option key={value} value={value}>{value === 'collected' ? 'Received' : value[0].toUpperCase() + value.slice(1)}</option>)}
              </select>
            </label>
            <label>
              <span className="sr-only">Pickup date</span>
              <input className="orders-date-filter" type="date" name="date" defaultValue={date} />
            </label>
            <button className="admin-filter-button" type="submit">Apply filters</button>
            {(search || store || status || date) && <a className="admin-clear-filters" href="/admin/orders#orders">Clear all</a>}
          </form>

          <div className="admin-table-wrap">
            <table className="admin-user-table orders-table">
              <thead><tr><th>REFERENCE / CUSTOMER</th><th>STORE</th><th>PICKUP / DELIVERY</th><th>ITEMS</th><th>TOTAL</th><th>PAYMENT</th><th>STATUS</th><th>ACTIONS</th></tr></thead>
              <tbody>
                {visibleRows.length === 0 && <tr><td className="admin-empty" colSpan="8">No reservations match these filters.</td></tr>}
                {visibleRows.map((order) => {
                  const customer = profilesById.get(order.user_id)
                  const nextStatuses = TRANSITIONS[order.status] ?? []
                  return (
                    <tr key={order.id}>
                      <td><div className="order-customer"><strong>{order.reference_code}</strong><span>{order.customer_name || customer?.full_name || 'Customer'}</span><small>{order.customer_email || customer?.email || '—'}</small></div></td>
                      <td><span className="menu-store-badge">{order.store}</span></td>
                      <td className="order-pickup">
                        <strong>{order.fulfillment_type === 'delivery' ? 'Delivery' : 'Pickup'}</strong>
                        {formatPickup(order.pickup_date, order.pickup_time, { month: 'short', day: 'numeric', year: 'numeric' })}
                        <strong>{formatPickup(order.pickup_date, order.pickup_time, { hour: 'numeric', minute: '2-digit' })}</strong>
                        {order.fulfillment_type === 'delivery' && <small>{[order.delivery_location, order.delivery_floor, order.delivery_room, order.delivery_instructions].filter(Boolean).join(' · ')}</small>}
                      </td>
                      <td><div className="order-items">{(itemsByReservation.get(order.id) ?? []).map((item) => <span key={item.id}>{item.item_name} × {item.quantity}</span>)}</div></td>
                      <td className="order-total">₱{Number(order.total_amount).toFixed(2)}</td>
                      <td>{order.payment_method === 'cash_on_delivery' ? 'Cash on delivery' : order.payment_method === 'cash_on_pickup' ? 'Cash on pickup' : order.payment_method === 'gcash' ? 'GCash / Maya' : '—'}</td>
                      <td><span className={`order-status status-${order.status}`}>{order.status === 'collected' ? 'Received' : order.status[0].toUpperCase() + order.status.slice(1)}</span></td>
                      <td>
                        <div className="order-actions">
                            {nextStatuses.map((nextStatus) => (
                              <form action={updateReservationStatus} key={nextStatus}>
                                <input type="hidden" name="reservation_id" value={order.id} />
                                <input type="hidden" name="next_status" value={nextStatus} />
                                <input type="hidden" name="search" value={filters.search} />
                                <input type="hidden" name="store" value={filters.store} />
                                <input type="hidden" name="status" value={filters.status} />
                                <input type="hidden" name="date" value={filters.date} />
                                <input type="hidden" name="page" value={String(page)} />
                                <ReservationStatusButton nextStatus={nextStatus} />
                              </form>
                            ))}
                            {['collected', 'cancelled'].includes(order.status) && (
                              <form action={hideReservationFromAdmin}>
                                <input type="hidden" name="reservation_id" value={order.id} />
                                <input type="hidden" name="search" value={filters.search} />
                                <input type="hidden" name="store" value={filters.store} />
                                <input type="hidden" name="status" value={filters.status} />
                                <input type="hidden" name="date" value={filters.date} />
                                <input type="hidden" name="page" value={String(page)} />
                                <ConfirmDeleteButton
                                  className="order-delete-button"
                                  confirmation="Remove this completed reservation from order management? The audit record will be kept."
                                >
                                  Remove
                                </ConfirmDeleteButton>
                              </form>
                            )}
                          </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>

          {pageCount > 1 && (
            <nav className="admin-pagination" aria-label="Reservation list pages">
              <span>Page {page} of {pageCount}</span>
              <div>{page > 1 && <a href={pageHref(filters, page - 1)}>Previous</a>}{page < pageCount && <a href={pageHref(filters, page + 1)}>Next</a>}</div>
            </nav>
          )}
        </section>
        <footer className="admin-footer"><span>&copy; {new Date().getFullYear()} VMES &ndash; De La Salle Araneta University</span><span>For God and Country</span></footer>
      </main>
    </>
  )
}
