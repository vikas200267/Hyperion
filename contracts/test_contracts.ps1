# =============================================================================
# Hyperion Smart Contracts - Build & Test Script (PowerShell)
# =============================================================================
$ErrorActionPreference = "Stop"

Set-Location $PSScriptRoot

Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  Hyperion Aiken Smart Contract Verification" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan

# Check if aiken is installed
$aikenCmd = Get-Command aiken -ErrorAction SilentlyContinue
if (-not $aikenCmd) {
    Write-Host "❌ Error: 'aiken' command not found in PATH." -ForegroundColor Red
    Write-Host "   Please install Aiken from: https://aiken-lang.org/installation-instructions"
    Write-Host "   Or via cargo: cargo install aiken --version 1.1.0"
    exit 1
}

$version = & aiken --version
Write-Host "Found Aiken: $version" -ForegroundColor Green
Write-Host ""

# 1. Run aiken check
Write-Host "[1/2] Running 'aiken check' (compilation & unit tests)..." -ForegroundColor Yellow
try {
    & aiken check
    if ($LASTEXITCODE -ne 0) { throw "aiken check failed with exit code $LASTEXITCODE" }
    Write-Host "✅ 'aiken check' passed successfully!" -ForegroundColor Green
} catch {
    Write-Host "❌ 'aiken check' failed: $_" -ForegroundColor Red
    exit 1
}

Write-Host ""

# 2. Run aiken build
Write-Host "[2/2] Running 'aiken build' (generating plutus.json)..." -ForegroundColor Yellow
try {
    & aiken build
    if ($LASTEXITCODE -ne 0) { throw "aiken build failed with exit code $LASTEXITCODE" }
    Write-Host "✅ 'aiken build' succeeded!" -ForegroundColor Green
    if (Test-Path "plutus.json") {
        $size = (Get-Item "plutus.json").Length
        Write-Host "📄 plutus.json generated successfully ($size bytes)" -ForegroundColor Green
    }
} catch {
    Write-Host "❌ 'aiken build' failed: $_" -ForegroundColor Red
    exit 1
}

Write-Host ""
Write-Host "============================================================" -ForegroundColor Cyan
Write-Host "  All Hyperion Smart Contracts Verified Successfully! 🎉" -ForegroundColor Cyan
Write-Host "============================================================" -ForegroundColor Cyan
