# Code BI

**[Explore the live dashboard](https://coderram007.github.io/code-bi/)** · No sign-in required. Try the date and region filters, switch metrics or export matching sample orders. The public demo uses synthetic data only. Accounts and uploads require the full local application.

A local sales analytics dashboard for exploring orders by region, channel and date. Compare revenue, profit, order count and average order value with the preceding period, then export the orders behind a result.

![Sales overview with 30 days of sample revenue, channel shares and order details](docs/images/overview.png)

[Dark mode](docs/images/north.png) · [Mobile view](docs/images/mobile.png) · [API guide](docs/api.md) · [Architecture and operations](docs/operations.md) · [Project summary](docs/resume.md)

## Run locally

Use Node.js 24 and npm. On Windows, stop any running project server before reinstalling packages so Prisma can replace its engine.

```sh
npm ci
npm run dev
```

Wait for **API ready** and open [Code BI](http://127.0.0.1:5173). The app starts PostgreSQL 18 on port 55432, applies migrations and seeds 5,193 synthetic orders in a fresh database. The Express API listens on port 4174. Use Ctrl+C to stop. Keep the generated .local directory private.

**The first registration becomes admin.** Anyone who can reach the app can register as a viewer and read and export every order. Keep the app on loopback and use sample data for public demos. Passwords require 12–128 characters. Sessions expire after eight hours.

## Try the dashboard

1. Choose **Sample data** and **Last 30 days**. All regions together have 1,044 orders and $178,559 in revenue.
2. Switch to **North**, **Last 7 days** and **Net profit**. The 71 orders generated $3,530 in net profit. Date windows end on the newest order in the dataset.
3. Select a channel below the chart to filter the table. Search by customer or order ID. **Export CSV** includes matching rows across all pages. Channel and search filters leave summary cards unchanged.
4. As admin, open **Imports** and upload a [CSV](public/orders-template.csv) or XLSX file with matching headers. The first worksheet is used. Files can contain up to 5,000 rows and 2 MiB. A failed validation rejects the whole file. Switch to **Imported orders** to view the new data separately.

## How it works

| Layer | Responsibility |
| --- | --- |
| React 19, TypeScript, Recharts | Responsive charts, filters, table and CSV export |
| Node.js 24, Express 5 | Account sessions, role checks, file validation and dashboard calculations |
| PostgreSQL 18, Prisma | Orders, import history, accounts, sessions and schema migrations |
| Docker Compose | Runs the built app alongside a private database |
| Prometheus, Grafana | Collects service metrics every ten seconds and displays eight panels |

## Docker and monitoring

Use Docker Desktop in Linux container mode. From a fresh checkout, generate a private .env once. The command fails safely if the file exists.

```powershell
node -e "const key=()=>require('crypto').randomBytes(32).toString('hex');require('fs').writeFileSync('.env','POSTGRES_PASSWORD='+key()+'\nGRAFANA_PASSWORD='+key()+'\nBI_PORT=31874\n',{flag:'wx'})"
docker compose -f compose.yaml -f compose.monitor.yaml up --build --wait
```

Open the [Docker app](http://127.0.0.1:31874), [Grafana](http://127.0.0.1:31300/d/codebi) or [Prometheus](http://127.0.0.1:31909/targets). Docker and native development use separate databases and accounts. For the app alone, run `docker compose up --build --wait`. See [operations](docs/operations.md) for safe shutdown, logs and troubleshooting.

## Verify a change

| Command | What it checks |
| --- | --- |
| `npm run build` | TypeScript and production frontend build |
| `docker compose build app` | Builds the local image required by the two scripts below |
| `pwsh -NoProfile -File scripts/review.ps1` | API tests and desktop/mobile screenshots with installed Microsoft Edge |
| `pwsh -NoProfile -File scripts/benchmark.ps1` | API tests and 120 measured dashboard requests |

The scripts require local npm dependencies, PowerShell 7 and a free port 4175. Each creates and removes its own database. The review script refreshes docs/images with synthetic data.

[Local benchmarks](docs/operations.md#local-baseline) measured a 137 ms p95 for 30-day queries with four clients. Browser rendering is outside the measurement. The API returns all rows in the selected period, so response size grows with the dataset.

## Delivery

[GitHub Actions](.github/workflows/verify.yml) checks Terraform and runs Docker integration tests on pull requests, pushes to main and manual dispatch. Main pushes package the tested image as a seven-day artifact. To use the extracted archive, run `docker load -i code-bi.tar.gz` and `docker compose up --no-build --wait` with a private .env.

[GitHub Pages](.github/workflows/pages.yml) publishes only the static demo from main. Run `npm run build:demo` to generate dist-demo with 15 sample datasets. The demo shares calculations with Express and needs no database or API. [Terraform](infra/main.tf) defines an optional private AWS image registry. Local development needs no AWS credentials.
