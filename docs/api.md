# Code BI HTTP API

Use the same origin as the dashboard. Docker defaults to `http://127.0.0.1:31874`.
Vite at port 5173 proxies /api to the development API on port 4174. Use
4174 directly for the development readiness check. The two databases are separate.

## Sessions and roles

Send `X-Code-BI: 1` on every POST. Registration and login accept JSON
containing `email` and `password` (12–128 characters). Both return the account
profile and set the eight-hour, HttpOnly, SameSite=Strict `bi` cookie scoped
to /api. Use a cookie jar or a same-origin browser. The first account becomes
admin. All subsequent accounts can read and export the entire workspace.

| Method and path | Access | Success |
| --- | --- | --- |
| GET /ready | Public | 200 text OK after a database query |
| POST /api/register | Public | 200 profile with email and admin boolean |
| POST /api/login | Public | 200 profile |
| GET /api/me | Signed in | 200 profile |
| POST /api/logout | Signed in | 204, invalidates the current session |
| GET /api/health | Signed in | 200 total saved order count across both datasets |
| GET /api/dashboard | Signed in | 200 dashboard described below |
| GET /api/imports | Admin | 200 latest 50 attempts, newest first |
| POST /api/imports?name=orders.csv | Admin | 200 with count of inserted rows |

Registration and login share a 12-request-per-minute limit per IP.
Never put passwords in URLs. Sign out before switching between local stacks
on the same hostname because browser cookies are shared across ports.

## Dashboard

```http
GET /api/dashboard?source=sample&days=7&region=North
```

| Parameter | Default | Choices |
| --- | --- | --- |
| source | sample | sample, imports |
| days | 30 | 7, 30, 90 |
| region | All | North, South, East, West. Omit for all regions |

The window ends on the latest date in the selected dataset, before filtering
by region. Dates use UTC. For the example above, the seeded data has 71
orders, $12,194 revenue and $3,530 net profit.

- `range` gives the inclusive dates. `values` and `previous` are arrays in
  the order [revenue USD, net profit USD, order count, average order USD].
  The comparison window is the immediately preceding period of equal length.
- `series` holds one object per day, oldest first, with date label and values.
- `rows` contains the full current window, newest first. Each order has id,
  date, customer, region, channel, sales, profit and nullable batchId.
  The browser handles search, channel, pagination and CSV export.
- A dataset with no orders returns `{"empty":true}`.

## Import orders

Use the [CSV header](../public/orders-template.csv) or the same columns
in the first worksheet of an XLSX file. Send the raw file as
`application/octet-stream` with its URL-encoded name in the query string.
The endpoint does not accept multipart forms.

```csv
Order,Date,Customer,Region,Channel,Revenue USD,Profit USD
INV-101,2026-12-04,Example Company,West,Direct,1200,250
```

Use unique IDs across both datasets (1–64 characters, alphanumeric first,
then letters, digits, underscores, dots or hyphens). Use YYYY-MM-DD dates
from 1900 through 2099, customer names up to 120 characters and whole-dollar
amounts with up to nine digits. Revenue must be nonnegative. Channels are
Direct, Organic search, Social media and Referral. The limit is 2 MiB and
5,000 data rows. The batch succeeds or fails as a unit. History includes
filename, created timestamp, count, error and uploader email for attempts
that reached validation.

## Errors

Most failures return JSON with an error string. Some access checks use plain
text. Check the HTTP status first and use X-Request-ID to find the log entry.

| Status | Meaning |
| --- | --- |
| 400 | Invalid input, duplicate order or unsupported query |
| 401 | Missing or expired session, or incorrect credentials |
| 403 | Disallowed host, missing POST header or insufficient role |
| 409 | Email already registered |
| 413 | Body exceeds the file or JSON limit |
| 429 | Authentication rate limit exceeded |
| 503 | Database or server failure |

The container exposes Prometheus metrics on its internal port 9464 at
`/metrics`. See [operations](operations.md) for monitoring and troubleshooting.
