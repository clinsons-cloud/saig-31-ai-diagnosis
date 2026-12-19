#!/bin/sh
set -eu
cd "$(dirname "$0")"
export PORT="${1:-8831}"
exec python3 -B backend/service.py
