import { useState, useEffect } from 'react'
import App from './App'
import { ChartNoAxesColumnIncreasing, LogOut, Upload } from 'lucide-react'

type User = { email: string; admin: boolean }
type Batch = {
  id: string
  created: string
  filename: string
  count: number
  error: string
  account: { email: string }
}

async function api(path: string, body?: string | File) {
  const res = await fetch(
    '/api/' + path,
    body === undefined
      ? {}
      : {
          method: 'POST',
          body,
          headers: {
            'X-Code-BI': '1',
            'Content-Type':
              typeof body === 'string'
                ? 'application/json'
                : 'application/octet-stream',
          },
        },
  )
  if (res.status === 204) return
  const data = await res.json()
  if (!res.ok) {
    if (res.status === 401 && path !== 'login')
      window.dispatchEvent(new Event('expired'))
    throw Error(data.error || 'Request failed')
  }
  return data
}
export default function Workspace() {
  const [user, setUser] = useState<User | null>()
  const [register, setRegister] = useState(false)
  const [message, setMessage] = useState('')
  const [busy, setBusy] = useState(false)
  const [imports, setImports] = useState(false)
  const [source, setSource] = useState('sample')
  useEffect(() => {
    const expired = () => {
      setUser(null)
      setImports(false)
      setSource('sample')
      setMessage('')
    }
    window.addEventListener('expired', expired)
    api('me')
      .then(setUser)
      .catch(() => setUser(null))
    return () => window.removeEventListener('expired', expired)
  }, [])
  if (user === undefined) return <main>Opening workspace…</main>
  if (!user)
    return (
      <div className="app gate">
        <article>
          <strong>
            <b>
              <ChartNoAxesColumnIncreasing />
            </b>
            Code BI
          </strong>
          <h1>{register ? 'Create account' : 'Sign in'}</h1>
          <p>
            {register
              ? 'The first account is the admin. Later accounts have viewer access.'
              : 'Access your sales reports and orders.'}
          </p>
          <form
            onSubmit={async (e) => {
              e.preventDefault()
              const fields = new FormData(e.currentTarget)
              setBusy(true)
              setMessage('')
              try {
                setUser(
                  await api(
                    register ? 'register' : 'login',
                    JSON.stringify(Object.fromEntries(fields)),
                  ),
                )
              } catch (e) {
                setMessage((e as Error).message)
              } finally {
                setBusy(false)
              }
            }}
          >
            <label>
              Email
              <input
                name="email"
                type="email"
                autoComplete="username"
                required
              />
            </label>
            <label>
              Password
              <input
                name="password"
                type="password"
                minLength={12}
                maxLength={128}
                required
                autoComplete={register ? 'new-password' : 'current-password'}
              />
            </label>
            {register && <small>Use at least 12 characters.</small>}
            <p role="alert">{message}</p>
            <button disabled={busy} className="export">
              {busy ? 'Please wait…' : register ? 'Create account' : 'Sign in'}
            </button>
          </form>
          <button
            disabled={busy}
            onClick={() => {
              setRegister(!register)
              setMessage('')
            }}
          >
            {register ? 'Back to sign in' : 'Create account'}
          </button>
        </article>
      </div>
    )
  return (
    <>
      <div className="account tools">
        <small>
          {user.email} · {user.admin ? 'Admin' : 'Viewer'}
        </small>
        <label>
          <select
            aria-label="Data source"
            value={source}
            onChange={(e) => {
              setSource(e.target.value)
              setImports(false)
            }}
          >
            <option value="sample">Sample data</option>
            <option value="imports">Imported orders</option>
          </select>
        </label>
        {user.admin && (
          <button onClick={() => setImports(!imports)}>
            <Upload />
            {imports ? 'Dashboard' : 'Imports'}
          </button>
        )}
        <button
          onClick={async () => {
            try {
              await api('logout', '{}')
              location.reload()
            } catch {
              setMessage('Sign out failed. Please retry.')
            }
          }}
        >
          <LogOut />
          Sign out
        </button>
        {message}
      </div>
      {imports && user.admin ? (
        <Imports
          show={() => {
            setSource('imports')
            setImports(false)
          }}
        />
      ) : (
        <App key={source} source={source} />
      )}
    </>
  )
}
function Imports({ show }: { show: () => void }) {
  const [history, setHistory] = useState<Batch[]>([])
  const [notice, setNotice] = useState('')
  const [busy, setBusy] = useState(false)
  const refresh = () =>
    api('imports')
      .then(setHistory)
      .catch(() => setNotice('Could not load import history.'))
  useEffect(() => {
    void refresh()
  }, [])
  return (
    <div className="app uploads">
      <article>
        <header>
          <h1>Import orders</h1>
          <button onClick={show}>View imported orders</button>
        </header>
        <p>
          Upload CSV or the first worksheet of an XLSX file. Up to 2 MB and
          5,000 rows. Use unique order IDs, YYYY-MM-DD dates and whole USD
          amounts.
        </p>
        <p>
          Regions — North, South, East, West. Channels — Direct, Organic search,
          Social media, Referral.
        </p>
        <a download href="/orders-template.csv">
          Download CSV template
        </a>
        <form
          className="tools"
          onSubmit={async (e) => {
            e.preventDefault()
            const file = new FormData(e.currentTarget).get('file') as File
            if (file.size > 2097152) return setNotice('File exceeds 2 MB.')
            setBusy(true)
            try {
              const result = await api(
                'imports?name=' + encodeURIComponent(file.name),
                file,
              )
              setNotice(result.count + ' orders imported.')
            } catch (err) {
              setNotice((err as Error).message)
            } finally {
              setBusy(false)
              void refresh()
            }
          }}
        >
          <input
            type="file"
            name="file"
            aria-label="Order file"
            accept=".csv,.xlsx"
            required
          />
          <button className="export" disabled={busy}>
            {busy ? 'Importing…' : 'Import orders'}
          </button>
        </form>
        <p role="status">{notice}</p>
        <h3>Import history</h3>
        {!history.length ? (
          <p>No uploads yet.</p>
        ) : (
          <div className="scroll">
            <table>
              <thead>
                <tr>
                  <th>Uploaded</th>
                  <th>File</th>
                  <th>Admin</th>
                  <th>Result</th>
                </tr>
              </thead>
              <tbody>
                {history.map((b) => (
                  <tr key={b.id}>
                    <td>{new Date(b.created).toLocaleString()}</td>
                    <td>{b.filename}</td>
                    <td>{b.account.email}</td>
                    <td>{b.error || b.count + ' orders'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </article>
    </div>
  )
}
