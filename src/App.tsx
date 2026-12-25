import { useEffect, useState } from 'react'
import {
  AreaChart,
  Area,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
  CartesianGrid,
} from 'recharts'
import {
  ChartNoAxesColumnIncreasing,
  LayoutDashboard,
  ShoppingBag,
  ChartSpline,
  Moon,
  Sun,
  Download,
  CalendarDays,
  MapPin,
  DollarSign,
  Wallet,
  Receipt,
  Search,
  Database,
  ChevronLeft,
  ChevronRight,
  ArrowUpRight,
  ArrowDownRight,
} from 'lucide-react'
import { regions, channels, total, type Dashboard, type Order } from './data'

const names = ['Revenue', 'Net profit', 'Orders', 'Avg. order value']
const icons = [DollarSign, Wallet, ShoppingBag, Receipt]
const colors = ['#6356e8', '#29bba6', '#ffb95b', '#b299fa']
const format = (n: number, i = 0) =>
  (i === 2 ? '' : '$') +
  n.toLocaleString('en-US', { maximumFractionDigits: i === 3 ? 2 : 0 })
const nav = [
  { name: 'Overview', icon: LayoutDashboard },
  { name: 'Analytics', icon: ChartSpline },
  { name: 'Orders', icon: ShoppingBag },
]

function exportCSV(rows: Order[]) {
  const csv = [
    'Order,Date,Customer,Region,Channel,Revenue USD,Profit USD',
    ...rows.map((r) =>
      [
        r.id,
        r.date,
        '"' + r.customer.replaceAll('"', '""') + '"',
        r.region,
        r.channel,
        r.sales,
        r.profit,
      ].join(','),
    ),
  ]
  const link = document.createElement('a')
  link.href = URL.createObjectURL(
    new Blob([csv.join('\r\n')], { type: 'text/csv' }),
  )
  link.download = 'code-bi-orders.csv'
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 1000)
}

export default function App({ source }: { source: string }) {
  const [dark, setDark] = useState(localStorage.theme === 'dark')
  const [days, setDays] = useState(30)
  const [region, setRegion] = useState('All regions')
  const [metric, setMetric] = useState(0)
  const [query, setQuery] = useState('')
  const [channel, setChannel] = useState('')
  const [page, setPage] = useState(0)
  const [active, setActive] = useState('Overview')
  const [data, setData] = useState<Dashboard>()
  const [failed, setFailed] = useState(false)
  const [retry, setRetry] = useState(0)
  useEffect(() => {
    const controller = new AbortController()
    const params = new URLSearchParams({ days: String(days), source })
    if (region !== 'All regions') params.set('region', region)
    setFailed(false)
    setData(undefined)
    const url =
      import.meta.env.MODE === 'demo'
        ? import.meta.env.BASE_URL +
          'sample/' +
          days +
          '-' +
          (params.get('region') || 'all') +
          '.json'
        : '/api/dashboard?' + params
    fetch(url, { signal: controller.signal })
      .then((response) => {
        if (response.status === 401) window.dispatchEvent(new Event('expired'))
        if (!response.ok) throw new Error('Dashboard unavailable')
        return response.json()
      })
      .then((result) => {
        if (!controller.signal.aborted) setData(result)
      })
      .catch(() => {
        if (!controller.signal.aborted) setFailed(true)
      })
    return () => controller.abort()
  }, [days, region, retry, source])
  if (!data)
    return (
      <div className={dark ? 'app dark' : 'app'}>
        <main role="status">
          {failed ? (
            <>
              Could not load sales data.{' '}
              <button onClick={() => setRetry(retry + 1)}>Retry</button>
            </>
          ) : (
            'Loading sales…'
          )}
        </main>
      </div>
    )
  if (data.empty)
    return (
      <div className="app">
        <main>
          <h1>No imported orders yet</h1>
          <p>An admin can upload a file from Imports.</p>
        </main>
      </div>
    )
  const { rows, previous, values } = data
  const series = data.series.map((point) => ({
    date: point.date,
    value: point.values[metric],
  }))
  const matches = rows.filter(
    (r) =>
      (!channel || r.channel === channel) &&
      (r.customer + ' ' + r.id)
        .toLowerCase()
        .includes(query.trim().toLowerCase()),
  )
  const start = page * 8
  let offset = 0
  return (
    <div className={dark ? 'app dark' : 'app'}>
      <aside>
        <strong>
          <b>
            <ChartNoAxesColumnIncreasing />
          </b>
          Code BI
        </strong>
        <nav>
          {nav.map(({ name, icon: Icon }) => (
            <a
              key={name}
              href={'#' + name}
              className={active === name ? 'selected' : ''}
              onClick={() => setActive(name)}
            >
              <Icon />
              {name}
            </a>
          ))}
        </nav>
        <footer>
          <Database />
          {source === 'sample' ? 'Sample data' : 'Imported orders'}
        </footer>
      </aside>
      <main id="Overview">
        <header>
          <div>
            <h1>Sales overview</h1>
            <small>
              {data.range} ·{' '}
              {source === 'sample' ? 'Sample data' : 'Imported orders'}
            </small>
          </div>
          <div className="tools">
            <label>
              <MapPin />
              <select
                aria-label="Region"
                value={region}
                onChange={(e) => {
                  setRegion(e.target.value)
                  setPage(0)
                }}
              >
                {['All regions', ...regions].map((r) => (
                  <option key={r}>{r}</option>
                ))}
              </select>
            </label>
            <label>
              <CalendarDays />
              <select
                aria-label="Period"
                value={days}
                onChange={(e) => {
                  setDays(+e.target.value)
                  setPage(0)
                }}
              >
                {[7, 30, 90].map((n) => (
                  <option key={n} value={n}>
                    Last {n} days
                  </option>
                ))}
              </select>
            </label>
            <button
              aria-label="Toggle theme"
              onClick={() => {
                localStorage.theme = dark ? 'light' : 'dark'
                setDark(!dark)
              }}
            >
              {dark ? <Sun /> : <Moon />}
            </button>
          </div>
        </header>
        <div className="cards">
          {values.map((v, i) => {
            const Icon = icons[i],
              change = previous[i]
                ? ((v - previous[i]) / Math.abs(previous[i])) * 100
                : 0
            return (
              <article key={i}>
                <div className="row">
                  <b style={{ color: colors[i] }}>
                    <Icon />
                  </b>
                  {names[i]}
                </div>
                <h2>{format(v, i)}</h2>
                <small>
                  {previous[i] === 0 ? (
                    'No comparison'
                  ) : (
                    <em className={change < 0 ? 'negative' : ''}>
                      {change < 0 ? <ArrowDownRight /> : <ArrowUpRight />}
                      {Math.abs(change).toFixed(1)}%
                    </em>
                  )}{' '}
                  vs prior {days} days
                </small>
              </article>
            )
          })}
        </div>
        <div className="charts" id="Analytics">
          <article>
            <header>
              <h3>{names[metric]} trend</h3>
              <label>
                <select
                  aria-label="Trend metric"
                  value={metric}
                  onChange={(e) => setMetric(+e.target.value)}
                >
                  {names.map((n, i) => (
                    <option key={n} value={i}>
                      {n}
                    </option>
                  ))}
                </select>
              </label>
            </header>
            <ResponsiveContainer width="100%" height={250}>
              <AreaChart
                data={series}
                margin={{ top: 20, right: 15, left: 0, bottom: 0 }}
              >
                <defs>
                  <linearGradient id="fill" x1="0" y1="0" x2="0" y2="1">
                    <stop stopColor="#7164ef" stopOpacity=".32" />
                    <stop offset="100%" stopColor="#7164ef" stopOpacity=".01" />
                  </linearGradient>
                </defs>
                <CartesianGrid
                  stroke="var(--line)"
                  vertical={false}
                  strokeDasharray="4 4"
                />
                <XAxis
                  dataKey="date"
                  minTickGap={24}
                  tickMargin={10}
                  axisLine={false}
                  tickLine={false}
                  stroke="var(--muted)"
                />
                <YAxis
                  width={52}
                  axisLine={false}
                  tickLine={false}
                  stroke="var(--muted)"
                  tickFormatter={(v) => format(v, metric)}
                />
                <Tooltip
                  contentStyle={{
                    background: 'var(--panel)',
                    borderRadius: 10,
                  }}
                  formatter={(v) => format(Number(v), metric)}
                />
                <Area
                  name={names[metric]}
                  type="monotone"
                  dataKey="value"
                  stroke="#786af8"
                  strokeWidth={3}
                  fill="url(#fill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </article>
          <article>
            <h3>Revenue by channel</h3>
            <div className="ring">
              <svg viewBox="0 0 100 100">
                {channels.map((c, i) => {
                  const share =
                    (100 * total(rows.filter((r) => r.channel === c))) /
                    (values[0] || 1)
                  const pos = offset
                  offset += share
                  return (
                    <circle
                      key={c}
                      cx="50"
                      cy="50"
                      r="41"
                      fill="none"
                      stroke={colors[i]}
                      strokeWidth="14"
                      pathLength="100"
                      strokeDasharray={Math.max(0, share - 0.6) + ' 100'}
                      strokeDashoffset={-pos}
                    />
                  )
                })}
              </svg>
              <div>
                <small>Total</small>
                <h3>{format(values[0])}</h3>
              </div>
            </div>
            <div className="legend">
              {channels.map((c, i) => (
                <button
                  key={c}
                  title="Filter orders by channel"
                  onClick={() => {
                    setChannel(c)
                    setPage(0)
                    setActive('Orders')
                    location.hash = 'Orders'
                  }}
                >
                  <i style={{ background: colors[i] }} />
                  {c}
                  <span>
                    {(
                      (100 * total(rows.filter((r) => r.channel === c))) /
                      (values[0] || 1)
                    ).toFixed(1)}
                    %
                  </span>
                </button>
              ))}
            </div>
          </article>
        </div>
        <article id="Orders">
          <header>
            <h3>Orders</h3>
            <div className="tools">
              <label>
                <Search />
                <input
                  aria-label="Search orders"
                  placeholder="Customer or order ID"
                  value={query}
                  onChange={(e) => {
                    setQuery(e.target.value)
                    setPage(0)
                  }}
                />
              </label>
              <label>
                <select
                  aria-label="Channel"
                  value={channel}
                  onChange={(e) => {
                    setChannel(e.target.value)
                    setPage(0)
                  }}
                >
                  <option value="">All channels</option>
                  {channels.map((c) => (
                    <option key={c}>{c}</option>
                  ))}
                </select>
              </label>
              <button
                className="export"
                disabled={!matches.length}
                onClick={() => exportCSV(matches)}
              >
                <Download />
                Export CSV
              </button>
            </div>
          </header>
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  {[
                    'Order ID',
                    'Customer',
                    'Date',
                    'Region',
                    'Channel',
                    'Revenue',
                    'Net profit',
                  ].map((n) => (
                    <th key={n}>{n}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {matches.slice(start, start + 8).map((r) => (
                  <tr key={r.id}>
                    <td>#{r.id}</td>
                    <td>{r.customer}</td>
                    <td>{r.date}</td>
                    <td>{r.region}</td>
                    <td>{r.channel}</td>
                    <td>{format(r.sales)}</td>
                    <td>{format(r.profit)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <div className="row pager">
            {matches.length
              ? start +
                1 +
                '–' +
                Math.min(start + 8, matches.length) +
                ' of ' +
                matches.length
              : 'No matching orders'}
            <button
              aria-label="Previous page"
              disabled={!page}
              onClick={() => setPage(page - 1)}
            >
              <ChevronLeft />
            </button>
            <button
              aria-label="Next page"
              disabled={start + 8 >= matches.length}
              onClick={() => setPage(page + 1)}
            >
              <ChevronRight />
            </button>
          </div>
        </article>
      </main>
    </div>
  )
}
