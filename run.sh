#!/bin/bash
# Bambu Monitor - Raspberry Pi 4 startup script
set -e

cd "$(dirname "$0")"

echo "=== Bambu Monitor Startup ==="

# Install Python dependencies
echo "[1/3] Installing Python dependencies..."
pip install -r backend/requirements.txt --quiet

# Build frontend
echo "[2/3] Building frontend..."
cd frontend
npm install --silent
npm run build
cd ..

# Start backend server
echo "[3/3] Starting backend server..."
echo "Open http://$(hostname -I | awk '{print $1}'):5000 in your browser"
echo ""
python backend/main.py
