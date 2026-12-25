$ErrorActionPreference = 'Stop'
$env:BI_PORT = '4175'
$env:BI_TEST_PASSWORD = node -p "require('crypto').randomBytes(32).toString('hex')"
$env:POSTGRES_PASSWORD = node -p "require('crypto').randomBytes(32).toString('hex')"
$env:COMPOSE_PROJECT_NAME = 'codebi-bench-' + [guid]::NewGuid().ToString('N')
try {
  docker compose -f compose.yaml up --no-build --wait --wait-timeout 120
  if ($LASTEXITCODE -ne 0) { throw 'Isolated stack could not start' }
  node server/check.mjs --benchmark
  if ($LASTEXITCODE -ne 0) { throw 'Benchmark failed' }
} finally {
  docker compose -f compose.yaml down --volumes
}
