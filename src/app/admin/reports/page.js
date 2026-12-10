import { requireAdmin } from '@/lib/admin'
import { MENU_CATEGORIES, UNCATEGORIZED_CATEGORY } from '@/lib/menu-categories'
import SalesReportChart from './SalesReportChart'
import SalesReportControls from './SalesReportControls'
import SalesReportDownload from './SalesReportDownload'

const PERIODS = ['daily', 'weekly', 'monthly']
const PAGE_SIZE = 1000
const RESERVATION_ITEM_BATCH_SIZE = 200
const REPORT_CATEGORIES = [...MENU_CATEGORIES, UNCATEGORIZED_CATEGORY]
const FLAVOR_SUFFIX = / - (?:Cheese|Sour n Cream|BBQ|White Cheddar|Sweet Corn|Chili BBQ|Chili Cheese|Sour Cheese)(?:, (?:Cheese|Sour n Cream|BBQ|White Cheddar|Sweet Corn|Chili BBQ|Chili Cheese|Sour Cheese))*$/

function validDate(value) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value)) return ''
  const parsed = new Date(`${value}T00:00:00.000Z`)
  return Number.isNaN(parsed.getTime()) || parsed.toISOString().slice(0, 10) !== value ? '' : value
}

function todayInManila() {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'Asia/Manila',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(new Date())
  const values = Object.fromEntries(parts.map(({ type, value }) => [type, value]))
  return `${values.year}-${values.month}-${values.day}`
}

function shiftDate(value, days) {
  const date = new Date(`${value}T00:00:00.000Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

function getReportRange(period, date) {
  if (period === 'daily') return { start: date, end: shiftDate(date, 1) }

  if (period === 'weekly') {
    const weekday = new Date(`${date}T00:00:00.000Z`).getUTCDay()
    const start = shiftDate(date, -((weekday + 6) % 7))
    return { start, end: shiftDate(start, 7) }
  }

  const start = `${date.slice(0, 7)}-01`
  const [year, month] = date.split('-').map(Number)
  const end = new Date(Date.UTC(year, month, 1)).toISOString().slice(0, 10)
  return { start, end }
}

function formatDate(value, options = { month: 'short', day: 'numeric', year: 'numeric' }) {
  return new Date(`${value}T00:00:00.000Z`).toLocaleDateString('en-US', {
    ...options,
    timeZone: 'UTC',
  })
}

function formatMoney(cents) {
  return `₱${(cents / 100).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function buildDailyRows(start, end, totalsByDate, categoryTotalsByDate) {
  const rows = []
  for (let date = start; date < end; date = shiftDate(date, 1)) {
    rows.push({
      date,
      count: totalsByDate.get(date)?.count ?? 0,
      salesCents: totalsByDate.get(date)?.salesCents ?? 0,
      categorySalesCents: categoryTotalsByDate.get(date) ?? Object.fromEntries(
        REPORT_CATEGORIES.map((category) => [category, 0]),
      ),
    })
  }
  return rows
}

async function loadReceivedReservations(supabase, start, end) {
  const reservations = []

  for (let offset = 0; ; offset += PAGE_SIZE) {
    const { data, error } = await supabase
      .from('reservations')
      .select('id, store, pickup_date, pickup_time, total_amount')
      .eq('status', 'collected')
      .gte('pickup_date', start)
      .lt('pickup_date', end)
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (error) throw error
    const page = data ?? []
    reservations.push(...page)
    if (page.length < PAGE_SIZE) return reservations
  }
}

async function loadReservationItems(supabase, reservations) {
  const itemsByReservation = new Map()
  const reservationIds = reservations.map(({ id }) => id)

  for (let index = 0; index < reservationIds.length; index += RESERVATION_ITEM_BATCH_SIZE) {
    const batch = reservationIds.slice(index, index + RESERVATION_ITEM_BATCH_SIZE)
    for (let offset = 0; ; offset += PAGE_SIZE) {
      const { data, error } = await supabase
        .from('reservation_items')
        .select('id, reservation_id, item_name, quantity, line_total')
        .in('reservation_id', batch)
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)

      if (error) throw error
      const page = data ?? []
      for (const item of page) {
        const lines = itemsByReservation.get(item.reservation_id) ?? []
        lines.push(item)
        itemsByReservation.set(item.reservation_id, lines)
      }
      if (page.length < PAGE_SIZE) break
    }
  }

  return itemsByReservation
}

async function loadMenuItems(supabase) {
  const items = []
  let categorySchemaAvailable = true
  for (let offset = 0; ; offset += PAGE_SIZE) {
    let result = await supabase
      .from('menu_items')
      .select(categorySchemaAvailable ? 'name, store, category' : 'name, store')
      .order('id', { ascending: true })
      .range(offset, offset + PAGE_SIZE - 1)

    if (categorySchemaAvailable && result.error?.code === '42703') {
      categorySchemaAvailable = false
      result = await supabase
        .from('menu_items')
        .select('name, store')
        .order('id', { ascending: true })
        .range(offset, offset + PAGE_SIZE - 1)
    }

    if (result.error) throw result.error
    const page = result.data ?? []
    items.push(...page)
    if (page.length < PAGE_SIZE) return { items, categorySchemaAvailable }
  }
}

function normalizeReservationItemName(name, store) {
  let normalized = name.replace(FLAVOR_SUFFIX, '')
    .replace(/ \(Extra rice(?:, Water)?\)$/, '')
    .replace(/ \(Water\)$/, '')

  if (store === 'Potato Corner' && normalized.endsWith(' Flavored Fries')) {
    normalized = `Flavored Fries - ${normalized.slice(0, -' Flavored Fries'.length)}`
  }
  return normalized
}

function buildMenuCategoryLookup(menuItems) {
  const categoriesByItem = new Map()
  for (const item of menuItems) {
    const key = JSON.stringify([item.store, item.name])
    const category = REPORT_CATEGORIES.includes(item.category)
      ? item.category
      : UNCATEGORIZED_CATEGORY
    if (!categoriesByItem.has(key)) {
      categoriesByItem.set(key, category)
    } else if (categoriesByItem.get(key) !== category) {
      categoriesByItem.set(key, null)
    }
  }
  return categoriesByItem
}

function getReservationItemCategory(item, store, categoriesByItem) {
  const normalizedName = normalizeReservationItemName(item.item_name, store)
  return categoriesByItem.get(JSON.stringify([store, normalizedName])) || UNCATEGORIZED_CATEGORY
}

function formatPickupTime(value) {
  const match = typeof value === 'string' && value.match(/^(\d{2}):(\d{2})/)
  if (!match) return 'Unspecified'
  const date = new Date(Date.UTC(2000, 0, 1, Number(match[1]), Number(match[2])))
  return date.toLocaleTimeString('en-US', {
    hour: 'numeric',
    minute: '2-digit',
    timeZone: 'UTC',
  })
}

export default async function AdminReportsPage({ searchParams }) {
  const { supabase } = await requireAdmin()
  const params = await searchParams
  const period = PERIODS.includes(params.period) ? params.period : 'daily'
  const selectedDate = validDate(params.date) || todayInManila()
  const { start, end } = getReportRange(period, selectedDate)
  const reservations = await loadReceivedReservations(supabase, start, end)
  const [reservationItems, menuItemResult] = await Promise.all([
    loadReservationItems(supabase, reservations),
    loadMenuItems(supabase),
  ])
  const menuCategoryLookup = buildMenuCategoryLookup(menuItemResult.items)

  const totalsByDate = new Map()
  const totalsByStore = new Map()
  const categoryTotalsByDate = new Map()
  const detailsByDateTimeCategory = new Map()
  let totalSalesCents = 0

  function addCategorySales(date, time, category, salesCents, itemCount) {
    const dateTotals = categoryTotalsByDate.get(date) ?? Object.fromEntries(
      REPORT_CATEGORIES.map((reportCategory) => [reportCategory, 0]),
    )
    dateTotals[category] += salesCents
    categoryTotalsByDate.set(date, dateTotals)

    const key = JSON.stringify([date, time, category])
    const detail = detailsByDateTimeCategory.get(key) ?? {
      date,
      time,
      category,
      itemCount: 0,
      salesCents: 0,
    }
    detail.itemCount += itemCount
    detail.salesCents += salesCents
    detailsByDateTimeCategory.set(key, detail)
  }

  for (const reservation of reservations) {
    const amount = Number(reservation.total_amount)
    if (!Number.isFinite(amount)) {
      throw new Error(`Reservation ${reservation.id} has an invalid total amount`)
    }
    const salesCents = Math.round(amount * 100)
    totalSalesCents += salesCents

    const dateTotals = totalsByDate.get(reservation.pickup_date) ?? { count: 0, salesCents: 0 }
    dateTotals.count += 1
    dateTotals.salesCents += salesCents
    totalsByDate.set(reservation.pickup_date, dateTotals)

    const storeTotals = totalsByStore.get(reservation.store) ?? { count: 0, salesCents: 0 }
    storeTotals.count += 1
    storeTotals.salesCents += salesCents
    totalsByStore.set(reservation.store, storeTotals)

    const lines = reservationItems.get(reservation.id) ?? []
    const validLines = lines.map((item) => {
      const lineAmount = Number(item.line_total)
      const quantity = Number(item.quantity)
      if (!Number.isFinite(lineAmount) || lineAmount < 0
        || !Number.isSafeInteger(quantity) || quantity < 0) {
        throw new Error(`Reservation ${reservation.id} has an invalid item total or quantity`)
      }
      return {
        category: getReservationItemCategory(item, reservation.store, menuCategoryLookup),
        quantity,
        salesCents: Math.round(lineAmount * 100),
      }
    })
    const lineSalesCents = validLines.reduce((total, line) => total + line.salesCents, 0)
    const itemCount = validLines.reduce((total, line) => total + line.quantity, 0)

    if (validLines.length > 0 && lineSalesCents === salesCents) {
      for (const line of validLines) {
        addCategorySales(
          reservation.pickup_date,
          reservation.pickup_time || '',
          line.category,
          line.salesCents,
          line.quantity,
        )
      }
    } else {
      addCategorySales(
        reservation.pickup_date,
        reservation.pickup_time || '',
        UNCATEGORIZED_CATEGORY,
        salesCents,
        itemCount,
      )
    }
  }

  const dailyRows = buildDailyRows(start, end, totalsByDate, categoryTotalsByDate)
  const detailRows = [...detailsByDateTimeCategory.values()].sort((a, b) => (
    a.date.localeCompare(b.date)
      || a.time.localeCompare(b.time)
      || REPORT_CATEGORIES.indexOf(a.category) - REPORT_CATEGORIES.indexOf(b.category)
  ))
  const storeRows = [...totalsByStore.entries()]
    .map(([store, totals]) => ({ store, ...totals }))
    .sort((a, b) => a.store.localeCompare(b.store))
  const lastDate = shiftDate(end, -1)
  const averageSalesCents = reservations.length
    ? Math.round(totalSalesCents / reservations.length)
    : 0
  const rangeLabel = start === lastDate
    ? formatDate(start)
    : `${formatDate(start)} – ${formatDate(lastDate)}`
  const reportTitle = `${period[0].toUpperCase()}${period.slice(1)} sales report`

  return (
    <>
      <section className="hero admin-hero" id="overview">
        <div className="container">
          <div className="hero-top">
            <div className="hero-text">
              <p className="greeting">VMES administrator</p>
              <h1>Sales reports</h1>
              <p className="admin-hero-copy">Review received sales by scheduled fulfillment date, time, and food category.</p>
            </div>
          </div>
          <section className="admin-stats sales-report-stats" aria-label={`${reportTitle} summary`}>
            <article className="admin-stat"><span className="admin-stat-icon">₱</span><span className="admin-stat-value">{formatMoney(totalSalesCents)}</span><span className="admin-stat-label">Received sales</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">▤</span><span className="admin-stat-value">{reservations.length}</span><span className="admin-stat-label">Received reservations</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">↗</span><span className="admin-stat-value">{formatMoney(averageSalesCents)}</span><span className="admin-stat-label">Average per reservation</span></article>
            <article className="admin-stat"><span className="admin-stat-icon">▦</span><span className="admin-stat-value">{rangeLabel}</span><span className="admin-stat-label">{reportTitle}</span></article>
          </section>
        </div>
      </section>

      <main className="container admin-content">
        <section className="admin-user-panel sales-report-panel">
          <div className="admin-panel-heading">
            <div>
              <p className="admin-kicker">GENERATED SALES REPORT</p>
              <h2>{reportTitle}</h2>
              <p>Cancelled and not-yet-received reservations are excluded.</p>
            </div>
            <span className="admin-result-count">{rangeLabel}</span>
          </div>

          <div className="sales-report-actions">
            <SalesReportControls key={`${period}:${selectedDate}`} period={period} date={selectedDate} />
            <SalesReportDownload
              period={period}
              periodLabel={reportTitle}
              rangeLabel={rangeLabel}
              startDate={start}
              endDate={lastDate}
              totalSalesCents={totalSalesCents}
              reservationCount={reservations.length}
              averageSalesCents={averageSalesCents}
              dailyRows={dailyRows}
              storeRows={storeRows}
              detailRows={detailRows}
            />
          </div>
          <p className="sales-report-auto-note">Updates automatically every 30 seconds and when the report period or date changes.</p>

          {!menuItemResult.categorySchemaAvailable && (
            <div className="admin-alert alert-error" role="status">
              Sales categories are unavailable until you apply supabase/migrations/20261205000200_menu_item_sales_categories.sql in the Supabase project. Sales are temporarily grouped as Uncategorized.
            </div>
          )}

          <SalesReportChart rows={dailyRows} rangeLabel={rangeLabel} categories={REPORT_CATEGORIES} />

          <div className="sales-report-grid">
            <section className="sales-report-section">
              <div className="admin-panel-heading">
                <div>
                  <p className="admin-kicker">PERIOD BREAKDOWN</p>
                  <h2>Sales by day</h2>
                </div>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-user-table">
                  <thead><tr><th>DATE</th><th>RECEIVED RESERVATIONS</th><th>SALES</th></tr></thead>
                  <tbody>
                    {reservations.length > 0 && dailyRows.map((row) => (
                      <tr key={row.date}>
                        <td>{formatDate(row.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</td>
                        <td>{row.count}</td>
                        <td className="order-total">{formatMoney(row.salesCents)}</td>
                      </tr>
                    ))}
                    {reservations.length === 0 && <tr><td className="admin-empty" colSpan="3">No received reservations in this period.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="sales-report-section">
              <div className="admin-panel-heading">
                <div>
                  <p className="admin-kicker">STORE PERFORMANCE</p>
                  <h2>Sales by store</h2>
                </div>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-user-table">
                  <thead><tr><th>STORE</th><th>RECEIVED RESERVATIONS</th><th>SALES</th></tr></thead>
                  <tbody>
                    {storeRows.map((row) => (
                      <tr key={row.store}>
                        <td>{row.store}</td>
                        <td>{row.count}</td>
                        <td className="order-total">{formatMoney(row.salesCents)}</td>
                      </tr>
                    ))}
                    {reservations.length === 0 && <tr><td className="admin-empty" colSpan="3">No store sales to report.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>

            <section className="sales-report-section sales-report-detail-section">
              <div className="admin-panel-heading">
                <div>
                  <p className="admin-kicker">SCHEDULED SALES DETAILS</p>
                  <h2>Sales by date, time, and category</h2>
                  <p>Time is the scheduled pickup or fulfillment time. Unmatched items and orders without reconciled line totals are Uncategorized.</p>
                </div>
              </div>
              <div className="admin-table-wrap">
                <table className="admin-user-table">
                  <thead><tr><th>SCHEDULED DATE</th><th>SCHEDULED TIME</th><th>CATEGORY</th><th>ITEMS SOLD</th><th>SALES</th></tr></thead>
                  <tbody>
                    {detailRows.map((row) => (
                      <tr key={`${row.date}:${row.time}:${row.category}`}>
                        <td>{formatDate(row.date, { weekday: 'short', month: 'short', day: 'numeric', year: 'numeric' })}</td>
                        <td>{formatPickupTime(row.time)}</td>
                        <td>{row.category}</td>
                        <td>{row.itemCount}</td>
                        <td className="order-total">{formatMoney(row.salesCents)}</td>
                      </tr>
                    ))}
                    {detailRows.length === 0 && <tr><td className="admin-empty" colSpan="5">No received sales details in this period.</td></tr>}
                  </tbody>
                </table>
              </div>
            </section>
          </div>
        </section>

        <footer className="admin-footer"><span>&copy; {new Date().getFullYear()} VMES &ndash; De La Salle Araneta University</span><span>For God and Country</span></footer>
      </main>
    </>
  )
}
