# =============================================================================
# PROJECT HYPERION - UNIFIED FULL STACK STARTUP SCRIPT (PowerShell)
# =============================================================================
# Starts Consolidated Backend (Port 8000) and Next.js Frontend (Port 3000)
# =============================================================================

$ErrorActionPreference = "Stop"
$ProjectRoot = $PSScriptRoot
$BackendDir = Join-Path $ProjectRoot "backend"
$AppDir = Join-Path $ProjectRoot "app"

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "     PROJECT HYPERION - FULL STACK PRODUCTION RUNNER        " -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host ""

# 1. Check prerequisites
Write-Host "[1/4] Checking prerequisites..." -ForegroundColor Yellow

$nodeCmd = Get-Command node -ErrorAction SilentlyContinue
if (-not $nodeCmd) {
    Write-Host "❌ Node.js is required but not installed." -ForegroundColor Red
    exit 1
}
Write-Host "  ✅ Node.js: $(node -v)" -ForegroundColor Green

$pythonCmd = Get-Command python -ErrorAction SilentlyContinue
if (-not $pythonCmd) {
    Write-Host "❌ Python is required but not installed." -ForegroundColor Red
    exit 1
}
Write-Host "  ✅ Python: $(python --version)" -ForegroundColor Green

# 2. Check and initialize environment files
Write-Host ""
Write-Host "[2/4] Verifying environment files..." -ForegroundColor Yellow

if (-not (Test-Path "$BackendDir\.env")) {
    if (Test-Path "$BackendDir\.env.example") {
        Copy-Item "$BackendDir\.env.example" "$BackendDir\.env"
        Write-Host "  ⚠️ Created backend/.env from .env.example" -ForegroundColor Yellow
    }
}
Write-Host "  ✅ Backend configuration verified" -ForegroundColor Green

if (-not (Test-Path "$AppDir\.env.local")) {
    if (Test-Path "$AppDir\.env.example") {
        Copy-Item "$AppDir\.env.example" "$AppDir\.env.local"
        Write-Host "  ⚠️ Created app/.env.local from .env.example" -ForegroundColor Yellow
    }
}
Write-Host "  ✅ Frontend configuration verified" -ForegroundColor Green

# 3. Start Consolidated FastAPI Backend
Write-Host ""
Write-Host "[3/4] Starting Hyperion Consolidated Backend on port 8000..." -ForegroundColor Yellow
$backendProcess = Start-Process -FilePath "python" `
    -ArgumentList "-m uvicorn app.main:app --host 0.0.0.0 --port 8000" `
    -WorkingDirectory $BackendDir `
    -PassThru

Write-Host "  🚀 Backend process started (PID: $($backendProcess.Id))" -ForegroundColor Green
Write-Host "  📡 Health endpoint: http://localhost:8000/health" -ForegroundColor Cyan
Write-Host "  📖 Swagger docs:    http://localhost:8000/docs" -ForegroundColor Cyan

# Wait 2 seconds for backend to bind port
Start-Sleep -Seconds 2

# Test health
try {
    $health = Invoke-RestMethod -Uri "http://localhost:8000/health" -TimeoutSec 3 -ErrorAction Stop
    Write-Host "  ✅ Backend health check passed! Status: $($health.status)" -ForegroundColor Green
} catch {
    Write-Host "  ⚠️ Backend is warming up..." -ForegroundColor Yellow
}

# 4. Start Next.js Frontend
Write-Host ""
Write-Host "[4/4] Starting Next.js Frontend on port 3000..." -ForegroundColor Yellow
Write-Host "  🌐 DApp URL: http://localhost:3000" -ForegroundColor Cyan
Write-Host ""
Write-Host "Press Ctrl+C to stop both frontend and backend." -ForegroundColor Gray
Write-Host ""

try {
    Set-Location $AppDir
    npm run dev
} finally {
    if ($backendProcess -and -not $backendProcess.HasExited) {
        Write-Host ""
        Write-Host "Stopping backend process (PID: $($backendProcess.Id))..." -ForegroundColor Yellow
        Stop-Process -Id $backendProcess.Id -Force -ErrorAction SilentlyContinue
        Write-Host "✅ Backend stopped." -ForegroundColor Green
    }
}
