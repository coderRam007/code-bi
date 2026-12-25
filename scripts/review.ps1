$ErrorActionPreference = 'Stop'
$env:BI_PORT = '4175'
$env:BI_TEST_PASSWORD = node -p "require('crypto').randomBytes(32).toString('hex')"
$env:POSTGRES_PASSWORD = node -p "require('crypto').randomBytes(32).toString('hex')"
$env:COMPOSE_PROJECT_NAME = 'codebi-review-' + [guid]::NewGuid().ToString('N')
try {
  docker compose -f compose.yaml up --no-build --wait --wait-timeout 120
  if ($LASTEXITCODE -ne 0) { throw 'Release stack failed to start' }
  node server/check.mjs
  if ($LASTEXITCODE -ne 0) { throw 'API tests failed' }
  node scripts/screenshots.mjs
  if ($LASTEXITCODE -ne 0) { throw 'Screenshot tests failed' }
} finally {
  docker compose -f compose.yaml down --volumes
}
