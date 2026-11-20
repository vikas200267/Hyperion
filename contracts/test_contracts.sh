#!/usr/bin/env bash
# =============================================================================
# Hyperion Smart Contracts - Build & Test Script
# =============================================================================
set -e

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
cd "$SCRIPT_DIR"

echo "============================================================"
echo "  Hyperion Aiken Smart Contract Verification"
echo "============================================================"

# Check if aiken is installed
if ! command -v aiken &> /dev/null; then
    echo "❌ Error: 'aiken' command not found in PATH."
    echo "   Please install Aiken from: https://aiken-lang.org/installation-instructions"
    echo "   Or via cargo: cargo install aiken --version 1.1.0"
    exit 1
fi

echo "Found Aiken: $(aiken --version)"
echo ""

# 1. Run aiken check
echo "[1/2] Running 'aiken check' (compilation & unit tests)..."
if aiken check; then
    echo "✅ 'aiken check' passed successfully!"
else
    echo "❌ 'aiken check' failed with errors above."
    exit 1
fi

echo ""

# 2. Run aiken build
echo "[2/2] Running 'aiken build' (generating plutus.json)..."
if aiken build; then
    echo "✅ 'aiken build' succeeded!"
    if [ -f "plutus.json" ]; then
        echo "📄 plutus.json generated successfully ($(du -h plutus.json 2>/dev/null | cut -f1 || ls -lh plutus.json))"
    fi
else
    echo "❌ 'aiken build' failed with errors above."
    exit 1
fi

echo ""
echo "============================================================"
echo "  All Hyperion Smart Contracts Verified Successfully! 🎉"
echo "============================================================"
