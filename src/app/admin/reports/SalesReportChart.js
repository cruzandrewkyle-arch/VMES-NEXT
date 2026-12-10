const MONTH_NAMES = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec']

function formatDate(value) {
  const [month, day] = value.split('-').slice(1).map(Number)
  return `${MONTH_NAMES[month - 1]} ${day}`
}

function formatMoney(cents) {
  return `₱${(cents / 100).toLocaleString('en-PH', {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  })}`
}

function formatAxisMoney(cents) {
  return `₱${new Intl.NumberFormat('en-PH', {
    notation: 'compact',
    maximumFractionDigits: 1,
  }).format(cents / 100)}`
}

export default function SalesReportChart({ rows, rangeLabel, categories }) {
  const width = 960
  const height = 280
  const left = 76
  const right = 944
  const top = 24
  const bottom = 232
  const plotWidth = right - left
  const plotHeight = bottom - top
  const maximum = Math.max(...rows.map((row) => row.salesCents), 0)
  const scaleMaximum = maximum || 1
  const slotWidth = plotWidth / rows.length
  const barWidth = Math.min(42, slotWidth * 0.58)
  const labelStep = Math.max(1, Math.ceil(rows.length / 7))
  const ticks = [0, 0.25, 0.5, 0.75, 1]

  return (
    <figure className="sales-report-chart">
      <figcaption className="admin-panel-heading">
        <div>
          <p className="admin-kicker">LIVE SALES TREND</p>
          <h2 id="sales-chart-heading">Sales by scheduled date and category</h2>
          <p>Received-order sales for {rangeLabel}; scheduled times are listed below.</p>
        </div>
      </figcaption>

      {rows.every((row) => row.count === 0) ? (
        <p className="sales-chart-empty">No received reservation sales to chart for this period.</p>
      ) : (
        <div className="sales-chart-scroll">
          <svg
            className="sales-chart-svg"
            viewBox={`0 0 ${width} ${height}`}
            role="img"
            aria-labelledby="sales-chart-title sales-chart-description"
          >
            <title id="sales-chart-title">Sales by scheduled date and category</title>
            <desc id="sales-chart-description">
              Stacked bar chart of received sales by category from {formatDate(rows[0].date)} to {formatDate(rows[rows.length - 1].date)}.
              Scheduled pickup times are included in the sales detail table.
            </desc>

            {ticks.map((ratio) => {
              const y = top + plotHeight * (1 - ratio)
              const value = Math.round(scaleMaximum * ratio)
              return (
                <g key={ratio}>
                  <line className="sales-chart-gridline" x1={left} y1={y} x2={right} y2={y} />
                  <text className="sales-chart-axis-label" x={left - 10} y={y + 4} textAnchor="end">
                    {formatAxisMoney(value)}
                  </text>
                </g>
              )
            })}

            {rows.map((row, index) => {
              const x = left + slotWidth * index + (slotWidth - barWidth) / 2
              const showDate = index % labelStep === 0 || index === rows.length - 1
              let stackHeight = 0
              const segments = categories.flatMap((category) => {
                const categorySales = row.categorySalesCents[category] ?? 0
                if (!categorySales) return []
                const segmentHeight = (categorySales / scaleMaximum) * plotHeight
                const segment = {
                  category,
                  categorySales,
                  y: bottom - stackHeight - segmentHeight,
                  height: segmentHeight,
                }
                stackHeight += segmentHeight
                return [segment]
              })

              return (
                <g key={row.date}>
                  {segments.map((segment, segmentIndex) => (
                    <rect
                      key={segment.category}
                      className="sales-chart-bar"
                      x={x}
                      y={segment.y}
                      width={barWidth}
                      height={segment.height}
                      rx={segmentIndex === segments.length - 1 ? '4' : '0'}
                      style={{ fill: categoryColor(segment.category) }}
                      title={`${formatDate(row.date)} - ${segment.category}: ${formatMoney(segment.categorySales)}`}
                    />
                  ))}
                  {showDate && (
                    <text className="sales-chart-date-label" x={left + slotWidth * (index + 0.5)} y={height - 10} textAnchor="middle">
                      {formatDate(row.date)}
                    </text>
                  )}
                </g>
              )
            })}
          </svg>
        </div>
      )}
      <ul className="sales-chart-legend" aria-label="Sales categories">
        {categories.map((category) => (
          <li key={category}>
            <span style={{ backgroundColor: categoryColor(category) }} />
            {category}
          </li>
        ))}
      </ul>
    </figure>
  )
}

function categoryColor(category) {
  return {
    Meals: '#0aaa4f',
    Drinks: '#4883c7',
    'Add-ons': '#9463b8',
    Uncategorized: '#8a958e',
  }[category] ?? '#8a958e'
}
