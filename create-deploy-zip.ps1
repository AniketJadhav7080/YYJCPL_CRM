# Run this from D:\yyjcpl-crm - 2
# Creates deploy-package/ and yyjcpl-crm-mysql.zip ready to deploy.
# Layout mirrors the repo root: app.js entry, server/src code, dist frontend, mysql schema.
#
# IMPORTANT: the ZIP is built with FORWARD-SLASH (/) entry paths so it extracts
# correctly on Linux. Do NOT use Compress-Archive here - it writes backslash (\)
# separators, which break extraction on Linux and silently produce a broken tree.

Set-Location "D:\yyjcpl-crm - 2"

Write-Host "Building frontend..." -ForegroundColor Cyan
npm run build
if ($LASTEXITCODE -ne 0) { Write-Host "Build failed!" -ForegroundColor Red; exit 1 }

Write-Host "Creating deploy package..." -ForegroundColor Cyan
$deployDir = "deploy-package"
if (Test-Path $deployDir) { Remove-Item $deployDir -Recurse -Force }
New-Item -ItemType Directory -Path $deployDir | Out-Null

# Copy dist (frontend) - the API serves this folder (see server/src/index.js)
Copy-Item "dist" "$deployDir\dist" -Recurse

# Copy server code preserving server/src layout (index.js resolves ../../dist from there)
Copy-Item "server\src" "$deployDir\server\src" -Recurse
Copy-Item "server\package.json" "$deployDir\server\package.json" -ErrorAction SilentlyContinue

# Copy DB files.
#   attendance-advanced.sql       = run this FIRST on the EXISTING production DB (idempotent).
#   client-requirement-fields.sql = run this on the EXISTING production DB (idempotent).
#   schema.sql                    = reference only, for a brand-new DB. Do NOT run on live.
# NOTE: mysql/branches-departments.sql is intentionally NOT shipped - it is old seed
# data that would re-insert deleted branches if run on an existing database.
New-Item -ItemType Directory -Path "$deployDir\mysql" | Out-Null
Copy-Item "mysql\schema.sql" "$deployDir\mysql\schema.sql"
Copy-Item "mysql\attendance-advanced.sql" "$deployDir\mysql\attendance-advanced.sql"
Copy-Item "mysql\client-requirement-fields.sql" "$deployDir\mysql\client-requirement-fields.sql"
Copy-Item "mysql\client-changes-docs-roles-leaves.sql" "$deployDir\mysql\client-changes-docs-roles-leaves.sql"
Copy-Item "mysql\crm-tracker.sql" "$deployDir\mysql\crm-tracker.sql"
Copy-Item "mysql\monthly-paid-leave.sql" "$deployDir\mysql\monthly-paid-leave.sql"
Copy-Item "mysql\employee-weekly-off.sql" "$deployDir\mysql\employee-weekly-off.sql"
Copy-Item "mysql\fix-crm-audit.sql" "$deployDir\mysql\fix-crm-audit.sql"
Copy-Item "DEPLOY-NOTES.md" "$deployDir\DEPLOY-NOTES.md"

# Copy ESM entry points and root manifest (dependencies match package.json)
Copy-Item "app.js" "$deployDir\app.js"
Copy-Item "server.js" "$deployDir\server.js" -ErrorAction SilentlyContinue
Copy-Item "package.json" "$deployDir\package.json"

# Ship a .env.example TEMPLATE ONLY. We never ship a real .env so the server's
# existing production .env is never overwritten by an extract.
# (Removed any stray .env just in case.)
Remove-Item "$deployDir\.env" -Force -ErrorAction SilentlyContinue
$envExample = @"
NODE_ENV=production
PORT=3000
DB_HOST=127.0.0.1
DB_PORT=3306
DB_USER=your_db_user
DB_PASSWORD=your_db_password
DB_NAME=your_db_name
JWT_SECRET=your_jwt_secret
CORS_ORIGIN=https://crm.tuktuk.live
PUBLIC_APP_URL=https://crm.tuktuk.live
# CRM proposal email - configure ONE option (first configured wins):
# Option 0: AWS SES API
# AWS_ACCESS_KEY_ID=
# AWS_SECRET_ACCESS_KEY=
# AWS_SES_REGION=ap-south-1
# AWS_SES_FROM_EMAIL=YYJCPL <support@yyjcpl.com>
# AWS_SESSION_TOKEN=
# Option A: SMTP
# SMTP_HOST=smtp.yourdomain.com
# SMTP_PORT=587
# SMTP_SECURE=false
# SMTP_USER=sales@yourdomain.com
# SMTP_PASS=your_smtp_password
# MAIL_FROM="YYJCPL <sales@yourdomain.com>"
# RESEND_API_KEY=re_xxxxxxxx
"@
Set-Content -Path "$deployDir\.env.example" -Value $envExample -Encoding utf8

# Create zip with FORWARD-SLASH entry names (Linux-safe).
Write-Host "Creating zip (forward-slash paths)..." -ForegroundColor Cyan
Add-Type -AssemblyName System.IO.Compression
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zipPath = Join-Path (Get-Location) "yyjcpl-crm-mysql.zip"
if (Test-Path $zipPath) { Remove-Item $zipPath -Force }
$source = (Resolve-Path $deployDir).Path
$zip = [System.IO.Compression.ZipFile]::Open($zipPath, [System.IO.Compression.ZipArchiveMode]::Create)
try {
    Get-ChildItem -Path $source -Recurse -File -Force | ForEach-Object {
        $rel = $_.FullName.Substring($source.Length).TrimStart('\', '/') -replace '\\', '/'
        [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
            $zip, $_.FullName, $rel, [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
    }
} finally {
    $zip.Dispose()
}

# Safety verification
Add-Type -AssemblyName System.IO.Compression.FileSystem
$check = [System.IO.Compression.ZipFile]::OpenRead($zipPath)
$names = $check.Entries | ForEach-Object { $_.FullName }
$backslashes = ($names | Where-Object { $_ -match '\\' }).Count
$hasEnv = ($names | Where-Object { $_ -eq '.env' }).Count
$hasNodeModules = ($names | Where-Object { $_ -match 'node_modules' }).Count
$hasDistJs = ($names | Where-Object { $_ -match 'dist/assets/index-.*\.js$' }).Count
$hasCrud = ($names | Where-Object { $_ -eq 'server/src/routes/crud.js' }).Count
$hasAttendance = ($names | Where-Object { $_ -eq 'server/src/routes/attendance.js' }).Count
$hasSql = ($names | Where-Object { $_ -eq 'mysql/client-requirement-fields.sql' }).Count
$hasAttSql = ($names | Where-Object { $_ -eq 'mysql/attendance-advanced.sql' }).Count
$hasNewSql = ($names | Where-Object { $_ -eq 'mysql/client-changes-docs-roles-leaves.sql' }).Count
$hasCrmSql = ($names | Where-Object { $_ -eq 'mysql/crm-tracker.sql' }).Count
$hasPaidLeaveSql = ($names | Where-Object { $_ -eq 'mysql/monthly-paid-leave.sql' }).Count
$hasWeeklyOffSql = ($names | Where-Object { $_ -eq 'mysql/employee-weekly-off.sql' }).Count
$hasFixSql = ($names | Where-Object { $_ -eq 'mysql/fix-crm-audit.sql' }).Count
$hasEnsureSchema = ($names | Where-Object { $_ -eq 'server/src/ensure-schema.js' }).Count
$hasCrmRoute = ($names | Where-Object { $_ -eq 'server/src/routes/crm.js' }).Count
$hasMailer = ($names | Where-Object { $_ -eq 'server/src/mailer.js' }).Count
$hasServerPkg = ($names | Where-Object { $_ -eq 'server/package.json' }).Count
$check.Dispose()

Write-Host "`n--- ZIP verification ---" -ForegroundColor Cyan
Write-Host ("entries: {0}, backslash paths (must be 0): {1}" -f $names.Count, $backslashes)
Write-Host ("contains real .env (must be 0): {0}" -f $hasEnv)
Write-Host ("contains node_modules (must be 0): {0}" -f $hasNodeModules)
Write-Host ("dist frontend bundle (must be 1): {0}" -f $hasDistJs)
Write-Host ("server/src/routes/crud.js (must be 1): {0}" -f $hasCrud)
Write-Host ("server/src/routes/attendance.js (must be 1): {0}" -f $hasAttendance)
Write-Host ("client-requirement-fields.sql (must be 1): {0}" -f $hasSql)
Write-Host ("attendance-advanced.sql (must be 1): {0}" -f $hasAttSql)
Write-Host ("client-changes-docs-roles-leaves.sql (must be 1): {0}" -f $hasNewSql)
Write-Host ("crm-tracker.sql (must be 1): {0}" -f $hasCrmSql)
Write-Host ("monthly-paid-leave.sql (must be 1): {0}" -f $hasPaidLeaveSql)
Write-Host ("employee-weekly-off.sql (must be 1): {0}" -f $hasWeeklyOffSql)
Write-Host ("fix-crm-audit.sql (must be 1): {0}" -f $hasFixSql)
Write-Host ("server/src/ensure-schema.js (must be 1): {0}" -f $hasEnsureSchema)
Write-Host ("server/src/routes/crm.js (must be 1): {0}" -f $hasCrmRoute)
Write-Host ("server/src/mailer.js (must be 1): {0}" -f $hasMailer)
Write-Host ("server/package.json (must be 1): {0}" -f $hasServerPkg)
if ($backslashes -gt 0 -or $hasEnv -gt 0 -or $hasDistJs -ne 1 -or $hasCrud -ne 1 -or $hasAttendance -ne 1 -or $hasAttSql -ne 1 -or $hasNewSql -ne 1 -or $hasCrmSql -ne 1 -or $hasPaidLeaveSql -ne 1 -or $hasWeeklyOffSql -ne 1 -or $hasFixSql -ne 1 -or $hasEnsureSchema -ne 1 -or $hasCrmRoute -ne 1 -or $hasMailer -ne 1 -or $hasServerPkg -ne 1) {
    Write-Host "`nVERIFICATION FAILED - do not ship this zip!" -ForegroundColor Red
    exit 1
}

Write-Host "`nDone! File: yyjcpl-crm-mysql.zip" -ForegroundColor Green
Write-Host "`nExtract this zip at the PROJECT ROOT on the server (it must overwrite"
Write-Host "app.js, dist/, server/, mysql/ directly - NOT into a subfolder)." -ForegroundColor Yellow
Write-Host "`nYour server's existing .env is NOT included and will NOT be touched." -ForegroundColor Yellow
