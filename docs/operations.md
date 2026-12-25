# Code BI operations

## Run the monitored stack

Use Docker Desktop with Linux containers and PowerShell from the project root.
This PC already has a private .env. For a new checkout, copy .env.example to
.env and fill each blank password separately with the output of
`node -p "require('crypto').randomBytes(32).toString('hex')"`.
Keep credentials out of commits. Preserve the passwords with the database and
Grafana volumes. Changing .env alone does not rotate existing accounts.

```powershell
docker compose -f compose.yaml -f compose.monitor.yaml up -d --build --wait
docker compose -f compose.yaml -f compose.monitor.yaml ps
docker compose -f compose.yaml -f compose.monitor.yaml logs --tail 50 app
```

Allow Grafana up to a minute on first startup. Open [Code BI](http://127.0.0.1:31874),
[Grafana](http://127.0.0.1:31300/d/codebi) and
[Prometheus targets](http://127.0.0.1:31909/targets). Stop with
`docker compose -f compose.yaml -f compose.monitor.yaml down`. Keep all volumes.
The original Windows dev server on port 5173 uses a separate database.
The monitored path is the container app on port 31874.

## Architecture

```mermaid
flowchart LR
  Browser -->|31874| App[React assets and Express]
  App --> Prisma --> DB[(PostgreSQL 18)]
  App -->|JSON stdout| Logs[Rotating Docker logs]
  Prom[Prometheus] -->|every 10 s| Exporter[App metrics on 9464]
  Grafana -->|PromQL| Prom
  Viewer -->|31300| Grafana
  Viewer -->|31909| Prom
```

The first registration is admin. Later viewers can read and export all orders.
Keep registration and services local. Sessions expire after eight hours. Grafana
allows local anonymous viewing and Prometheus allows local queries. Only the app
container network exposes the metrics listener directly. No metrics are pushed
to an external service.

```mermaid
sequenceDiagram
  participant A as Admin
  participant API as Express
  participant DB as PostgreSQL
  A->>API: Upload CSV or XLSX
  API->>DB: Check session and admin role
  API->>API: Validate headers, values and IDs
  alt Valid rows and unique keys
    API->>DB: Commit batch and orders atomically
    API-->>A: Imported count
  else Invalid or duplicate
    API->>DB: Record failed batch
    API-->>A: Validation error
  end
  A->>API: Select imported orders
  API->>DB: Fetch current and previous windows
  API-->>A: KPIs, daily series and current rows
```

## Diagnose problems

- Check [readiness](http://127.0.0.1:31874/ready) for the database connection.
  A successful Prometheus scrape only confirms the exporter is reachable.
- In Grafana, check scrape status first. If zero, inspect the target error and
  app logs. If the API latency chart is blank, interact with Code BI and wait
  for two scrapes. The chart estimates p95 from histogram buckets over two minutes.
  Low traffic can produce gaps. Grafana reads metrics retained for seven days.
- Copy the X-Request-ID response header from the browser network panel. Find
  the matching JSON log with `docker compose logs app | Select-String 'request-id-here'`.
  Logs include UTC time, route category, method, status and milliseconds.
  The access logger omits query strings, bodies and cookies. Successful probes
  are suppressed. Docker rotates app logs across three 10 MB files.
- A 401 before sign-in is expected. A 403 on import means the session lacks
  permission or the client omitted X-Code-BI. A 413 indicates a file over 2 MB.
  For 503 inspect database health and migration output before restarting.
- The dashboard definition lives in monitoring/dashboards/overview.json.
  Edit that file to persist changes. No alerts or external notifications are configured.

## Reproduce integration checks and benchmarks

Use Node 24, local npm dependencies and a built code-bi:local Docker image.
Free port 4175 first. Run in a separate PowerShell process so its temporary
environment stays isolated.

```powershell
docker compose build app
pwsh -NoProfile -File scripts/benchmark.ps1
```

The script creates a randomly named Compose project, checks login, role
enforcement, logout, validation, import history, CSV and XLSX, then issues
authenticated dashboard requests. It removes the temporary containers and
volumes on exit. Never point server/check.mjs at a user database.

### Local baseline

Docker Desktop on this PC, 5,193 sample orders, all regions. Four sequential
warm-ups per window, then four concurrent clients with ten requests each.
Measurements include loopback HTTP, SQL, aggregation, response transfer and
JSON parsing. Browser rendering and login are excluded.

| Days | Requests | Median ms | p95 ms | Requests/s |
| ---: | ---: | ---: | ---: | ---: |
| 7 | 40 | 35.1 | 58.8 | 103.0 |
| 30 | 40 | 93.7 | 137.0 | 40.9 |
| 90 | 40 | 233.3 | 352.9 | 15.9 |

All 120 measured requests succeeded. This is one short local run. Repeat under
comparable load before attributing changes to code. The API returns every
matching current order, so larger windows increase payload and processing costs.
For larger datasets, investigate database aggregation and server-side pagination.
