# Code BI | Full-stack sales analytics

**React, TypeScript, Node.js, Express, PostgreSQL, Prisma, Docker, Prometheus, Grafana**

- Built a sales dashboard that compares revenue, profit, order volume and average order value across 7-, 30- and 90-day periods using 5,193 sample orders.
- Implemented role-based access and transactional CSV and Excel imports for up to 5,000 orders per file, with duplicate detection and import history.
- Instrumented the API with structured logs and eight Grafana panels. Measured 137 ms p95 latency for the 30-day dashboard across 40 local requests with four concurrent clients.

## Short project summary

Code BI lets teams import sales orders and compare regional performance without
mixing business data with demo records. I built the React dashboard, Express API
and PostgreSQL schema, packaged the application with Docker Compose, and configured
a GitHub Actions workflow for integration testing and image packaging.

## Interview discussion

The dashboard currently returns the entire selected window to support instant
client-side filtering. In the local benchmark, p95 latency grew from 58.8 ms for
seven days to 352.9 ms for 90 days. A next experiment would move aggregation and
pagination into PostgreSQL and measure response size and latency on the same
workload. See the [benchmark method](operations.md#local-baseline).

Use the local benchmark context with these figures. The project has no measured
production traffic or business impact. Terraform covers an optional private image
registry. No live cloud deployment is claimed.
