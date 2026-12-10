'use client'

function csvCell(value) {
  const text = String(value ?? '')
  const safeText = /^[\t\r\n ]*[=+\-@]/.test(text) ? `'${text}` : text
  return `"${safeText.replace(/"/g, '""')}"`
}

function formatPesos(cents) {
  return (cents / 100).toFixed(2)
}

export default function SalesReportDownload({
  period,
  periodLabel,
  rangeLabel,
  startDate,
  endDate,
  totalSalesCents,
  reservationCount,
  averageSalesCents,
  dailyRows,
  storeRows,
  detailRows,
}) {
  function downloadReport() {
    const header = [
      'Record Type',
      'Report Period',
      'Scheduled Date',
      'Scheduled Time',
      'Category',
      'Store',
      'Reservations',
      'Items Sold',
      'Sales (PHP)',
      'Average per Reservation (PHP)',
    ]
    const reportPeriod = `${periodLabel} (${rangeLabel})`
    const rows = [
      [
        'Report Summary',
        reportPeriod,
        '',
        '',
        '',
        '',
        reservationCount,
        '',
        formatPesos(totalSalesCents),
        formatPesos(averageSalesCents),
      ],
      ...dailyRows.map((row) => [
        'Daily Summary',
        reportPeriod,
        row.date,
        '',
        '',
        '',
        row.count,
        '',
        formatPesos(row.salesCents),
        '',
      ]),
      ...storeRows.map((row) => [
        'Store Summary',
        reportPeriod,
        '',
        '',
        '',
        row.store,
        row.count,
        '',
        formatPesos(row.salesCents),
        '',
      ]),
      ...detailRows.map((row) => [
        'Sales Detail',
        reportPeriod,
        row.date,
        row.time || 'Unspecified',
        row.category,
        '',
        '',
        row.itemCount,
        formatPesos(row.salesCents),
        '',
      ]),
    ]
    const csv = `\uFEFF${[header, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}`
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }))
    const link = document.createElement('a')
    link.href = url
    link.download = `sales-report-${period}-${startDate}-to-${endDate}.csv`
    document.body.appendChild(link)
    link.click()
    link.remove()
    window.setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  return (
    <button className="sales-report-download" type="button" onClick={downloadReport}>
      Download CSV
    </button>
  )
}
