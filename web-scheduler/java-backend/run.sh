#!/usr/bin/env bash
set -euo pipefail

SCRIPT_DIR="$(cd "$(dirname "${BASH_SOURCE[0]}")" && pwd)"
SRC_DIR="$SCRIPT_DIR/src/main/java"
OUT_DIR="$SCRIPT_DIR/out"
DATA_DIR="$SCRIPT_DIR/data"

mkdir -p "$OUT_DIR" "$DATA_DIR"

echo "[AegisLab] Compiling pure JDK Java backend..."
find "$SRC_DIR" -name "*.java" > "$OUT_DIR/sources.txt"
javac -encoding UTF-8 -d "$OUT_DIR" @"$OUT_DIR/sources.txt"

echo "[AegisLab] Starting Java JDK HTTP server on http://localhost:8080 ..."
exec java -cp "$OUT_DIR" edu.sit.aegislab.server.AegisLabServer --data-dir="$DATA_DIR" "$@"
