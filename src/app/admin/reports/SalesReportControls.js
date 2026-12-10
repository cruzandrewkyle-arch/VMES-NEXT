'use client'

import { useEffect } from 'react'
import { useRouter } from 'next/navigation'

export default function SalesReportControls({ period, date }) {
  const router = useRouter()

  useEffect(() => {
    const interval = window.setInterval(() => router.refresh(), 30_000)
    return () => window.clearInterval(interval)
  }, [router])

  return (
    <form className="admin-filters" action="/admin/reports" method="get">
      <label>
        <span className="sr-only">Report period</span>
        <select name="period" defaultValue={period}>
          <option value="daily">Daily</option>
          <option value="weekly">Weekly</option>
          <option value="monthly">Monthly</option>
        </select>
      </label>
      <label>
        <span className="sr-only">Report date</span>
        <input className="orders-date-filter" type="date" name="date" defaultValue={date} required />
      </label>
      <button className="admin-filter-button" type="submit">Update report</button>
    </form>
  )
}
